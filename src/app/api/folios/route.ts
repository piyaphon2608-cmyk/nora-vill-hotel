import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, getDb, getNextFolioNumber } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { getFolioCodeDef } from "@/lib/folioCodes";
import { triggerAutoSheetsSync } from "@/lib/sheetsSync";

export async function GET(req: NextRequest) {
  const { error } = await requirePermission("folio:manage");
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const scope = searchParams.get("scope") || "active";

  const db = await getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (category) {
    conditions.push("f.folio_category = ?");
    params.push(category);
  }
  if (scope === "active") {
    conditions.push("f.is_closed = 0 AND (b.status IS NULL OR b.status != 'CHECKED_OUT')");
  } else if (scope === "history") {
    conditions.push("(f.is_closed = 1 OR b.status = 'CHECKED_OUT')");
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const folios = await db.prepare(
      `SELECT f.*, b.booking_code, b.check_in_date, b.check_out_date, b.rate_per_night,
              b.status as booking_status, b.guest_name, b.guest_names_json, b.company,
              b.special_requests, r.room_number as current_room_number
       FROM folios f
       LEFT JOIN bookings b ON f.booking_id = b.id
       LEFT JOIN rooms r ON b.room_id = r.id
       ${where}
       ORDER BY f.id DESC`
    )
    .all(...params) as Array<Record<string, unknown> & { id: number }>;

  const txStmt = db.prepare(
    "SELECT * FROM folio_transactions WHERE folio_id = ? ORDER BY tx_date ASC, tx_time ASC, id ASC"
  );

  const enriched = await Promise.all(
    folios.map(async (f) => {
      const transactions = (await txStmt.all(f.id)) as Array<{
        amount: number;
        approval_status?: string;
      }>;
      const balance = transactions
        .filter((t) => (t.approval_status || "APPROVED") === "APPROVED")
        .reduce((s, t) => s + Number(t.amount || 0), 0);
      return { ...f, transactions, balance };
    })
  );

  const pendingApprovals = await db.prepare(
      `SELECT ft.*, f.folio_number, f.folio_label, f.room_number, f.account_name
       FROM folio_transactions ft
       JOIN folios f ON ft.folio_id = f.id
       WHERE ft.approval_status = 'PENDING_APPROVAL'
       ORDER BY ft.id DESC`
    )
    .all();

  return NextResponse.json({ folios: enriched, pendingApprovals });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("folio:manage");
  if (error) return error;

  try {
    const body = await req.json();
    const db = await getDb();

    if (body.action === "CREATE_SUB_FOLIO") {
      const bookingId = Number(body.booking_id);
      if (!bookingId) {
        return NextResponse.json({ error: "ไม่พบรหัสการจอง" }, { status: 400 });
      }
      const bk = await db.prepare(
          `SELECT b.id, b.guest_name, r.room_number
           FROM bookings b LEFT JOIN rooms r ON b.room_id = r.id
           WHERE b.id = ?`
        )
        .get(bookingId) as { id: number; guest_name: string; room_number: string | null } | undefined;

      if (!bk) {
        return NextResponse.json({ error: "ไม่พบข้อมูลการจอง" }, { status: 404 });
      }

      const subCount = (
        await db.prepare("SELECT COUNT(*) as c FROM folios WHERE booking_id = ? AND folio_label != 'Master'")
          .get(bookingId) as { c: number }
      ).c;

      const letter = String.fromCharCode(65 + subCount);
      const label = `Sub #${letter}`;
      const folioNumber = await getNextFolioNumber(db);

      const res = await db.prepare(
          `INSERT INTO folios (folio_number, folio_category, folio_label, booking_id, account_name, room_number, remark, created_by_user_id)
           VALUES (?, 'GUEST', ?, ?, ?, ?, ?, ?)`
        )
        .run(
          folioNumber,
          label,
          bookingId,
          String(body.account_name || bk.guest_name),
          bk.room_number || "",
          String(body.remark || ""),
          user.id
        );

      await addAuditLog(db, user.id, "CREATE_SUB_FOLIO", `FOLIO:${folioNumber}`, `${label} สำหรับห้อง ${bk.room_number || "-"}`);
      await triggerAutoSheetsSync();
      return NextResponse.json({ id: Number(res.lastInsertRowid), folio_number: folioNumber, folio_label: label }, { status: 201 });
    }

    if (body.action === "CREATE_HOUSE_FOLIO") {
      const accountName = String(body.account_name || "").trim();
      if (!accountName) {
        return NextResponse.json({ error: "กรุณาระบุชื่อบัญชี / ผู้ใช้บริการ" }, { status: 400 });
      }
      const folioNumber = await getNextFolioNumber(db);
      const res = await db.prepare(
          `INSERT INTO folios (folio_number, folio_category, folio_label, booking_id, account_name, room_number, remark, created_by_user_id)
           VALUES (?, 'HOUSE', 'House', NULL, ?, ?, ?, ?)`
        )
        .run(folioNumber, accountName, String(body.room_number || "ห้องประชุม/สถานที่"), String(body.remark || ""), user.id);

      await addAuditLog(db, user.id, "CREATE_HOUSE_FOLIO", `FOLIO:${folioNumber}`, accountName);
      await triggerAutoSheetsSync();
      return NextResponse.json({ id: Number(res.lastInsertRowid), folio_number: folioNumber }, { status: 201 });
    }

    if (body.action === "POST_TRANSACTION") {
      const { folio_id, code, amount, remark, tx_date, tx_time, sign_override } = body;
      const def = getFolioCodeDef(String(code));
      if (!folio_id || !def || !amount || Number(amount) <= 0) {
        return NextResponse.json({ error: "กรุณากรอกรหัสรายการและจำนวนเงินให้ถูกต้อง" }, { status: 400 });
      }

      const folio = await db.prepare("SELECT id, folio_number, room_number FROM folios WHERE id = ?")
        .get(Number(folio_id)) as { id: number; folio_number: string; room_number: string } | undefined;
      if (!folio) {
        return NextResponse.json({ error: "ไม่พบ Folio" }, { status: 404 });
      }

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const dateStr = tx_date || now.toISOString().slice(0, 10);
      const timeStr = tx_time || `${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const effectiveSign =
        def.code === "6001" && sign_override === 1 ? 1 : def.sign;
      const signedAmount = Math.abs(Number(amount)) * effectiveSign;
      const desc = `${def.code} ${def.nameTh} (${def.nameEn})`;

      const isSpecialCode = def.code === "6001" || def.code === "6002";
      const needsApproval =
        isSpecialCode && (user.role === "RECEPTIONIST" || user.role === "TRAINEE");
      const approvalStatus = needsApproval ? "PENDING_APPROVAL" : "APPROVED";

      await db.prepare(
        `INSERT INTO folio_transactions (
          folio_id, tx_date, tx_time, code, description, remark, amount,
          approval_status, posted_by_user_id, posted_by_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        folio.id,
        dateStr,
        timeStr,
        def.code,
        desc,
        String(remark || "").trim(),
        signedAmount,
        approvalStatus,
        user.id,
        user.full_name
      );

      if (needsApproval) {
        await db.prepare(
          `INSERT INTO system_notifications (target_roles, title, message, created_by_name)
           VALUES ('FRONT_OFFICE_MANAGER,ADMIN,SUPPORT', ?, ?, ?)`
        ).run(
          `รออนุมัติรายการ ${def.code} (${def.nameTh})`,
          `${user.full_name} บันทึกรายการ ${desc} ใน ${folio.folio_number} (ห้อง ${folio.room_number || "-"}) จำนวน ฿${Math.abs(Number(amount)).toLocaleString()} รอผู้จัดการงานส่วนหน้าอนุมัติ`,
          user.full_name
        );
      } else if (isSpecialCode && user.role === "NIGHT_AUDIT") {
        await db.prepare(
          `INSERT INTO system_notifications (target_roles, title, message, created_by_name)
           VALUES ('FRONT_OFFICE_MANAGER,SUPPORT,ADMIN', ?, ?, ?)`
        ).run(
          `แจ้งเตือน Night Audit ทำรายการ ${def.code}`,
          `พนักงาน Night Audit (${user.full_name}) ได้บันทึกรายการ ${desc} ใน ${folio.folio_number} (ห้อง ${folio.room_number || "-"}) จำนวน ฿${Math.abs(Number(amount)).toLocaleString()} (${remark || "-"})`,
          user.full_name
        );
      }

      await addAuditLog(
        db,
        user.id,
        "POST_FOLIO_TX",
        `FOLIO:${folio.folio_number}`,
        `${desc} = ${signedAmount} [${approvalStatus}] (${remark || "-"})`
      );
      await triggerAutoSheetsSync();
      return NextResponse.json({ ok: true, approval_status: approvalStatus }, { status: 201 });
    }

    if (body.action === "CLOSE_FOLIO") {
      const folioId = Number(body.folio_id);
      if (!folioId) {
        return NextResponse.json({ error: "ไม่พบรหัส Folio" }, { status: 400 });
      }
      const folio = await db.prepare("SELECT id, folio_number, account_name FROM folios WHERE id = ?").get(folioId) as
        | { id: number; folio_number: string; account_name: string }
        | undefined;
      if (!folio) {
        return NextResponse.json({ error: "ไม่พบ Folio" }, { status: 404 });
      }

      const balRow = await db.prepare(
          "SELECT COALESCE(SUM(amount), 0) as bal FROM folio_transactions WHERE folio_id = ? AND approval_status = 'APPROVED'"
        )
        .get(folioId) as { bal: number };
      const bal = Number(balRow.bal || 0);
      if (Math.abs(bal) > 0.01) {
        return NextResponse.json(
          { error: `ไม่สามารถ Close Folio ได้ เนื่องจาก ${folio.folio_number} ยังมียอดคงเหลือ ฿${bal.toLocaleString()} (ต้องชำระให้เหลือ 0 บาทก่อน)` },
          { status: 400 }
        );
      }

      await db.prepare("UPDATE folios SET is_closed = 1, closed_at = datetime('now', 'localtime') WHERE id = ?").run(
        folioId
      );
      await addAuditLog(db, user.id, "CLOSE_FOLIO", `FOLIO:${folio.folio_number}`, `ปิด Folio (${folio.account_name}) ย้ายไปบันทึกประวัติ`);
      await triggerAutoSheetsSync();
      return NextResponse.json({ ok: true });
    }

    if (body.action === "TRANSFER_TRANSACTION") {
      const { tx_id, target_folio_id } = body;
      if (!tx_id || !target_folio_id) {
        return NextResponse.json({ error: "กรุณาเลือกรายการและ Folio ปลายทาง" }, { status: 400 });
      }

      const tx = await db.prepare("SELECT * FROM folio_transactions WHERE id = ?")
        .get(Number(tx_id)) as
        | { id: number; folio_id: number; description: string; remark: string; amount: number }
        | undefined;
      if (!tx) {
        return NextResponse.json({ error: "ไม่พบรายการค่าใช้จ่าย" }, { status: 404 });
      }

      const srcFolio = await db.prepare("SELECT folio_number, room_number FROM folios WHERE id = ?")
        .get(tx.folio_id) as { folio_number: string; room_number: string } | undefined;
      const dstFolio = await db.prepare("SELECT id, folio_number, room_number FROM folios WHERE id = ?")
        .get(Number(target_folio_id)) as
        | { id: number; folio_number: string; room_number: string }
        | undefined;

      if (!dstFolio) {
        return NextResponse.json({ error: "ไม่พบ Folio ปลายทาง" }, { status: 404 });
      }

      const newRemark = tx.remark
        ? `${tx.remark} (ย้ายจากห้อง ${srcFolio?.room_number || srcFolio?.folio_number})`
        : `ย้ายจากห้อง ${srcFolio?.room_number || srcFolio?.folio_number}`;

      await db.prepare("UPDATE folio_transactions SET folio_id = ?, remark = ? WHERE id = ?").run(
        dstFolio.id,
        newRemark,
        tx.id
      );

      await addAuditLog(
        db,
        user.id,
        "TRANSFER_FOLIO_TX",
        `TX:${tx.id}`,
        `ย้าย ${tx.description} (฿${tx.amount}) จาก ${srcFolio?.folio_number} -> ${dstFolio.folio_number}`
      );
      await triggerAutoSheetsSync();
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Action ไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("Folio POST error:", err);
    return NextResponse.json({ error: "ไม่สามารถดำเนินการ Folio ได้" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requirePermission("folio:approve");
  if (error) return error;

  try {
    const { tx_id, decision } = await req.json();
    if (!tx_id || !["APPROVED", "REJECTED"].includes(decision)) {
      return NextResponse.json({ error: "ข้อมูลการอนุมัติไม่ถูกต้อง" }, { status: 400 });
    }

    const db = await getDb();
    await db.prepare(
      `UPDATE folio_transactions
       SET approval_status = ?, approved_by_user_id = ?, approved_by_name = ?
       WHERE id = ?`
    ).run(decision, user.id, user.full_name, Number(tx_id));

    await addAuditLog(
      db,
      user.id,
      "FOLIO_APPROVAL",
      `TX:${tx_id}`,
      `${decision} โดย ${user.full_name}`
    );
    await triggerAutoSheetsSync();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "ไม่สามารถอนุมัติรายการได้" }, { status: 500 });
  }
}
