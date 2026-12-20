import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { addAuditLog, getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { canManageTargetRole, Role } from "@/lib/rbac";
import { triggerAutoSheetsSync } from "@/lib/sheetsSync";

export async function GET() {
  const { user: currentUser, error } = await requirePermission("users:manage");
  if (error) return error;

  const db = await getDb();
  const isAdmin = currentUser.role === "ADMIN";
  const users = await db.prepare(
      `SELECT id, username, ${isAdmin ? "password_plain," : ""} full_name, role, department, email, phone, is_active, created_at
       FROM users ORDER BY id ASC`
    )
    .all();

  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const { user: currentUser, error } = await requirePermission("users:manage");
  if (error) return error;

  try {
    const { username, password, full_name, role, department, email, phone } = await req.json();
    if (!username || !password || !full_name || !role) {
      return NextResponse.json({ error: "กรุณากรอกข้อมูลผู้ใช้ให้ครบถ้วน" }, { status: 400 });
    }

    if (!canManageTargetRole(currentUser.role, role as Role)) {
      return NextResponse.json(
        { error: "คุณสามารถเพิ่มผู้ใช้ได้เฉพาะตำแหน่งที่ต่ำกว่าตนเองเท่านั้น" },
        { status: 403 }
      );
    }

    const db = await getDb();
    const exists = await db.prepare("SELECT id FROM users WHERE username = ?").get(String(username).trim());
    if (exists) {
      return NextResponse.json({ error: "ชื่อผู้ใช้นี้มีอยู่แล้ว" }, { status: 409 });
    }

    const hash = await bcrypt.hash(String(password), 10);
    const result = await db.prepare(
        `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(username).trim(),
        hash,
        String(password),
        String(full_name).trim(),
        String(role),
        String(department || ""),
        String(email || ""),
        String(phone || "")
      );

    await addAuditLog(db, currentUser.id, "CREATE_USER", `USER:${username}`, `บทบาท: ${role}`);
    await triggerAutoSheetsSync(db);
    return NextResponse.json({ id: Number(result.lastInsertRowid) }, { status: 201 });
  } catch (err) {
    console.error("Create user error:", err);
    return NextResponse.json({ error: "ไม่สามารถสร้างผู้ใช้ได้" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user: currentUser, error } = await requirePermission("users:manage");
  if (error) return error;

  try {
    const {
      id,
      username,
      full_name,
      role,
      is_active,
      department,
      email,
      phone,
      new_password,
    } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "ไม่พบรหัสผู้ใช้" }, { status: 400 });
    }

    if (Number(id) === currentUser.id && is_active === 0) {
      return NextResponse.json({ error: "ไม่สามารถระงับบัญชีของตนเองได้" }, { status: 400 });
    }

    const db = await getDb();
    const targetUser = await db.prepare("SELECT id, role FROM users WHERE id = ?")
      .get(Number(id)) as { id: number; role: Role } | undefined;

    if (!targetUser) {
      return NextResponse.json({ error: "ไม่พบบัญชีผู้ใช้" }, { status: 404 });
    }

    if (!canManageTargetRole(currentUser.role, targetUser.role)) {
      return NextResponse.json(
        { error: "คุณไม่มีสิทธิ์แก้ไขหรือจัดการบัญชีที่มีตำแหน่งสูงกว่าหรือเทียบเท่าตนเอง" },
        { status: 403 }
      );
    }

    if (role && !canManageTargetRole(currentUser.role, role as Role)) {
      return NextResponse.json(
        { error: "คุณสามารถกำหนดบทบาทได้เฉพาะตำแหน่งที่ต่ำกว่าตนเองเท่านั้น" },
        { status: 403 }
      );
    }

    if (username) {
      const dup = await db.prepare("SELECT id FROM users WHERE username = ? AND id != ?")
        .get(String(username).trim(), Number(id));
      if (dup) {
        return NextResponse.json({ error: "ชื่อผู้ใช้นี้ซ้ำกับบัญชีอื่น" }, { status: 409 });
      }
    }

    await db.prepare(
      `UPDATE users
       SET username = COALESCE(?, username),
           full_name = COALESCE(?, full_name),
           role = COALESCE(?, role),
           is_active = COALESCE(?, is_active),
           department = COALESCE(?, department),
           email = COALESCE(?, email),
           phone = COALESCE(?, phone)
       WHERE id = ?`
    ).run(
      username ? String(username).trim() : null,
      full_name ? String(full_name).trim() : null,
      role ?? null,
      is_active !== undefined ? Number(is_active) : null,
      department !== undefined ? String(department) : null,
      email !== undefined ? String(email) : null,
      phone !== undefined ? String(phone) : null,
      Number(id)
    );

    if (new_password && String(new_password).trim().length >= 4) {
      const hash = await bcrypt.hash(String(new_password).trim(), 10);
      await db.prepare("UPDATE users SET password_hash = ?, password_plain = ? WHERE id = ?").run(
        hash,
        String(new_password).trim(),
        Number(id)
      );
      await addAuditLog(db, currentUser.id, "UPDATE_USER_PASSWORD", `USER_ID:${id}`, "แก้ไขข้อมูล/รหัสผ่านบุคลากร");
    } else {
      await addAuditLog(db, currentUser.id, "UPDATE_USER", `USER_ID:${id}`, `แก้ไขข้อมูลบุคลากร ${full_name || username || id}`);
    }

    await triggerAutoSheetsSync(db);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update user error:", err);
    return NextResponse.json({ error: "ไม่สามารถแก้ไขข้อมูลผู้ใช้ได้" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { user: currentUser, error } = await requirePermission("users:manage");
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "ไม่พบรหัสผู้ใช้" }, { status: 400 });
    }

    if (id === currentUser.id) {
      return NextResponse.json({ error: "ไม่สามารถลบบัญชีของตนเองได้" }, { status: 400 });
    }

    const db = await getDb();
    const targetUser = await db.prepare("SELECT id, username, full_name, role FROM users WHERE id = ?")
      .get(id) as { id: number; username: string; full_name: string; role: Role } | undefined;

    if (!targetUser) {
      return NextResponse.json({ error: "ไม่พบบัญชีผู้ใช้" }, { status: 404 });
    }

    if (!canManageTargetRole(currentUser.role, targetUser.role)) {
      return NextResponse.json(
        { error: "คุณไม่มีสิทธิ์ลบบัญชีที่มีตำแหน่งสูงกว่าหรือเทียบเท่าตนเอง" },
        { status: 403 }
      );
    }

    // Clear nullable foreign-key references before deleting the user
    await db.prepare("UPDATE bookings SET created_by_user_id = NULL WHERE created_by_user_id = ?").run(id);
    await db.prepare("UPDATE bookings SET guest_user_id = NULL WHERE guest_user_id = ?").run(id);
    await db.prepare("UPDATE payments SET recorded_by_user_id = NULL WHERE recorded_by_user_id = ?").run(id);
    await db.prepare("UPDATE housekeeping_logs SET assigned_to_user_id = NULL WHERE assigned_to_user_id = ?").run(id);
    await db.prepare("UPDATE room_inspections SET inspector_user_id = NULL WHERE inspector_user_id = ?").run(id);
    await db.prepare("UPDATE maintenance_tasks SET reported_by_user_id = NULL WHERE reported_by_user_id = ?").run(id);
    await db.prepare("UPDATE maintenance_tasks SET assigned_to_user_id = NULL WHERE assigned_to_user_id = ?").run(id);
    await db.prepare("UPDATE trainee_logs SET advisor_user_id = NULL WHERE advisor_user_id = ?").run(id);
    await db.prepare("DELETE FROM trainee_logs WHERE trainee_user_id = ?").run(id);
    await db.prepare("UPDATE audit_logs SET user_id = NULL WHERE user_id = ?").run(id);

    await db.prepare("DELETE FROM users WHERE id = ?").run(id);
    await addAuditLog(
      db,
      currentUser.id,
      "DELETE_USER",
      `USER:${targetUser.username}`,
      `ลบบัญชี ${targetUser.full_name} (${targetUser.role})`
    );
    await triggerAutoSheetsSync(db);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete user error:", err);
    return NextResponse.json({ error: "ไม่สามารถลบบัญชีผู้ใช้ได้" }, { status: 500 });
  }
}
