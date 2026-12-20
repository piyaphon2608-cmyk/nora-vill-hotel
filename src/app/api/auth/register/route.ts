import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const { username, password, full_name, phone, email } = await req.json();
    if (!username || !password || !full_name || !phone) {
      return NextResponse.json(
        { error: "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const existing = await db.prepare("SELECT id FROM users WHERE username = ?")
      .get(String(username).trim());

    if (existing) {
      return NextResponse.json(
        { error: "ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว" },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const result = await db.prepare(
        `INSERT INTO users (username, password_hash, password_plain, full_name, role, department, email, phone)
         VALUES (?, ?, ?, ?, 'GUEST', 'บุคคลทั่วไป', ?, ?)`
      )
      .run(
        String(username).trim(),
        passwordHash,
        String(password),
        String(full_name).trim(),
        String(email || "").trim(),
        String(phone).trim()
      );

    const sessionUser = {
      id: Number(result.lastInsertRowid),
      username: String(username).trim(),
      full_name: String(full_name).trim(),
      role: "GUEST" as const,
      department: "บุคคลทั่วไป",
      email: String(email || "").trim(),
      phone: String(phone).trim(),
    };

    await setSessionCookie(sessionUser);

    return NextResponse.json({ user: sessionUser, redirectTo: "/guest" }, { status: 201 });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาดในการสมัครสมาชิก" },
      { status: 500 }
    );
  }
}
