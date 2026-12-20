import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";

const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "noraville-data")
  : path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "noraville.db");

let dbInstance: DatabaseSync | null = null;
let isInitialized = false;

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec("PRAGMA journal_mode = WAL;");
    dbInstance.exec("PRAGMA foreign_keys = ON;");
  }

  if (!isInitialized) {
    initSchema(dbInstance);
    seedIfEmpty(dbInstance);
    migrateExistingDb(dbInstance);
    isInitialized = true;
  }

  return dbInstance;
}

export function addAuditLog(
  db: DatabaseSync,
  userId: number | null,
  action: string,
  target: string,
  details: string
) {
  try {
    db.prepare(
      "INSERT INTO audit_logs (user_id, action, target, details) VALUES (?, ?, ?, ?)"
    ).run(userId, action, target, details);
  } catch {
    // Non-fatal
  }
}

export function getNextFolioNumber(db: DatabaseSync): string {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM folios").get() as { cnt: number };
  return `#${String((row?.cnt || 0) + 1).padStart(7, "0")}`;
}

export function ensureMasterFolioForBooking(
  db: DatabaseSync,
  bookingId: number,
  guestName: string,
  roomNumber: string,
  userId: number | null
): number {
  const existing = db
    .prepare("SELECT id FROM folios WHERE booking_id = ? AND folio_label = 'Master'")
    .get(bookingId) as { id: number } | undefined;
  if (existing) return existing.id;

  const folioNo = getNextFolioNumber(db);
  const res = db
    .prepare(
      `INSERT INTO folios (folio_number, folio_category, folio_label, booking_id, account_name, room_number, created_by_user_id)
       VALUES (?, 'GUEST', 'Master', ?, ?, ?, ?)`
    )
    .run(folioNo, bookingId, guestName, roomNumber, userId);
  return Number(res.lastInsertRowid);
}

