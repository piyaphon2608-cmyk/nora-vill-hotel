"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import { FOLIO_TRANSACTION_CODES } from "@/lib/folioCodes";
import { ReceiptText, Plus, Printer, Users, Search, CheckSquare, Square, ArrowRightLeft, CheckCircle2, XCircle, X } from "lucide-react";

interface FolioTx {
  id: number;
  tx_date: string;
  tx_time: string;
  code: string;
  description: string;
  remark: string;
  amount: number;
  approval_status?: string;
  posted_by_name: string;
}

interface PendingApprovalTx extends FolioTx {
  folio_number: string;
  folio_label: string;
  room_number: string;
  account_name: string;
}

interface Folio {
  id: number;
  folio_number: string;
  folio_category: string;
  folio_label: string;
  booking_id: number | null;
  booking_code: string | null;
  account_name: string;
  guest_name: string | null;
  guest_names_json?: string | null;
  company?: string | null;
  room_number: string;
  current_room_number: string | null;
  check_in_date: string | null;
  check_out_date: string | null;
  rate_per_night: number | null;
  booking_status: string | null;
  special_requests: string | null;
  remark: string;
  balance: number;
  transactions: FolioTx[];
}

const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

function fmtThaiLong(iso: string | null): string {
  if (!iso) return "-";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${THAI_MONTHS_FULL[m - 1]} ${y + 543}`;
}

function fmtThaiShort(iso: string | null): string {
  if (!iso) return "-";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y + 543}`;
}

function calcNights(cIn: string | null, cOut: string | null): number {
  if (!cIn || !cOut) return 1;
  return Math.max(1, Math.ceil((new Date(cOut).getTime() - new Date(cIn).getTime()) / 86400000));
}

