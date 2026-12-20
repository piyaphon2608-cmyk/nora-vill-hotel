import { getDb, addAuditLog, markSheetsSynced, type DbAdapter } from "./db";

export interface SheetsSyncPayload {
  syncedAt: string;
  hotelName: string;
  sheets: {
    Users: Record<string, unknown>[];
    Settings: Record<string, unknown>[];
    Rooms: Record<string, unknown>[];
    Bookings: Record<string, unknown>[];
    Folios: Record<string, unknown>[];
    FolioTransactions: Record<string, unknown>[];
    Meetings: Record<string, unknown>[];
    DailyReports: Record<string, unknown>[];
    Housekeeping: Record<string, unknown>[];
    Inspections: Record<string, unknown>[];
    Maintenance: Record<string, unknown>[];
    TraineeLogs: Record<string, unknown>[];
  };
}

export async function buildSheetsPayload(existingDb?: DbAdapter): Promise<{
  payload: SheetsSyncPayload;
  webhookUrl: string;
  spreadsheetUrl: string;
  lastSyncedAt: string | null;
}> {
  const db = existingDb || (await getDb());

  const settings = (await db
    .prepare(
      "SELECT * FROM hotel_settings WHERE id = 1"
    )
    .get()) as
    | (Record<string, unknown> & {
        hotel_name?: string;
        google_sheets_url?: string;
        google_spreadsheet_url?: string;
        last_synced_at?: string;
      })
    | undefined;

  const webhookUrl = (
    process.env.GOOGLE_SHEETS_WEBHOOK_URL ||
    settings?.google_sheets_url ||
    "https://script.google.com/macros/s/AKfycbwpI8BpTJT0rRauaB_2yXb1eQSzp18Try13vptgIzO3KtlW__SpWmcpV-5oj9ZlCvLD/exec"
  ).trim();

  const spreadsheetUrl = (
    settings?.google_spreadsheet_url ||
    "https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit"
  ).trim();

  const users = (await db
    .prepare(
      `SELECT id, username, password_hash, password_plain, full_name, role,
              department, email, phone, is_active, created_at
       FROM users ORDER BY id ASC`
    )
    .all()) as Record<string, unknown>[];

  const rooms = (await db
    .prepare(
      `SELECT r.id, r.room_number, r.floor, r.room_type_id, r.status, r.notes,
              rt.name AS room_type, rt.base_price, rt.ovec_price
       FROM rooms r
       LEFT JOIN room_types rt ON r.room_type_id = rt.id
       ORDER BY r.room_number ASC`
    )
    .all()) as Record<string, unknown>[];

  const bookings = (await db
    .prepare(
      `SELECT b.id, b.booking_code, b.room_id, b.room_type_id, b.guest_user_id,
              b.guest_name, b.guest_phone, b.guest_email, b.company,
              b.customer_type, b.num_guests, r.room_number, rt.name AS room_type,
              b.check_in_date, b.check_out_date, b.rate_per_night,
              b.total_amount, b.deposit_code, b.deposit_amount, b.deposit_method,
              b.deposit_date, b.deposit_time, b.deposit_remark,
              b.payment_status, b.status, b.special_requests,
              b.guest_names_json, b.guest_dob, b.guest_address, b.guest_id_card, b.checkin_note,
              b.created_by_user_id, b.created_at
       FROM bookings b
       LEFT JOIN rooms r ON b.room_id = r.id
       LEFT JOIN room_types rt ON b.room_type_id = rt.id
       ORDER BY b.id DESC`
    )
    .all()) as Record<string, unknown>[];

  const folios = (await db
    .prepare(
      `SELECT f.id, f.folio_number, f.folio_category, f.folio_label, f.booking_id,
              f.account_name, f.room_number, f.remark, f.is_closed,
              COALESCE((SELECT SUM(ft.amount) FROM folio_transactions ft WHERE ft.folio_id = f.id AND COALESCE(ft.approval_status, 'APPROVED') = 'APPROVED'), 0) AS balance,
              f.created_by_user_id, f.created_at, f.closed_at
       FROM folios f
       ORDER BY f.id DESC`
    )
    .all()) as Record<string, unknown>[];

  const folioTransactions = (await db
    .prepare(
      `SELECT ft.id, ft.folio_id, f.folio_number, ft.tx_date, ft.tx_time, ft.code,
              ft.description, ft.amount, ft.remark, ft.approval_status,
              ft.posted_by_user_id, ft.posted_by_name, ft.approved_by_user_id, ft.approved_by_name,
              ft.created_at
       FROM folio_transactions ft
       LEFT JOIN folios f ON ft.folio_id = f.id
       ORDER BY ft.id DESC`
    )
    .all()) as Record<string, unknown>[];

  const meetings = (await db
    .prepare(
      `SELECT mb.id, mb.booking_code, mb.meeting_room_id, mr.name AS meeting_room_name,
              mb.organizer_name, mb.organizer_phone, mb.company, mb.organization,
              mb.event_title, mb.event_date, mb.time_slot,
              mb.attendees, mb.total_amount, mb.deposit_code, mb.deposit_amount,
              mb.deposit_method, mb.deposit_date, mb.deposit_time, mb.deposit_remark,
              mb.status, mb.notes, mb.created_by_user_id, mb.created_at
       FROM meeting_bookings mb
       LEFT JOIN meeting_rooms mr ON mb.meeting_room_id = mr.id
       ORDER BY mb.id DESC`
    )
    .all()) as Record<string, unknown>[];

  const dailyReports = (await db
    .prepare(
      `SELECT id, report_type, report_title, report_date, record_count,
              total_amount, summary_json, submitted_by_user_id, submitted_by_name, notes, submitted_at
       FROM submitted_daily_reports
       ORDER BY id DESC`
    )
    .all()) as Record<string, unknown>[];

  const housekeeping = (await db
    .prepare("SELECT * FROM housekeeping_logs ORDER BY id DESC")
    .all()) as Record<string, unknown>[];

  const inspections = (await db
    .prepare("SELECT * FROM room_inspections ORDER BY id DESC")
    .all()) as Record<string, unknown>[];

  const maintenance = (await db
    .prepare("SELECT * FROM maintenance_tasks ORDER BY id DESC")
    .all()) as Record<string, unknown>[];

  const traineeLogs = (await db
    .prepare("SELECT * FROM trainee_logs ORDER BY id DESC")
    .all()) as Record<string, unknown>[];

  return {
    payload: {
      syncedAt: new Date().toISOString(),
      hotelName: settings?.hotel_name || "โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง",
      sheets: {
        Users: users,
        Settings: settings ? [settings] : [],
        Rooms: rooms,
        Bookings: bookings,
        Folios: folios,
        FolioTransactions: folioTransactions,
        Meetings: meetings,
        DailyReports: dailyReports,
        Housekeeping: housekeeping,
        Inspections: inspections,
        Maintenance: maintenance,
        TraineeLogs: traineeLogs,
      },
    },
    webhookUrl,
    spreadsheetUrl,
    lastSyncedAt: settings?.last_synced_at || null,
  };
}