function hasColumn(db: DatabaseSync, table: string, col: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === col);
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      password_plain TEXT DEFAULT '',
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT DEFAULT '',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS room_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL,
      base_price REAL NOT NULL,
      ovec_price REAL NOT NULL DEFAULT 600,
      capacity INTEGER NOT NULL DEFAULT 2,
      amenities_json TEXT NOT NULL DEFAULT '[]',
      accent_color TEXT NOT NULL DEFAULT '#991B1B'
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_number TEXT UNIQUE NOT NULL,
      floor INTEGER NOT NULL,
      room_type_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      notes TEXT DEFAULT '',
      FOREIGN KEY (room_type_id) REFERENCES room_types(id)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT UNIQUE NOT NULL,
      room_id INTEGER,
      room_type_id INTEGER,
      guest_user_id INTEGER,
      guest_name TEXT NOT NULL,
      guest_phone TEXT NOT NULL,
      guest_email TEXT DEFAULT '',
      company TEXT DEFAULT '',
      guest_names_json TEXT DEFAULT '[]',
      guest_dob TEXT DEFAULT '',
      guest_address TEXT DEFAULT '',
      guest_id_card TEXT DEFAULT '',
      checkin_note TEXT DEFAULT '',
      customer_type TEXT NOT NULL DEFAULT 'GENERAL',
      rate_per_night REAL NOT NULL DEFAULT 700,
      check_in_date TEXT NOT NULL,
      check_out_date TEXT NOT NULL,
      num_guests INTEGER NOT NULL DEFAULT 1,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      payment_status TEXT NOT NULL DEFAULT 'UNPAID',
      special_requests TEXT DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (room_id) REFERENCES rooms(id),
      FOREIGN KEY (room_type_id) REFERENCES room_types(id),
      FOREIGN KEY (guest_user_id) REFERENCES users(id),
      FOREIGN KEY (created_by_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      method TEXT NOT NULL,
      reference_no TEXT DEFAULT '',
      recorded_by_user_id INTEGER,
      paid_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id),
      FOREIGN KEY (recorded_by_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS housekeeping_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL,
      assigned_to_user_id INTEGER,
      priority TEXT NOT NULL DEFAULT 'NORMAL',
      status TEXT NOT NULL DEFAULT 'PENDING',
      notes TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (room_id) REFERENCES rooms(id),
      FOREIGN KEY (assigned_to_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS room_inspections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL,
      inspector_user_id INTEGER,
      result TEXT NOT NULL DEFAULT 'PASSED',
      cleanliness_score INTEGER NOT NULL DEFAULT 5,
      findings TEXT DEFAULT '',
      inspected_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (room_id) REFERENCES rooms(id),
      FOREIGN KEY (inspector_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS maintenance_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL,
      reported_by_user_id INTEGER,
      assigned_to_user_id INTEGER,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      urgency TEXT NOT NULL DEFAULT 'NORMAL',
      status TEXT NOT NULL DEFAULT 'PENDING',
      resolution_notes TEXT DEFAULT '',
      cost REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (room_id) REFERENCES rooms(id),
      FOREIGN KEY (reported_by_user_id) REFERENCES users(id),
      FOREIGN KEY (assigned_to_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS trainee_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trainee_user_id INTEGER NOT NULL,
      advisor_user_id INTEGER,
      shift_date TEXT NOT NULL,
      department TEXT NOT NULL,
      task_summary TEXT NOT NULL,
      hours REAL NOT NULL DEFAULT 8,
      status TEXT NOT NULL DEFAULT 'SUBMITTED',
      advisor_comment TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (trainee_user_id) REFERENCES users(id),
      FOREIGN KEY (advisor_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS hotel_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      hotel_name TEXT NOT NULL DEFAULT 'โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง',
      contact_phone TEXT NOT NULL DEFAULT '074-613-001',
      contact_email TEXT NOT NULL DEFAULT 'noraville@ptc.ac.th',
      address TEXT NOT NULL DEFAULT 'วิทยาลัยเทคนิคพัทลุง อ.เมือง จ.พัทลุง',
      check_in_time TEXT NOT NULL DEFAULT '14:00',
      check_out_time TEXT NOT NULL DEFAULT '12:00',
      general_price REAL NOT NULL DEFAULT 700,
      ovec_price REAL NOT NULL DEFAULT 600,
      google_sheets_url TEXT DEFAULT '',
      google_spreadsheet_url TEXT DEFAULT 'https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit',
      business_date TEXT DEFAULT '',
      last_synced_at TEXT DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS folios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      folio_number TEXT UNIQUE NOT NULL,
      folio_category TEXT NOT NULL DEFAULT 'GUEST',
      folio_label TEXT NOT NULL DEFAULT 'Master',
      booking_id INTEGER,
      account_name TEXT NOT NULL,
      room_number TEXT DEFAULT '',
      remark TEXT DEFAULT '',
      is_closed INTEGER NOT NULL DEFAULT 0,
      closed_at TEXT DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id),
      FOREIGN KEY (created_by_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS folio_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      folio_id INTEGER NOT NULL,
      tx_date TEXT NOT NULL,
      tx_time TEXT NOT NULL,
      code TEXT NOT NULL,
      description TEXT NOT NULL,
      remark TEXT DEFAULT '',
      amount REAL NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'APPROVED',
      approved_by_user_id INTEGER,
      approved_by_name TEXT DEFAULT '',
      posted_by_user_id INTEGER,
      posted_by_name TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (folio_id) REFERENCES folios(id),
      FOREIGN KEY (posted_by_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS system_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_roles TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_by_name TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS meeting_rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      floor INTEGER NOT NULL DEFAULT 2,
      capacity INTEGER NOT NULL DEFAULT 40,
      half_day_price REAL NOT NULL DEFAULT 1500,
      full_day_price REAL NOT NULL DEFAULT 2500,
      equipment TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS meeting_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT UNIQUE NOT NULL,
      meeting_room_id INTEGER NOT NULL,
      organizer_name TEXT NOT NULL,
      organizer_phone TEXT NOT NULL,
      organization TEXT DEFAULT '',
      company TEXT DEFAULT '',
      event_title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      time_slot TEXT NOT NULL DEFAULT 'FULL_DAY',
      attendees INTEGER NOT NULL DEFAULT 20,
      total_amount REAL NOT NULL DEFAULT 2500,
      status TEXT NOT NULL DEFAULT 'PENDING',
      notes TEXT DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (meeting_room_id) REFERENCES meeting_rooms(id),
      FOREIGN KEY (created_by_user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS submitted_daily_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_type TEXT NOT NULL,
      report_title TEXT NOT NULL,
      report_date TEXT NOT NULL,
      record_count INTEGER NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      summary_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT DEFAULT '',
      submitted_by_user_id INTEGER,
      submitted_by_name TEXT DEFAULT '',
      submitted_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (submitted_by_user_id) REFERENCES users(id)
    );
  `);
}

function migrateExistingDb(db: DatabaseSync) {
  if (!hasColumn(db, "users", "password_plain")) {
    db.exec("ALTER TABLE users ADD COLUMN password_plain TEXT DEFAULT '';");
    db.exec("UPDATE users SET password_plain = '123456' WHERE password_plain = '' OR password_plain IS NULL;");
  }
  if (!hasColumn(db, "room_types", "ovec_price")) {
    db.exec("ALTER TABLE room_types ADD COLUMN ovec_price REAL NOT NULL DEFAULT 600;");
  }
  if (!hasColumn(db, "bookings", "room_type_id")) {
    db.exec("ALTER TABLE bookings ADD COLUMN room_type_id INTEGER;");
  }
  if (!hasColumn(db, "bookings", "customer_type")) {
    db.exec("ALTER TABLE bookings ADD COLUMN customer_type TEXT NOT NULL DEFAULT 'GENERAL';");
  }
  if (!hasColumn(db, "bookings", "rate_per_night")) {
    db.exec("ALTER TABLE bookings ADD COLUMN rate_per_night REAL NOT NULL DEFAULT 700;");
  }
  if (!hasColumn(db, "housekeeping_logs", "priority")) {
    db.exec("ALTER TABLE housekeeping_logs ADD COLUMN priority TEXT NOT NULL DEFAULT 'NORMAL';");
  }
  if (!hasColumn(db, "hotel_settings", "business_date")) {
    db.exec("ALTER TABLE hotel_settings ADD COLUMN business_date TEXT DEFAULT '';");
  }
  if (!hasColumn(db, "folio_transactions", "approval_status")) {
    db.exec("ALTER TABLE folio_transactions ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'APPROVED';");
    db.exec("ALTER TABLE folio_transactions ADD COLUMN approved_by_user_id INTEGER;");
    db.exec("ALTER TABLE folio_transactions ADD COLUMN approved_by_name TEXT DEFAULT '';");
  }
  if (!hasColumn(db, "bookings", "deposit_amount")) {
    db.exec("ALTER TABLE bookings ADD COLUMN deposit_code TEXT DEFAULT '';");
    db.exec("ALTER TABLE bookings ADD COLUMN deposit_amount REAL NOT NULL DEFAULT 0;");
    db.exec("ALTER TABLE bookings ADD COLUMN deposit_method TEXT DEFAULT '';");
    db.exec("ALTER TABLE bookings ADD COLUMN deposit_date TEXT DEFAULT '';");
    db.exec("ALTER TABLE bookings ADD COLUMN deposit_time TEXT DEFAULT '';");
    db.exec("ALTER TABLE bookings ADD COLUMN deposit_remark TEXT DEFAULT '';");
  }
  if (!hasColumn(db, "meeting_bookings", "deposit_amount")) {
    db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_code TEXT DEFAULT '';");
    db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_amount REAL NOT NULL DEFAULT 0;");
    db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_method TEXT DEFAULT '';");
    db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_date TEXT DEFAULT '';");
    db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_time TEXT DEFAULT '';");
    db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_remark TEXT DEFAULT '';");
  }
  if (!hasColumn(db, "bookings", "company")) {
    db.exec("ALTER TABLE bookings ADD COLUMN company TEXT DEFAULT '';");
    db.exec("ALTER TABLE bookings ADD COLUMN guest_names_json TEXT DEFAULT '[]';");
    db.exec("ALTER TABLE bookings ADD COLUMN guest_dob TEXT DEFAULT '';");
    db.exec("ALTER TABLE bookings ADD COLUMN guest_address TEXT DEFAULT '';");
    db.exec("ALTER TABLE bookings ADD COLUMN guest_id_card TEXT DEFAULT '';");
    db.exec("ALTER TABLE bookings ADD COLUMN checkin_note TEXT DEFAULT '';");
  }
  if (!hasColumn(db, "meeting_bookings", "company")) {
    db.exec("ALTER TABLE meeting_bookings ADD COLUMN company TEXT DEFAULT '';");
  }
  if (!hasColumn(db, "folios", "is_closed")) {
    db.exec("ALTER TABLE folios ADD COLUMN is_closed INTEGER NOT NULL DEFAULT 0;");
    db.exec("ALTER TABLE folios ADD COLUMN closed_at TEXT DEFAULT '';");
  }

  // Ensure hotel_settings row 1 exists and has business_date
  if (!hasColumn(db, "hotel_settings", "google_spreadsheet_url")) {
    db.exec(
      "ALTER TABLE hotel_settings ADD COLUMN google_spreadsheet_url TEXT DEFAULT 'https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit';"
    );
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  const settings = db.prepare("SELECT id, business_date, google_spreadsheet_url FROM hotel_settings WHERE id = 1").get() as
    | { id: number; business_date?: string; google_spreadsheet_url?: string }
    | undefined;
  if (!settings) {
    db.prepare(
      `INSERT INTO hotel_settings (id, hotel_name, contact_phone, check_in_time, check_out_time, general_price, ovec_price, business_date, google_spreadsheet_url)
       VALUES (1, 'โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง', '074-613-001', '14:00', '12:00', 700, 600, ?, 'https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit')`
    ).run(todayIso);
  } else {
    if (!settings.business_date) {
      db.prepare("UPDATE hotel_settings SET business_date = ? WHERE id = 1").run(todayIso);
    }
    if (!settings.google_spreadsheet_url) {
      db.prepare("UPDATE hotel_settings SET google_spreadsheet_url = ? WHERE id = 1").run(
        "https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit"
      );
    }
  }

  // Ensure standard-double and standard-twin room types exist
  const doubleType = db.prepare("SELECT id FROM room_types WHERE slug = 'standard-double'").get();
  if (!doubleType) {
    db.prepare("UPDATE room_types SET name = 'Standard เตียงนอนคู่', slug = 'standard-double', base_price = 700, ovec_price = 600, accent_color = '#991B1B' WHERE id = 1").run();
    db.prepare("UPDATE room_types SET name = 'Standard เตียงนอนเดี่ยว', slug = 'standard-twin', base_price = 700, ovec_price = 600, accent_color = '#B91C1C' WHERE id = 2").run();
  }

  // Ensure maintenance & support users exist
  const maintUser = db.prepare("SELECT id FROM users WHERE username = 'technician'").get();
  if (!maintUser) {
    const hash = bcrypt.hashSync("123456", 10);
    db.prepare(
      `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
       VALUES ('technician', ?, '123456', 'นายสมพงษ์ ช่างซ่อมบำรุง', 'MAINTENANCE', 'ฝ่ายอาคารและซ่อมบำรุง', 'tech@noraville.ptc.ac.th', '074-613-006')`
    ).run(hash);
  }

  const supportUser = db.prepare("SELECT id FROM users WHERE username = 'support'").get();
  if (!supportUser) {
    const hash = bcrypt.hashSync("123456", 10);
    db.prepare(
      `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
       VALUES ('support', ?, '123456', 'นายศุภชัย ซัพพอร์ทระบบ', 'SUPPORT', 'ฝ่ายสนับสนุนระบบ', 'support@noraville.ptc.ac.th', '074-613-007')`
    ).run(hash);
  }

  const nightAuditUser = db.prepare("SELECT id FROM users WHERE username = 'nightaudit'").get();
  if (!nightAuditUser) {
    const hash = bcrypt.hashSync("123456", 10);
    db.prepare(
      `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
       VALUES ('nightaudit', ?, '123456', 'นายธีรพงษ์ พนักงานรอบกลางคืน', 'NIGHT_AUDIT', 'แผนกต้อนรับรอบกลางคืน', 'nightaudit@noraville.ptc.ac.th', '074-613-008')`
    ).run(hash);
  }

  const foManagerUser = db.prepare("SELECT id FROM users WHERE username = 'fomanager'").get();
  if (!foManagerUser) {
    const hash = bcrypt.hashSync("123456", 10);
    db.prepare(
      `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
       VALUES ('fomanager', ?, '123456', 'นางสาวปนัดดา ผู้จัดการงานส่วนหน้า', 'FRONT_OFFICE_MANAGER', 'แผนกต้อนรับส่วนหน้า', 'fom@noraville.ptc.ac.th', '074-613-009')`
    ).run(hash);
  }

  // Ensure all CHECKED_IN / CHECKED_OUT bookings have a Master Folio
  const bookingsNeedingFolio = db
    .prepare(
      `SELECT b.id, b.guest_name, r.room_number
       FROM bookings b
       LEFT JOIN rooms r ON b.room_id = r.id
       WHERE b.status IN ('CHECKED_IN', 'CHECKED_OUT')
         AND NOT EXISTS (SELECT 1 FROM folios f WHERE f.booking_id = b.id AND f.folio_label = 'Master')`
    )
    .all() as Array<{ id: number; guest_name: string; room_number: string | null }>;

  for (const bk of bookingsNeedingFolio) {
    ensureMasterFolioForBooking(db, bk.id, bk.guest_name, bk.room_number || "", 1);
  }

  // Ensure 2 meeting rooms on Floor 2 exist
  const mrCount = (db.prepare("SELECT COUNT(*) as c FROM meeting_rooms").get() as { c: number }).c;
  if (mrCount === 0) {
    const insMR = db.prepare(
      `INSERT INTO meeting_rooms (name, floor, capacity, half_day_price, full_day_price, equipment, status, notes)
       VALUES (?, 2, ?, ?, ?, ?, 'AVAILABLE', ?)`
    );
    insMR.run(
      "ห้องประชุมโนรา 1",
      40,
      1500,
      2500,
      "โปรเจคเตอร์, เครื่องเสียง, ไมโครโฟน 2 ตัว, Wi-Fi",
      "ชั้น 2 ฝั่งตะวันออก"
    );
    insMR.run(
      "ห้องประชุมโนรา 2",
      80,
      2500,
      4000,
      "จอ LED ขนาดใหญ่, เครื่องเสียงครบชุด, โพเดียม, Wi-Fi",
      "ชั้น 2 ห้องประชุมใหญ่"
    );
  }
}

function seedIfEmpty(db: DatabaseSync) {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as { cnt: number };
  if (row.cnt > 0) return;

  const defaultPassHash = bcrypt.hashSync("123456", 10);

  const insertUser = db.prepare(`
    INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
    VALUES (?, ?, '123456', ?, ?, ?, ?, ?)
  `);

  const users: Array<[string, string, string, string, string, string]> = [
    ["admin", "ผู้ดูแลระบบ โนราวิลล์", "ADMIN", "ศูนย์เทคโนโลยีสารสนเทศ", "admin@noraville.ptc.ac.th", "074-613-001"],
    ["support", "นายศุภชัย ซัพพอร์ทระบบ", "SUPPORT", "ฝ่ายสนับสนุนระบบ", "support@noraville.ptc.ac.th", "074-613-007"],
    ["manager", "อ.สมชาย ใจดี (ผู้จัดการ)", "MANAGER", "ฝ่ายบริหารโรงแรม", "manager@noraville.ptc.ac.th", "074-613-002"],
    ["frontdesk", "นางสาวสุนิสา รักบริการ", "RECEPTIONIST", "แผนกต้อนรับส่วนหน้า", "front@noraville.ptc.ac.th", "074-613-003"],
    ["housekeeping", "นางมาลี สะอาดเอี่ยม", "HOUSEKEEPING", "แผนกแม่บ้าน", "hk@noraville.ptc.ac.th", "074-613-004"],
    ["technician", "นายสมพงษ์ ช่างซ่อมบำรุง", "MAINTENANCE", "ฝ่ายอาคารและซ่อมบำรุง", "tech@noraville.ptc.ac.th", "074-613-006"],
    ["accounting", "นางสาวกัญญา การเงิน", "ACCOUNTING", "แผนกบัญชีและการเงิน", "acc@noraville.ptc.ac.th", "074-613-005"],
    ["advisor", "อ.วิภาดา แผนกการโรงแรม", "ADVISOR", "สาขาวิชาการโรงแรม", "advisor@ptc.ac.th", "081-990-1122"],
    ["trainee", "นศ.ธนากร ฝึกงาน ปวส.2", "TRAINEE", "นักศึกษาฝึกปฏิบัติการ", "trainee@ptc.ac.th", "089-445-6677"],
    ["guest", "คุณกิตติพงษ์ ท่องเที่ยว", "GUEST", "บุคคลทั่วไป", "kittipong@example.com", "086-778-9900"],
  ];

  for (const [username, fullName, role, dept, email, phone] of users) {
    insertUser.run(username, defaultPassHash, fullName, role, dept, email, phone);
  }

  db.prepare(
    `INSERT INTO hotel_settings (id, hotel_name, contact_phone, check_in_time, check_out_time, general_price, ovec_price)
     VALUES (1, 'โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง', '074-613-001', '14:00', '12:00', 700, 600)`
  ).run();

  const insertRoomType = db.prepare(`
    INSERT INTO room_types (name, slug, description, base_price, ovec_price, capacity, amenities_json, accent_color)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertRoomType.run(
    "Standard เตียงนอนคู่",
    "standard-double",
    "ห้องพักมาตรฐาน เตียงใหญ่ 1 เตียง (Double Bed) สะอาด กว้างขวาง พร้อมสิ่งอำนวยความสะดวกครบครัน",
    700,
    600,
    2,
    JSON.stringify(["เตียงใหญ่ (Double Bed)", "Wi-Fi ความเร็วสูง", "เครื่องปรับอากาศ", "ทีวีดิจิทัล", "เครื่องทำน้ำอุ่น"]),
    "#991B1B"
  );

  insertRoomType.run(
    "Standard เตียงนอนเดี่ยว",
    "standard-twin",
    "ห้องพักมาตรฐาน เตียงเดี่ยว 2 เตียง (Twin Beds) เหมาะสำหรับผู้เข้าพัก 2 ท่าน วิทยากร และคณะดูงาน",
    700,
    600,
    2,
    JSON.stringify(["เตียงเดี่ยว 2 เตียง", "Wi-Fi ความเร็วสูง", "เครื่องปรับอากาศ", "ทีวีดิจิทัล", "เครื่องทำน้ำอุ่น"]),
    "#B91C1C"
  );

  const insertRoom = db.prepare(`
    INSERT INTO rooms (room_number, floor, room_type_id, status, notes)
    VALUES (?, ?, ?, ?, ?)
  `);

  const rooms: Array<[string, number, number, string, string]> = [
    // ชั้น 3: 17 ห้อง (301-317)
    ["301", 3, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["302", 3, 1, "OC", "ห้องที่ลูกค้าเข้าพักแล้ว"],
    ["303", 3, 1, "VD", "ห้องว่างไม่พร้อมขาย รอทำความสะอาด"],
    ["304", 3, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["305", 3, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["306", 3, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["307", 3, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["308", 3, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["309", 3, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["310", 3, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["311", 3, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["312", 3, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["313", 3, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["314", 3, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["315", 3, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["316", 3, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["317", 3, 2, "VC", "ห้องว่างพร้อมขาย"],
    // ชั้น 4: 17 ห้อง (401-417)
    ["401", 4, 1, "OC", "ห้องที่ลูกค้าเข้าพักแล้ว"],
    ["402", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["403", 4, 1, "VC", "วิวสวนวิทยาลัย"],
    ["404", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["405", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["406", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["407", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["408", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["409", 4, 2, "VD", "ห้องว่างไม่พร้อมขาย รอทำความสะอาด"],
    ["410", 4, 2, "VC", "ใกล้ลิฟต์"],
    ["411", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["412", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["413", 4, 2, "OOO", "ห้องรอซ่อม (ระบบปรับอากาศ)"],
    ["414", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["415", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["416", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["417", 4, 2, "OOI", "ห้องพักครูเวร"],
  ];

  for (const r of rooms) {
    insertRoom.run(...r);
  }

  const today = new Date();
  const fmt = (offsetDays: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };

  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      booking_code, room_id, room_type_id, guest_user_id, guest_name, guest_phone, guest_email,
      customer_type, rate_per_night, check_in_date, check_out_date, num_guests, total_amount,
      status, payment_status, special_requests, created_by_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertBooking.run(
    "NV-2026-0001",
    2,
    1,
    9,
    "คุณกิตติพงษ์ ท่องเที่ยว",
    "0867789900",
    "kittipong@example.com",
    "GENERAL",
    700,
    fmt(-1),
    fmt(1),
    2,
    1400,
    "CHECKED_IN",
    "PAID",
    "ขอหมอนเพิ่ม 1 ใบ",
    3
  );

  insertBooking.run(
    "NV-2026-0002",
    18,
    1,
    null,
    "อ.ปิยะนุช วิชาการ (สอศ.)",
    "0812345678",
    "piyanuch@ovec.go.th",
    "OVEC_TEACHER",
    600,
    fmt(0),
    fmt(2),
    1,
    1200,
    "CHECKED_IN",
    "PAID",
    "ข้าราชการครูสังกัด สอศ.",
    3
  );

  insertBooking.run(
    "NV-2026-0003",
    null,
    2,
    null,
    "คณะกรรมการประเมินอาชีวศึกษา",
    "074611223",
    "vocational@moe.go.th",
    "OVEC_TEACHER",
    600,
    fmt(1),
    fmt(3),
    2,
    1200,
    "PENDING",
    "UNPAID",
    "จองแบบระบุประเภทห้อง รอจัดสรรหมายเลขห้อง",
    3
  );

  db.prepare(
    "INSERT INTO payments (booking_id, amount, method, reference_no, recorded_by_user_id) VALUES (?, ?, ?, ?, ?)"
  ).run(1, 1400, "QR_PROMPTPAY", "PP-99881122", 6);
  db.prepare(
    "INSERT INTO payments (booking_id, amount, method, reference_no, recorded_by_user_id) VALUES (?, ?, ?, ?, ?)"
  ).run(2, 1200, "TRANSFER", "KTB-44556677", 6);

  db.prepare(
    "INSERT INTO housekeeping_logs (room_id, assigned_to_user_id, priority, status, notes) VALUES (?, ?, ?, ?, ?)"
  ).run(3, 4, "URGENT", "PENDING", "เช็คเอาท์แล้ว รอทำความสะอาดเร่งด่วน");
  db.prepare(
    "INSERT INTO housekeeping_logs (room_id, assigned_to_user_id, priority, status, notes) VALUES (?, ?, ?, ?, ?)"
  ).run(26, 4, "NORMAL", "IN_PROGRESS", "กำลังทำความสะอาดห้องน้ำและเปลี่ยนผ้าปู");

  db.prepare(
    "INSERT INTO room_inspections (room_id, inspector_user_id, result, cleanliness_score, findings) VALUES (?, ?, ?, ?, ?)"
  ).run(1, 4, "PASSED", 5, "ความสะอาดเรียบร้อย อุปกรณ์ครบถ้วน พร้อมรับผู้เข้าพัก");

  db.prepare(
    "INSERT INTO maintenance_tasks (room_id, reported_by_user_id, assigned_to_user_id, title, description, urgency, status) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(30, 4, 5, "เครื่องปรับอากาศมีเสียงดัง", "แอร์ห้อง 413 มีเสียงดังผิดปกติและไม่เย็น", "URGENT", "IN_PROGRESS");

  db.prepare(
    "INSERT INTO trainee_logs (trainee_user_id, advisor_user_id, shift_date, department, task_summary, hours, status, advisor_comment) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).run(
    8,
    7,
    fmt(-1),
    "แผนกต้อนรับส่วนหน้า (Front Office)",
    "ฝึกปฏิบัติการต้อนรับผู้เข้าพักและดำเนินการ Check-in ห้อง 302",
    8,
    "APPROVED",
    "ปฏิบัติงานได้ดี มารยาทสุภาพเรียบร้อย"
  );

  addAuditLog(db, 1, "SYSTEM_INIT", "DATABASE", "เริ่มต้นฐานข้อมูลโรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง");
}
