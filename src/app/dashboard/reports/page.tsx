"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { BarChart3, Printer, FileCheck, CheckCircle2 } from "lucide-react";

interface Booking {
  id: number;
  booking_code: string;
  room_type_name: string;
  customer_type: string;
  check_in_date: string;
  total_amount: number;
  status: string;
  payment_status: string;
}

interface Payment {
  id: number;
  amount: number;
  method: string;
  paid_at: string;
}

interface SubmittedReport {
  id: number;
  report_type: string;
  report_title: string;
  report_date: string;
  record_count: number;
  total_amount: number;
  submitted_by_name: string;
  submitted_at: string;
}

function getIsoWeekKey(isoDate: string): string {
  const d = new Date(isoDate + "T00:00:00");
  if (isNaN(d.getTime())) return isoDate;
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function ReportsContent({ user }: { user: DashboardUser }) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [summaryReports, setSummaryReports] = useState<SubmittedReport[]>([]);
  const [periodMode, setPeriodMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [selectedDate, setSelectedDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    setSelectedDate(new Date().toISOString().slice(0, 10));
  }, []);

  const loadData = async () => {
    const [bRes, pRes, dRes] = await Promise.all([
      fetch("/api/bookings"),
      fetch("/api/payments"),
      fetch("/api/daily-reports"),
    ]);
    if (bRes.ok) setBookings((await bRes.json()).bookings || []);
    if (pRes.ok) setPayments((await pRes.json()).payments || []);
    if (dRes.ok) {
      const all = ((await dRes.json()).reports || []) as SubmittedReport[];
      setSummaryReports(all.filter((r) => r.report_type.startsWith("summary_")));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const validBookings = bookings.filter((b) => b.status !== "CANCELLED");
  const totalBookedValue = validBookings.reduce((s, b) => s + Number(b.total_amount), 0);
  const totalPaid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const totalOutstanding = Math.max(0, totalBookedValue - totalPaid);

  const generalCount = validBookings.filter((b) => b.customer_type !== "OVEC_TEACHER").length;
  const ovecCount = validBookings.filter((b) => b.customer_type === "OVEC_TEACHER").length;

  // Group payments by periodMode
  const groupedMap: Record<string, { total: number; count: number }> = {};
  for (const p of payments) {
    const day = (p.paid_at || "").slice(0, 10) || "ไม่ระบุ";
    const key =
      periodMode === "daily"
        ? day
        : periodMode === "weekly"
        ? getIsoWeekKey(day)
        : day.slice(0, 7);
    if (!groupedMap[key]) groupedMap[key] = { total: 0, count: 0 };
    groupedMap[key].total += Number(p.amount);
    groupedMap[key].count += 1;
  }
  const groupedRows = Object.entries(groupedMap).sort((a, b) => b[0].localeCompare(a[0]));

  const handleGenerateSummaryReport = async () => {
    if (!selectedDate) return;
    setSaving(true);
    setSavedMsg("");
    const periodLabel =
      periodMode === "daily"
        ? "รายงานสรุปยอดรายวัน"
        : periodMode === "weekly"
        ? "รายงานสรุปยอดรายสัปดาห์"
        : "รายงานสรุปยอดรายเดือน";
    try {
      const res = await fetch("/api/daily-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report_type: `summary_${periodMode}`,
          report_title: `${periodLabel} (${user.full_name})`,
          report_date: selectedDate,
          record_count: validBookings.length,
          total_amount: totalPaid,
          summary_rows: groupedRows.map(([period, info]) => ({ period, ...info })),
        }),
      });
      if (res.ok) {
        setSavedMsg(`บันทึก "${periodLabel}" เรียบร้อยแล้ว (ยอดชำระแล้ว ฿${totalPaid.toLocaleString()})`);
        loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-[#DC2626]" />
            <span>13. รายงานผู้บริหารและสรุปยอด</span>
          </h1>
          <p className="text-sm text-stone-600">
            สรุปรายได้ จำนวนการจอง ยอดค่าห้อง และกดบันทึกรายงานสรุปยอดรายวัน/สัปดาห์/เดือน
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
          />
          <button
            onClick={handleGenerateSummaryReport}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            <FileCheck className="w-4 h-4" />
            <span>{saving ? "กำลังบันทึก..." : "กดรายงานสรุปยอด"}</span>
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
          >
            <Printer className="w-4 h-4" /> พิมพ์รายงาน
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2 no-print">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="text-xs text-stone-500">จำนวนการจองทั้งหมด (ไม่รวมยกเลิก)</div>
          <div className="text-2xl font-bold text-[#991B1B] mt-1">{validBookings.length} รายการ</div>
          <div className="text-xs text-stone-500 mt-1">
            ทั่วไป {generalCount} • ครู สอศ. {ovecCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="text-xs text-stone-500">มูลค่าการจองรวม</div>
          <div className="text-2xl font-bold text-stone-900 mt-1">
            ฿{totalBookedValue.toLocaleString()}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="text-xs text-stone-500">รายรับที่ชำระแล้ว</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            ฿{totalPaid.toLocaleString()}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="text-xs text-stone-500">ยอดค้างชำระ</div>
          <div className="text-2xl font-bold text-amber-700 mt-1">
            ฿{totalOutstanding.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Period Summary Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <div className="p-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <span className="font-bold text-[#991B1B]">สรุปยอดรายรับตามช่วงเวลา</span>
          <div className="flex gap-1.5 bg-stone-100 p-1 rounded-xl no-print">
            {[
              { key: "daily", label: "รายวัน" },
              { key: "weekly", label: "รายสัปดาห์" },
              { key: "monthly", label: "รายเดือน" },
            ].map((m) => (
              <button
                key={m.key}
                onClick={() => setPeriodMode(m.key as "daily" | "weekly" | "monthly")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  periodMode === m.key
                    ? "bg-[#991B1B] text-white"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">ช่วงเวลา</th>
              <th className="py-3 px-4 text-center">จำนวนรายการชำระ</th>
              <th className="py-3 px-4 text-right">ยอดรายรับรวม (บาท)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {groupedRows.map(([period, info]) => (
              <tr key={period}>
                <td className="py-3 px-4 font-semibold text-[#991B1B]">{period}</td>
                <td className="py-3 px-4 text-center">{info.count} รายการ</td>
                <td className="py-3 px-4 text-right font-bold text-emerald-700">
                  ฿{info.total.toLocaleString()}
                </td>
              </tr>
            ))}
            {groupedRows.length === 0 && (
              <tr>
                <td colSpan={3} className="py-8 text-center text-stone-400">
                  ยังไม่มีข้อมูลรายรับ
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Saved Summary Reports History */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto no-print">
        <div className="p-4 border-b border-stone-200 font-bold text-[#991B1B]">
          ประวัติการกดรายงานสรุปยอด ({summaryReports.length} ฉบับ)
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-2.5 px-4">วันที่</th>
              <th className="py-2.5 px-4">ประเภทรายงานสรุปยอด</th>
              <th className="py-2.5 px-4 text-center">จำนวนการจอง</th>
              <th className="py-2.5 px-4 text-right">ยอดรายรับรวม (บาท)</th>
              <th className="py-2.5 px-4">ผู้จัดทำ</th>
              <th className="py-2.5 px-4">เวลาบันทึก</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {summaryReports.map((sr) => (
              <tr key={sr.id}>
                <td className="py-2.5 px-4 font-mono font-bold text-[#991B1B]">{sr.report_date}</td>
                <td className="py-2.5 px-4 font-medium">{sr.report_title}</td>
                <td className="py-2.5 px-4 text-center">{sr.record_count} รายการ</td>
                <td className="py-2.5 px-4 text-right font-bold text-emerald-700">
                  ฿{Number(sr.total_amount || 0).toLocaleString()}
                </td>
                <td className="py-2.5 px-4 text-stone-600">{sr.submitted_by_name}</td>
                <td className="py-2.5 px-4 text-stone-500">{sr.submitted_at}</td>
              </tr>
            ))}
            {summaryReports.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-stone-400">
                  ยังไม่มีประวัติการกดรายงานสรุปยอด — กดปุ่ม &quot;กดรายงานสรุปยอด&quot; ด้านบนเพื่อบันทึก
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  return <DashboardShell>{(user) => <ReportsContent user={user} />}</DashboardShell>;
}