export async function syncToGoogleSheets(
  userId?: number,
  existingDb?: DbAdapter
): Promise<{
  ok: boolean;
  message: string;
  counts: Record<string, number>;
  syncedAt: string;
  remoteResult?: unknown;
}> {
  const db = existingDb || (await getDb());
  const { payload, webhookUrl } = await buildSheetsPayload(db);

  if (!webhookUrl) {
    throw new Error(
      "ยังไม่ได้ระบุ Google Apps Script Web App URL ในหน้าตั้งค่าระบบ"
    );
  }

  if (
    webhookUrl.includes("docs.google.com/spreadsheets") &&
    !webhookUrl.includes("script.google.com")
  ) {
    throw new Error(
      "URL ที่กรอกเป็นลิงก์ไฟล์ Google Sheets ไม่ใช่ลิงก์ Google Apps Script Web App (ต้องขึ้นต้นด้วย https://script.google.com/macros/s/...)"
    );
  }

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    redirect: "follow",
  });

  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Keep text response
  }

  if (!res.ok) {
    throw new Error(`Google Apps Script ตอบกลับสถานะ ${res.status}: ${text.slice(0, 200)}`);
  }

  if (
    parsed &&
    typeof parsed === "object" &&
    "ok" in parsed &&
    (parsed as { ok?: boolean }).ok === false
  ) {
    const errMsg = (parsed as { error?: string }).error || "เกิดข้อผิดพลาดจาก Google Apps Script";
    throw new Error(errMsg);
  }

  await db.prepare(
    "UPDATE hotel_settings SET last_synced_at = datetime('now', 'localtime') WHERE id = 1"
  ).run();

  if (userId) {
    await addAuditLog(
      db,
      userId,
      "SYNC_GOOGLE_SHEETS",
      "SYSTEM",
      "ซิงค์ข้อมูลโรงแรมไปยัง Google Spreadsheets สำเร็จ"
    );
  }

  const counts = {
    Rooms: payload.sheets.Rooms.length,
    Bookings: payload.sheets.Bookings.length,
    Folios: payload.sheets.Folios.length,
    FolioTransactions: payload.sheets.FolioTransactions.length,
    Meetings: payload.sheets.Meetings.length,
    DailyReports: payload.sheets.DailyReports.length,
  };

  return {
    ok: true,
    message: "ซิงค์ข้อมูลไปยัง Google Spreadsheets เรียบร้อยแล้ว",
    counts,
    syncedAt: new Date().toISOString(),
    remoteResult: parsed,
  };
}

