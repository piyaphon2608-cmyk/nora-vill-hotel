"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import { Wallet, Printer, CheckCircle2, X } from "lucide-react";

interface Payment {
  id: number;
  booking_id: number;
  booking_code: string;
  guest_name: string;
  room_number: string;
  amount: number;
  method: string;
  reference_no: string;
  recorded_by_name: string;
  paid_at: string;
}

interface UnpaidBooking {
  id: number;
  booking_code: string;
  guest_name: string;
  room_number: string;
  room_type_name: string;
  total_amount: number;
  check_in_date: string;
  check_out_date: string;
}

const METHOD_TH: Record<string, string> = {
  CASH: "เงินสด",
  QR_PROMPTPAY: "QR พร้อมเพย์",
  TRANSFER: "โอนผ่านธนาคาร",
  CREDIT_CARD: "บัตรเครดิต/เดบิต",
};

function FinanceContent({ user }: { user: DashboardUser }) {
  const canManage = hasPermission(user.role, "finance:manage");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [unpaid, setUnpaid] = useState<UnpaidBooking[]>([]);
  const [payTarget, setPayTarget] = useState<UnpaidBooking | null>(null);
  const [method, setMethod] = useState("QR_PROMPTPAY");
  const [refNo, setRefNo] = useState("");
  const [receipt, setReceipt] = useState<Payment | null>(null);

  const load = async () => {
    const res = await fetch("/api/payments");
    if (res.ok) {
      const data = await res.json();
      setPayments(data.payments || []);
      setUnpaid(data.unpaidBookings || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        booking_id: payTarget.id,
        amount: payTarget.total_amount,
        method,
        reference_no: refNo,
      }),
    });
    if (res.ok) {
      setPayTarget(null);
      setRefNo("");
      load();
    }
  };

  const totalRevenue = payments.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <Wallet className="w-6 h-6 text-[#DC2626]" />
            <span>การเงิน บัญชี และใบเสร็จรับเงิน</span>
          </h1>
          <p className="text-sm text-stone-600">
            บันทึกการรับชำระเงิน ตรวจสอบรายการค้างชำระ และพิมพ์ใบเสร็จรับเงิน
          </p>
        </div>
        <div className="bg-white px-5 py-3 rounded-2xl border border-stone-200 shadow-sm text-right">
          <div className="text-xs text-stone-500">ยอดรายรับรวมในระบบ</div>
          <div className="text-2xl font-bold text-[#991B1B]">
            ฿{totalRevenue.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Unpaid Bookings */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto no-print">
        <div className="p-4 border-b border-stone-200 font-bold text-[#991B1B]">
          รายการจองที่รอชำระเงิน ({unpaid.length} รายการ)
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">รหัสจอง</th>
              <th className="py-3 px-4">ผู้เข้าพัก</th>
              <th className="py-3 px-4">ห้อง</th>
              <th className="py-3 px-4">วันที่เข้าพัก</th>
              <th className="py-3 px-4">ยอดชำระ</th>
              {canManage && <th className="py-3 px-4 text-right">ดำเนินการ</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {unpaid.map((u) => (
              <tr key={u.id}>
                <td className="py-3 px-4 font-mono text-xs font-bold text-[#991B1B]">
                  {u.booking_code}
                </td>
                <td className="py-3 px-4 font-medium">{u.guest_name}</td>
                <td className="py-3 px-4">ห้อง {u.room_number}</td>
                <td className="py-3 px-4 text-xs text-stone-600">
                  {u.check_in_date} → {u.check_out_date}
                </td>
                <td className="py-3 px-4 font-bold text-amber-700">
                  ฿{u.total_amount.toLocaleString()}
                </td>
                {canManage && (
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => setPayTarget(u)}
                      className="px-3 py-1.5 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> รับชำระเงิน
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {unpaid.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-stone-400">
                  ไม่มีรายการค้างชำระ
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Payment History */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto no-print">
        <div className="p-4 border-b border-stone-200 font-bold text-[#991B1B]">
          ประวัติการรับชำระเงินและใบเสร็จ
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">รหัสจอง</th>
              <th className="py-3 px-4">ผู้เข้าพัก</th>
              <th className="py-3 px-4">ช่องทาง</th>
              <th className="py-3 px-4">เลขอ้างอิง</th>
              <th className="py-3 px-4">จำนวนเงิน</th>
              <th className="py-3 px-4">ผู้รับเงิน</th>
              <th className="py-3 px-4 text-right">ใบเสร็จ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="py-3 px-4 font-mono text-xs font-bold text-[#991B1B]">
                  {p.booking_code}
                </td>
                <td className="py-3 px-4">
                  {p.guest_name} (ห้อง {p.room_number})
                </td>
                <td className="py-3 px-4 text-xs">{METHOD_TH[p.method] || p.method}</td>
                <td className="py-3 px-4 font-mono text-xs text-stone-500">
                  {p.reference_no || "-"}
                </td>
                <td className="py-3 px-4 font-bold text-emerald-700">
                  ฿{p.amount.toLocaleString()}
                </td>
                <td className="py-3 px-4 text-xs text-stone-600">{p.recorded_by_name}</td>
                <td className="py-3 px-4 text-right">
                  <button
                    onClick={() => setReceipt(p)}
                    className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> พิมพ์ใบเสร็จ
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Record Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setPayTarget(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-2">บันทึกการรับชำระเงิน</h2>
            <p className="text-xs text-stone-500 mb-4">
              รหัสจอง {payTarget.booking_code} • {payTarget.guest_name} • ยอด{" "}
              <span className="font-bold text-[#991B1B]">
                ฿{payTarget.total_amount.toLocaleString()}
              </span>
            </p>
            <form onSubmit={submitPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  วิธีการชำระเงิน
                </label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  <option value="QR_PROMPTPAY">QR พร้อมเพย์</option>
                  <option value="TRANSFER">โอนผ่านธนาคาร</option>
                  <option value="CASH">เงินสด</option>
                  <option value="CREDIT_CARD">บัตรเครดิต/เดบิต</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  เลขอ้างอิงสลิป / หมายเหตุ
                </label>
                <input
                  value={refNo}
                  onChange={(e) => setRefNo(e.target.value)}
                  placeholder="เช่น PP-123456"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayTarget(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  ยืนยันรับเงิน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-8 shadow-2xl relative space-y-4">
            <button
              onClick={() => setReceipt(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 no-print cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="text-center border-b border-stone-200 pb-4 flex flex-col items-center gap-1.5">
              <img
                src="/nora-vill-logo.png"
                alt="Nora Vill Logo"
                className="w-14 h-14 rounded-full object-contain"
              />
              <div className="font-bold text-lg text-[#991B1B]">
                โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง
              </div>
              <div className="text-xs text-stone-500">ใบเสร็จรับเงิน / Receipt</div>
            </div>
            <div className="text-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-stone-500">เลขที่ใบเสร็จ:</span>
                <span className="font-mono font-bold">RCP-{String(receipt.id).padStart(5, "0")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">รหัสการจอง:</span>
                <span className="font-mono">{receipt.booking_code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">ผู้เข้าพัก:</span>
                <span>{receipt.guest_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">ห้องพัก:</span>
                <span>ห้อง {receipt.room_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">ชำระโดย:</span>
                <span>{METHOD_TH[receipt.method] || receipt.method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">วันที่ชำระ:</span>
                <span>{receipt.paid_at}</span>
              </div>
            </div>
            <div className="border-t border-stone-200 pt-3 flex justify-between items-center">
              <span className="font-bold text-stone-700">ยอดชำระทั้งสิ้น</span>
              <span className="text-xl font-bold text-[#991B1B]">
                ฿{receipt.amount.toLocaleString()}
              </span>
            </div>
            <div className="text-xs text-stone-500 pt-2">
              ผู้รับเงิน: {receipt.recorded_by_name}
            </div>
            <div className="flex justify-end gap-2 pt-3 no-print">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> พิมพ์ใบเสร็จ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FinancePage() {
  return <DashboardShell>{(user) => <FinanceContent user={user} />}</DashboardShell>;
}
