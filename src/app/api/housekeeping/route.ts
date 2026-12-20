import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";

export async function GET() {
  const { error } = await requirePermission("housekeeping:view");
  if (error) return error;

  const db = await getDb();
  const logs = await db.prepare(
      `SELECT h.*, r.room_number, r.floor, r.status as room_status, rt.name as room_type_name,
              u.full_name as assigned_name
       FROM housekeeping_logs h
       JOIN rooms r ON h.room_id = r.id
       JOIN room_types rt ON r.room_type_id = rt.id
       LEFT JOIN users u ON h.assigned_to_user_id = u.id
       ORDER BY CASE WHEN h.priority = 'URGENT' THEN 0 ELSE 1 END, h.updated_at DESC`
    )
    .all();

  const rooms = await db.prepare(
      `SELECT r.*, rt.name as room_type_name
       FROM rooms r
       JOIN room_types rt ON r.room_type_id = rt.id
       ORDER BY r.floor ASC, r.room_number ASC`
    )
    .all();

  const staff = await db.prepare("SELECT id, full_name FROM users WHERE role IN ('HOUSEKEEPING', 'TRAINEE', 'ADMIN', 'MANAGER') AND is_active = 1")
    .all();

  return NextResponse.json({ logs, rooms, staff });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("housekeeping:manage");
  if (error) return error;

  try {
    const { room_id, assigned_to_user_id, priority, notes } = await req.json();
    if (!room_id) {
      return NextResponse.json({ error: "กรุณาเลือกห้องพัก" }, { status: 400 });
    }
    const db = await getDb();
    await db.prepare(
      `INSERT INTO housekeeping_logs (room_id, assigned_to_user_id, priority, status, notes)
       VALUES (?, ?, ?, 'PENDING', ?)`
    ).run(
      Number(room_id),
      assigned_to_user_id ? Number(assigned_to_user_id) : null,
      priority === "URGENT" ? "URGENT" : "NORMAL",
      String(notes || "มอบหมายงานทำความสะอาด")
    );
    await addAuditLog(db, user.id, "ASSIGN_HOUSEKEEPING", `ROOM_ID:${room_id}`, `ระดับ: ${priority || "NORMAL"}`);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถมอบหมายงานได้" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requirePermission("housekeeping:manage");
  if (error) return error;

  try {
    const { room_id, log_id, room_status, log_status, priority, notes } = await req.json();
    if (!room_id || !room_status) {
      return NextResponse.json({ error: "ข้อมูลไม่ครบถ้วน" }, { status: 400 });
    }

    const db = await getDb();
    await db.prepare("UPDATE rooms SET status = ?, notes = COALESCE(?, notes) WHERE id = ?").run(
      String(room_status),
      notes !== undefined ? String(notes) : null,
      Number(room_id)
    );

    if (log_id) {
      await db.prepare(
        `UPDATE housekeeping_logs
         SET status = ?, priority = COALESCE(?, priority), assigned_to_user_id = ?, notes = COALESCE(?, notes),
             updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(
        String(log_status || "COMPLETED"),
        priority || null,
        user.id,
        notes !== undefined ? String(notes) : null,
        Number(log_id)
      );
    } else {
      await db.prepare(
        `INSERT INTO housekeeping_logs (room_id, assigned_to_user_id, priority, status, notes)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        Number(room_id),
        user.id,
        priority === "URGENT" ? "URGENT" : "NORMAL",
        String(log_status || "COMPLETED"),
        String(notes || "")
      );
    }

    await addAuditLog(db, user.id, "UPDATE_HOUSEKEEPING", `ROOM_ID:${room_id}`, `สถานะห้อง: ${room_status}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Housekeeping update error:", err);
    return NextResponse.json({ error: "ไม่สามารถอัปเดตงานแม่บ้านได้" }, { status: 500 });
  }
}
