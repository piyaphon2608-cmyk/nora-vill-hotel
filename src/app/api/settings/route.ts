import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { triggerAutoSheetsSync } from "@/lib/sheetsSync";

export async function GET() {
  const { error } = await requirePermission("settings:manage");
  if (error) return error;

  const db = await getDb();
  const settings = await db.prepare("SELECT * FROM hotel_settings WHERE id = 1").get();
  return NextResponse.json({ settings });
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requirePermission("settings:manage");
  if (error) return error;

  try {
    const body = await req.json();
    const db = await getDb();
    await db.prepare(
      `UPDATE hotel_settings
       SET hotel_name = COALESCE(?, hotel_name),
           contact_phone = COALESCE(?, contact_phone),
           contact_email = COALESCE(?, contact_email),
           address = COALESCE(?, address),
           check_in_time = COALESCE(?, check_in_time),
           check_out_time = COALESCE(?, check_out_time),
           general_price = COALESCE(?, general_price),
           ovec_price = COALESCE(?, ovec_price),
           google_sheets_url = COALESCE(?, google_sheets_url),
           google_spreadsheet_url = COALESCE(?, google_spreadsheet_url),
           last_synced_at = datetime('now', 'localtime')
       WHERE id = 1`
    ).run(
      body.hotel_name ?? null,
      body.contact_phone ?? null,
      body.contact_email ?? null,
      body.address ?? null,
      body.check_in_time ?? null,
      body.check_out_time ?? null,
      body.general_price !== undefined ? Number(body.general_price) : null,
      body.ovec_price !== undefined ? Number(body.ovec_price) : null,
      body.google_sheets_url ?? null,
      body.google_spreadsheet_url ?? null
    );

    if (body.general_price !== undefined || body.ovec_price !== undefined) {
      await db.prepare(
        `UPDATE room_types
         SET base_price = COALESCE(?, base_price),
             ovec_price = COALESCE(?, ovec_price)`
      ).run(
        body.general_price !== undefined ? Number(body.general_price) : null,
        body.ovec_price !== undefined ? Number(body.ovec_price) : null
      );
    }

    await addAuditLog(db, user.id, "UPDATE_SETTINGS", "SYSTEM", "อัปเดตการตั้งค่าโรงแรมและราคาห้องพัก");
    await triggerAutoSheetsSync();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถบันทึกการตั้งค่าได้" }, { status: 500 });
  }
}
