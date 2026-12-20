import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, getDb } from "@/lib/db";
import { getCurrentUser, requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { triggerAutoSheetsSync } from "@/lib/sheetsSync";

function isValidThaiPhone(phone: string): boolean {
  const clean = phone.replace(/[\s\-()]/g, "");
  return /^0\d{8,9}$/.test(clean);
}

export async function GET() {
  const db = await getDb();
  const meetingRooms = await db.prepare("SELECT * FROM meeting_rooms ORDER BY id ASC").all();
  const user = await getCurrentUser();

  const meetingBookings =
    user && (hasPermission(user.role, "meeting:book") || hasPermission(user.role, "meeting:manage"))
      ? await db.prepare(
            `SELECT mb.*, mr.name as meeting_room_name, mr.floor
             FROM meeting_bookings mb
             JOIN meeting_rooms mr ON mb.meeting_room_id = mr.id
             ORDER BY mb.event_date DESC, mb.id DESC`
          )
          .all()
      : [];

  return NextResponse.json({ meetingRooms, meetingBookings });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const db = await getDb();

    if (body.action === "CREATE_ROOM") {
      const { user: mgr, error } = await requirePermission("meeting:manage");
      if (error) return error;

      const { name, floor, capacity, half_day_price, full_day_price, equipment, notes } = body;
      if (!name) {
        return NextResponse.json({ error: "กรุณาระบุชื่อห้องประชุม" }, { status: 400 });
      }
      const res = await db.prepare(
          `INSERT INTO meeting_rooms (name, floor, capacity, half_day_price, full_day_price, equipment, status, notes)
           VALUES (?, ?, ?, ?, ?, ?, 'AVAILABLE', ?)`
        )
        .run(
          String(name).trim(),
          Number(floor || 2),
          Number(capacity || 40),
          Number(half_day_price || 1500),
          Number(full_day_price || 2500),
          String(equipment || ""),
          String(notes || "")
        );
      await addAuditLog(db, mgr.id, "CREATE_MEETING_ROOM", `MEETING_ROOM:${name}`, `ความจุ ${capacity || 40} ท่าน`);
      return NextResponse.json({ id: Number(res.lastInsertRowid) }, { status: 201 });
    }

    const {
      meeting_room_id,
      organizer_name,
      organizer_phone,
      organization,
      company,
      event_title,
      event_date,
      time_slot,
      attendees,
      notes,
      deposit_code,
      deposit_amount,
      deposit_method,
      deposit_date,
      deposit_time,
      deposit_remark,
    } = body;

    if (!meeting_room_id || !organizer_name || !organizer_phone || !event_title || !event_date) {
      return NextResponse.json({ error: "กรุณากรอกข้อมูลการจองห้องประชุมให้ครบถ้วน" }, { status: 400 });
    }

    if (!isValidThaiPhone(String(organizer_phone))) {
      return NextResponse.json(
        { error: "รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง (กรุณากรอกเบอร์ 9-10 หลักขึ้นต้นด้วย 0)" },
        { status: 400 }
      );
    }

    const room = await db.prepare("SELECT * FROM meeting_rooms WHERE id = ?")
      .get(Number(meeting_room_id)) as
      | { id: number; name: string; half_day_price: number; full_day_price: number; status: string }
      | undefined;

    if (!room) {
      return NextResponse.json({ error: "ไม่พบห้องประชุมที่เลือก" }, { status: 404 });
    }
    if (room.status === "MAINTENANCE") {
      return NextResponse.json({ error: "ห้องประชุมนี้อยู่ระหว่างปิดปรับปรุง" }, { status: 409 });
    }

    const slot = ["MORNING", "AFTERNOON", "FULL_DAY"].includes(time_slot)
      ? String(time_slot)
      : "FULL_DAY";

    // Check overlap on the same date
    const existing = await db.prepare(
        `SELECT time_slot, booking_code FROM meeting_bookings
         WHERE meeting_room_id = ? AND event_date = ? AND status IN ('PENDING', 'CONFIRMED')`
      )
      .all(room.id, event_date) as Array<{ time_slot: string; booking_code: string }>;

    const conflict = existing.find((e) => {
      if (slot === "FULL_DAY" || e.time_slot === "FULL_DAY") return true;
      return e.time_slot === slot;
    });

    if (conflict) {
      return NextResponse.json(
        { error: `ช่วงเวลานี้ถูกจองแล้ว (${conflict.booking_code}) กรุณาเลือกวันหรือช่วงเวลาอื่น` },
        { status: 409 }
      );
    }

    const totalAmount = slot === "FULL_DAY" ? room.full_day_price : room.half_day_price;
    const countRow = await db.prepare("SELECT COUNT(*) as cnt FROM meeting_bookings").get() as {
      cnt: number;
    };
    const code = `MT-${new Date().getFullYear()}-${String(countRow.cnt + 1).padStart(4, "0")}`;
    const initialStatus =
      user && hasPermission(user.role, "meeting:manage") ? "CONFIRMED" : "PENDING";

    const depAmt = Number(deposit_amount || 0);
    const result = await db.prepare(
        `INSERT INTO meeting_bookings (
          booking_code, meeting_room_id, organizer_name, organizer_phone, organization, company,
          event_title, event_date, time_slot, attendees, total_amount, status, notes,
          deposit_code, deposit_amount, deposit_method, deposit_date, deposit_time, deposit_remark,
          created_by_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        room.id,
        String(organizer_name).trim(),
        organizer_phone.replace(/[\s\-()]/g, ""),
        String(organization || company || "").trim(),
        String(company || organization || "").trim(),
        String(event_title).trim(),
        String(event_date),
        slot,
        Number(attendees || 20),
        totalAmount,
        initialStatus,
        String(notes || "").trim(),
        depAmt > 0 ? String(deposit_code || "2002") : "",
        depAmt,
        depAmt > 0 ? String(deposit_method || "CASH") : "",
        depAmt > 0 ? String(deposit_date || new Date().toISOString().slice(0, 10)) : "",
        depAmt > 0 ? String(deposit_time || new Date().toTimeString().slice(0, 5)) : "",
        depAmt > 0 ? String(deposit_remark || "") : "",
        user?.id ?? null
      );

    await addAuditLog(
      db,
      user?.id ?? null,
      "CREATE_MEETING_BOOKING",
      `MEETING:${code}`,
      `จอง ${room.name} วันที่ ${event_date} (${slot})`
    );
    await triggerAutoSheetsSync();

    return NextResponse.json(
      {
        id: Number(result.lastInsertRowid),
        booking_code: code,
        total_amount: totalAmount,
        status: initialStatus,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Meeting POST error:", err);
    return NextResponse.json({ error: "ไม่สามารถบันทึกข้อมูลห้องประชุมได้" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requirePermission("meeting:manage");
  if (error) return error;

  try {
    const body = await req.json();
    const db = await getDb();

    if (body.type === "ROOM") {
      const { id, name, floor, capacity, half_day_price, full_day_price, equipment, status, notes } =
        body;
      await db.prepare(
        `UPDATE meeting_rooms
         SET name = COALESCE(?, name),
             floor = COALESCE(?, floor),
             capacity = COALESCE(?, capacity),
             half_day_price = COALESCE(?, half_day_price),
             full_day_price = COALESCE(?, full_day_price),
             equipment = COALESCE(?, equipment),
             status = COALESCE(?, status),
             notes = COALESCE(?, notes)
         WHERE id = ?`
      ).run(
        name ?? null,
        floor !== undefined ? Number(floor) : null,
        capacity !== undefined ? Number(capacity) : null,
        half_day_price !== undefined ? Number(half_day_price) : null,
        full_day_price !== undefined ? Number(full_day_price) : null,
        equipment ?? null,
        status ?? null,
        notes ?? null,
        Number(id)
      );
      await addAuditLog(db, user.id, "UPDATE_MEETING_ROOM", `MEETING_ROOM:${id}`, `status=${status || "-"}`);
      await triggerAutoSheetsSync();
      return NextResponse.json({ ok: true });
    }

    const { id, status } = body;
    await db.prepare("UPDATE meeting_bookings SET status = ? WHERE id = ?").run(String(status), Number(id));
    await addAuditLog(db, user.id, "UPDATE_MEETING_BOOKING", `MEETING_BOOKING:${id}`, `status=${status}`);
    await triggerAutoSheetsSync();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถอัปเดตข้อมูลได้" }, { status: 500 });
  }
}
