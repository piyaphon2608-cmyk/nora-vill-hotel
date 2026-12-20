import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, ensureMasterFolioForBooking, getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { triggerAutoSheetsSync } from "@/lib/sheetsSync";

function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()]/g, "");
}

function isValidThaiPhone(phone: string): boolean {
  const clean = normalizePhone(phone);
  return /^0\d{8,9}$/.test(clean);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }

  const db = await getDb();
  const baseSelect = `
    SELECT b.*,
           r.room_number,
           r.floor,
           COALESCE(rt_b.name, rt_r.name) as room_type_name,
           COALESCE(b.room_type_id, r.room_type_id) as effective_room_type_id
    FROM bookings b
    LEFT JOIN rooms r ON b.room_id = r.id
    LEFT JOIN room_types rt_b ON b.room_type_id = rt_b.id
    LEFT JOIN room_types rt_r ON r.room_type_id = rt_r.id
  `;

  if (user.role === "GUEST") {
    const bookings = await db.prepare(`${baseSelect} WHERE b.guest_user_id = ? ORDER BY b.created_at DESC`)
      .all(user.id);
    return NextResponse.json({ bookings });
  }

  if (!hasPermission(user.role, "bookings:view")) {
    return NextResponse.json({ error: "ไม่มีสิทธิ์ดูข้อมูลการจอง" }, { status: 403 });
  }

  const bookings = await db.prepare(`${baseSelect} ORDER BY b.created_at DESC`).all();
  const settings = await db.prepare("SELECT business_date FROM hotel_settings WHERE id = 1").get() as
    | { business_date?: string }
    | undefined;
  const guestUsers = hasPermission(user.role, "guests:view")
    ? await db.prepare(
          "SELECT id, username, full_name, phone, email, is_active, created_at FROM users WHERE role = 'GUEST' ORDER BY id DESC"
        )
        .all()
    : [];
  return NextResponse.json({
    bookings,
    guestUsers,
    businessDate: settings?.business_date || new Date().toISOString().slice(0, 10),
  });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const {
      room_id,
      room_type_id,
      guest_name,
      guest_phone,
      guest_email,
      company,
      customer_type,
      check_in_date,
      check_out_date,
      num_guests,
      num_rooms,
      special_requests,
      deposit_code,
      deposit_amount,
      deposit_method,
      deposit_date,
      deposit_time,
      deposit_remark,
    } = await req.json();

    const roomsCount = Math.max(1, Math.min(34, Number(num_rooms || 1)));

    if ((!room_id && !room_type_id) || !guest_name || !guest_phone || !check_in_date || !check_out_date) {
      return NextResponse.json(
        { error: "กรุณากรอกข้อมูลการจองให้ครบถ้วน (เลือกประเภทห้องหรือหมายเลขห้อง)" },
        { status: 400 }
      );
    }

    if (!isValidThaiPhone(String(guest_phone))) {
      return NextResponse.json(
        { error: "รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง (กรุณากรอกเบอร์ 9-10 หลักขึ้นต้นด้วย 0 เช่น 0812345678)" },
        { status: 400 }
      );
    }

    const dIn = new Date(check_in_date);
    const dOut = new Date(check_out_date);
    const nights = Math.ceil((dOut.getTime() - dIn.getTime()) / (1000 * 60 * 60 * 24));
    if (isNaN(nights) || nights <= 0) {
      return NextResponse.json(
        { error: "วันที่เช็คเอาท์ต้องอยู่หลังวันที่เช็คอินอย่างน้อย 1 คืน" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const canAssignRoom = user?.role === "ADMIN" || user?.role === "MANAGER";
    let effectiveRoomTypeId = room_type_id ? Number(room_type_id) : null;
    const effectiveRoomId = canAssignRoom && room_id ? Number(room_id) : null;

    if (effectiveRoomId) {
      const room = await db.prepare("SELECT id, room_type_id, status FROM rooms WHERE id = ?")
        .get(effectiveRoomId) as { id: number; room_type_id: number; status: string } | undefined;
      if (!room) {
        return NextResponse.json({ error: "ไม่พบห้องพักที่เลือก" }, { status: 404 });
      }
      effectiveRoomTypeId = room.room_type_id;

      const conflict = await db.prepare(
          `SELECT id FROM bookings
           WHERE room_id = ?
             AND status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')
             AND check_in_date < ? AND check_out_date > ?`
        )
        .get(effectiveRoomId, check_out_date, check_in_date);
      if (conflict) {
        return NextResponse.json(
          { error: "ห้องพักนี้ถูกจองในช่วงเวลาดังกล่าวแล้ว กรุณาเลือกห้องหรือวันอื่น" },
          { status: 409 }
        );
      }
    } else if (effectiveRoomTypeId) {
      const totalOfType = (
        await db.prepare(
            "SELECT COUNT(*) as c FROM rooms WHERE room_type_id = ? AND status NOT IN ('OOO', 'OOI', 'MAINTENANCE')"
          )
          .get(effectiveRoomTypeId) as { c: number }
      ).c;

      const bookedOfType = (
        await db.prepare(
            `SELECT COUNT(*) as c FROM bookings b
             LEFT JOIN rooms r ON b.room_id = r.id
             WHERE COALESCE(b.room_type_id, r.room_type_id) = ?
               AND b.status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')
               AND b.check_in_date < ? AND b.check_out_date > ?`
          )
          .get(effectiveRoomTypeId, check_out_date, check_in_date) as { c: number }
      ).c;

      if (bookedOfType + roomsCount > totalOfType) {
        const remaining = Math.max(0, totalOfType - bookedOfType);
        return NextResponse.json(
          { error: `ห้องพักประเภทนี้ว่างเพียง ${remaining} ห้องในช่วงวันที่เลือก` },
          { status: 409 }
        );
      }
    }

    const settings = await db.prepare("SELECT general_price, ovec_price FROM hotel_settings WHERE id = 1")
      .get() as { general_price: number; ovec_price: number } | undefined;

    const custType = customer_type === "OVEC_TEACHER" ? "OVEC_TEACHER" : "GENERAL";
    const ratePerNight =
      custType === "OVEC_TEACHER"
        ? settings?.ovec_price ?? 600
        : settings?.general_price ?? 700;
    const perRoomAmount = nights * ratePerNight;
    const grandTotalAmount = perRoomAmount * roomsCount;

    const countRow = await db.prepare("SELECT COUNT(*) as cnt FROM bookings").get() as { cnt: number };
    const baseSeq = countRow.cnt + 1;

    const initialStatus =
      user && hasPermission(user.role, "bookings:manage") ? "CONFIRMED" : "PENDING";

    const insertStmt = await db.prepare(
      `INSERT INTO bookings (
        booking_code, room_id, room_type_id, guest_user_id, guest_name, guest_phone, guest_email, company,
        customer_type, rate_per_night, check_in_date, check_out_date, num_guests, total_amount,
        status, payment_status, special_requests,
        deposit_code, deposit_amount, deposit_method, deposit_date, deposit_time, deposit_remark,
        created_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNPAID', ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const depAmt = Number(deposit_amount || 0);
    const depCode = depAmt > 0 ? String(deposit_code || "2001") : "";
    const depMethod = depAmt > 0 ? String(deposit_method || "CASH") : "";
    const depDate = depAmt > 0 ? String(deposit_date || new Date().toISOString().slice(0, 10)) : "";
    const depTime = depAmt > 0 ? String(deposit_time || new Date().toTimeString().slice(0, 5)) : "";
    const depRemark = depAmt > 0 ? String(deposit_remark || "") : "";

    const createdCodes: string[] = [];
    let firstId = 0;

    for (let i = 0; i < roomsCount; i++) {
      const code =
        roomsCount > 1
          ? `NV-${new Date().getFullYear()}-${String(baseSeq).padStart(4, "0")}-${i + 1}`
          : `NV-${new Date().getFullYear()}-${String(baseSeq).padStart(4, "0")}`;

      const result = await insertStmt.run(
        code,
        i === 0 ? effectiveRoomId : null,
        effectiveRoomTypeId,
        user?.role === "GUEST" ? user.id : null,
        String(guest_name).trim(),
        normalizePhone(String(guest_phone)),
        String(guest_email || "").trim(),
        String(company || "").trim(),
        custType,
        ratePerNight,
        check_in_date,
        check_out_date,
        Number(num_guests || 1),
        perRoomAmount,
        initialStatus,
        String(special_requests || "").trim(),
        depCode,
        i === 0 ? depAmt : 0,
        depMethod,
        depDate,
        depTime,
        depRemark,
        user?.id ?? null
      );

      if (i === 0) firstId = Number(result.lastInsertRowid);
      createdCodes.push(code);
    }

    await addAuditLog(
      db,
      user?.id ?? null,
      "CREATE_BOOKING",
      `BOOKING:${createdCodes.join(",")}`,
      `จอง ${guest_name} (${roomsCount} ห้อง x ${nights} คืน x ฿${ratePerNight} = ฿${grandTotalAmount})`
    );
    await triggerAutoSheetsSync();

    return NextResponse.json(
      {
        id: firstId,
        booking_code: createdCodes.join(", "),
        booking_codes: createdCodes,
        num_rooms: roomsCount,
        total_amount: grandTotalAmount,
        rate_per_night: ratePerNight,
        nights,
        status: initialStatus,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create booking error:", err);
    return NextResponse.json({ error: "เกิดข้อผิดพลาดในการสร้างการจอง" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const db = await getDb();

    // GROUP CHECK-IN
    if (body.action === "GROUP_CHECK_IN") {
      if (!hasPermission(user.role, "checkin:manage") && !hasPermission(user.role, "bookings:manage")) {
        return NextResponse.json({ error: "ไม่มีสิทธิ์เช็กอินกรุ๊ป" }, { status: 403 });
      }
      const bookingIds: number[] = Array.isArray(body.booking_ids) ? body.booking_ids.map(Number) : [];
      if (bookingIds.length === 0) {
        return NextResponse.json({ error: "กรุณาเลือกอย่างน้อย 1 ห้องสำหรับ Group Check in" }, { status: 400 });
      }

      const namesList: string[] = Array.isArray(body.guest_names)
        ? body.guest_names.map((n: string) => String(n).trim()).filter(Boolean).slice(0, 3)
        : [];
      const primaryName = namesList[0] ? namesList[0] : null;
      const namesJson = namesList.length > 0 ? JSON.stringify(namesList) : null;

      let checkedInCount = 0;
      for (const bId of bookingIds) {
        const bk = await db.prepare("SELECT b.*, r.room_number FROM bookings b LEFT JOIN rooms r ON b.room_id = r.id WHERE b.id = ?")
          .get(bId) as
          | {
              id: number;
              booking_code: string;
              room_id: number | null;
              room_number: string | null;
              guest_name: string;
              deposit_amount?: number;
              deposit_method?: string;
              deposit_date?: string;
              deposit_time?: string;
              deposit_remark?: string;
            }
          | undefined;
        if (!bk || !bk.room_id) continue;

        const effectiveName = primaryName || bk.guest_name;
        await db.prepare(
          `UPDATE bookings
           SET status = 'CHECKED_IN',
               guest_name = COALESCE(?, guest_name),
               guest_names_json = COALESCE(?, guest_names_json),
               company = COALESCE(NULLIF(?, ''), company),
               guest_dob = COALESCE(NULLIF(?, ''), guest_dob),
               guest_address = COALESCE(NULLIF(?, ''), guest_address),
               guest_phone = COALESCE(NULLIF(?, ''), guest_phone),
               guest_id_card = COALESCE(NULLIF(?, ''), guest_id_card),
               checkin_note = COALESCE(NULLIF(?, ''), checkin_note)
           WHERE id = ?`
        ).run(
          primaryName,
          namesJson,
          String(body.company || ""),
          String(body.guest_dob || ""),
          String(body.guest_address || ""),
          body.guest_phone ? normalizePhone(String(body.guest_phone)) : "",
          String(body.guest_id_card || ""),
          String(body.checkin_note || ""),
          bk.id
        );

        const masterFolioId = await ensureMasterFolioForBooking(
          db,
          bk.id,
          effectiveName,
          bk.room_number || "",
          user.id
        );
        const depAmt = Number(bk.deposit_amount || 0);
        if (depAmt > 0) {
          const alreadyDep = await db.prepare("SELECT id FROM folio_transactions WHERE folio_id = ? AND code = '2001'")
            .get(masterFolioId);
          if (!alreadyDep) {
            const methodLabel =
              bk.deposit_method === "TRANSFER" ? "โอนเงิน (Transfer)" : "เงินสด (Cash payment)";
            await db.prepare(
              `INSERT INTO folio_transactions (
                folio_id, tx_date, tx_time, code, description, remark, amount,
                approval_status, posted_by_user_id, posted_by_name
              ) VALUES (?, ?, ?, '2001', '2001 มัดจำค่าห้องพัก (Room Deposit)', ?, ?, 'APPROVED', ?, ?)`
            ).run(
              masterFolioId,
              bk.deposit_date || new Date().toISOString().slice(0, 10),
              bk.deposit_time || new Date().toTimeString().slice(0, 5),
              `ช่องทาง: ${methodLabel}${bk.deposit_remark ? ` — ${bk.deposit_remark}` : ""}`,
              -Math.abs(depAmt),
              user.id,
              user.full_name
            );
          }
        }
        await db.prepare("UPDATE rooms SET status = 'OC', notes = 'ลูกค้าเข้าพักแล้ว (OC)' WHERE id = ?").run(
          bk.room_id
        );
        checkedInCount++;
      }

      await addAuditLog(db, user.id, "GROUP_CHECK_IN", "GROUP", `Group Check-in จำนวน ${checkedInCount} ห้อง (${body.company || "-"})`);
      await triggerAutoSheetsSync();
      return NextResponse.json({ ok: true, checkedInCount });
    }

    // GROUP CHECK-OUT
    if (body.action === "GROUP_CHECK_OUT") {
      if (!hasPermission(user.role, "checkin:manage") && !hasPermission(user.role, "bookings:manage")) {
        return NextResponse.json({ error: "ไม่มีสิทธิ์เช็กเอาต์กรุ๊ป" }, { status: 403 });
      }
      const bookingIds: number[] = Array.isArray(body.booking_ids) ? body.booking_ids.map(Number) : [];
      if (bookingIds.length === 0) {
        return NextResponse.json({ error: "กรุณาเลือกอย่างน้อย 1 ห้องสำหรับ Group Check out" }, { status: 400 });
      }

      // Verify zero balance on ALL folios of ALL selected rooms first
      for (const bId of bookingIds) {
        const bk = await db.prepare("SELECT b.booking_code, r.room_number FROM bookings b LEFT JOIN rooms r ON b.room_id = r.id WHERE b.id = ?")
          .get(bId) as { booking_code: string; room_number: string | null } | undefined;
        const folios = await db.prepare("SELECT id, folio_number, folio_label FROM folios WHERE booking_id = ?")
          .all(bId) as Array<{ id: number; folio_number: string; folio_label: string }>;
        for (const f of folios) {
          const balRow = await db.prepare(
              "SELECT COALESCE(SUM(amount), 0) as bal FROM folio_transactions WHERE folio_id = ? AND approval_status = 'APPROVED'"
            )
            .get(f.id) as { bal: number };
          const bal = Number(balRow.bal || 0);
          if (Math.abs(bal) > 0.01) {
            return NextResponse.json(
              {
                error: `ไม่สามารถ Check out กรุ๊ปได้ เนื่องจากห้อง ${bk?.room_number || bk?.booking_code} (${f.folio_label} ${f.folio_number}) ยังมียอดคงเหลือ ฿${bal.toLocaleString()}`,
              },
              { status: 400 }
            );
          }
        }
      }

      for (const bId of bookingIds) {
        const bk = await db.prepare("SELECT room_id FROM bookings WHERE id = ?").get(bId) as
          | { room_id: number | null }
          | undefined;
        await db.prepare("UPDATE bookings SET status = 'CHECKED_OUT' WHERE id = ?").run(bId);
        await db.prepare(
          "UPDATE folios SET is_closed = 1, closed_at = datetime('now', 'localtime') WHERE booking_id = ?"
        ).run(bId);
        if (bk?.room_id) {
          await db.prepare(
            "UPDATE rooms SET status = 'VD', notes = 'ลูกค้าเช็คเอาท์แล้ว รอทำความสะอาด (VD)' WHERE id = ?"
          ).run(bk.room_id);
          await db.prepare(
            "INSERT INTO housekeeping_logs (room_id, priority, status, notes) VALUES (?, 'URGENT', 'PENDING', 'เช็คเอาท์กรุ๊ป (VD) รอทำความสะอาด')"
          ).run(bk.room_id);
        }
      }

      await addAuditLog(db, user.id, "GROUP_CHECK_OUT", "GROUP", `Group Check-out จำนวน ${bookingIds.length} ห้อง`);
      await triggerAutoSheetsSync();
      return NextResponse.json({ ok: true, checkedOutCount: bookingIds.length });
    }

    const {
      id,
      status,
      room_id,
      transfer_to_room_id,
      old_room_status,
      transfer_reason,
      guest_name,
      guest_names,
      company,
      guest_dob,
      guest_address,
      guest_id_card,
      checkin_note,
      guest_phone,
      special_requests,
      deposit_code,
      deposit_amount,
      deposit_method,
      deposit_date,
      deposit_time,
      deposit_remark,
    } = body;
    if (!id) {
      return NextResponse.json({ error: "ข้อมูลไม่ครบถ้วน" }, { status: 400 });
    }
    const booking = await db.prepare(
        `SELECT b.*, r.room_number
         FROM bookings b
         LEFT JOIN rooms r ON b.room_id = r.id
         WHERE b.id = ?`
      )
      .get(Number(id)) as
      | {
          id: number;
          booking_code: string;
          room_id: number | null;
          room_number: string | null;
          guest_name: string;
          guest_user_id: number | null;
          check_in_date: string;
          check_out_date: string;
          status: string;
          deposit_amount?: number;
          deposit_code?: string;
          deposit_method?: string;
          deposit_date?: string;
          deposit_time?: string;
          deposit_remark?: string;
        }
      | undefined;

    if (!booking) {
      return NextResponse.json({ error: "ไม่พบรายการจอง" }, { status: 404 });
    }

    if (user.role === "GUEST") {
      if (booking.guest_user_id !== user.id || status !== "CANCELLED" || booking.status !== "PENDING") {
        return NextResponse.json(
          { error: "คุณสามารถยกเลิกได้เฉพาะการจองของตนเองที่รอดำเนินการเท่านั้น" },
          { status: 403 }
        );
      }
    } else if (!hasPermission(user.role, "bookings:manage") && !hasPermission(user.role, "checkin:manage")) {
      return NextResponse.json({ error: "ไม่มีสิทธิ์จัดการการจอง" }, { status: 403 });
    }

    // Transferring an occupied/confirmed booking to another room (e.g. room broken)
    if (transfer_to_room_id) {
      if (!hasPermission(user.role, "checkin:manage") && !hasPermission(user.role, "bookings:manage")) {
        return NextResponse.json({ error: "ไม่มีสิทธิ์ย้ายห้องพัก" }, { status: 403 });
      }
      const newRoomId = Number(transfer_to_room_id);
      if (newRoomId === booking.room_id) {
        return NextResponse.json({ error: "กรุณาเลือกห้องปลายทางที่ต่างจากห้องเดิม" }, { status: 400 });
      }

      const newRoom = await db.prepare("SELECT id, room_number, status FROM rooms WHERE id = ?")
        .get(newRoomId) as { id: number; room_number: string; status: string } | undefined;
      if (!newRoom) {
        return NextResponse.json({ error: "ไม่พบห้องพักปลายทาง" }, { status: 404 });
      }
      if (["OOO", "OOI", "MAINTENANCE"].includes(newRoom.status)) {
        return NextResponse.json(
          { error: `ห้อง ${newRoom.room_number} อยู่ในสถานะ ${newRoom.status} ไม่สามารถย้ายเข้าได้` },
          { status: 409 }
        );
      }

      const conflict = await db.prepare(
          `SELECT id, booking_code FROM bookings
           WHERE room_id = ? AND id != ?
             AND status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')
             AND check_in_date < ? AND check_out_date > ?`
        )
        .get(newRoomId, booking.id, booking.check_out_date, booking.check_in_date) as
        | { booking_code: string }
        | undefined;

      if (conflict) {
        return NextResponse.json(
          { error: `ห้อง ${newRoom.room_number} มีการจองซ้ำกับรายการ ${conflict.booking_code}` },
          { status: 409 }
        );
      }

      const oldRoom = booking.room_id
        ? (await db.prepare("SELECT id, room_number FROM rooms WHERE id = ?").get(booking.room_id) as
            | { id: number; room_number: string }
            | undefined)
        : undefined;

      const reasonText = String(transfer_reason || "ห้องพักมีปัญหา/แจ้งซ่อม").trim();
      const nextOldStatus = old_room_status === "VD" ? "VD" : "OOO";

      await db.prepare("UPDATE bookings SET room_id = ? WHERE id = ?").run(newRoomId, booking.id);

      if (oldRoom) {
        await db.prepare("UPDATE rooms SET status = ?, notes = ? WHERE id = ?").run(
          nextOldStatus,
          `ย้ายลูกค้าไปห้อง ${newRoom.room_number}: ${reasonText}`,
          oldRoom.id
        );
        if (nextOldStatus === "OOO") {
          await db.prepare(
            `INSERT INTO maintenance_tasks (room_id, reported_by_user_id, title, description, urgency, status)
             VALUES (?, ?, ?, ?, 'URGENT', 'PENDING')`
          ).run(
            oldRoom.id,
            user.id,
            `ห้องเสียระหว่างเข้าพัก (${reasonText})`,
            `ย้ายผู้เข้าพัก ${booking.booking_code} ไปห้อง ${newRoom.room_number} แล้ว`
          );
        }
      }

      const newStatus = booking.status === "CHECKED_IN" ? "OC" : "VC";
      await db.prepare("UPDATE rooms SET status = ?, notes = ? WHERE id = ?").run(
        newStatus,
        oldRoom ? `ย้ายมาจากห้อง ${oldRoom.room_number}` : "จัดสรรห้องเข้าพัก",
        newRoomId
      );

      await addAuditLog(
        db,
        user.id,
        "TRANSFER_ROOM",
        `BOOKING:${booking.booking_code}`,
        `ย้ายจากห้อง ${oldRoom?.room_number || "-"} ไปห้อง ${newRoom.room_number} (${reasonText})`
      );
      await triggerAutoSheetsSync();

      return NextResponse.json({ ok: true, new_room_number: newRoom.room_number });
    }

    // Assigning a room number (Admin, Support, or Manager only)
    let targetRoomId = booking.room_id;
    if (room_id !== undefined && room_id !== null && room_id !== "") {
      if (user.role !== "ADMIN" && user.role !== "MANAGER") {
        return NextResponse.json(
          { error: "เฉพาะผู้ดูแลระบบหรือผู้จัดการเท่านั้นที่สามารถจัดสรรหมายเลขห้องพักได้" },
          { status: 403 }
        );
      }
      const nextRoomId = Number(room_id);
      const conflict = await db.prepare(
          `SELECT id, booking_code FROM bookings
           WHERE room_id = ? AND id != ?
             AND status IN ('PENDING', 'CONFIRMED', 'CHECKED_IN')
             AND check_in_date < ? AND check_out_date > ?`
        )
        .get(nextRoomId, booking.id, booking.check_out_date, booking.check_in_date) as
        | { booking_code: string }
        | undefined;

      if (conflict) {
        return NextResponse.json(
          { error: `ห้องพักนี้มีการจองซ้ำกับรายการ ${conflict.booking_code} ในช่วงวันที่เดียวกัน` },
          { status: 409 }
        );
      }
      targetRoomId = nextRoomId;
      await db.prepare("UPDATE bookings SET room_id = ? WHERE id = ?").run(targetRoomId, booking.id);
      await addAuditLog(db, user.id, "ASSIGN_ROOM", `BOOKING:${booking.booking_code}`, `กำหนดห้อง ID ${targetRoomId}`);
    }

    const namesArr: string[] | null = Array.isArray(guest_names)
      ? guest_names.map((n: string) => String(n).trim()).filter(Boolean).slice(0, 3)
      : null;
    const effectiveGuestName = namesArr && namesArr.length > 0 ? namesArr[0] : guest_name;

    if (
      effectiveGuestName ||
      guest_phone !== undefined ||
      special_requests !== undefined ||
      deposit_amount !== undefined ||
      company !== undefined ||
      guest_dob !== undefined ||
      guest_address !== undefined ||
      guest_id_card !== undefined ||
      checkin_note !== undefined ||
      namesArr !== null
    ) {
      if (guest_phone && String(guest_phone).trim() !== "" && !isValidThaiPhone(String(guest_phone))) {
        return NextResponse.json({ error: "รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง" }, { status: 400 });
      }
      await db.prepare(
        `UPDATE bookings
         SET guest_name = COALESCE(?, guest_name),
             guest_names_json = COALESCE(?, guest_names_json),
             company = COALESCE(?, company),
             guest_dob = COALESCE(?, guest_dob),
             guest_address = COALESCE(?, guest_address),
             guest_id_card = COALESCE(?, guest_id_card),
             checkin_note = COALESCE(?, checkin_note),
             guest_phone = COALESCE(NULLIF(?, ''), guest_phone),
             special_requests = COALESCE(?, special_requests),
             deposit_code = COALESCE(?, deposit_code),
             deposit_amount = COALESCE(?, deposit_amount),
             deposit_method = COALESCE(?, deposit_method),
             deposit_date = COALESCE(?, deposit_date),
             deposit_time = COALESCE(?, deposit_time),
             deposit_remark = COALESCE(?, deposit_remark)
         WHERE id = ?`
      ).run(
        effectiveGuestName ? String(effectiveGuestName).trim() : null,
        namesArr ? JSON.stringify(namesArr) : null,
        company !== undefined ? String(company) : null,
        guest_dob !== undefined ? String(guest_dob) : null,
        guest_address !== undefined ? String(guest_address) : null,
        guest_id_card !== undefined ? String(guest_id_card) : null,
        checkin_note !== undefined ? String(checkin_note) : null,
        guest_phone ? normalizePhone(String(guest_phone)) : "",
        special_requests !== undefined ? String(special_requests) : null,
        deposit_code !== undefined ? String(deposit_code) : null,
        deposit_amount !== undefined ? Number(deposit_amount) : null,
        deposit_method !== undefined ? String(deposit_method) : null,
        deposit_date !== undefined ? String(deposit_date) : null,
        deposit_time !== undefined ? String(deposit_time) : null,
        deposit_remark !== undefined ? String(deposit_remark) : null,
        booking.id
      );

      if (effectiveGuestName) {
        await db.prepare("UPDATE folios SET account_name = ? WHERE booking_id = ? AND folio_label = 'Master'").run(
          String(effectiveGuestName).trim(),
          booking.id
        );
      }
      await addAuditLog(db, user.id, "UPDATE_BOOKING", `BOOKING:${booking.booking_code}`, "แก้ไขข้อมูลผู้เข้าพัก/การจอง/มัดจำ");
    }

    if (status) {
      if (status === "CHECKED_IN" && !targetRoomId) {
        return NextResponse.json(
          { error: "กรุณากำหนดหมายเลขห้องพักก่อนทำการเช็กอิน" },
          { status: 400 }
        );
      }

      if (status === "CHECKED_OUT") {
        const folios = await db.prepare("SELECT id, folio_number, folio_label FROM folios WHERE booking_id = ?")
          .all(booking.id) as Array<{ id: number; folio_number: string; folio_label: string }>;

        for (const f of folios) {
          const balRow = await db.prepare(
              "SELECT COALESCE(SUM(amount), 0) as bal FROM folio_transactions WHERE folio_id = ? AND approval_status = 'APPROVED'"
            )
            .get(f.id) as { bal: number };
          const bal = Number(balRow.bal || 0);
          if (Math.abs(bal) > 0.01) {
            return NextResponse.json(
              {
                error: `ไม่สามารถ Check out ได้ เนื่องจาก ${f.folio_label} Folio (${f.folio_number}) ยังมียอดคงเหลือ ฿${bal.toLocaleString()} (ต้องเคลียร์ยอดทุก Folio ให้เป็น 0 บาทก่อน)`,
              },
              { status: 400 }
            );
          }
        }
      }

      await db.prepare("UPDATE bookings SET status = ? WHERE id = ?").run(String(status), booking.id);
      await addAuditLog(db, user.id, "UPDATE_BOOKING_STATUS", `BOOKING:${booking.booking_code}`, `เปลี่ยนสถานะเป็น ${status}`);

      if (status === "CHECKED_IN" && targetRoomId) {
        const rm = await db.prepare("SELECT room_number FROM rooms WHERE id = ?").get(targetRoomId) as
          | { room_number: string }
          | undefined;
        const freshBk = await db.prepare("SELECT guest_name FROM bookings WHERE id = ?").get(booking.id) as {
          guest_name: string;
        };
        const masterFolioId = await ensureMasterFolioForBooking(
          db,
          booking.id,
          freshBk?.guest_name || booking.guest_name,
          rm?.room_number || "",
          user.id
        );

        // Auto-post reservation deposit (2001) into Master Folio if present and not yet posted
        const depAmt = Number(booking.deposit_amount || 0);
        if (depAmt > 0) {
          const alreadyDep = await db.prepare("SELECT id FROM folio_transactions WHERE folio_id = ? AND code = '2001'")
            .get(masterFolioId);
          if (!alreadyDep) {
            const methodLabel =
              booking.deposit_method === "TRANSFER" ? "โอนเงิน (Transfer)" : "เงินสด (Cash payment)";
            const rem = `ช่องทาง: ${methodLabel}${booking.deposit_remark ? ` — ${booking.deposit_remark}` : ""}`;
            await db.prepare(
              `INSERT INTO folio_transactions (
                folio_id, tx_date, tx_time, code, description, remark, amount,
                approval_status, posted_by_user_id, posted_by_name
              ) VALUES (?, ?, ?, '2001', '2001 มัดจำค่าห้องพัก (Room Deposit)', ?, ?, 'APPROVED', ?, ?)`
            ).run(
              masterFolioId,
              booking.deposit_date || new Date().toISOString().slice(0, 10),
              booking.deposit_time || new Date().toTimeString().slice(0, 5),
              rem,
              -Math.abs(depAmt),
              user.id,
              user.full_name
            );
          }
        }

        await db.prepare("UPDATE rooms SET status = 'OC', notes = 'ลูกค้าเข้าพักแล้ว (OC)' WHERE id = ?").run(
          targetRoomId
        );
      } else if (status === "CHECKED_OUT") {
        await db.prepare(
          "UPDATE folios SET is_closed = 1, closed_at = datetime('now', 'localtime') WHERE booking_id = ?"
        ).run(booking.id);
        if (targetRoomId) {
          await db.prepare(
            "UPDATE rooms SET status = 'VD', notes = 'ลูกค้าเช็คเอาท์แล้ว รอทำความสะอาด (VD)' WHERE id = ?"
          ).run(targetRoomId);
          await db.prepare(
            "INSERT INTO housekeeping_logs (room_id, priority, status, notes) VALUES (?, 'URGENT', 'PENDING', 'เช็คเอาท์แล้ว (VD) รอทำความสะอาด')"
          ).run(targetRoomId);
        }
      }
    }

    await triggerAutoSheetsSync();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update booking error:", err);
    return NextResponse.json({ error: "ไม่สามารถอัปเดตสถานะการจองได้" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบข้อมูลการจองได้" },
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
      return NextResponse.json({ error: "ไม่พบรหัสการจองที่ต้องการลบ" }, { status: 400 });
    }

    const db = await getDb();
    const booking = await db.prepare("SELECT id, booking_code, room_id, status, guest_name FROM bookings WHERE id = ?")
      .get(id) as
      | { id: number; booking_code: string; room_id: number | null; status: string; guest_name: string }
      | undefined;

    if (!booking) {
      return NextResponse.json({ error: "ไม่พบข้อมูลการจองที่ต้องการลบ" }, { status: 404 });
    }

    await db.transaction(async (tx) => {
      const folios = (await tx.prepare("SELECT id FROM folios WHERE booking_id = ?").all(id)) as {
        id: number;
      }[];
      for (const f of folios) {
        await tx.prepare("DELETE FROM folio_transactions WHERE folio_id = ?").run(f.id);
      }
      await tx.prepare("DELETE FROM folios WHERE booking_id = ?").run(id);
      await tx.prepare("DELETE FROM payments WHERE booking_id = ?").run(id);
      await tx.prepare("DELETE FROM bookings WHERE id = ?").run(id);

      if (booking.status === "CHECKED_IN" && booking.room_id) {
        await tx.prepare("UPDATE rooms SET status = 'VC', notes = 'ห้องว่างพร้อมขาย' WHERE id = ?").run(
          booking.room_id
        );
      }
    });

    await addAuditLog(
      db,
      user.id,
      "DELETE_BOOKING",
      "BOOKING",
      `ลบการจอง ${booking.booking_code} (${booking.guest_name})`
    );
    await triggerAutoSheetsSync();

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete booking error:", err);
    return NextResponse.json({ error: "ไม่สามารถลบข้อมูลการจองได้" }, { status: 500 });
  }
}
