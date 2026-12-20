import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ notifications: [] }, { status: 401 });
  }

  const db = await getDb();
  const all = await db.prepare(
      "SELECT * FROM system_notifications WHERE is_read = 0 ORDER BY id DESC LIMIT 20"
    )
    .all() as Array<{
    id: number;
    target_roles: string;
    title: string;
    message: string;
    is_read: number;
    created_by_name: string;
    created_at: string;
  }>;

  const notifications = all.filter((n) =>
    n.target_roles
      .split(",")
      .map((r) => r.trim())
      .includes(user.role)
  );

  return NextResponse.json({ notifications });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }

  const { id } = await req.json();
  const db = await getDb();
  if (id) {
    await db.prepare("UPDATE system_notifications SET is_read = 1 WHERE id = ?").run(Number(id));
  } else {
    await db.prepare("UPDATE system_notifications SET is_read = 1").run();
  }
  return NextResponse.json({ ok: true });
}
