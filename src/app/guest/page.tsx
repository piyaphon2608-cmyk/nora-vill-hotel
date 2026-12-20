"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Calendar, LogOut, Plus, XCircle } from "lucide-react";

interface Booking {
  id: number;
  booking_code: string;
  room_number: string;
  room_type_name: string;
  check_in_date: string;
  check_out_date: string;
  total_amount: number;
  status: string;
  payment_status: string;
  special_requests: string;
}

const STATUS_TH: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "รอการยืนยัน", cls: "bg-amber-100 text-amber-800" },
  CONFIRMED: { label: "ยืนยันแล้ว", cls: "bg-emerald-100 text-emerald-800" },
  CHECKED_IN: { label: "เข้าพักอยู่", cls: "bg-sky-100 text-sky-800" },
  CHECKED_OUT: { label: "เช็คเอาท์แล้ว", cls: "bg-stone-200 text-stone-700" },
  CANCELLED: { label: "ยกเลิกแล้ว", cls: "bg-rose-100 text-rose-700" },
};

export default function GuestPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ full_name: string; role: string } | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    const meRes = await fetch("/api/auth/me");
    if (!meRes.ok) {
      router.push("/login");
      return;
    }
    const meData = await meRes.json();
    setUser(meData.user);

    const bRes = await fetch("/api/bookings");
    if (bRes.ok) {
      const bData = await bRes.json();
      setBookings(bData.bookings || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCancel = async (id: number) => {
    if (!confirm("ยืนยันการยกเลิกการจองนี้?")) return;
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "CANCELLED" }),
    });
    if (res.ok) {
      loadData();
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-stone-500">
        กำลังโหลดข้อมูล...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <header className="bg-[#991B1B] text-white border-b border-[#DC2626]/30">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-bold">
            <Building2 className="w-5 h-5 text-[#DC2626]" />
            <span>โรงแรมโนราวิลล์ — พอร์ทัลผู้เข้าพัก</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden sm:inline text-stone-200">{user?.full_name}</span>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              ออกจากระบบ
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#991B1B]">รายการจองห้องพักของฉัน</h1>
            <p className="text-sm text-stone-600">
              ตรวจสอบสถานะการจองและการชำระเงินของคุณได้ที่นี่
            </p>
          </div>
          <Link
            href="/#rooms"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D]"
          >
            <Plus className="w-4 h-4" />
            จองห้องพักเพิ่ม
          </Link>
        </div>

        {bookings.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
            ยังไม่มีรายการจองห้องพักในบัญชีของคุณ
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => {
              const st = STATUS_TH[b.status] || { label: b.status, cls: "bg-stone-100" };
              return (
                <div
                  key={b.id}
                  className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                        {b.booking_code}
                      </span>
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${st.cls}`}>
                        {st.label}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          b.payment_status === "PAID"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                      >
                        {b.payment_status === "PAID" ? "ชำระเงินแล้ว" : "รอชำระเงิน"}
                      </span>
                    </div>
                    <div className="text-lg font-bold text-[#991B1B]">
                      ห้อง {b.room_number} — {b.room_type_name}
                    </div>
                    <div className="text-sm text-stone-600 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#DC2626]" />
                      <span>
                        {b.check_in_date} ถึง {b.check_out_date}
                      </span>
                    </div>
                    {b.special_requests && (
                      <div className="text-xs text-stone-500">
                        หมายเหตุ: {b.special_requests}
                      </div>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2">
                    <div className="text-xl font-bold text-[#991B1B]">
                      ฿{b.total_amount.toLocaleString()}
                    </div>
                    {b.status === "PENDING" && (
                      <button
                        onClick={() => handleCancel(b.id)}
                        className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        ยกเลิกการจอง
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
