import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, getDb } from "@/lib/db";
import { getCurrentUser, requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { triggerAutoSheetsSync } from "@/lib/sheetsSync";

export async function GET(req: NextRequest) {
  const db = await getDb();
  const { searchParams } = new URL(req.url);
  const checkIn = searchParams.get("checkIn");
  const checkOut = searchParams.get("checkOut");

  const roomTypes = await db.prepare("SELECT * FROM room_types ORDER BY id ASC").all();
  const rooms = await db.prepare(
      `SELECT r.*, rt.name as type_name, rt.slug as type_slug, rt.base_price, rt.ovec_price, rt.capacity, rt.amenities_json
       FROM rooms r
       JOIN room_types rt ON r.room_type_id = rt.id
       ORDER BY r.floor ASC, r.room_number ASC`
    )
    .all() as Array<{
    id: number;
    room_number: string;
    floor: number;
    room_type_id: number;
    status: string;
    type_name: string;
    type_slug: string;
  }>;

  const settings = await db.prepare("SELECT * FROM hotel_settings WHERE id = 1").get();

  let bookedRoomIds: number[] = [];
  if (checkIn && checkOut) {
    const conflicts = await db.prepare(
        `SELECT DISTINCT room_id FROM bookings
         WHERE room_id IS NOT NULL
           AND status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')
           AND check_in_date < ? AND check_out_date > ?`
      )
      .all(checkOut, checkIn) as Array<{ room_id: number }>;
    bookedRoomIds = conflicts.map((c) => c.room_id);
  }

  const summary = {
    total: rooms.length,
    doubleCount: rooms.filter((r) => r.type_slug === "standard-double").length,
    twinCount: rooms.filter((r) => r.type_slug === "standard-twin").length,
    available: rooms.filter((r) => r.status === "AVAILABLE").length,
    occupied: rooms.filter((r) => r.status === "OCCUPIED").length,
    dirty: rooms.filter((r) => r.status === "DIRTY" || r.status === "CLEANING").length,
    maintenance: rooms.filter((r) => r.status === "MAINTENANCE").length,
  };

  return NextResponse.json({ roomTypes, rooms, bookedRoomIds, summary, settings });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("rooms:manage");
  if (error) return error;

  try {
    const body = await req.json();
    const db = await getDb();

    if (body.bulk) {
      const startNum = Number(body.start_number);
      const count = Number(body.count);
      const floor = Number(body.floor);
      const roomTypeId = Number(body.room_type_id);
      const status = String(body.status || "AVAILABLE");

      if (!startNum || !count || !floor || !roomTypeId) {
        return NextResponse.json({ error: "กรุณากรอกข้อมูลการเพิ่มหลายห้องให้ครบถ้วน" }, { status: 400 });
      }
      if (count < 1 || count > 50) {
        return NextResponse.json({ error: "สามารถเพิ่มหลายห้องพร้อมกันได้สูงสุด 50 ห้องต่อครั้ง" }, { status: 400 });
      }

      const insertStmt = db.prepare(
        "INSERT INTO rooms (room_number, floor, room_type_id, status, notes) VALUES (?, ?, ?, ?, ?)"
      );
      const checkStmt = db.prepare("SELECT id FROM rooms WHERE room_number = ?");
      let created = 0;
      const skipped: string[] = [];

      for (let i = 0; i < count; i++) {
        const numStr = String(startNum + i);
        if (await checkStmt.get(numStr)) {
          skipped.push(numStr);
          continue;
        }
        await insertStmt.run(numStr, floor, roomTypeId, status, "เพิ่มแบบกลุ่ม");
        created++;
      }

      await db.prepare("UPDATE hotel_settings SET last_synced_at = datetime('now', 'localtime') WHERE id = 1").run();
      await addAuditLog(db, user.id, "BULK_CREATE_ROOMS", "ROOMS", `เพิ่มห้องพัก ${created} ห้อง (ข้ามซ้ำ ${skipped.length})`);
      await triggerAutoSheetsSync();

      return NextResponse.json({ created, skipped }, { status: 201 });
    }

    const { room_number, floor, room_type_id, status, notes } = body;
    if (!room_number || !floor || !room_type_id) {
      return NextResponse.json({ error: "กรุณากรอกข้อมูลห้องพักให้ครบถ้วน" }, { status: 400 });
    }

    const exists = await db.prepare("SELECT id FROM rooms WHERE room_number = ?").get(String(room_number).trim());
    if (exists) {
      return NextResponse.json({ error: "หมายเลขห้องนี้มีอยู่แล้ว" }, { status: 409 });
    }

    const result = await db.prepare(
        "INSERT INTO rooms (room_number, floor, room_type_id, status, notes) VALUES (?, ?, ?, ?, ?)"
      )
      .run(
        String(room_number).trim(),
        Number(floor),
        Number(room_type_id),
        String(status || "AVAILABLE"),
        String(notes || "")
      );

    await db.prepare("UPDATE hotel_settings SET last_synced_at = datetime('now', 'localtime') WHERE id = 1").run();
    await addAuditLog(db, user.id, "CREATE_ROOM", `ROOM:${room_number}`, `เพิ่มห้อง ${room_number} ชั้น ${floor}`);
    await triggerAutoSheetsSync();

    return NextResponse.json({ id: Number(result.lastInsertRowid) }, { status: 201 });
  } catch (err) {
    console.error("Create room error:", err);
    return NextResponse.json({ error: "ไม่สามารถเพิ่มห้องพักได้" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (
    !hasPermission(user.role, "rooms:manage") &&
    !hasPermission(user.role, "housekeeping:manage") &&
    !hasPermission(user.role, "checkin:manage")
  ) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์แก้ไขข้อมูลห้องพัก" }, { status: 403 });
  }

  try {
    const { id, room_number, floor, room_type_id, status, notes } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "ไม่พบรหัสห้องพัก" }, { status: 400 });
    }

    const db = await getDb();
    if (room_number) {
      const dup = await db.prepare("SELECT id FROM rooms WHERE room_number = ? AND id != ?")
        .get(String(room_number).trim(), Number(id));
      if (dup) {
        return NextResponse.json({ error: "หมายเลขห้องนี้ซ้ำกับห้องอื่น" }, { status: 409 });
      }
    }

    await db.prepare(
      `UPDATE rooms
       SET room_number = COALESCE(?, room_number),
           floor = COALESCE(?, floor),
           room_type_id = COALESCE(?, room_type_id),
           status = COALESCE(?, status),
           notes = COALESCE(?, notes)
       WHERE id = ?`
    ).run(
      room_number ? String(room_number).trim() : null,
      floor !== undefined ? Number(floor) : null,
      room_type_id !== undefined ? Number(room_type_id) : null,
      status ? String(status) : null,
      notes !== undefined ? String(notes) : null,
      Number(id)
    );

    await db.prepare("UPDATE hotel_settings SET last_synced_at = datetime('now', 'localtime') WHERE id = 1").run();
    await addAuditLog(db, user.id, "UPDATE_ROOM", `ROOM_ID:${id}`, `แก้ไขห้อง ${room_number || id} สถานะ ${status || "-"}`);
    await triggerAutoSheetsSync();

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update room error:", err);
    return NextResponse.json({ error: "ไม่สามารถอัปเดตห้องพักได้" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { user, error } = await requirePermission("rooms:manage");
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "ไม่พบรหัสห้องพัก" }, { status: 400 });
    }

    const db = await getDb();
    const room = await db.prepare("SELECT room_number FROM rooms WHERE id = ?").get(id) as
      | { room_number: string }
      | undefined;
    if (!room) {
      return NextResponse.json({ error: "ไม่พบห้องพัก" }, { status: 404 });
    }

    const bookingCount = (await db.prepare("SELECT COUNT(*) as c FROM bookings WHERE room_id = ?").get(id) as { c: number }).c;
    const hkCount = (await db.prepare("SELECT COUNT(*) as c FROM housekeeping_logs WHERE room_id = ?").get(id) as { c: number }).c;
    const inspCount = (await db.prepare("SELECT COUNT(*) as c FROM room_inspections WHERE room_id = ?").get(id) as { c: number }).c;
    const maintCount = (await db.prepare("SELECT COUNT(*) as c FROM maintenance_tasks WHERE room_id = ?").get(id) as { c: number }).c;

    if (bookingCount > 0 || hkCount > 0 || inspCount > 0 || maintCount > 0) {
      return NextResponse.json(
        {
          error: `ไม่สามารถลบห้อง ${room.room_number} ได้ เนื่องจากมีประวัติการจองหรืองานอื่นผูกอยู่`,
        },
        { status: 409 }
      );
    }

    await db.prepare("DELETE FROM rooms WHERE id = ?").run(id);
    await db.prepare("UPDATE hotel_settings SET last_synced_at = datetime('now', 'localtime') WHERE id = 1").run();
    await addAuditLog(db, user.id, "DELETE_ROOM", `ROOM:${room.room_number}`, `ลบห้องพัก ${room.room_number}`);
    await triggerAutoSheetsSync();

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete room error:", err);
    return NextResponse.json({ error: "ไม่สามารถลบห้องพักได้" }, { status: 500 });
  }
}
