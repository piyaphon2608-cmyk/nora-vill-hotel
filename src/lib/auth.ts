import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "./db";
import { hasPermission, Permission, Role } from "./rbac";

const SESSION_COOKIE = "nv_session";
const SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || "noraville-ptc-hotel-secret-key-2026"
);

export interface SessionUser {
  id: number;
  username: string;
  full_name: string;
  role: Role;
  department: string;
  email: string;
  phone: string;
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: String(user.id),
    username: user.username,
    full_name: user.full_name,
    role: user.role,
    department: user.department,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(SECRET);
}

export async function setSessionCookie(user: SessionUser) {
  const token = await createSessionToken(user);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, SECRET);
    const userId = Number(payload.sub);
    if (!userId) return null;

    const db = await getDb();
    const row = (await db
      .prepare(
        "SELECT id, username, full_name, role, department, email, phone, is_active FROM users WHERE id = ?"
      )
      .get(userId)) as (SessionUser & { is_active: number }) | undefined;

    if (!row || row.is_active !== 1) return null;
    return {
      id: row.id,
      username: row.username,
      full_name: row.full_name,
      role: row.role as Role,
      department: row.department,
      email: row.email,
      phone: row.phone,
    };
  } catch {
    return null;
  }
}

export async function requirePermission(permission: Permission) {
  const user = await getCurrentUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 }),
    };
  }
  if (!hasPermission(user.role, permission)) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "คุณไม่มีสิทธิ์ในการเข้าถึงส่วนนี้" },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}