function GuestFoliosContent({ user }: { user: DashboardUser }) {
  const canApprove = hasPermission(user.role, "folio:approve");
  const [folios, setFolios] = useState<Folio[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApprovalTx[]>([]);
  const [mode, setMode] = useState<"individual" | "group">("individual");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "CHECKED_IN" | "CHECKED_OUT">("ALL");
  const [selectedBookingId, setSelectedBookingId] = useState<number | null>(null);
  const [selectedFolioId, setSelectedFolioId] = useState<number | null>(null);
  const [printedAt, setPrintedAt] = useState("");

  // Post transaction state
  const [txCode, setTxCode] = useState("4003");
  const [txSignOverride, setTxSignOverride] = useState<-1 | 1>(-1);
  const [txAmount, setTxAmount] = useState("");
  const [txRemark, setTxRemark] = useState("");
  const [txMsg, setTxMsg] = useState("");
  const [txErr, setTxErr] = useState("");

  // Transfer transaction state
  const [transferTx, setTransferTx] = useState<FolioTx | null>(null);
  const [transferTargetFolioId, setTransferTargetFolioId] = useState("");

  // Group Folio state
  const [groupName, setGroupName] = useState("");
  const [groupDateRange, setGroupDateRange] = useState("");
  const [selectedGroupBookingIds, setSelectedGroupBookingIds] = useState<number[]>([]);

  useEffect(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    setPrintedAt(
      `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(
        now.getHours()
      )}:${pad(now.getMinutes())}`
    );
  }, []);

  const load = async () => {
    const res = await fetch("/api/folios?category=GUEST");
    if (res.ok) {
      const data = await res.json();
      const list = (data.folios || []) as Folio[];
      setFolios(list);
      setPendingApprovals(data.pendingApprovals || []);
      if (list.length > 0 && !selectedBookingId) {
        setSelectedBookingId(list[0].booking_id);
        setSelectedFolioId(list[0].id);
      }
    }
  };

  useEffect(() => {
    load();
  }, []);

  // Group folios by booking_id (one room stay = 1 Master + optional Sub #A, Sub #B...)
  const staysMap: Record<number, Folio[]> = {};
  for (const f of folios) {
    if (!f.booking_id) continue;
    if (!staysMap[f.booking_id]) staysMap[f.booking_id] = [];
    staysMap[f.booking_id].push(f);
  }

  const stays = Object.entries(staysMap)
    .map(([bkId, list]) => {
      const master = list.find((f) => f.folio_label === "Master") || list[0];
      return { bookingId: Number(bkId), master, allFolios: list };
    })
    .filter((s) => {
      const stOk = statusFilter === "ALL" || s.master.booking_status === statusFilter;
      const q = search.trim().toLowerCase();
      const qOk =
        !q ||
        (s.master.guest_name || s.master.account_name).toLowerCase().includes(q) ||
        (s.master.current_room_number || s.master.room_number).includes(q) ||
        s.master.folio_number.toLowerCase().includes(q);
      return stOk && qOk;
    });

  const activeStay = stays.find((s) => s.bookingId === selectedBookingId) || stays[0];
  const activeFolio =
    activeStay?.allFolios.find((f) => f.id === selectedFolioId) || activeStay?.master;

  const createSubFolio = async () => {
    if (!activeStay) return;
    const res = await fetch("/api/folios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_SUB_FOLIO",
        booking_id: activeStay.bookingId,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      await load();
      setSelectedFolioId(data.id);
    }
  };

  const postTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFolio) return;
    setTxErr("");
    setTxMsg("");
    const res = await fetch("/api/folios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "POST_TRANSACTION",
        folio_id: activeFolio.id,
        code: txCode,
        sign_override: txCode === "6001" ? txSignOverride : undefined,
        amount: Number(txAmount),
        remark: txRemark,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setTxErr(data.error || "ไม่สามารถบันทึกรายการได้");
    } else {
      if (data.approval_status === "PENDING_APPROVAL") {
        setTxMsg("บันทึกรายการแล้ว (สถานะ: รออนุมัติจากผู้จัดการงานส่วนหน้า)");
      } else {
        setTxMsg("บันทึกรายการเรียบร้อยแล้ว");
      }
      setTxAmount("");
      setTxRemark("");
      load();
    }
  };

  const handleApproveReject = async (txId: number, decision: "APPROVED" | "REJECTED") => {
    const res = await fetch("/api/folios", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tx_id: txId, decision }),
    });
    if (res.ok) load();
  };

  const submitTransferTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTx || !transferTargetFolioId) return;
    const res = await fetch("/api/folios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "TRANSFER_TRANSACTION",
        tx_id: transferTx.id,
        target_folio_id: Number(transferTargetFolioId),
      }),
    });
    if (res.ok) {
      setTransferTx(null);
      setTransferTargetFolioId("");
      load();
    }
  };

  const toggleGroupStay = (bkId: number) => {
    setSelectedGroupBookingIds((prev) =>
      prev.includes(bkId) ? prev.filter((id) => id !== bkId) : [...prev, bkId]
    );
  };

  const groupStays = stays.filter((s) => selectedGroupBookingIds.includes(s.bookingId));
  const groupTotal = groupStays.reduce((sum, s) => {
    const nights = calcNights(s.master.check_in_date, s.master.check_out_date);
    return sum + nights * Number(s.master.rate_per_night || 700);
  }, 0);

  return (
    <div className="space-y-5">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background: #ffffff !important;
          }
        }
      `}</style>

      {/* Top Controls (hidden on print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <ReceiptText className="w-6 h-6 text-[#DC2626]" />
            <span>Guest Folio &amp; Group Folio</span>
          </h1>
          <p className="text-sm text-stone-600">
            บันทึกค่าใช้จ่ายลูกค้า (Master Folio &amp; Sub-Folio) และพิมพ์แบบฟอร์ม A4 แนวตั้งได้ตลอดเวลา
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-white p-1 rounded-xl border border-stone-200">
            <button
              onClick={() => setMode("individual")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === "individual" ? "bg-[#991B1B] text-white" : "text-stone-600"
              }`}
            >
              Guest Folio (รายห้อง)
            </button>
            <button
              onClick={() => setMode("group")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                mode === "group" ? "bg-[#991B1B] text-white" : "text-stone-600"
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Group Folio (กรุ๊ป)
            </button>
          </div>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
          >
            <Printer className="w-4 h-4" /> พิมพ์ A4 แนวตั้ง
          </button>
        </div>
      </div>

      {/* Pending 6001 / 6002 Approvals for Front Office Manager */}
      {canApprove && pendingApprovals.length > 0 && (
        <div className="no-print bg-red-50 border border-red-200 rounded-2xl p-4 space-y-3">
          <div className="font-bold text-sm text-[#991B1B]">
            รายการ 6001 / 6002 รออนุมัติจากผู้จัดการงานส่วนหน้า ({pendingApprovals.length} รายการ)
          </div>
          <div className="space-y-2">
            {pendingApprovals.map((p) => (
              <div
                key={p.id}
                className="bg-white rounded-xl p-3 border border-red-200 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-[#991B1B]">{p.folio_number}</span>{" "}
                  (ห้อง {p.room_number} • {p.account_name}) —{" "}
                  <span className="font-semibold">{p.description}</span>{" "}
                  <strong className="text-[#991B1B]">฿{p.amount.toLocaleString()}</strong>
                  {p.remark ? ` (${p.remark})` : ""} • โดย {p.posted_by_name}
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => handleApproveReject(p.id, "APPROVED")}
                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> อนุมัติ (Approve)
                  </button>
                  <button
                    onClick={() => handleApproveReject(p.id, "REJECTED")}
                    className="px-3 py-1 rounded-lg border border-rose-300 text-rose-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> ไม่อนุมัติ
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODE 1: INDIVIDUAL GUEST FOLIO */}
      {mode === "individual" && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left Stay Selector (hidden on print) */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3 no-print">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาห้อง, ชื่อ, เลข Folio..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-xs"
              />
            </div>

            <div className="flex gap-1">
              {[
                { key: "ALL", label: "ทั้งหมด" },
                { key: "CHECKED_IN", label: "กำลังพัก" },
                { key: "CHECKED_OUT", label: "เช็คเอาท์แล้ว" },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setStatusFilter(t.key as "ALL" | "CHECKED_IN" | "CHECKED_OUT")}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    statusFilter === t.key
                      ? "bg-[#991B1B] text-white border-[#991B1B]"
                      : "bg-stone-50 text-stone-600 border-stone-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {stays.map((s) => {
                const selected = activeStay?.bookingId === s.bookingId;
                const totalBal = s.allFolios.reduce((sum, f) => sum + f.balance, 0);
                return (
                  <button
                    key={s.bookingId}
                    onClick={() => {
                      setSelectedBookingId(s.bookingId);
                      setSelectedFolioId(s.master.id);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                      selected
                        ? "border-[#991B1B] bg-red-50/70 ring-1 ring-[#991B1B]"
                        : "border-stone-200 hover:bg-stone-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[#991B1B]">
                        ห้อง {s.master.current_room_number || s.master.room_number}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                        {s.master.folio_number}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-stone-800 mt-0.5">
                      {s.master.guest_name || s.master.account_name}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-stone-500 mt-1">
                      <span>
                        {s.master.booking_status === "CHECKED_OUT" ? "เช็คเอาท์แล้ว" : "เข้าพักอยู่"}
                      </span>
                      <span
                        className={`font-bold ${
                          totalBal === 0 ? "text-emerald-700" : "text-amber-700"
                        }`}
                      >
                        ยอดคงเหลือ ฿{totalBal.toLocaleString()}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Folio Detail & Printable Form */}
          <div className="lg:col-span-8 space-y-4 print:col-span-12">
            {activeStay && activeFolio ? (
              <>
                {/* Sub-Folio Tabs + Post Transaction Bar (hidden on print) */}
                <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-4 no-print">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {activeStay.allFolios.map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setSelectedFolioId(f.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                            activeFolio.id === f.id
                              ? "bg-[#991B1B] text-white border-[#991B1B]"
                              : "bg-stone-50 text-stone-700 border-stone-200"
                          }`}
                        >
                          {f.folio_label} ({f.folio_number}) • ฿{f.balance.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={createSubFolio}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#991B1B] text-[#991B1B] text-xs font-semibold hover:bg-red-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> เพิ่ม Sub-Folio
                    </button>
                  </div>

                  {/* Transaction Posting Form */}
                  <form onSubmit={postTransaction} className="grid sm:grid-cols-12 gap-2 pt-2 border-t border-stone-100">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                        รหัสรายการ
                      </label>
                      <select
                        value={txCode}
                        onChange={(e) => setTxCode(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-stone-300 text-xs"
                      >
                        {FOLIO_TRANSACTION_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} {c.nameTh} (
                            {c.type === "CHARGE" ? "+" : c.type === "PAYMENT" ? "-" : c.type})
                          </option>
                        ))}
                      </select>
                      {txCode === "6001" && (
                        <div className="mt-1 flex gap-2 text-[11px]">
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="radio"
                              checked={txSignOverride === -1}
                              onChange={() => setTxSignOverride(-1)}
                            />
                            ลดยอด (-)
                          </label>
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="radio"
                              checked={txSignOverride === 1}
                              onChange={() => setTxSignOverride(1)}
                            />
                            เพิ่มยอด (+)
                          </label>
                        </div>
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                        จำนวนเงิน *
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        step="0.01"
                        value={txAmount}
                        onChange={(e) => setTxAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-2.5 py-2 rounded-lg border border-stone-300 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                        หมายเหตุ
                      </label>
                      <input
                        value={txRemark}
                        onChange={(e) => setTxRemark(e.target.value)}
                        placeholder="ระบุหมายเหตุ..."
                        className="w-full px-2.5 py-2 rounded-lg border border-stone-300 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-end">
                      <button
                        type="submit"
                        className="w-full py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        บันทึกรายการ
                      </button>
                    </div>
                  </form>
                  {txErr && <div className="text-xs text-rose-600">{txErr}</div>}
                  {txMsg && <div className="text-xs text-emerald-700 font-semibold">{txMsg}</div>}
                </div>

                {/* Official A4 Portrait Guest Folio Printable Sheet */}
                <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 sm:p-8 print:border-0 print:shadow-none print:p-0">
                  {/* Header matching PDF */}
                  <div className="flex items-start justify-between gap-4 pb-3">
                    <div className="flex items-start gap-3">
                      <img
                        src="/nora-vill-logo.png"
                        alt="Nora Vill Logo"
                        className="w-16 h-16 rounded-full object-contain shrink-0"
                      />
                      <div className="space-y-0.5">
                        <div className="text-xl font-bold text-[#7F1D1D] leading-tight">Nora Vill</div>
                        <div className="text-[11px] font-bold text-[#9A7B3E] uppercase tracking-wider">
                          PHATTHALUNG TECHNICAL COLLEGE
                        </div>
                        <div className="text-xs font-bold text-stone-800">
                          อาคารปฏิบัติการเรียนการสอนแผนกวิชาการโรงแรมและการท่องเที่ยว (โนราวิลล์)
                        </div>
                        <div className="text-[11px] text-stone-600">
                          248 ถนนราเมศวร์ ตำบลคูหาสวรรค์ อำเภอเมือง จังหวัดพัทลุง 93000 | Tel. 096 246 9986
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-1.5">
                      <div className="text-2xl font-bold text-[#7F1D1D]">Guest Folio</div>
                      <div className="inline-flex border border-[#7F1D1D] rounded overflow-hidden text-xs font-bold">
                        <span className="bg-[#7F1D1D] text-white px-3 py-1">Folio</span>
                        <span className="bg-white text-[#7F1D1D] px-3 py-1">
                          {activeFolio.folio_label}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t-[3px] border-[#7F1D1D]" />
                  <div className="border-t border-[#C89D54] mt-0.5 mb-4" />

                  {/* Two Info Boxes */}
                  <div className="grid grid-cols-12 gap-3 mb-4 text-xs">
                    <div className="col-span-7 border border-[#D6C7A9] bg-[#FFFDF7] p-3 space-y-2">
                      <div className="flex gap-2">
                        <span className="font-bold text-[#7F1D1D] shrink-0">Guest&apos;s name :</span>
                        <span className="border-b border-dotted border-stone-400 flex-1 font-semibold">
                          {activeFolio.guest_name || activeFolio.account_name}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <span className="font-bold text-[#7F1D1D] shrink-0">Room Rate :</span>
                        <span className="border-b border-dotted border-stone-400 flex-1">
                          {activeFolio.rate_per_night
                            ? `฿${Number(activeFolio.rate_per_night).toLocaleString()} / คืน`
                            : "-"}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <span className="font-bold text-[#7F1D1D] shrink-0">Remark :</span>
                        <span className="border-b border-dotted border-stone-400 flex-1">
                          {activeFolio.special_requests || activeFolio.remark || ""}
                        </span>
                      </div>
                    </div>

                    <div className="col-span-5 border border-[#D6C7A9] text-xs">
                      <div className="grid grid-cols-2 border-b border-[#D6C7A9]">
                        <div className="px-2.5 py-1.5 font-bold text-[#7F1D1D] bg-[#FFFDF7] border-r border-[#D6C7A9]">
                          Folio no.
                        </div>
                        <div className="px-2.5 py-1.5 font-mono font-bold">
                          {activeFolio.folio_number}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 border-b border-[#D6C7A9]">
                        <div className="px-2.5 py-1.5 font-bold text-[#7F1D1D] bg-[#FFFDF7] border-r border-[#D6C7A9]">
                          Room No. :
                        </div>
                        <div className="px-2.5 py-1.5 font-semibold">
                          {activeFolio.current_room_number || activeFolio.room_number}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 border-b border-[#D6C7A9]">
                        <div className="px-2.5 py-1.5 font-bold text-[#7F1D1D] bg-[#FFFDF7] border-r border-[#D6C7A9]">
                          Arrival :
                        </div>
                        <div className="px-2.5 py-1.5">
                          {fmtThaiShort(activeFolio.check_in_date)}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 border-b border-[#D6C7A9]">
                        <div className="px-2.5 py-1.5 font-bold text-[#7F1D1D] bg-[#FFFDF7] border-r border-[#D6C7A9]">
                          Departure :
                        </div>
                        <div className="px-2.5 py-1.5">
                          {fmtThaiShort(activeFolio.check_out_date)}
                        </div>
                      </div>
                      <div className="grid grid-cols-2">
                        <div className="px-2.5 py-1.5 font-bold text-[#7F1D1D] bg-[#FFFDF7] border-r border-[#D6C7A9]">
                          Cashier :
                        </div>
                        <div className="px-2.5 py-1.5 truncate">{user.full_name}</div>
                      </div>
                    </div>
                  </div>

                  {/* Transactions Table */}
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#7F1D1D] text-white">
                        <th className="py-2 px-2.5 border border-[#7F1D1D] w-24 text-center">Date</th>
                        <th className="py-2 px-2.5 border border-[#7F1D1D] w-16 text-center">Time</th>
                        <th className="py-2 px-2.5 border border-[#7F1D1D] w-16 text-center">No.</th>
                        <th className="py-2 px-2.5 border border-[#7F1D1D] text-left">Description</th>
                        <th className="py-2 px-2.5 border border-[#7F1D1D] w-28 text-right">Amount</th>
                        <th className="py-2 px-2 border border-[#7F1D1D] w-24 text-center no-print">
                          Transfer to
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeFolio.transactions.map((t, idx) => (
                        <tr key={t.id} className={idx % 2 === 0 ? "bg-[#FFFDF7]" : "bg-white"}>
                          <td className="py-1.5 px-2.5 border border-[#D6C7A9] text-center">
                            {fmtThaiShort(t.tx_date)}
                          </td>
                          <td className="py-1.5 px-2.5 border border-[#D6C7A9] text-center">
                            {t.tx_time}
                          </td>
                          <td className="py-1.5 px-2.5 border border-[#D6C7A9] text-center font-mono">
                            {t.code}
                          </td>
                          <td className="py-1.5 px-2.5 border border-[#D6C7A9]">
                            {t.description}
                            {t.remark ? <span className="text-stone-500"> — {t.remark}</span> : ""}
                            {t.approval_status === "PENDING_APPROVAL" && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                รออนุมัติ
                              </span>
                            )}
                            {t.approval_status === "REJECTED" && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                ไม่อนุมัติ
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-1.5 px-2.5 border border-[#D6C7A9] text-right font-mono font-semibold ${
                              t.amount < 0 ? "text-emerald-700" : "text-stone-900"
                            }`}
                          >
                            {t.amount < 0
                              ? `-${Math.abs(t.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                              : t.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-1 px-1.5 border border-[#D6C7A9] text-center no-print">
                            <button
                              type="button"
                              onClick={() => {
                                setTransferTx(t);
                                setTransferTargetFolioId("");
                              }}
                              className="px-2 py-0.5 rounded border border-red-200 text-[#991B1B] text-[10px] font-semibold hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowRightLeft className="w-3 h-3" /> ย้าย
                            </button>
                          </td>
                        </tr>
                      ))}
                      {/* Pad empty rows to keep A4 form clean */}
                      {Array.from({ length: Math.max(0, 10 - activeFolio.transactions.length) }).map(
                        (_, i) => (
                          <tr key={`empty-${i}`} className="h-7">
                            <td className="border border-[#D6C7A9]" />
                            <td className="border border-[#D6C7A9]" />
                            <td className="border border-[#D6C7A9]" />
                            <td className="border border-[#D6C7A9]" />
                            <td className="border border-[#D6C7A9]" />
                            <td className="border border-[#D6C7A9] no-print" />
                          </tr>
                        )
                      )}
                      <tr className="bg-[#FFFDF7] font-bold text-sm">
                        <td
                          colSpan={4}
                          className="py-2 px-3 border border-[#7F1D1D] text-right text-[#7F1D1D]"
                        >
                          Balance :
                        </td>
                        <td className="py-2 px-2.5 border border-[#7F1D1D] text-right font-mono text-[#7F1D1D]">
                          {activeFolio.balance.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Liability & Signature */}
                  <div className="grid grid-cols-12 gap-6 mt-6 items-end">
                    <div className="col-span-7 bg-[#FFFDF7] border-l-4 border-[#9A7B3E] p-3 text-[10px] text-stone-700 leading-relaxed">
                      I agree that my liability for this is not waived and agree to be held
                      personally liable in the event that the indicated person, company or
                      association fails to pay for any part of or the entire amount of these
                      charges.
                    </div>
                    <div className="col-span-5 text-center pt-6">
                      <div className="border-t border-dashed border-stone-500 pt-1 text-xs font-bold text-[#7F1D1D]">
                        Guest&apos;s Signature
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="mt-8 pt-2 border-t border-[#C89D54] flex justify-between text-[10px] text-stone-600">
                    <div>
                      Printed on: {printedAt} &nbsp;&nbsp; Printed by: {user.full_name}
                    </div>
                    <div>Nora Vill — Phatthalung Technical College</div>
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-400">
                ยังไม่มีรายการ Guest Folio (ระบบจะสร้าง Master Folio อัตโนมัติเมื่อลูกค้าเช็กอิน)
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 2: GROUP FOLIO */}
      {mode === "group" && (
        <div className="space-y-5">
          {/* Group Builder Controls (hidden on print) */}
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4 no-print">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ชื่อกรุ๊ป / รายชื่อผู้เข้าพักของ :
                </label>
                <input
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="เช่น คณะดูงานวิทยาลัยเทคนิค / อบจ.พัทลุง"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ระหว่างวันที่ :
                </label>
                <input
                  value={groupDateRange}
                  onChange={(e) => setGroupDateRange(e.target.value)}
                  placeholder="เช่น 1 - 4 กันยายน 2569"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-stone-600 mb-2">
                เลือกห้องพักที่ต้องการรวมใน Group Folio ({selectedGroupBookingIds.length} ห้อง):
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-48 overflow-y-auto">
                {stays.map((s) => {
                  const checked = selectedGroupBookingIds.includes(s.bookingId);
                  return (
                    <button
                      key={s.bookingId}
                      type="button"
                      onClick={() => toggleGroupStay(s.bookingId)}
                      className={`p-2.5 rounded-xl border text-left text-xs flex items-center gap-2 cursor-pointer ${
                        checked
                          ? "border-[#991B1B] bg-red-50 text-[#991B1B]"
                          : "border-stone-200 bg-stone-50 text-stone-700"
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 shrink-0" />
                      )}
                      <div className="truncate">
                        <div className="font-bold">
                          ห้อง {s.master.current_room_number || s.master.room_number}
                        </div>
                        <div className="truncate">{s.master.guest_name}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Official Printable Group Folio (matching PDF Page 1) */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 sm:p-8 print:border-0 print:shadow-none print:p-0">
            <div className="flex items-center gap-3 pb-3">
              <img
                src="/nora-vill-logo.png"
                alt="Nora Vill Logo"
                className="w-16 h-16 rounded-full object-contain shrink-0"
              />
              <div>
                <div className="text-lg font-bold text-[#7F1D1D]">
                  อาคารปฏิบัติการเรียนการสอนแผนกวิชาการโรงแรมและการท่องเที่ยว (โนราวิลล์)
                </div>
                <div className="text-xs text-stone-600">
                  248 ถนนราเมศวร์ ตำบลคูหาสวรรค์ อำเภอเมือง จังหวัดพัทลุง
                </div>
              </div>
            </div>

            <div className="border-t-[3px] border-[#7F1D1D]" />
            <div className="border-t border-[#C89D54] mt-0.5 mb-4" />

            <div className="flex items-start gap-6 mb-4">
              <div className="text-3xl font-bold text-[#7F1D1D]">FOLIO</div>
              <div className="flex-1 text-xs space-y-2">
                <div className="flex gap-2">
                  <span className="font-bold text-stone-700 shrink-0">รายชื่อผู้เข้าพักของ :</span>
                  <span className="border-b border-dotted border-stone-500 flex-1 font-semibold">
                    {groupName}
                  </span>
                </div>
                <div className="flex gap-2">
                  <span className="font-bold text-stone-700 shrink-0">ระหว่างวันที่ :</span>
                  <span className="border-b border-dotted border-stone-500 flex-1 font-semibold">
                    {groupDateRange}
                  </span>
                </div>
              </div>
            </div>

            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#7F1D1D] text-white">
                  <th className="py-2 px-2 border border-[#7F1D1D] text-center w-12">ลำดับที่</th>
                  <th className="py-2 px-2 border border-[#7F1D1D] text-left">ชื่อ - นามสกุล</th>
                  <th className="py-2 px-2 border border-[#7F1D1D] text-center w-20">หมายเลขห้องพัก</th>
                  <th className="py-2 px-2 border border-[#7F1D1D] text-center w-28">วันที่เข้าพัก</th>
                  <th className="py-2 px-2 border border-[#7F1D1D] text-center w-28">วันที่ออก</th>
                  <th className="py-2 px-2 border border-[#7F1D1D] text-center w-16">รวมพัก (คืน)</th>
                  <th className="py-2 px-2 border border-[#7F1D1D] text-right w-20">ราคา/ห้อง/คืน</th>
                  <th className="py-2 px-2 border border-[#7F1D1D] text-right w-20">ราคารวม</th>
                  <th className="py-2 px-2 border border-[#7F1D1D] text-left w-24">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody>
                {groupStays.map((s, idx) => {
                  const nights = calcNights(s.master.check_in_date, s.master.check_out_date);
                  const rate = Number(s.master.rate_per_night || 700);
                  const rowTotal = nights * rate;
                  return (
                    <tr key={s.bookingId} className={idx % 2 === 0 ? "bg-[#FFFDF7]" : "bg-white"}>
                      <td className="py-2 px-2 border border-[#D6C7A9] text-center">{idx + 1}</td>
                      <td className="py-2 px-2 border border-[#D6C7A9] font-medium whitespace-pre-line">
                        {(() => {
                          try {
                            const arr = s.master.guest_names_json
                              ? (JSON.parse(s.master.guest_names_json) as string[])
                              : [];
                            return arr.length > 0 ? arr.join("\n") : s.master.guest_name;
                          } catch {
                            return s.master.guest_name;
                          }
                        })()}
                      </td>
                      <td className="py-2 px-2 border border-[#D6C7A9] text-center font-semibold">
                        {s.master.current_room_number || s.master.room_number}
                      </td>
                      <td className="py-2 px-2 border border-[#D6C7A9] text-center">
                        {fmtThaiLong(s.master.check_in_date)}
                      </td>
                      <td className="py-2 px-2 border border-[#D6C7A9] text-center">
                        {fmtThaiLong(s.master.check_out_date)}
                      </td>
                      <td className="py-2 px-2 border border-[#D6C7A9] text-center">{nights}</td>
                      <td className="py-2 px-2 border border-[#D6C7A9] text-right">
                        {rate.toLocaleString()}
                      </td>
                      <td className="py-2 px-2 border border-[#D6C7A9] text-right font-semibold">
                        {rowTotal.toLocaleString()}
                      </td>
                      <td className="py-2 px-2 border border-[#D6C7A9]">
                        {s.master.special_requests || ""}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-[#FFFDF7] font-bold">
                  <td
                    colSpan={7}
                    className="py-2.5 px-3 border border-[#7F1D1D] text-right text-[#7F1D1D]"
                  >
                    รวมเป็นเงินทั้งสิ้น (บาท)
                  </td>
                  <td className="py-2.5 px-2 border border-[#7F1D1D] text-right text-[#7F1D1D]">
                    {groupTotal.toLocaleString()}
                  </td>
                  <td className="border border-[#7F1D1D]" />
                </tr>
              </tbody>
            </table>

            <div className="grid grid-cols-2 gap-12 mt-12 text-center text-xs">
              <div>
                <div className="border-t border-dashed border-stone-500 pt-1.5 font-bold text-[#7F1D1D]">
                  ผู้จัดทำ / พนักงานต้อนรับ
                </div>
                <div className="text-stone-500 mt-1">วันที่ ........ / ........ / ............</div>
              </div>
              <div>
                <div className="border-t border-dashed border-stone-500 pt-1.5 font-bold text-[#7F1D1D]">
                  ผู้ตรวจสอบ / หัวหน้าแผนก
                </div>
                <div className="text-stone-500 mt-1">วันที่ ........ / ........ / ............</div>
              </div>
            </div>

            <div className="mt-10 pt-2 border-t border-[#C89D54] flex justify-between text-[10px] text-stone-600">
              <div>Nora Vill — Phatthalung Technical College</div>
              <div>Printed on: {printedAt} • By: {user.full_name}</div>
            </div>
          </div>
        </div>
      )}
      {/* Transfer Transaction Modal */}
      {transferTx && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setTransferTx(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B]">
              Transfer to — ย้ายรายการไป Folio ห้องอื่น
            </h2>
            <div className="text-xs bg-stone-50 p-3 rounded-xl border border-stone-200">
              <div className="font-semibold">{transferTx.description}</div>
              <div className="text-[#991B1B] font-bold mt-0.5">
                จำนวนเงิน: ฿{transferTx.amount.toLocaleString()}
              </div>
            </div>
            <form onSubmit={submitTransferTx} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  เลือกห้อง / Folio ปลายทาง *
                </label>
                <select
                  required
                  value={transferTargetFolioId}
                  onChange={(e) => setTransferTargetFolioId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  <option value="">-- เลือก Folio ปลายทาง --</option>
                  {folios
                    .filter((f) => f.id !== activeFolio?.id)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        ห้อง {f.current_room_number || f.room_number} • {f.folio_label} ({f.folio_number}) — {f.guest_name || f.account_name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferTx(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  ยืนยันย้ายรายการ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GuestFoliosPage() {
  return <DashboardShell>{(user) => <GuestFoliosContent user={user} />}</DashboardShell>;
}