/**
 * กู้คืนข้อมูลจาก Google Spreadsheets เข้า SQLite เมื่อ Server เริ่มทำงานใหม่ (เช่น บน Vercel)
 */
export async function restoreFromGoogleSheets(db: DbAdapter): Promise<boolean> {
  try {
    const settings = (await db
      .prepare("SELECT google_sheets_url FROM hotel_settings WHERE id = 1")
      .get()) as { google_sheets_url?: string } | undefined;

    const webhookUrl = (
      process.env.GOOGLE_SHEETS_WEBHOOK_URL ||
      settings?.google_sheets_url ||
      "https://script.google.com/macros/s/AKfycbwpI8BpTJT0rRauaB_2yXb1eQSzp18Try13vptgIzO3KtlW__SpWmcpV-5oj9ZlCvLD/exec"
    ).trim();

    if (
      !webhookUrl ||
      !webhookUrl.includes("script.google.com")
    ) {
      return false;
    }

    const sep = webhookUrl.includes("?") ? "&" : "?";
    const res = await fetch(`${webhookUrl}${sep}action=export`, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(4500),
    });

    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; sheets?: Record<string, Record<string, unknown>[]> }
      | null;

    if (!data?.ok || !data.sheets) return false;
    const s = data.sheets;

    await db.exec("PRAGMA foreign_keys = OFF;");
    try {
      // 1. Restore Users (overwrite/insert from Google Sheets so added/edited/deleted staff persist)
    if (Array.isArray(s.Users) && s.Users.length > 0) {
      await db.prepare("DELETE FROM users").run();
      for (const u of s.Users) {
        if (!u.username) continue;
        await db
          .prepare(
            `INSERT OR REPLACE INTO users (
              id, username, password_hash, password_plain, full_name, role,
              department, email, phone, is_active, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(NULLIF(?, ''), datetime('now', 'localtime')))`
          )
          .run(
            Number(u.id),
            String(u.username),
            String(u.password_hash || ""),
            String(u.password_plain || "123456"),
            String(u.full_name || u.username),
            String(u.role || "GUEST"),
            String(u.department || ""),
            String(u.email || ""),
            String(u.phone || ""),
            u.is_active !== undefined && u.is_active !== "" ? Number(u.is_active) : 1,
            String(u.created_at || "")
          );
      }
    }

    // 2. Restore Settings
    if (Array.isArray(s.Settings) && s.Settings.length > 0) {
      const st = s.Settings[0];
      await db
        .prepare(
          `UPDATE hotel_settings SET
             hotel_name = COALESCE(NULLIF(?, ''), hotel_name),
             contact_phone = COALESCE(NULLIF(?, ''), contact_phone),
             contact_email = COALESCE(?, contact_email),
             address = COALESCE(?, address),
             check_in_time = COALESCE(NULLIF(?, ''), check_in_time),
             check_out_time = COALESCE(NULLIF(?, ''), check_out_time),
             general_price = COALESCE(NULLIF(?, 0), general_price),
             ovec_price = COALESCE(NULLIF(?, 0), ovec_price),
             google_sheets_url = COALESCE(NULLIF(?, ''), google_sheets_url),
             google_spreadsheet_url = COALESCE(NULLIF(?, ''), google_spreadsheet_url),
             business_date = COALESCE(NULLIF(?, ''), business_date)
           WHERE id = 1`
        )
        .run(
          String(st.hotel_name || ""),
          String(st.contact_phone || ""),
          String(st.contact_email || ""),
          String(st.address || ""),
          String(st.check_in_time || ""),
          String(st.check_out_time || ""),
          Number(st.general_price || 0),
          Number(st.ovec_price || 0),
          String(st.google_sheets_url || ""),
          String(st.google_spreadsheet_url || ""),
          String(st.business_date || "")
        );
    }

    // 3. Restore Rooms
    if (Array.isArray(s.Rooms) && s.Rooms.length > 0) {
      for (const r of s.Rooms) {
        if (!r.room_number) continue;
        await db
          .prepare(
            `INSERT OR REPLACE INTO rooms (id, room_number, floor, room_type_id, status, notes)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(
            Number(r.id),
            String(r.room_number),
            Number(r.floor || 3),
            Number(r.room_type_id || 1),
            String(r.status || "VC"),
            String(r.notes || "")
          );
      }
    }

    // 4. Restore Bookings
    if (Array.isArray(s.Bookings)) {
      await db.prepare("DELETE FROM bookings").run();
      for (const b of s.Bookings) {
        if (!b.booking_code) continue;
        await db
          .prepare(
            `INSERT OR REPLACE INTO bookings (
              id, booking_code, room_id, room_type_id, guest_user_id,
              guest_name, guest_phone, guest_email, company, customer_type,
              rate_per_night, check_in_date, check_out_date, num_guests,
              total_amount, status, payment_status, special_requests,
              deposit_code, deposit_amount, deposit_method, deposit_date, deposit_time, deposit_remark,
              guest_names_json, guest_dob, guest_address, guest_id_card, checkin_note,
              created_by_user_id, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(NULLIF(?, ''), datetime('now', 'localtime')))`
          )
          .run(
            Number(b.id),
            String(b.booking_code),
            b.room_id ? Number(b.room_id) : null,
            b.room_type_id ? Number(b.room_type_id) : null,
            b.guest_user_id ? Number(b.guest_user_id) : null,
            String(b.guest_name || ""),
            String(b.guest_phone || ""),
            String(b.guest_email || ""),
            String(b.company || ""),
            String(b.customer_type || "GENERAL"),
            Number(b.rate_per_night || 700),
            String(b.check_in_date || ""),
            String(b.check_out_date || ""),
            Number(b.num_guests || 1),
            Number(b.total_amount || 0),
            String(b.status || "PENDING"),
            String(b.payment_status || "UNPAID"),
            String(b.special_requests || ""),
            String(b.deposit_code || ""),
            Number(b.deposit_amount || 0),
            String(b.deposit_method || ""),
            String(b.deposit_date || ""),
            String(b.deposit_time || ""),
            String(b.deposit_remark || ""),
            String(b.guest_names_json || "[]"),
            String(b.guest_dob || ""),
            String(b.guest_address || ""),
            String(b.guest_id_card || ""),
            String(b.checkin_note || ""),
            b.created_by_user_id ? Number(b.created_by_user_id) : null,
            String(b.created_at || "")
          );
      }
    }

    // 5. Restore Folios & FolioTransactions
    if (Array.isArray(s.Folios)) {
      await db.prepare("DELETE FROM folio_transactions").run();
      await db.prepare("DELETE FROM folios").run();
      for (const f of s.Folios) {
        if (!f.folio_number) continue;
        await db
          .prepare(
            `INSERT OR REPLACE INTO folios (
              id, folio_number, folio_category, folio_label, booking_id,
              account_name, room_number, remark, is_closed, closed_at,
              created_by_user_id, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(NULLIF(?, ''), datetime('now', 'localtime')))`
          )
          .run(
            Number(f.id),
            String(f.folio_number),
            String(f.folio_category || "GUEST"),
            String(f.folio_label || "Master"),
            f.booking_id ? Number(f.booking_id) : null,
            String(f.account_name || ""),
            String(f.room_number || ""),
            String(f.remark || ""),
            Number(f.is_closed || 0),
            String(f.closed_at || ""),
            f.created_by_user_id ? Number(f.created_by_user_id) : null,
            String(f.created_at || "")
          );
      }
    }

    if (Array.isArray(s.FolioTransactions)) {
      for (const ft of s.FolioTransactions) {
        if (!ft.folio_id) continue;
        await db
          .prepare(
            `INSERT OR REPLACE INTO folio_transactions (
              id, folio_id, tx_date, tx_time, code, description, remark, amount,
              approval_status, posted_by_user_id, posted_by_name,
              approved_by_user_id, approved_by_name, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(NULLIF(?, ''), datetime('now', 'localtime')))`
          )
          .run(
            Number(ft.id),
            Number(ft.folio_id),
            String(ft.tx_date || ""),
            String(ft.tx_time || ""),
            String(ft.code || ""),
            String(ft.description || ""),
            String(ft.remark || ""),
            Number(ft.amount || 0),
            String(ft.approval_status || "APPROVED"),
            ft.posted_by_user_id ? Number(ft.posted_by_user_id) : null,
            String(ft.posted_by_name || ""),
            ft.approved_by_user_id ? Number(ft.approved_by_user_id) : null,
            String(ft.approved_by_name || ""),
            String(ft.created_at || "")
          );
      }
    }

    // 6. Restore Meetings
    if (Array.isArray(s.Meetings)) {
      await db.prepare("DELETE FROM meeting_bookings").run();
      for (const m of s.Meetings) {
        if (!m.booking_code) continue;
        await db
          .prepare(
            `INSERT OR REPLACE INTO meeting_bookings (
              id, booking_code, meeting_room_id, organizer_name, organizer_phone,
              organization, company, event_title, event_date, time_slot,
              attendees, total_amount, status, notes,
              deposit_code, deposit_amount, deposit_method, deposit_date, deposit_time, deposit_remark,
              created_by_user_id, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(NULLIF(?, ''), datetime('now', 'localtime')))`
          )
          .run(
            Number(m.id),
            String(m.booking_code),
            Number(m.meeting_room_id || 1),
            String(m.organizer_name || ""),
            String(m.organizer_phone || ""),
            String(m.organization || ""),
            String(m.company || ""),
            String(m.event_title || ""),
            String(m.event_date || ""),
            String(m.time_slot || "FULL_DAY"),
            Number(m.attendees || 20),
            Number(m.total_amount || 0),
            String(m.status || "PENDING"),
            String(m.notes || ""),
            String(m.deposit_code || ""),
            Number(m.deposit_amount || 0),
            String(m.deposit_method || ""),
            String(m.deposit_date || ""),
            String(m.deposit_time || ""),
            String(m.deposit_remark || ""),
            m.created_by_user_id ? Number(m.created_by_user_id) : null,
            String(m.created_at || "")
          );
      }
    }

    // 7. Restore DailyReports
    if (Array.isArray(s.DailyReports)) {
      await db.prepare("DELETE FROM submitted_daily_reports").run();
      for (const dr of s.DailyReports) {
        if (!dr.report_type) continue;
        await db
          .prepare(
            `INSERT OR REPLACE INTO submitted_daily_reports (
              id, report_type, report_title, report_date, record_count,
              total_amount, summary_json, notes, submitted_by_user_id, submitted_by_name, submitted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(NULLIF(?, ''), datetime('now', 'localtime')))`
          )
          .run(
            Number(dr.id),
            String(dr.report_type),
            String(dr.report_title || ""),
            String(dr.report_date || ""),
            Number(dr.record_count || 0),
            Number(dr.total_amount || 0),
            String(dr.summary_json || "[]"),
            String(dr.notes || ""),
            dr.submitted_by_user_id ? Number(dr.submitted_by_user_id) : null,
            String(dr.submitted_by_name || ""),
            String(dr.submitted_at || "")
          );
      }
    }

    return true;
    } finally {
      await db.exec("PRAGMA foreign_keys = ON;");
    }
  } catch (err) {
    console.warn("Restore from Google Sheets skipped/failed:", err);
    return false;
  }
}

/**
 * ซิงค์ข้อมูลไปยัง Google Spreadsheets อัตโนมัติหลังมีการเปลี่ยนแปลงข้อมูล
 * ไม่โยน error ออกไปเพื่อไม่ให้กระทบการทำงานหลักของพนักงาน
 */
export async function triggerAutoSheetsSync(existingDb?: DbAdapter): Promise<void> {
  try {
    const { webhookUrl } = await buildSheetsPayload(existingDb);
    if (
      !webhookUrl ||
      (webhookUrl.includes("docs.google.com/spreadsheets") &&
        !webhookUrl.includes("script.google.com"))
    ) {
      return;
    }
    markSheetsSynced();
    await Promise.race([
      syncToGoogleSheets(undefined, existingDb),
      new Promise<void>((resolve) => setTimeout(resolve, 9000)),
    ]);
    markSheetsSynced();
  } catch (err) {
    console.warn("Auto Google Sheets sync skipped/failed:", err);
  }
}
