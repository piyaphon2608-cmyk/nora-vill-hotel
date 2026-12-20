import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";

export async function GET() {
  const { error } = await requirePermission("finance:view");
  if (error) return error;

  const db = await getDb();
  const payments = await db.prepare(
      `SELECT p.*, b.booking_code, b.guest_name, b.total_amount as booking_total,
              r.room_number, u.full_name as recorded_by_name
       FROM payments p
       JOIN bookings b ON p.booking_id = b.id
       JOIN rooms r ON b.room_id = r.id
       LEFT JOIN users u ON p.recorded_by_user_id = u.id
       ORDER BY p.paid_at DESC`
    )
    .all();

  const unpaidBookings = await db.prepare(
      `SELECT b.*, r.room_number, rt.name as room_type_name
       FROM bookings b
       JOIN rooms r ON b.room_id = r.id
       JOIN room_types rt ON r.room_type_id = rt.id
       WHERE b.payment_status = 'UNPAID' AND b.status != 'CANCELLED'
       ORDER BY b.check_in_date ASC`
    )
    .all();

  return NextResponse.json({ payments, unpaidBookings });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("finance:manage");
  if (error) return error;

  try {
    const { booking_id, amount, method, reference_no } = await req.json();
    if (!booking_id || !amount || !method) {
      return NextResponse.json({ error: "กรุณากรอกข้อมูลการชำระเงินให้ครบถ้วน" }, { status: 400 });
    }

    const db = await getDb();
    const booking = await db.prepare("SELECT id, status FROM bookings WHERE id = ?")
      .get(Number(booking_id)) as { id: number; status: string } | undefined;

    if (!booking) {
      return NextResponse.json({ error: "ไม่พบรายการจอง" }, { status: 404 });
    }

    await db.prepare(
      `INSERT INTO payments (booking_id, amount, method, reference_no, recorded_by_user_id)
       VALUES (?, ?, ?, ?, ?)`
    ).run(Number(booking_id), Number(amount), String(method), String(reference_no || ""), user.id);

    await db.prepare(
      `UPDATE bookings
       SET payment_status = 'PAID',
           status = CASE WHEN status = 'PENDING' THEN 'CONFIRMED' ELSE status END
       WHERE id = ?`
    ).run(Number(booking_id));

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("Create payment error:", err);
    return NextResponse.json({ error: "ไม่สามารถบันทึกการชำระเงินได้" }, { status: 500 });
  }
}
