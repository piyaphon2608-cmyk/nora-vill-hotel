import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";
import { getDefaultRouteForRole, Role } from "@/lib/rbac";

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json();
    if (!username || !password) {
      return NextResponse.json(
        { error: "กรุณากรอกชื่อผู้ใช้และรหัสผ่าน" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const user = await db.prepare("SELECT * FROM users WHERE username = ?")
      .get(String(username).trim()) as
      | {
          id: number;
          username: string;
          password_hash: string;
          full_name: string;
          role: Role;
          department: string;
          email: string;
          phone: string;
          is_active: number;
        }
      | undefined;

    if (!user) {
      return NextResponse.json(
        { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 }
      );
    }

    if (user.is_active !== 1) {
      return NextResponse.json(
        { error: "บัญชีผู้ใช้นี้ถูกระงับการใช้งาน" },
        { status: 403 }
      );
    }

    const valid = await bcrypt.compare(String(password), user.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" },
        { status: 401 }
      );
    }

    const sessionUser = {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      department: user.department,
      email: user.email,
      phone: user.phone,
    };

    await setSessionCookie(sessionUser);

    return NextResponse.json({
      user: sessionUser,
      redirectTo: getDefaultRouteForRole(user.role),
    });
  } catch (err) {
    console.error("Login error:", err);
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `เกิดข้อผิดพลาดในการเข้าสู่ระบบ (${detail})` },
      { status: 500 }
    );
  }
}
