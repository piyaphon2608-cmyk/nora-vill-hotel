import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";

export async function GET() {
  const { user, error } = await requirePermission("training:view");
  if (error) return error;

  const db = await getDb();
  const baseQuery = `
    SELECT t.*, tu.full_name as trainee_name, tu.username as trainee_username,
           au.full_name as advisor_name
    FROM trainee_logs t
    JOIN users tu ON t.trainee_user_id = tu.id
    LEFT JOIN users au ON t.advisor_user_id = au.id
  `;

  const logs =
    user.role === "TRAINEE"
      ? await db.prepare(`${baseQuery} WHERE t.trainee_user_id = ? ORDER BY t.shift_date DESC, t.id DESC`).all(user.id)
      : await db.prepare(`${baseQuery} ORDER BY t.shift_date DESC, t.id DESC`).all();

  return NextResponse.json({ logs });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("training:submit");
  if (error) return error;

  try {
    const { shift_date, department, task_summary, hours } = await req.json();
    if (!shift_date || !department || !task_summary) {
      return NextResponse.json({ error: "กรุณากรอกข้อมูลการฝึกปฏิบัติงานให้ครบถ้วน" }, { status: 400 });
    }

    const db = await getDb();
    const result = await db.prepare(
        `INSERT INTO trainee_logs (trainee_user_id, shift_date, department, task_summary, hours, status)
         VALUES (?, ?, ?, ?, ?, 'SUBMITTED')`
      )
      .run(
        user.id,
        String(shift_date),
        String(department),
        String(task_summary).trim(),
        Number(hours || 8)
      );

    return NextResponse.json({ id: Number(result.lastInsertRowid) }, { status: 201 });
  } catch (err) {
    console.error("Submit trainee log error:", err);
    return NextResponse.json({ error: "ไม่สามารถบันทึกข้อมูลการฝึกงานได้" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requirePermission("training:approve");
  if (error) return error;

  try {
    const { id, status, advisor_comment } = await req.json();
    if (!id || !status) {
      return NextResponse.json({ error: "ข้อมูลไม่ครบถ้วน" }, { status: 400 });
    }

    const db = await getDb();
    await db.prepare(
      `UPDATE trainee_logs
       SET status = ?, advisor_comment = ?, advisor_user_id = ?
       WHERE id = ?`
    ).run(String(status), String(advisor_comment || ""), user.id, Number(id));

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Approve trainee log error:", err);
    return NextResponse.json({ error: "ไม่สามารถประเมินผลฝึกงานได้" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { user, error } = await requirePermission("training:view");
  if (error) return error;

  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบข้อมูลได้" },
      { status: 403 }
    );
  }

  try {
    const idParam = req.nextUrl.searchParams.get("id");
    let id = idParam ? Number(idParam) : 0;
    if (!id) {
      const body = await req.json().catch(() => ({}));
      id = Number(body?.id || 0);
    }

    if (!id) {
      return NextResponse.json({ error: "ไม่พบรหัสรายการที่ต้องการลบ" }, { status: 400 });
    }

    const db = await getDb();
    const result = await db.prepare("DELETE FROM trainee_logs WHERE id = ?").run(id);
    if (result.changes === 0) {
      return NextResponse.json({ error: "ไม่พบข้อมูลที่ต้องการลบ" }, { status: 404 });
    }

    await addAuditLog(db, user.id, "DELETE_TRAINING_LOG", "TRAINING", `ลบบันทึกการฝึกงานรหัส #${id}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete trainee log error:", err);
    return NextResponse.json({ error: "ไม่สามารถลบข้อมูลการฝึกงานได้" }, { status: 500 });
  }
}
