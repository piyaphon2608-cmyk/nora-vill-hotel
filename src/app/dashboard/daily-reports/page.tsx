"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import { getRoomStatusMeta } from "@/lib/roomStatus";
import { Printer, Calendar, Send, CheckCircle2, Archive } from "lucide-react";

interface Booking {
  id: number;
  booking_code: string;
  room_number: string | null;
  guest_name: string;
  num_guests: number;
  check_in_date: string;
  check_out_date: string;
  rate_per_night: number;
  total_amount: number;
  status: string;
  payment_status: string;
  special_requests: string;
}

interface HKLog {
  id: number;
  room_number: string;
  room_type_name: string;
  room_status: string;
  priority: string;
  status: string;
  notes: string;
  assigned_name: string | null;
}

interface MaintTask {
  id: number;
  room_number: string;
  title: string;
  urgency: string;
  status: string;
  cost: number;
  resolution_notes: string;
}

interface Payment {
  id: number;
  booking_code: string;
  guest_name: string;
  room_number: string;
  method: string;
  amount: number;
  recorded_by_name: string;
  paid_at: string;
}

type ReportKey =
  | "inhouse"
  | "departure"
  | "arrival"
  | "housekeeping"
  | "maintenance"
  | "finance";

const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
const ENG_MONTHS_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatThaiDateBanner(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `วันที่ ${d} ${THAI_MONTHS_FULL[m - 1]} ${y + 543} (${d} ${ENG_MONTHS_FULL[m - 1]} ${y})`;
}

