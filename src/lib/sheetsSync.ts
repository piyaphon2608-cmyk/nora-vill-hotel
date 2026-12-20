import { getDb, addAuditLog } from "./db";

export interface SheetsSyncPayload {
  syncedAt: string;
  hotelName: string;
  sheets: {
    Rooms: Record<string, unknown>[];
    Bookings: Record<string, unknown>[];
    Folios: Record<string, unknown>[];
    FolioTransactions: Record<string, unknown>[];
    Meetings: Record<string, unknown>[];
    DailyReports: Record<string, unknown>[];
  };
}

export async function buildSheetsPayload(): Promise<{
  payload: SheetsSyncPayload;
  webhookUrl: string;
  spreadsheetUrl: string;
  lastSyncedAt: string | null;
}> {
  const db = await getDb();

  const settings = (await db
    .prepare(
      "SELECT hotel_name, google_sheets_url, google_spreadsheet_url, last_synced_at FROM hotel_settings WHERE id = 1"
    )
    .get()) as
    | {
        hotel_name?: string;
        google_sheets_url?: string;
        google_spreadsheet_url?: string;
        last_synced_at?: string;
      }
    | undefined;

  const webhookUrl = (
    settings?.google_sheets_url ||
    process.env.GOOGLE_SHEETS_WEBHOOK_URL ||
    ""
  ).trim();

  const spreadsheetUrl = (
    settings?.google_spreadsheet_url ||
    "https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit"
  ).trim();

  const rooms = (await db
    .prepare(
      `SELECT r.id, r.room_number, r.floor, r.status, r.notes,
              rt.name AS room_type, rt.base_price, rt.ovec_price
       FROM rooms r
       LEFT JOIN room_types rt ON r.room_type_id = rt.id
       ORDER BY r.room_number ASC`
    )
    .all()) as Record<string, unknown>[];

  const bookings = (await db
    .prepare(
      `SELECT b.id, b.booking_code, b.guest_name, b.guest_phone, b.company,
              b.customer_type, b.num_guests, r.room_number, rt.name AS room_type,
              b.check_in_date, b.check_out_date, b.rate_per_night,
              b.total_amount, b.deposit_amount, b.payment_status, b.status,
              b.special_requests, b.created_at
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
              f.created_at, f.closed_at
       FROM folios f
       ORDER BY f.id DESC`
    )
    .all()) as Record<string, unknown>[];

  const folioTransactions = (await db
    .prepare(
      `SELECT ft.id, f.folio_number, ft.tx_date, ft.tx_time, ft.code,
              ft.description, ft.amount, ft.remark, ft.approval_status,
              ft.posted_by_name, ft.created_at
       FROM folio_transactions ft
       LEFT JOIN folios f ON ft.folio_id = f.id
       ORDER BY ft.id DESC`
    )
    .all()) as Record<string, unknown>[];

  const meetings = (await db
    .prepare(
      `SELECT mb.id, mb.booking_code, mr.name AS meeting_room_name,
              mb.organizer_name, mb.organizer_phone, mb.company, mb.organization,
              mb.event_title, mb.event_date, mb.time_slot,
              mb.attendees, mb.total_amount, mb.deposit_amount, mb.status, mb.created_at
       FROM meeting_bookings mb
       LEFT JOIN meeting_rooms mr ON mb.meeting_room_id = mr.id
       ORDER BY mb.id DESC`
    )
    .all()) as Record<string, unknown>[];

  const dailyReports = (await db
    .prepare(
      `SELECT id, report_type, report_title, report_date, record_count,
              total_amount, submitted_by_name, notes, submitted_at
       FROM submitted_daily_reports
       ORDER BY id DESC`
    )
    .all()) as Record<string, unknown>[];

  return {
    payload: {
      syncedAt: new Date().toISOString(),
      hotelName: settings?.hotel_name || "โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง",
      sheets: {
        Rooms: rooms,
        Bookings: bookings,
        Folios: folios,
        FolioTransactions: folioTransactions,
        Meetings: meetings,
        DailyReports: dailyReports,
      },
    },
    webhookUrl,
    spreadsheetUrl,
    lastSyncedAt: settings?.last_synced_at || null,
  };
}

export async function syncToGoogleSheets(userId?: number): Promise<{
  ok: boolean;
  message: string;
  counts: Record<string, number>;
  syncedAt: string;
  remoteResult?: unknown;
}> {
  const db = await getDb();
  const { payload, webhookUrl } = await buildSheetsPayload();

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
 * ซิงค์ข้อมูลไปยัง Google Spreadsheets อัตโนมัติหลังมีการเปลี่ยนแปลงข้อมูล
 * ไม่โยน error ออกไปเพื่อไม่ให้กระทบการทำงานหลักของพนักงาน
 */
export async function triggerAutoSheetsSync(): Promise<void> {
  try {
    const { webhookUrl } = await buildSheetsPayload();
    if (
      !webhookUrl ||
      (webhookUrl.includes("docs.google.com/spreadsheets") &&
        !webhookUrl.includes("script.google.com"))
    ) {
      return;
    }
    await Promise.race([
      syncToGoogleSheets(),
      new Promise<void>((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch (err) {
    console.warn("Auto Google Sheets sync skipped/failed:", err);
  }
}
