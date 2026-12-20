import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";

export async function GET() {
  const { error } = await requirePermission("logs:view");
  if (error) return error;

  const db = await getDb();
  const logs = await db.prepare(
      `SELECT l.*, u.full_name as user_name, u.username, u.role
       FROM audit_logs l
       LEFT JOIN users u ON l.user_id = u.id
       ORDER BY l.id DESC
       LIMIT 200`
    )
    .all();

  return NextResponse.json({ logs });
}