function formatThaiShort(iso: string): string {
  if (!iso) return "-";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y + 543}`;
}

function calcNights(cIn: string, cOut: string): number {
  const diff = new Date(cOut).getTime() - new Date(cIn).getTime();
  return Math.max(1, Math.ceil(diff / 86400000));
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

interface PeriodSummary {
  period: string;
  report_count: number;
  total_records: number;
  total_amount: number;
  types: string[];
}

function DailyReportsContent({ user }: { user: DashboardUser }) {
  const [reportDate, setReportDate] = useState("");
  const [printedAt, setPrintedAt] = useState("");
  const [activeTab, setActiveTab] = useState<ReportKey>("inhouse");

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [hkLogs, setHkLogs] = useState<HKLog[]>([]);
  const [maintTasks, setMaintTasks] = useState<MaintTask[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [submittedReports, setSubmittedReports] = useState<SubmittedReport[]>([]);
  const [dailySummary, setDailySummary] = useState<PeriodSummary[]>([]);
  const [weeklySummary, setWeeklySummary] = useState<PeriodSummary[]>([]);
  const [monthlySummary, setMonthlySummary] = useState<PeriodSummary[]>([]);
  const [archiveTab, setArchiveTab] = useState<"daily" | "weekly" | "monthly">("daily");
  const [submitMsg, setSubmitMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const now = new Date();
    setReportDate(now.toISOString().slice(0, 10));
    const pad = (n: number) => String(n).padStart(2, "0");
    setPrintedAt(
      `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(
        now.getHours()
      )}:${pad(now.getMinutes())}`
    );

    if (user.role === "HOUSEKEEPING") setActiveTab("housekeeping");
    else if (user.role === "MAINTENANCE") setActiveTab("maintenance");
    else if (user.role === "ACCOUNTING") setActiveTab("finance");
  }, [user.role]);

  const loadArchive = async () => {
    const res = await fetch("/api/daily-reports");
    if (res.ok) {
      const d = await res.json();
      setSubmittedReports(d.reports || []);
      setDailySummary(d.dailySummary || []);
      setWeeklySummary(d.weeklySummary || []);
      setMonthlySummary(d.monthlySummary || []);
    }
  };

  useEffect(() => {
    loadArchive();
    Promise.all([
      hasPermission(user.role, "bookings:view") ? fetch("/api/bookings") : Promise.resolve(null),
      hasPermission(user.role, "housekeeping:view")
        ? fetch("/api/housekeeping")
        : Promise.resolve(null),
      hasPermission(user.role, "maintenance:view")
        ? fetch("/api/maintenance")
        : Promise.resolve(null),
      hasPermission(user.role, "finance:view") ? fetch("/api/payments") : Promise.resolve(null),
    ]).then(async ([bRes, hRes, mRes, pRes]) => {
      if (bRes && bRes.ok) setBookings((await bRes.json()).bookings || []);
      if (hRes && hRes.ok) setHkLogs((await hRes.json()).logs || []);
      if (mRes && mRes.ok) setMaintTasks((await mRes.json()).tasks || []);
      if (pRes && pRes.ok) setPayments((await pRes.json()).payments || []);
    });
  }, [user.role]);

  const inhouseList = bookings.filter(
    (b) =>
      b.status === "CHECKED_IN" ||
      (b.status !== "CANCELLED" &&
        b.status !== "CHECKED_OUT" &&
        b.check_in_date <= reportDate &&
        b.check_out_date > reportDate &&
        b.room_number)
  );
  const departureList = bookings.filter(
    (b) => b.status !== "CANCELLED" && b.check_out_date === reportDate
  );
  const arrivalList = bookings.filter(
    (b) =>
      (b.status === "CONFIRMED" || b.status === "PENDING") && b.check_in_date === reportDate
  );
  const dailyPayments = payments.filter((p) => (p.paid_at || "").slice(0, 10) === reportDate);

  const allTabs: Array<{ key: ReportKey; th: string; en: string; show: boolean }> = [
    {
      key: "inhouse",
      th: "รายชื่อผู้พัก (In house Guest)",
      en: "In house Guest List",
      show: hasPermission(user.role, "bookings:view"),
    },
    {
      key: "departure",
      th: "รายชื่อออก (Expected Departure List)",
      en: "Expected Departure List",
      show: hasPermission(user.role, "bookings:view"),
    },
    {
      key: "arrival",
      th: "รายชื่อผู้เข้าพัก (Expected Arrival List)",
      en: "Expected Arrival List",
      show: hasPermission(user.role, "bookings:view"),
    },
    {
      key: "housekeeping",
      th: "รายงานแม่บ้านประจำวัน (Housekeeping Report)",
      en: "Daily Housekeeping Report",
      show: hasPermission(user.role, "housekeeping:view"),
    },
    {
      key: "maintenance",
      th: "รายงานช่างซ่อมบำรุง (Maintenance Report)",
      en: "Daily Maintenance Report",
      show: hasPermission(user.role, "maintenance:view"),
    },
    {
      key: "finance",
      th: "รายงานการเงินประจำวัน (Daily Finance Report)",
      en: "Daily Finance Report",
      show: hasPermission(user.role, "finance:view"),
    },
  ];
  const tabs = allTabs.filter((t) => t.show);

  const currentTab = tabs.find((t) => t.key === activeTab) || tabs[0];

  const getCurrentStats = () => {
    if (currentTab?.key === "inhouse") {
      return { count: inhouseList.length, amount: 0, rows: inhouseList };
    }
    if (currentTab?.key === "departure") {
      return { count: departureList.length, amount: 0, rows: departureList };
    }
    if (currentTab?.key === "arrival") {
      const amt = arrivalList.reduce((s, b) => s + Number(b.total_amount || 0), 0);
      return { count: arrivalList.length, amount: amt, rows: arrivalList };
    }
    if (currentTab?.key === "housekeeping") {
      return { count: hkLogs.length, amount: 0, rows: hkLogs };
    }
    if (currentTab?.key === "maintenance") {
      const cost = maintTasks.reduce((s, m) => s + Number(m.cost || 0), 0);
      return { count: maintTasks.length, amount: cost, rows: maintTasks };
    }
    const payAmt = dailyPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    return { count: dailyPayments.length, amount: payAmt, rows: dailyPayments };
  };

  const handleSubmitDailyReport = async () => {
    if (!currentTab || !reportDate) return;
    setSubmitting(true);
    setSubmitMsg("");
    const stats = getCurrentStats();
    try {
      const res = await fetch("/api/daily-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          report_type: currentTab.key,
          report_title: currentTab.th,
          report_date: reportDate,
          record_count: stats.count,
          total_amount: stats.amount,
          summary_rows: stats.rows,
        }),
      });
      if (res.ok) {
        setSubmitMsg(`บันทึกรายงานส่ง "${currentTab.th}" ประจำวันที่ ${formatThaiShort(reportDate)} เรียบร้อยแล้ว`);
        loadArchive();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeSummaryList =
    archiveTab === "daily"
      ? dailySummary
      : archiveTab === "weekly"
      ? weeklySummary
      : monthlySummary;

  return (
    <div className="space-y-5">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm;
          }
          body {
            background: #ffffff !important;
          }
        }
      `}</style>

      {/* Controls Bar (hidden when printing) */}
      <div className="no-print space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
              <Printer className="w-6 h-6 text-[#DC2626]" />
              <span>รายงานประจำวันแต่ละฝ่าย (สั่งพิมพ์แบบฟอร์ม)</span>
            </h1>
            <p className="text-sm text-stone-600">
              เลือกฝ่ายและวันที่ที่ต้องการ แล้วกดปุ่มสั่งพิมพ์ (รองรับกระดาษ A4 แนวนอน)
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-stone-300">
              <Calendar className="w-4 h-4 text-[#991B1B]" />
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="text-sm font-semibold focus:outline-none"
              />
            </div>
            <button
              onClick={handleSubmitDailyReport}
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 shadow-sm cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? "กำลังบันทึก..." : "กดส่งรายงานวันนี้"}</span>
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>สั่งพิมพ์รายงาน</span>
            </button>
          </div>
        </div>

        {submitMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{submitMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                activeTab === t.key
                  ? "bg-[#991B1B] text-white border-[#991B1B]"
                  : "bg-white text-stone-700 border-stone-200 hover:border-stone-400"
              }`}
            >
              {t.th}
            </button>
          ))}
        </div>
      </div>

      {/* Printable Nora Vill Official Form */}
      {currentTab && (
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 sm:p-8 print:border-0 print:shadow-none print:p-0">
          {/* Official Nora Vill Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
            <div className="flex items-center gap-3.5">
              <img
                src="/nora-vill-logo.png"
                alt="Nora Vill Logo"
                className="w-16 h-16 rounded-full object-contain shrink-0"
              />
              <div>
                <div className="text-2xl font-bold text-[#7F1D1D] leading-tight">Nora Vill</div>
                <div className="text-xs font-bold tracking-wider text-[#9A7B3E] uppercase">
                  PHATTHALUNG TECHNICAL COLLEGE
                </div>
              </div>
            </div>

            <div className="sm:text-right space-y-1.5">
              <div className="text-xl sm:text-2xl font-bold text-[#7F1D1D]">
                {currentTab.th}
              </div>
              <div className="inline-block px-4 py-1 rounded-full border border-[#C89D54] bg-[#FFFDF7] text-xs font-semibold text-[#7F1D1D]">
                {formatThaiDateBanner(reportDate)}
              </div>
            </div>
          </div>

          {/* Double Crimson + Gold Line */}
          <div className="border-t-[3px] border-[#7F1D1D]" />
          <div className="border-t border-[#C89D54] mt-1 mb-5" />

          {/* Report Body Table */}
          <div className="overflow-x-auto">
            {currentTab.key === "inhouse" && (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#7F1D1D] text-white">
                    <th className="py-2.5 px-3 border border-[#7F1D1D] w-12 text-center">ที่</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">ชื่อ - นามสกุล</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">หมายเลขห้อง</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">จำนวนผู้เข้าพัก</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-28">วันเข้าพัก</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-28">วันออก</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  {inhouseList.map((b, idx) => (
                    <tr key={b.id} className={idx % 2 === 0 ? "bg-[#FFFDF7]" : "bg-white"}>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">{idx + 1}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] font-medium">{b.guest_name}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center font-semibold">
                        {b.room_number || "-"}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">{b.num_guests}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                        {formatThaiShort(b.check_in_date)}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                        {formatThaiShort(b.check_out_date)}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9]">{b.special_requests || ""}</td>
                    </tr>
                  ))}
                  {inhouseList.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center border border-[#D6C7A9] text-stone-400">
                        ไม่มีรายชื่อผู้พักในวันที่เลือก
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {currentTab.key === "departure" && (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#7F1D1D] text-white">
                    <th className="py-2.5 px-3 border border-[#7F1D1D] w-12 text-center">ที่</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">ชื่อ - นามสกุล</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">หมายเลขห้อง</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-28">วันเข้าพัก</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-28">วันออก</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  {departureList.map((b, idx) => (
                    <tr key={b.id} className={idx % 2 === 0 ? "bg-[#FFFDF7]" : "bg-white"}>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">{idx + 1}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] font-medium">{b.guest_name}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center font-semibold">
                        {b.room_number || "-"}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                        {formatThaiShort(b.check_in_date)}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                        {formatThaiShort(b.check_out_date)}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9]">{b.special_requests || ""}</td>
                    </tr>
                  ))}
                  {departureList.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center border border-[#D6C7A9] text-stone-400">
                        ไม่มีรายชื่อผู้เช็กเอาต์ในวันที่เลือก
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {currentTab.key === "arrival" && (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#7F1D1D] text-white">
                    <th className="py-2.5 px-3 border border-[#7F1D1D] w-12 text-center">ที่</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">ชื่อ - นามสกุล</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">หมายเลขห้อง</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-28">วันเข้าพัก</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-28">วันออก</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">รวมพัก (คืน)</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-right w-28">ราคาต่อคืน (บาท)</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  {arrivalList.map((b, idx) => (
                    <tr key={b.id} className={idx % 2 === 0 ? "bg-[#FFFDF7]" : "bg-white"}>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">{idx + 1}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] font-medium">{b.guest_name}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center font-semibold">
                        {b.room_number || "รอจัดสรร"}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                        {formatThaiShort(b.check_in_date)}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                        {formatThaiShort(b.check_out_date)}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                        {calcNights(b.check_in_date, b.check_out_date)}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-right">
                        {Number(b.rate_per_night || 700).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9]">{b.special_requests || ""}</td>
                    </tr>
                  ))}
                  {arrivalList.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-6 text-center border border-[#D6C7A9] text-stone-400">
                        ไม่มีรายชื่อผู้เข้าพักใหม่ในวันที่เลือก
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}

            {currentTab.key === "housekeeping" && (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#7F1D1D] text-white">
                    <th className="py-2.5 px-3 border border-[#7F1D1D] w-12 text-center">ที่</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">หมายเลขห้อง</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">ประเภทห้อง</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-28">สถานะห้อง</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">ความเร่งด่วน</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">ผู้รับผิดชอบ</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  {hkLogs.map((h, idx) => {
                    const meta = getRoomStatusMeta(h.room_status);
                    return (
                      <tr key={h.id} className={idx % 2 === 0 ? "bg-[#FFFDF7]" : "bg-white"}>
                        <td className="py-2 px-3 border border-[#D6C7A9] text-center">{idx + 1}</td>
                        <td className="py-2 px-3 border border-[#D6C7A9] text-center font-semibold">
                          {h.room_number}
                        </td>
                        <td className="py-2 px-3 border border-[#D6C7A9]">{h.room_type_name}</td>
                        <td className="py-2 px-3 border border-[#D6C7A9] text-center font-semibold">
                          {meta.code} — {meta.label}
                        </td>
                        <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                          {h.priority === "URGENT" ? "เร่งด่วน" : "ปกติ"}
                        </td>
                        <td className="py-2 px-3 border border-[#D6C7A9]">
                          {h.assigned_name || "-"}
                        </td>
                        <td className="py-2 px-3 border border-[#D6C7A9]">{h.notes || ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {currentTab.key === "maintenance" && (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#7F1D1D] text-white">
                    <th className="py-2.5 px-3 border border-[#7F1D1D] w-12 text-center">ที่</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">หมายเลขห้อง</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">รายการแจ้งซ่อม</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">ความเร่งด่วน</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-28">สถานะ</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-right w-28">ค่าใช้จ่าย (บาท)</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody>
                  {maintTasks.map((m, idx) => (
                    <tr key={m.id} className={idx % 2 === 0 ? "bg-[#FFFDF7]" : "bg-white"}>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">{idx + 1}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center font-semibold">
                        {m.room_number}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] font-medium">{m.title}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                        {m.urgency === "URGENT" ? "เร่งด่วน" : "ปกติ"}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">{m.status}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-right">
                        {Number(m.cost || 0).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9]">
                        {m.resolution_notes || ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {currentTab.key === "finance" && (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#7F1D1D] text-white">
                    <th className="py-2.5 px-3 border border-[#7F1D1D] w-12 text-center">ที่</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-32">รหัสจอง</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">ชื่อ - นามสกุล</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-24">หมายเลขห้อง</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-center w-32">ช่องทางชำระ</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-right w-28">จำนวนเงิน (บาท)</th>
                    <th className="py-2.5 px-3 border border-[#7F1D1D] text-left">ผู้รับเงิน</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyPayments.map((p, idx) => (
                    <tr key={p.id} className={idx % 2 === 0 ? "bg-[#FFFDF7]" : "bg-white"}>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">{idx + 1}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center font-mono">
                        {p.booking_code}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9]">{p.guest_name}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">
                        {p.room_number}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-center">{p.method}</td>
                      <td className="py-2 px-3 border border-[#D6C7A9] text-right font-semibold">
                        {Number(p.amount).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 border border-[#D6C7A9]">
                        {p.recorded_by_name}
                      </td>
                    </tr>
                  ))}
                  {dailyPayments.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center border border-[#D6C7A9] text-stone-400">
                        ไม่มีรายการรับชำระเงินในวันที่เลือก
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>

          {/* Official Footer */}
          <div className="mt-10 pt-3 border-t border-[#C89D54] flex flex-wrap items-center justify-between gap-4 text-[11px] text-stone-600">
            <div className="flex flex-wrap items-center gap-6">
              <span>Printed on: {printedAt}</span>
              <span>Printed by: {user.full_name}</span>
            </div>
            <div className="font-medium text-stone-700">
              Nora Vill — {currentTab.en}
            </div>
          </div>
        </div>
      )}

      {/* Daily / Weekly / Monthly Archive Summary (Hidden on Print) */}
      <div className="no-print bg-white rounded-2xl border border-stone-200 shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#991B1B] flex items-center gap-2">
              <Archive className="w-5 h-5 text-[#DC2626]" />
              <span>คลังจัดเก็บและสรุปข้อมูลรายงาน (รายวัน / รายสัปดาห์ / รายเดือน)</span>
            </h2>
            <p className="text-xs text-stone-500">
              รวบรวมรายงานที่แต่ละฝ่ายกดส่งในแต่ละวัน สรุปยอดรวมแยกตามช่วงเวลา
            </p>
          </div>

          <div className="flex gap-1.5 bg-stone-100 p-1 rounded-xl">
            {[
              { key: "daily", label: "สรุปรายวัน" },
              { key: "weekly", label: "สรุปรายสัปดาห์" },
              { key: "monthly", label: "สรุปรายเดือน" },
            ].map((t) => (
              <button
                key={t.key}
                onClick={() => setArchiveTab(t.key as "daily" | "weekly" | "monthly")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  archiveTab === t.key
                    ? "bg-[#991B1B] text-white shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Period Aggregation Table */}
        <div className="overflow-x-auto border border-stone-200 rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
              <tr>
                <th className="py-2.5 px-4">
                  {archiveTab === "daily"
                    ? "วันที่"
                    : archiveTab === "weekly"
                    ? "สัปดาห์ที่"
                    : "เดือน"}
                </th>
                <th className="py-2.5 px-4 text-center">จำนวนรายงานที่ส่ง</th>
                <th className="py-2.5 px-4 text-center">จำนวนรายการรวม</th>
                <th className="py-2.5 px-4 text-right">ยอดเงินรวม (บาท)</th>
                <th className="py-2.5 px-4">รายงานที่จัดเก็บแล้ว</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {activeSummaryList.map((row) => (
                <tr key={row.period} className="hover:bg-[#FAFAFA]">
                  <td className="py-2.5 px-4 font-bold text-[#991B1B]">{row.period}</td>
                  <td className="py-2.5 px-4 text-center font-semibold">{row.report_count} ฉบับ</td>
                  <td className="py-2.5 px-4 text-center">{row.total_records} รายการ</td>
                  <td className="py-2.5 px-4 text-right font-bold text-emerald-700">
                    ฿{row.total_amount.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 text-stone-600">
                    {row.types.join(" • ")}
                  </td>
                </tr>
              ))}
              {activeSummaryList.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-stone-400">
                    ยังไม่มีรายงานที่กดส่งจัดเก็บ — กดปุ่ม &quot;กดส่งรายงานวันนี้&quot; ด้านบนเพื่อบันทึก
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Individual Submitted Log */}
        {submittedReports.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold text-stone-700">
              ประวัติการกดส่งรายงานล่าสุด ({submittedReports.length} ฉบับ)
            </div>
            <div className="overflow-x-auto border border-stone-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="py-2 px-3">วันที่รายงาน</th>
                    <th className="py-2 px-3">ประเภทรายงาน</th>
                    <th className="py-2 px-3 text-center">จำนวนรายการ</th>
                    <th className="py-2 px-3 text-right">ยอดเงิน (บาท)</th>
                    <th className="py-2 px-3">ผู้ส่งรายงาน</th>
                    <th className="py-2 px-3">เวลาที่ส่ง</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {submittedReports.map((sr) => (
                    <tr key={sr.id}>
                      <td className="py-2 px-3 font-mono font-semibold text-[#991B1B]">
                        {sr.report_date}
                      </td>
                      <td className="py-2 px-3 font-medium">{sr.report_title}</td>
                      <td className="py-2 px-3 text-center">{sr.record_count}</td>
                      <td className="py-2 px-3 text-right font-semibold">
                        ฿{Number(sr.total_amount || 0).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-stone-600">{sr.submitted_by_name}</td>
                      <td className="py-2 px-3 text-stone-500">{sr.submitted_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DailyReportsPage() {
  return <DashboardShell>{(user) => <DailyReportsContent user={user} />}</DashboardShell>;
}
