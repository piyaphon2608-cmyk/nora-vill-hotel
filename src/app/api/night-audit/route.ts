import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, ensureMasterFolioForBooking, getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { triggerAutoSheetsSync } from "@/lib/sheetsSync";

export async function GET() {
  const { error } = await requirePermission("nightaudit:manage");
  if (error) return error;

  const db = await getDb();
  const settings = await db.prepare("SELECT business_date FROM hotel_settings WHERE id = 1").get() as {
    business_date: string;
  };
  const businessDate = settings?.business_date || new Date().toISOString().slice(0, 10);

  const inhouseBookings = await db.prepare(
      `SELECT b.id, b.booking_code, b.guest_name, b.rate_per_night, b.check_in_date, b.check_out_date,
              r.room_number, rt.name as room_type_name
       FROM bookings b
       JOIN rooms r ON b.room_id = r.id
       LEFT JOIN room_types rt ON COALESCE(b.room_type_id, r.room_type_id) = rt.id
       WHERE b.status = 'CHECKED_IN'
       ORDER BY r.room_number ASC`
    )
    .all() as Array<{
    id: number;
    booking_code: string;
    guest_name: string;
    rate_per_night: number;
    check_in_date: string;
    check_out_date: string;
    room_number: string;
    room_type_name: string;
  }>;

  const rows = await Promise.all(inhouseBookings.map(async (b) => {
    const masterFolio = await db.prepare("SELECT id, folio_number FROM folios WHERE booking_id = ? AND folio_label = 'Master'")
      .get(b.id) as { id: number; folio_number: string } | undefined;

    let balance = 0;
    let isPostedToday = false;
    if (masterFolio) {
      const balRow = await db.prepare("SELECT COALESCE(SUM(amount), 0) as bal FROM folio_transactions WHERE folio_id = ?")
        .get(masterFolio.id) as { bal: number };
      balance = Number(balRow.bal || 0);

      const postedRow = await db.prepare(
          "SELECT id FROM folio_transactions WHERE folio_id = ? AND code = '4001' AND tx_date = ?"
        )
        .get(masterFolio.id, businessDate);
      isPostedToday = Boolean(postedRow);
    }

    return {
      ...b,
      master_folio_id: masterFolio?.id ?? null,
      master_folio_number: masterFolio?.folio_number ?? "รอสร้าง",
      balance,
      isPostedToday,
    };
  }));

  const meetingBookings = await db.prepare(
      `SELECT mb.*, mr.name as meeting_room_name
       FROM meeting_bookings mb
       JOIN meeting_rooms mr ON mb.meeting_room_id = mr.id
       WHERE mb.event_date = ? AND mb.status != 'CANCELLED'`
    )
    .all(businessDate);

  const dailyTx = await db.prepare(
      `SELECT ft.*, f.folio_number, f.room_number, f.account_name
       FROM folio_transactions ft
       JOIN folios f ON ft.folio_id = f.id
       WHERE ft.tx_date = ?
       ORDER BY ft.id DESC`
    )
    .all(businessDate);

  return NextResponse.json({ businessDate, rooms: rows, meetingBookings, dailyTx });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("nightaudit:manage");
  if (error) return error;

  try {
    const body = await req.json();
    const db = await getDb();
    const settings = await db.prepare("SELECT business_date FROM hotel_settings WHERE id = 1").get() as {
      business_date: string;
    };
    const businessDate = settings?.business_date || new Date().toISOString().slice(0, 10);

    const postRoomCharge = async (bookingId: number, guestName: string, roomNumber: string, rate: number) => {
      const folioId = await ensureMasterFolioForBooking(db, bookingId, guestName, roomNumber, user.id);
      const already = await db.prepare(
          "SELECT id FROM folio_transactions WHERE folio_id = ? AND code = '4001' AND tx_date = ?"
        )
        .get(folioId, businessDate);
      if (already) return false;

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

      await db.prepare(
        `INSERT INTO folio_transactions (folio_id, tx_date, tx_time, code, description, remark, amount, posted_by_user_id, posted_by_name)
         VALUES (?, ?, ?, '4001', '4001 ค่าห้องพัก (Room Charge)', ?, ?, ?, ?)`
      ).run(
        folioId,
        businessDate,
        timeStr,
        `Night Audit Posting ประจำวันที่ ${businessDate}`,
        Number(rate || 700),
        user.id,
        user.full_name
      );
      return true;
    };

    if (body.action === "POST_SINGLE") {
      const bk = await db.prepare(
          `SELECT b.id, b.guest_name, b.rate_per_night, r.room_number
           FROM bookings b JOIN rooms r ON b.room_id = r.id
           WHERE b.id = ? AND b.status = 'CHECKED_IN'`
        )
        .get(Number(body.booking_id)) as
        | { id: number; guest_name: string; rate_per_night: number; room_number: string }
        | undefined;

      if (!bk) {
        return NextResponse.json({ error: "ไม่พบห้องที่กำลังเข้าพัก" }, { status: 404 });
      }
      const posted = await postRoomCharge(bk.id, bk.guest_name, bk.room_number, bk.rate_per_night);
      if (!posted) {
        return NextResponse.json(
          { error: `ห้อง ${bk.room_number} ได้บันทึกค่าห้องของวันที่ ${businessDate} ไปแล้ว` },
          { status: 409 }
        );
      }
      await addAuditLog(db, user.id, "NIGHT_AUDIT_POST", `ROOM:${bk.room_number}`, `Posting 4001 วันที่ ${businessDate}`);
      await triggerAutoSheetsSync();
      return NextResponse.json({ ok: true, postedCount: 1 });
    }

    if (body.action === "POST_ALL") {
      const all = await db.prepare(
          `SELECT b.id, b.guest_name, b.rate_per_night, r.room_number
           FROM bookings b JOIN rooms r ON b.room_id = r.id
           WHERE b.status = 'CHECKED_IN'`
        )
        .all() as Array<{ id: number; guest_name: string; rate_per_night: number; room_number: string }>;

      let postedCount = 0;
      for (const bk of all) {
        if (await postRoomCharge(bk.id, bk.guest_name, bk.room_number, bk.rate_per_night)) {
          postedCount++;
        }
      }
      await addAuditLog(db, user.id, "NIGHT_AUDIT_POST_ALL", "ALL_ROOMS", `Posting 4001 จำนวน ${postedCount} ห้อง (${businessDate})`);
      await triggerAutoSheetsSync();
      return NextResponse.json({ ok: true, postedCount });
    }

    if (body.action === "CLOSE_DAY") {
      const [y, m, d] = businessDate.split("-").map(Number);
      const nextDateObj = new Date(Date.UTC(y, m - 1, d + 1));
      const nextDate = nextDateObj.toISOString().slice(0, 10);

      // Convert all OC rooms to OD on End-of-Day close
      const odRes = await db.prepare("UPDATE rooms SET status = 'OD', notes = 'ลูกค้าเข้าพักข้ามคืนแล้ว (OD)' WHERE status IN ('OC', 'i/h', 'OCCUPIED')")
        .run();

      await db.prepare("UPDATE hotel_settings SET business_date = ? WHERE id = 1").run(nextDate);
      await addAuditLog(
        db,
        user.id,
        "NIGHT_AUDIT_CLOSE_DAY",
        "BUSINESS_DATE",
        `ปิดรอบวันที่ ${businessDate} -> ${nextDate} (เปลี่ยน OC เป็น OD จำนวน ${odRes.changes} ห้อง)`
      );
      await triggerAutoSheetsSync();
      return NextResponse.json({ ok: true, previousDate: businessDate, nextDate, changedToOd: Number(odRes.changes) });
    }

    return NextResponse.json({ error: "Action ไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("Night Audit POST error:", err);
    return NextResponse.json({ error: "ไม่สามารถดำเนินการ Night Audit ได้" }, { status: 500 });
  }
}
