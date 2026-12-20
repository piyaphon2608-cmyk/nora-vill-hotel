import { DatabaseSync } from "node:sqlite";
import { createClient, type Client, type InValue, type Transaction } from "@libsql/client/web";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { restoreFromGoogleSheets } from "./sheetsSync";

const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "noraville-data")
  : path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "noraville.db");

export interface DbStatement {
  get<T = Record<string, unknown>>(...params: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(...params: unknown[]): Promise<T[]>;
  run(...params: unknown[]): Promise<{ lastInsertRowid: number | bigint; changes: number | bigint }>;
}

export interface DbAdapter {
  prepare(sql: string): DbStatement;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbAdapter) => Promise<T>): Promise<T>;
}

function toLibsqlArgs(params: unknown[]): InValue[] {
  return params.map((p) => (p === undefined ? null : (p as InValue)));
}

function wrapLibsqlExecutor(executor: Client | Transaction, isRoot: Client): DbAdapter {
  const execSql = async (sql: string, params: unknown[]) => {
    try {
      return await executor.execute({ sql, args: toLibsqlArgs(params) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`[SQL: ${sql.replace(/\s+/g, " ").trim().slice(0, 80)}] ${msg}`);
    }
  };
  const adapter: DbAdapter = {
    prepare(sql: string): DbStatement {
      return {
        async get<T = Record<string, unknown>>(...params: unknown[]): Promise<T | undefined> {
          const res = await execSql(sql, params);
          return res.rows[0] ? ({ ...res.rows[0] } as unknown as T) : undefined;
        },
        async all<T = Record<string, unknown>>(...params: unknown[]): Promise<T[]> {
          const res = await execSql(sql, params);
          return res.rows.map((r) => ({ ...r } as unknown as T));
        },
        async run(...params: unknown[]) {
          const res = await execSql(sql, params);
          return {
            lastInsertRowid: res.lastInsertRowid ?? 0,
            changes: res.rowsAffected ?? 0,
          };
        },
      };
    },
    async exec(sql: string): Promise<void> {
      const statements = sql
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const stmt of statements) {
        await executor.execute(stmt);
      }
    },
    async transaction<T>(fn: (tx: DbAdapter) => Promise<T>): Promise<T> {
      if (executor !== isRoot) {
        return fn(adapter);
      }
      const tx = await isRoot.transaction("write");
      try {
        const res = await fn(wrapLibsqlExecutor(tx, isRoot));
        await tx.commit();
        return res;
      } catch (err) {
        await tx.rollback();
        throw err;
      }
    },
  };
  return adapter;
}

