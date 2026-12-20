import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { addAuditLog, getDb } from "@/lib/db";
import { triggerAutoSheetsSync } from "@/lib/sheetsSync";

const CUSTOMER_TABLES = [
  "folio_transactions",
  "folios",
  "payments",
  "bookings",
  "meeting_bookings",
  "housekeeping_logs",
  "room_inspections",
  "maintenance_tasks",
  "submitted_daily_reports",
  "system_notifications",
] as const;

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("settings:manage");
  if (error) return error;

  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบข้อมูลได้" },
      { status: 403 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const includeAuditLogs = Boolean(body?.includeAuditLogs);

    const db = await getDb();
    await db.transaction(async (tx) => {
      for (const table of CUSTOMER_TABLES) {
        await tx.exec(`DELETE FROM ${table}`);
        await tx.prepare("DELETE FROM sqlite_sequence WHERE name = ?").run(table);
      }

      if (includeAuditLogs) {
        await tx.exec("DELETE FROM audit_logs");
        await tx.prepare("DELETE FROM sqlite_sequence WHERE name = ?").run("audit_logs");
      }

      await tx.prepare("UPDATE rooms SET status = ?, notes = ?").run(
        "VC",
        "ห้องว่างพร้อมขาย"
      );

      const today = new Date().toISOString().slice(0, 10);
      await tx.prepare("UPDATE hotel_settings SET business_date = ? WHERE id = 1").run(
        today
      );
    });

    await addAuditLog(
      db,
      user.id,
      "RESET_CUSTOMER_DATA",
      "SYSTEM",
      includeAuditLogs
        ? "ผู้ดูแลระบบล้างข้อมูลลูกค้าและประวัติการใช้งานทั้งหมด"
        : "ผู้ดูแลระบบล้างข้อมูลลูกค้าและรีเซ็ตสถานะห้องพักเป็น VC"
    );

    await triggerAutoSheetsSync();
    return NextResponse.json({
      ok: true,
      message: "ลบข้อมูลลูกค้าและรีเซ็ตสถานะห้องพักเป็นว่างพร้อมขาย (VC) เรียบร้อยแล้ว",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "ไม่สามารถลบข้อมูลได้",
      },
      { status: 500 }
    );
  }
}
