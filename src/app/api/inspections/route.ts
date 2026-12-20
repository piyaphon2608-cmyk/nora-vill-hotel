import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";

export async function GET() {
  const { error } = await requirePermission("inspections:view");
  if (error) return error;

  const db = await getDb();
  const inspections = await db.prepare(
      `SELECT ri.*, r.room_number, r.floor, rt.name as room_type_name, u.full_name as inspector_name
       FROM room_inspections ri
       JOIN rooms r ON ri.room_id = r.id
       JOIN room_types rt ON r.room_type_id = rt.id
       LEFT JOIN users u ON ri.inspector_user_id = u.id
       ORDER BY ri.inspected_at DESC`
    )
    .all();

  return NextResponse.json({ inspections });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("inspections:manage");
  if (error) return error;

  try {
    const { room_id, result, cleanliness_score, findings } = await req.json();
    if (!room_id || !result) {
      return NextResponse.json({ error: "กรุณากรอกข้อมูลการตรวจห้องให้ครบถ้วน" }, { status: 400 });
    }

    const db = await getDb();
    await db.prepare(
      `INSERT INTO room_inspections (room_id, inspector_user_id, result, cleanliness_score, findings)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      Number(room_id),
      user.id,
      String(result),
      Number(cleanliness_score || 5),
      String(findings || "")
    );

    if (result === "PASSED") {
      await db.prepare("UPDATE rooms SET status = 'VC', notes = 'ผ่านการตรวจห้องแล้ว พร้อมขาย (VC)' WHERE id = ?").run(
        Number(room_id)
      );
    } else if (result === "FAILED") {
      await db.prepare("UPDATE rooms SET status = 'VD', notes = ? WHERE id = ?").run(
        String(findings || "ไม่ผ่านการตรวจห้อง ต้องทำความสะอาดซ้ำ"),
        Number(room_id)
      );
    }

    await addAuditLog(db, user.id, "ROOM_INSPECTION", `ROOM_ID:${room_id}`, `ผลตรวจ: ${result}`);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถบันทึกผลตรวจห้องได้" }, { status: 500 });
  }
}
