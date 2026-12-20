"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DashboardShell from "@/components/DashboardShell";
import { CalendarDays, BedDouble, AlertCircle } from "lucide-react";

interface Booking {
  id: number;
  booking_code: string;
  room_id: number | null;
  room_number: string | null;
  room_type_name: string;
  guest_name: string;
  check_in_date: string;
  check_out_date: string;
  status: string;
}

function CalendarContent() {
  const [bookings, setBookings] = useState<Booking[]>([]);

  useEffect(() => {
    fetch("/api/bookings")
      .then((r) => (r.ok ? r.json() : { bookings: [] }))
      .then((d) => setBookings(d.bookings || []));
  }, []);

  const activeBookings = bookings.filter((b) => b.status !== "CANCELLED");
  const unassigned = activeBookings.filter((b) => !b.room_id);
  const assigned = activeBookings.filter((b) => b.room_id);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
          <CalendarDays className="w-6 h-6 text-[#DC2626]" />
          <span>2. ปฏิทินห้องพัก</span>
        </h1>
        <p className="text-sm text-stone-600">
          ดูห้องที่ถูกจอง วันเข้าพัก วันออก และรายการจองที่รอจัดสรรหมายเลขห้อง
        </p>
      </div>

      {/* Unassigned Queue */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-amber-900 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-amber-600" />
            <span>รายการรอจัดสรรหมายเลขห้อง ({unassigned.length} รายการ)</span>
          </h2>
          <Link
            href="/dashboard/bookings"
            className="text-xs font-semibold text-[#991B1B] hover:underline"
          >
            ไปหน้าจัดสรรห้อง →
          </Link>
        </div>
        {unassigned.length === 0 ? (
          <div className="text-xs text-amber-800">ทุกรายการจองได้รับการกำหนดหมายเลขห้องแล้ว</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {unassigned.map((b) => (
              <div key={b.id} className="bg-white rounded-xl p-3.5 border border-amber-200 text-xs space-y-1">
                <div className="font-mono font-bold text-[#991B1B]">{b.booking_code}</div>
                <div className="font-semibold text-stone-800">{b.guest_name}</div>
                <div className="text-stone-600">{b.room_type_name}</div>
                <div className="text-stone-500">
                  {b.check_in_date} → {b.check_out_date}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Calendar Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <div className="p-4 border-b border-stone-200 font-bold text-[#991B1B] flex items-center gap-2">
          <BedDouble className="w-5 h-5" />
          <span>ตารางห้องที่ถูกจอง ({assigned.length} รายการ)</span>
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">ห้องพัก</th>
              <th className="py-3 px-4">ประเภท</th>
              <th className="py-3 px-4">รหัสจอง</th>
              <th className="py-3 px-4">ผู้เข้าพัก</th>
              <th className="py-3 px-4">วันเข้าพัก</th>
              <th className="py-3 px-4">วันออก</th>
              <th className="py-3 px-4">สถานะ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {assigned.map((b) => (
              <tr key={b.id} className="hover:bg-[#FAFAFA]">
                <td className="py-3 px-4 font-bold text-[#991B1B]">ห้อง {b.room_number}</td>
                <td className="py-3 px-4 text-xs text-stone-600">{b.room_type_name}</td>
                <td className="py-3 px-4 font-mono text-xs">{b.booking_code}</td>
                <td className="py-3 px-4 font-medium">{b.guest_name}</td>
                <td className="py-3 px-4 text-xs font-semibold text-emerald-700">
                  {b.check_in_date}
                </td>
                <td className="py-3 px-4 text-xs font-semibold text-rose-700">
                  {b.check_out_date}
                </td>
                <td className="py-3 px-4 text-xs">{b.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function CalendarPage() {
  return <DashboardShell>{() => <CalendarContent />}</DashboardShell>;
}
