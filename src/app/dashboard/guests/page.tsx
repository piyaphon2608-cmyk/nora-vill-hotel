"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import { UserSearch, Search, Users, History } from "lucide-react";

interface Booking {
  id: number;
  booking_code: string;
  guest_name: string;
  guest_phone: string;
  guest_email: string;
  customer_type: string;
  room_number: string | null;
  room_type_name: string;
  check_in_date: string;
  check_out_date: string;
  total_amount: number;
  status: string;
}

interface GuestUser {
  id: number;
  username: string;
  full_name: string;
  phone: string;
  email: string;
  is_active: number;
  created_at: string;
}

function GuestsContent() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [guestUsers, setGuestUsers] = useState<GuestUser[]>([]);
  const [tab, setTab] = useState<"history" | "accounts">("history");
  const [q, setQ] = useState("");

  useEffect(() => {
    fetch("/api/bookings")
      .then((r) => (r.ok ? r.json() : { bookings: [], guestUsers: [] }))
      .then((d) => {
        setBookings(d.bookings || []);
        setGuestUsers(d.guestUsers || []);
      });
  }, []);

  const term = q.trim().toLowerCase();
  const filteredBookings = bookings.filter((b) => {
    if (!term) return true;
    return (
      b.guest_name.toLowerCase().includes(term) ||
      b.guest_phone.includes(term) ||
      b.booking_code.toLowerCase().includes(term)
    );
  });

  const filteredGuests = guestUsers.filter((g) => {
    if (!term) return true;
    return (
      g.full_name.toLowerCase().includes(term) ||
      g.username.toLowerCase().includes(term) ||
      (g.phone || "").includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <UserSearch className="w-6 h-6 text-[#DC2626]" />
            <span>7. ข้อมูลและประวัติลูกค้าผู้เข้าพัก</span>
          </h1>
          <p className="text-sm text-stone-600">
            ค้นหาชื่อ เบอร์โทรศัพท์ ประวัติการจอง และบัญชีลูกค้าผู้เข้าพัก (แยกออกจากบุคลากร)
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหาชื่อลูกค้า หรือเบอร์โทร..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab("history")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
            tab === "history"
              ? "bg-[#991B1B] text-white border-[#991B1B]"
              : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
          }`}
        >
          <History className="w-4 h-4" />
          <span>ประวัติการจองและเข้าพัก ({filteredBookings.length})</span>
        </button>
        <button
          onClick={() => setTab("accounts")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
            tab === "accounts"
              ? "bg-[#991B1B] text-white border-[#991B1B]"
              : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
          }`}
        >
          <Users className="w-4 h-4" />
          <span>บัญชีลูกค้าผู้เข้าพัก ({filteredGuests.length})</span>
        </button>
      </div>

      {tab === "history" ? (
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
              <tr>
                <th className="py-3 px-4">ชื่อผู้เข้าพัก</th>
                <th className="py-3 px-4">เบอร์โทรศัพท์</th>
                <th className="py-3 px-4">ประเภทสิทธิ์</th>
                <th className="py-3 px-4">รหัสจอง / ห้อง</th>
                <th className="py-3 px-4">ช่วงเข้าพัก</th>
                <th className="py-3 px-4">ยอดรวม</th>
                <th className="py-3 px-4">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredBookings.map((b) => (
                <tr key={b.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-3 px-4 font-semibold">{b.guest_name}</td>
                  <td className="py-3 px-4 font-mono text-xs">{b.guest_phone}</td>
                  <td className="py-3 px-4 text-xs">
                    {b.customer_type === "OVEC_TEACHER" ? "ข้าราชการครู สอศ." : "บุคคลทั่วไป"}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <span className="font-mono font-bold text-[#991B1B]">{b.booking_code}</span>{" "}
                    • {b.room_number ? `ห้อง ${b.room_number}` : b.room_type_name}
                  </td>
                  <td className="py-3 px-4 text-xs text-stone-600">
                    {b.check_in_date} → {b.check_out_date}
                  </td>
                  <td className="py-3 px-4 font-bold text-[#991B1B]">
                    ฿{b.total_amount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-xs">{b.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
              <tr>
                <th className="py-3 px-4">ชื่อผู้ใช้</th>
                <th className="py-3 px-4">ชื่อ-นามสกุล ลูกค้า</th>
                <th className="py-3 px-4">เบอร์โทรศัพท์</th>
                <th className="py-3 px-4">อีเมล</th>
                <th className="py-3 px-4">วันที่ลงทะเบียน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredGuests.map((g) => (
                <tr key={g.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-3 px-4 font-mono text-xs font-bold text-[#991B1B]">
                    {g.username}
                  </td>
                  <td className="py-3 px-4 font-semibold">{g.full_name}</td>
                  <td className="py-3 px-4 font-mono text-xs">{g.phone || "-"}</td>
                  <td className="py-3 px-4 text-xs text-stone-600">{g.email || "-"}</td>
                  <td className="py-3 px-4 text-xs text-stone-500">{g.created_at}</td>
                </tr>
              ))}
              {filteredGuests.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-stone-400">
                    ไม่พบบัญชีลูกค้าผู้เข้าพัก
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function GuestsPage() {
  return <DashboardShell>{() => <GuestsContent />}</DashboardShell>;
}