function wrapSqlite(db: DatabaseSync): DbAdapter {
  const adapter: DbAdapter = {
    prepare(sql: string): DbStatement {
      const stmt = db.prepare(sql);
      return {
        async get<T = Record<string, unknown>>(...params: unknown[]): Promise<T | undefined> {
          return stmt.get(...(params as never[])) as T | undefined;
        },
        async all<T = Record<string, unknown>>(...params: unknown[]): Promise<T[]> {
          return stmt.all(...(params as never[])) as T[];
        },
        async run(...params: unknown[]) {
          const res = stmt.run(...(params as never[]));
          return {
            lastInsertRowid: res.lastInsertRowid,
            changes: res.changes,
          };
        },
      };
    },
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },
    async transaction<T>(fn: (tx: DbAdapter) => Promise<T>): Promise<T> {
      db.exec("BEGIN");
      try {
        const res = await fn(adapter);
        db.exec("COMMIT");
        return res;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
  return adapter;
}

let dbAdapterPromise: Promise<DbAdapter> | null = null;
let lastSheetsRestoreMs = 0;
let lastLocalSyncMs = 0;
let restoreInFlight: Promise<boolean> | null = null;

export function markSheetsSynced() {
  lastSheetsRestoreMs = Date.now();
  lastLocalSyncMs = Date.now();
}

export async function getDb(): Promise<DbAdapter> {
  if (!dbAdapterPromise) {
    dbAdapterPromise = (async () => {
      let adapter: DbAdapter;
      const rawUrl = process.env.TURSO_DATABASE_URL || "";
      const tursoUrl = rawUrl.trim().replace(/^['"]|['"]$/g, "");
      const rawToken = process.env.TURSO_AUTH_TOKEN || "";
      const tursoToken = rawToken
        .trim()
        .replace(/^['"]|['"]$/g, "")
        .replace(/^Bearer\s+/i, "")
        .trim();
      const useTurso = Boolean(tursoUrl && tursoToken && tursoToken.startsWith("eyJ"));
      if (useTurso) {
        const client = createClient({
          url: tursoUrl,
          authToken: tursoToken,
        });
        adapter = wrapLibsqlExecutor(client, client);
      } else {
        if (!fs.existsSync(DATA_DIR)) {
          fs.mkdirSync(DATA_DIR, { recursive: true });
        }
        const sqlite = new DatabaseSync(DB_PATH);
        sqlite.exec("PRAGMA journal_mode = WAL;");
        sqlite.exec("PRAGMA foreign_keys = ON;");
        adapter = wrapSqlite(sqlite);
      }

      await initSchema(adapter);
      await seedIfEmpty(adapter);
      await migrateExistingDb(adapter);
      if (!useTurso) {
        await restoreFromGoogleSheets(adapter);
        lastSheetsRestoreMs = Date.now();
      }
      return adapter;
    })().catch((err) => {
      dbAdapterPromise = null;
      throw err;
    });
  }
  const adapter = await dbAdapterPromise;
  const hasTurso = Boolean(
    process.env.TURSO_DATABASE_URL?.trim() &&
      process.env.TURSO_AUTH_TOKEN?.trim().replace(/^['"]|['"]$/g, "").startsWith("eyJ")
  );
  if (
    process.env.VERCEL &&
    !hasTurso &&
    Date.now() - lastLocalSyncMs > 5000 &&
    Date.now() - lastSheetsRestoreMs > 1500
  ) {
    if (!restoreInFlight) {
      restoreInFlight = restoreFromGoogleSheets(adapter).finally(() => {
        lastSheetsRestoreMs = Date.now();
        restoreInFlight = null;
      });
    }
    await restoreInFlight;
  }
  return adapter;
}

export async function addAuditLog(
  db: DbAdapter,
  userId: number | null,
  action: string,
  target: string,
  details: string
) {
  try {
    await db
      .prepare("INSERT INTO audit_logs (user_id, action, target, details) VALUES (?, ?, ?, ?)")
      .run(userId, action, target, details);
  } catch {
    // Non-fatal
  }
}

export async function getNextFolioNumber(db: DbAdapter): Promise<string> {
  const row = (await db.prepare("SELECT COUNT(*) as cnt FROM folios").get()) as { cnt: number };
  return `#${String((row?.cnt || 0) + 1).padStart(7, "0")}`;
}

export async function ensureMasterFolioForBooking(
  db: DbAdapter,
  bookingId: number,
  guestName: string,
  roomNumber: string,
  userId: number | null
): Promise<number> {
  const existing = (await db
    .prepare("SELECT id FROM folios WHERE booking_id = ? AND folio_label = 'Master'")
    .get(bookingId)) as { id: number } | undefined;
  if (existing) return existing.id;

  const folioNo = await getNextFolioNumber(db);
  const res = await db
    .prepare(
      `INSERT INTO folios (folio_number, folio_category, folio_label, booking_id, account_name, room_number, created_by_user_id)
       VALUES (?, 'GUEST', 'Master', ?, ?, ?, ?)`
    )
    .run(folioNo, bookingId, guestName, roomNumber, userId);
  return Number(res.lastInsertRowid);
}

async function hasColumn(db: DbAdapter, table: string, col: string): Promise<boolean> {
  const cols = (await db.prepare(`PRAGMA table_info(${table})`).all()) as Array<{ name: string }>;
  return cols.some((c) => c.name === col);
}

async function initSchema(db: DbAdapter) {
  const schemaSql = `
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
  `;
  const statements = schemaSql
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const stmt of statements) {
    await db.prepare(stmt).run();
  }
}

async function migrateExistingDb(db: DbAdapter) {
  if (!(await hasColumn(db, "users", "password_plain"))) {
    await db.exec("ALTER TABLE users ADD COLUMN password_plain TEXT DEFAULT '';");
    await db.exec("UPDATE users SET password_plain = '123456' WHERE password_plain = '' OR password_plain IS NULL;");
  }
  if (!(await hasColumn(db, "room_types", "ovec_price"))) {
    await db.exec("ALTER TABLE room_types ADD COLUMN ovec_price REAL NOT NULL DEFAULT 600;");
  }
  if (!(await hasColumn(db, "bookings", "room_type_id"))) {
    await db.exec("ALTER TABLE bookings ADD COLUMN room_type_id INTEGER;");
  }
  if (!(await hasColumn(db, "bookings", "customer_type"))) {
    await db.exec("ALTER TABLE bookings ADD COLUMN customer_type TEXT NOT NULL DEFAULT 'GENERAL';");
  }
  if (!(await hasColumn(db, "bookings", "rate_per_night"))) {
    await db.exec("ALTER TABLE bookings ADD COLUMN rate_per_night REAL NOT NULL DEFAULT 700;");
  }
  if (!(await hasColumn(db, "housekeeping_logs", "priority"))) {
    await db.exec("ALTER TABLE housekeeping_logs ADD COLUMN priority TEXT NOT NULL DEFAULT 'NORMAL';");
  }
  if (!(await hasColumn(db, "hotel_settings", "business_date"))) {
    await db.exec("ALTER TABLE hotel_settings ADD COLUMN business_date TEXT DEFAULT '';");
  }
  if (!(await hasColumn(db, "folio_transactions", "approval_status"))) {
    await db.exec("ALTER TABLE folio_transactions ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'APPROVED';");
    await db.exec("ALTER TABLE folio_transactions ADD COLUMN approved_by_user_id INTEGER;");
    await db.exec("ALTER TABLE folio_transactions ADD COLUMN approved_by_name TEXT DEFAULT '';");
  }
  if (!(await hasColumn(db, "bookings", "deposit_amount"))) {
    await db.exec("ALTER TABLE bookings ADD COLUMN deposit_code TEXT DEFAULT '';");
    await db.exec("ALTER TABLE bookings ADD COLUMN deposit_amount REAL NOT NULL DEFAULT 0;");
    await db.exec("ALTER TABLE bookings ADD COLUMN deposit_method TEXT DEFAULT '';");
    await db.exec("ALTER TABLE bookings ADD COLUMN deposit_date TEXT DEFAULT '';");
    await db.exec("ALTER TABLE bookings ADD COLUMN deposit_time TEXT DEFAULT '';");
    await db.exec("ALTER TABLE bookings ADD COLUMN deposit_remark TEXT DEFAULT '';");
  }
  if (!(await hasColumn(db, "meeting_bookings", "deposit_amount"))) {
    await db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_code TEXT DEFAULT '';");
    await db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_amount REAL NOT NULL DEFAULT 0;");
    await db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_method TEXT DEFAULT '';");
    await db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_date TEXT DEFAULT '';");
    await db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_time TEXT DEFAULT '';");
    await db.exec("ALTER TABLE meeting_bookings ADD COLUMN deposit_remark TEXT DEFAULT '';");
  }
  if (!(await hasColumn(db, "bookings", "company"))) {
    await db.exec("ALTER TABLE bookings ADD COLUMN company TEXT DEFAULT '';");
    await db.exec("ALTER TABLE bookings ADD COLUMN guest_names_json TEXT DEFAULT '[]';");
    await db.exec("ALTER TABLE bookings ADD COLUMN guest_dob TEXT DEFAULT '';");
    await db.exec("ALTER TABLE bookings ADD COLUMN guest_address TEXT DEFAULT '';");
    await db.exec("ALTER TABLE bookings ADD COLUMN guest_id_card TEXT DEFAULT '';");
    await db.exec("ALTER TABLE bookings ADD COLUMN checkin_note TEXT DEFAULT '';");
  }
  if (!(await hasColumn(db, "meeting_bookings", "company"))) {
    await db.exec("ALTER TABLE meeting_bookings ADD COLUMN company TEXT DEFAULT '';");
  }
  if (!(await hasColumn(db, "folios", "is_closed"))) {
    await db.exec("ALTER TABLE folios ADD COLUMN is_closed INTEGER NOT NULL DEFAULT 0;");
    await db.exec("ALTER TABLE folios ADD COLUMN closed_at TEXT DEFAULT '';");
  }

  // Ensure hotel_settings row 1 exists and has business_date
  if (!(await hasColumn(db, "hotel_settings", "google_spreadsheet_url"))) {
    await db.exec(
      "ALTER TABLE hotel_settings ADD COLUMN google_spreadsheet_url TEXT DEFAULT 'https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit';"
    );
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultWebhookUrl =
    "https://script.google.com/macros/s/AKfycbwpI8BpTJT0rRauaB_2yXb1eQSzp18Try13vptgIzO3KtlW__SpWmcpV-5oj9ZlCvLD/exec";
  const settings = (await db.prepare("SELECT id, business_date, google_spreadsheet_url, google_sheets_url FROM hotel_settings WHERE id = 1").get()) as
    | { id: number; business_date?: string; google_spreadsheet_url?: string; google_sheets_url?: string }
    | undefined;
  if (!settings) {
    await db.prepare(
      `INSERT INTO hotel_settings (id, hotel_name, contact_phone, check_in_time, check_out_time, general_price, ovec_price, business_date, google_spreadsheet_url, google_sheets_url)
       VALUES (1, 'โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง', '074-613-001', '14:00', '12:00', 700, 600, ?, 'https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit', ?)`
    ).run(todayIso, defaultWebhookUrl);
  } else {
    if (!settings.business_date) {
      await db.prepare("UPDATE hotel_settings SET business_date = ? WHERE id = 1").run(todayIso);
    }
    if (!settings.google_spreadsheet_url) {
      await db.prepare("UPDATE hotel_settings SET google_spreadsheet_url = ? WHERE id = 1").run(
        "https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit"
      );
    }
    if (!settings.google_sheets_url) {
      await db.prepare("UPDATE hotel_settings SET google_sheets_url = ? WHERE id = 1").run(
        defaultWebhookUrl
      );
    }
  }

  // Ensure standard-double and standard-twin room types exist
  const doubleType = await db.prepare("SELECT id FROM room_types WHERE slug = 'standard-double'").get();
  if (!doubleType) {
    await db.prepare("UPDATE room_types SET name = 'Standard เตียงนอนคู่', slug = 'standard-double', base_price = 700, ovec_price = 600, accent_color = '#991B1B' WHERE id = 1").run();
    await db.prepare("UPDATE room_types SET name = 'Standard เตียงนอนเดี่ยว', slug = 'standard-twin', base_price = 700, ovec_price = 600, accent_color = '#B91C1C' WHERE id = 2").run();
  }

  // Ensure maintenance & support users exist
  const maintUser = await db.prepare("SELECT id FROM users WHERE username = 'technician'").get();
  if (!maintUser) {
    const hash = bcrypt.hashSync("123456", 10);
    await db.prepare(
      `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
       VALUES ('technician', ?, '123456', 'นายสมพงษ์ ช่างซ่อมบำรุง', 'MAINTENANCE', 'ฝ่ายอาคารและซ่อมบำรุง', 'tech@noraville.ptc.ac.th', '074-613-006')`
    ).run(hash);
  }

  const supportUser = await db.prepare("SELECT id FROM users WHERE username = 'support'").get();
  if (!supportUser) {
    const hash = bcrypt.hashSync("123456", 10);
    await db.prepare(
      `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
       VALUES ('support', ?, '123456', 'นายศุภชัย ซัพพอร์ทระบบ', 'SUPPORT', 'ฝ่ายสนับสนุนระบบ', 'support@noraville.ptc.ac.th', '074-613-007')`
    ).run(hash);
  }

  const nightAuditUser = await db.prepare("SELECT id FROM users WHERE username = 'nightaudit'").get();
  if (!nightAuditUser) {
    const hash = bcrypt.hashSync("123456", 10);
    await db.prepare(
      `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
       VALUES ('nightaudit', ?, '123456', 'นายธีรพงษ์ พนักงานรอบกลางคืน', 'NIGHT_AUDIT', 'แผนกต้อนรับรอบกลางคืน', 'nightaudit@noraville.ptc.ac.th', '074-613-008')`
    ).run(hash);
  }

  const foManagerUser = await db.prepare("SELECT id FROM users WHERE username = 'fomanager'").get();
  if (!foManagerUser) {
    const hash = bcrypt.hashSync("123456", 10);
    await db.prepare(
      `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
       VALUES ('fomanager', ?, '123456', 'นางสาวปนัดดา ผู้จัดการงานส่วนหน้า', 'FRONT_OFFICE_MANAGER', 'แผนกต้อนรับส่วนหน้า', 'fom@noraville.ptc.ac.th', '074-613-009')`
    ).run(hash);
  }

  // Ensure all CHECKED_IN / CHECKED_OUT bookings have a Master Folio
  const bookingsNeedingFolio = (await db
    .prepare(
      `SELECT b.id, b.guest_name, r.room_number
       FROM bookings b
       LEFT JOIN rooms r ON b.room_id = r.id
       WHERE b.status IN ('CHECKED_IN', 'CHECKED_OUT')
         AND NOT EXISTS (SELECT 1 FROM folios f WHERE f.booking_id = b.id AND f.folio_label = 'Master')`
    )
    .all()) as Array<{ id: number; guest_name: string; room_number: string | null }>;

  for (const bk of bookingsNeedingFolio) {
    await ensureMasterFolioForBooking(db, bk.id, bk.guest_name, bk.room_number || "", 1);
  }

  // Ensure 2 meeting rooms on Floor 2 exist
  const mrCount = ((await db.prepare("SELECT COUNT(*) as c FROM meeting_rooms").get()) as { c: number }).c;
  if (mrCount === 0) {
    const insMR = db.prepare(
      `INSERT INTO meeting_rooms (name, floor, capacity, half_day_price, full_day_price, equipment, status, notes)
       VALUES (?, 2, ?, ?, ?, ?, 'AVAILABLE', ?)`
    );
    await insMR.run(
      "ห้องประชุมโนรา 1",
      40,
      1500,
      2500,
      "โปรเจคเตอร์, เครื่องเสียง, ไมโครโฟน 2 ตัว, Wi-Fi",
      "ชั้น 2 ฝั่งตะวันออก"
    );
    await insMR.run(
      "ห้องประชุมโนรา 2",
      80,
      2500,
      4000,
      "จอ LED ขนาดใหญ่, เครื่องเสียงครบชุด, โพเดียม, Wi-Fi",
      "ชั้น 2 ห้องประชุมใหญ่"
    );
  }
}

async function seedIfEmpty(db: DbAdapter) {
  const row = (await db.prepare("SELECT COUNT(*) as cnt FROM users").get()) as { cnt: number };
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
    await insertUser.run(username, defaultPassHash, fullName, role, dept, email, phone);
  }

  await db.prepare(
    `INSERT INTO hotel_settings (id, hotel_name, contact_phone, check_in_time, check_out_time, general_price, ovec_price)
     VALUES (1, 'โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง', '074-613-001', '14:00', '12:00', 700, 600)`
  ).run();

  const insertRoomType = db.prepare(`
    INSERT INTO room_types (name, slug, description, base_price, ovec_price, capacity, amenities_json, accent_color)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  await insertRoomType.run(
    "Standard เตียงนอนคู่",
    "standard-double",
    "ห้องพักมาตรฐาน เตียงใหญ่ 1 เตียง (Double Bed) สะอาด กว้างขวาง พร้อมสิ่งอำนวยความสะดวกครบครัน",
    700,
    600,
    2,
    JSON.stringify(["เตียงใหญ่ (Double Bed)", "Wi-Fi ความเร็วสูง", "เครื่องปรับอากาศ", "ทีวีดิจิทัล", "เครื่องทำน้ำอุ่น"]),
    "#991B1B"
  );

  await insertRoomType.run(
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
    ["302", 3, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["303", 3, 1, "VC", "ห้องว่างพร้อมขาย"],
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
    ["401", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["402", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["403", 4, 1, "VC", "วิวสวนวิทยาลัย"],
    ["404", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["405", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["406", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["407", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["408", 4, 1, "VC", "ห้องว่างพร้อมขาย"],
    ["409", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["410", 4, 2, "VC", "ใกล้ลิฟต์"],
    ["411", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["412", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["413", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["414", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["415", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["416", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
    ["417", 4, 2, "VC", "ห้องว่างพร้อมขาย"],
  ];

  for (const r of rooms) {
    await insertRoom.run(...r);
  }

  await addAuditLog(db, 1, "SYSTEM_INIT", "DATABASE", "เริ่มต้นฐานข้อมูลโรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง");
}
