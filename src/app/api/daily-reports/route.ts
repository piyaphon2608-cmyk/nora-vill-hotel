import { NextRequest, NextResponse } from "next/server";
import { addAuditLog, getDb } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { triggerAutoSheetsSync } from "@/lib/sheetsSync";

function getIsoWeekKey(isoDate: string): string {
  const d = new Date(isoDate + "T00:00:00");
  if (isNaN(d.getTime())) return isoDate;
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export async function GET() {
  const { error } = await requirePermission("dashboard:view");
  if (error) return error;

  const db = await getDb();
  const reports = await db.prepare(
      `SELECT id, report_type, report_title, report_date, record_count, total_amount,
              notes, submitted_by_name, submitted_at
       FROM submitted_daily_reports
       ORDER BY report_date DESC, id DESC
       LIMIT 200`
    )
    .all() as Array<{
    id: number;
    report_type: string;
    report_title: string;
    report_date: string;
    record_count: number;
    total_amount: number;
    notes: string;
    submitted_by_name: string;
    submitted_at: string;
  }>;

  const buildSummary = (keyFn: (r: (typeof reports)[number]) => string) => {
    const map: Record<
      string,
      { period: string; report_count: number; total_records: number; total_amount: number; types: string[] }
    > = {};
    for (const r of reports) {
      const k = keyFn(r);
      if (!map[k]) {
        map[k] = { period: k, report_count: 0, total_records: 0, total_amount: 0, types: [] };
      }
      map[k].report_count += 1;
      map[k].total_records += Number(r.record_count || 0);
      map[k].total_amount += Number(r.total_amount || 0);
      if (!map[k].types.includes(r.report_title)) {
        map[k].types.push(r.report_title);
      }
    }
    return Object.values(map).sort((a, b) => b.period.localeCompare(a.period));
  };

  return NextResponse.json({
    reports,
    dailySummary: buildSummary((r) => r.report_date),
    weeklySummary: buildSummary((r) => getIsoWeekKey(r.report_date)),
    monthlySummary: buildSummary((r) => r.report_date.slice(0, 7)),
  });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requirePermission("dashboard:view");
  if (error) return error;

  try {
    const { report_type, report_title, report_date, record_count, total_amount, summary_rows, notes } =
      await req.json();

    if (!report_type || !report_title || !report_date) {
      return NextResponse.json({ error: "ข้อมูลรายงานไม่ครบถ้วน" }, { status: 400 });
    }

    const db = await getDb();
    const res = await db.prepare(
        `INSERT INTO submitted_daily_reports (
          report_type, report_title, report_date, record_count, total_amount,
          summary_json, notes, submitted_by_user_id, submitted_by_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(report_type),
        String(report_title),
        String(report_date),
        Number(record_count || 0),
        Number(total_amount || 0),
        JSON.stringify(summary_rows || []),
        String(notes || ""),
        user.id,
        user.full_name
      );

    await addAuditLog(
      db,
      user.id,
      "SUBMIT_DAILY_REPORT",
      `REPORT:${report_type}:${report_date}`,
      `ส่งรายงาน ${report_title} (${record_count || 0} รายการ)`
    );

    await triggerAutoSheetsSync();
    return NextResponse.json({ id: Number(res.lastInsertRowid) }, { status: 201 });
  } catch (err) {
    console.error("Submit daily report error:", err);
    return NextResponse.json({ error: "ไม่สามารถบันทึกรายงานได้" }, { status: 500 });
  }
}
