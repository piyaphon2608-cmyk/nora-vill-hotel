import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";

export async function GET() {
  const { error } = await requirePermission("maintenance:view");
  if (error) return error;

  const db = await getDb();
  const tasks = await db.prepare(
      `SELECT m.*, r.room_number, r.floor, rt.name as room_type_name,
              ru.full_name as reported_by_name, au.full_name as assigned_to_name
       FROM maintenance_tasks m
       JOIN rooms r ON m.room_id = r.id
       JOIN room_types rt ON r.room_type_id = rt.id
       LEFT JOIN users ru ON m.reported_by_user_id = ru.id
       LEFT JOIN users au ON m.assigned_to_user_id = au.id
       ORDER BY CASE WHEN m.urgency = 'URGENT' THEN 0 ELSE 1 END, m.created_at DESC`
    )
    .all();

  const technicians = await db.prepare("SELECT id, full_name FROM users WHERE role IN ('MAINTENANCE', 'ADMIN', 'MANAGER') AND is_active = 1")
    .all();

  return NextResponse.json({ tasks, technicians });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("maintenance:view");
  if (error) return error;

  try {
    const { room_id, title, description, urgency, assigned_to_user_id } = await req.json();
    if (!room_id || !title) {
      return NextResponse.json({ error: "กรุณาระบุห้องพักและหัวข้อการแจ้งซ่อม" }, { status: 400 });
    }

    const db = await getDb();
    await db.prepare(
      `INSERT INTO maintenance_tasks (room_id, reported_by_user_id, assigned_to_user_id, title, description, urgency, status)
       VALUES (?, ?, ?, ?, ?, ?, 'PENDING')`
    ).run(
      Number(room_id),
      user.id,
      assigned_to_user_id ? Number(assigned_to_user_id) : null,
      String(title).trim(),
      String(description || ""),
      urgency === "URGENT" ? "URGENT" : "NORMAL"
    );

    await db.prepare("UPDATE rooms SET status = 'OOO', notes = ? WHERE id = ?").run(
      String(title).trim(),
      Number(room_id)
    );

    await addAuditLog(db, user.id, "CREATE_MAINTENANCE", `ROOM_ID:${room_id}`, `${title} (${urgency || "NORMAL"})`);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถสร้างใบแจ้งซ่อมได้" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requirePermission("maintenance:manage");
  if (error) return error;

  try {
    const { id, status, urgency, assigned_to_user_id, resolution_notes, cost } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "ไม่พบรหัสงานซ่อม" }, { status: 400 });
    }

    const db = await getDb();
    const task = await db.prepare("SELECT room_id, title FROM maintenance_tasks WHERE id = ?").get(Number(id)) as
      | { room_id: number; title: string }
      | undefined;
    if (!task) {
      return NextResponse.json({ error: "ไม่พบงานซ่อม" }, { status: 404 });
    }

    await db.prepare(
      `UPDATE maintenance_tasks
       SET status = COALESCE(?, status),
           urgency = COALESCE(?, urgency),
           assigned_to_user_id = COALESCE(?, assigned_to_user_id),
           resolution_notes = COALESCE(?, resolution_notes),
           cost = COALESCE(?, cost),
           updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      status || null,
      urgency || null,
      assigned_to_user_id !== undefined ? Number(assigned_to_user_id) : null,
      resolution_notes !== undefined ? String(resolution_notes) : null,
      cost !== undefined ? Number(cost) : null,
      Number(id)
    );

    if (status === "COMPLETED") {
      await db.prepare("UPDATE rooms SET status = 'VD', notes = 'ซ่อมเสร็จแล้ว รอแม่บ้านทำความสะอาด (VD)' WHERE id = ?").run(
        task.room_id
      );
    }

    await addAuditLog(db, user.id, "UPDATE_MAINTENANCE", `TASK:${id}`, `สถานะ: ${status || "-"}`);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถอัปเดตงานซ่อมได้" }, { status: 500 });
  }
}
