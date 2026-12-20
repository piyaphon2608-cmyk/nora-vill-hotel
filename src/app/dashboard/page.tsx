"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission, ROLE_LABELS } from "@/lib/rbac";
import { normalizeRoomStatus } from "@/lib/roomStatus";
import {
  BedDouble,
  CalendarCheck,
  Sparkles,
  Wallet,
  GraduationCap,
  Users,
  ArrowRight,
} from "lucide-react";

interface OverviewData {
  rooms: Array<{ id: number; status: string }>;
  bookings: Array<{ id: number; status: string; total_amount: number; payment_status: string }>;
  payments: Array<{ amount: number }>;
  training: Array<{ id: number; status: string }>;
}

function OverviewContent({ user }: { user: DashboardUser }) {
  const [data, setData] = useState<OverviewData>({
    rooms: [],
    bookings: [],
    payments: [],
    training: [],
  });

  useEffect(() => {
    const load = async () => {
      const [rRes, bRes, pRes, tRes] = await Promise.all([
        fetch("/api/rooms"),
        hasPermission(user.role, "bookings:view") ? fetch("/api/bookings") : Promise.resolve(null),
        hasPermission(user.role, "finance:view") ? fetch("/api/payments") : Promise.resolve(null),
        hasPermission(user.role, "training:view") ? fetch("/api/training") : Promise.resolve(null),
      ]);

      const roomsData = rRes.ok ? await rRes.json() : { rooms: [] };
      const bookingsData = bRes && bRes.ok ? await bRes.json() : { bookings: [] };
      const paymentsData = pRes && pRes.ok ? await pRes.json() : { payments: [] };
      const trainingData = tRes && tRes.ok ? await tRes.json() : { logs: [] };

      setData({
        rooms: roomsData.rooms || [],
        bookings: bookingsData.bookings || [],
        payments: paymentsData.payments || [],
        training: trainingData.logs || [],
      });
    };
    load();
  }, [user.role]);

  const totalRooms = data.rooms.length;
  const availableRooms = data.rooms.filter((r) => normalizeRoomStatus(r.status) === "VC").length;
  const occupiedRooms = data.rooms.filter((r) => {
    const code = normalizeRoomStatus(r.status);
    return code === "i/h" || code === "OC" || code === "OD";
  }).length;
  const dirtyOrMaint = data.rooms.filter((r) => {
    const code = normalizeRoomStatus(r.status);
    return code === "VD" || code === "c/o" || code === "OOO";
  }).length;
  const activeBookings = data.bookings.filter(
    (b) => b.status === "PENDING" || b.status === "CONFIRMED" || b.status === "CHECKED_IN"
  ).length;
  const totalRevenue = data.payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingTraining = data.training.filter((t) => t.status === "SUBMITTED").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B]">
            สวัสดี, {user.full_name}
          </h1>
          <p className="text-sm text-stone-600">
            บทบาทของคุณ: <span className="font-semibold">{ROLE_LABELS[user.role]}</span> •{" "}
            {user.department || "โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง"}
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="flex items-center justify-between text-stone-500 text-xs font-semibold">
            <span>ห้องพักทั้งหมด / ว่าง</span>
            <BedDouble className="w-4 h-4 text-[#991B1B]" />
          </div>
          <div className="text-2xl font-bold text-[#991B1B] mt-2">
            {availableRooms} / {totalRooms} ห้อง
          </div>
          <div className="text-xs text-stone-500 mt-1">
            มีผู้เข้าพักอยู่ {occupiedRooms} ห้อง
          </div>
        </div>

        {hasPermission(user.role, "bookings:view") && (
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-stone-500 text-xs font-semibold">
              <span>รายการจองที่ดำเนินการอยู่</span>
              <CalendarCheck className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="text-2xl font-bold text-emerald-700 mt-2">
              {activeBookings} รายการ
            </div>
            <div className="text-xs text-stone-500 mt-1">
              รวมทั้งหมด {data.bookings.length} รายการ
            </div>
          </div>
        )}

        {hasPermission(user.role, "housekeeping:view") && (
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-stone-500 text-xs font-semibold">
              <span>ห้องรอทำความสะอาด / ซ่อม</span>
              <Sparkles className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold text-amber-600 mt-2">
              {dirtyOrMaint} ห้อง
            </div>
            <div className="text-xs text-stone-500 mt-1">
              พร้อมอัปเดตสถานะในบอร์ดแม่บ้าน
            </div>
          </div>
        )}

        {hasPermission(user.role, "finance:view") && (
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-stone-500 text-xs font-semibold">
              <span>รายรับที่บันทึกแล้ว</span>
              <Wallet className="w-4 h-4 text-indigo-700" />
            </div>
            <div className="text-2xl font-bold text-indigo-700 mt-2">
              ฿{totalRevenue.toLocaleString()}
            </div>
            <div className="text-xs text-stone-500 mt-1">
              จาก {data.payments.length} รายการชำระเงิน
            </div>
          </div>
        )}

        {hasPermission(user.role, "training:view") && (
          <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
            <div className="flex items-center justify-between text-stone-500 text-xs font-semibold">
              <span>บันทึกฝึกงานรอตรวจ</span>
              <GraduationCap className="w-4 h-4 text-teal-700" />
            </div>
            <div className="text-2xl font-bold text-teal-700 mt-2">
              {pendingTraining} รายการ
            </div>
            <div className="text-xs text-stone-500 mt-1">
              ทั้งหมด {data.training.length} รายการ
            </div>
          </div>
        )}
      </div>

      {/* Quick Actions by Role */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm">
        <h2 className="font-bold text-lg text-[#991B1B] mb-4">
          เมนูด่วนตามสิทธิ์การใช้งานของคุณ
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {hasPermission(user.role, "bookings:view") && (
            <Link
              href="/dashboard/bookings"
              className="p-4 rounded-xl border border-stone-200 hover:border-[#991B1B] bg-[#FAFAFA] flex items-center justify-between transition"
            >
              <div>
                <div className="font-bold text-sm text-[#991B1B]">จัดการการจอง / Check-in</div>
                <div className="text-xs text-stone-500">สร้างการจอง ยืนยัน และเช็คเอาท์</div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#991B1B]" />
            </Link>
          )}
          {hasPermission(user.role, "housekeeping:view") && (
            <Link
              href="/dashboard/housekeeping"
              className="p-4 rounded-xl border border-stone-200 hover:border-[#991B1B] bg-[#FAFAFA] flex items-center justify-between transition"
            >
              <div>
                <div className="font-bold text-sm text-[#991B1B]">บอร์ดงานแม่บ้าน</div>
                <div className="text-xs text-stone-500">อัปเดตสถานะทำความสะอาดห้องพัก</div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#991B1B]" />
            </Link>
          )}
          {hasPermission(user.role, "finance:view") && (
            <Link
              href="/dashboard/finance"
              className="p-4 rounded-xl border border-stone-200 hover:border-[#991B1B] bg-[#FAFAFA] flex items-center justify-between transition"
            >
              <div>
                <div className="font-bold text-sm text-[#991B1B]">การเงินและออกใบเสร็จ</div>
                <div className="text-xs text-stone-500">รับชำระเงินและพิมพ์ใบเสร็จ</div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#991B1B]" />
            </Link>
          )}
          {hasPermission(user.role, "training:view") && (
            <Link
              href="/dashboard/training"
              className="p-4 rounded-xl border border-stone-200 hover:border-[#991B1B] bg-[#FAFAFA] flex items-center justify-between transition"
            >
              <div>
                <div className="font-bold text-sm text-[#991B1B]">ระบบฝึกปฏิบัติการนักศึกษา</div>
                <div className="text-xs text-stone-500">
                  {hasPermission(user.role, "training:approve")
                    ? "ตรวจและประเมินผลบันทึกฝึกงาน"
                    : "ส่งบันทึกการฝึกงานประจำวัน"}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#991B1B]" />
            </Link>
          )}
          {hasPermission(user.role, "users:manage") && (
            <Link
              href="/dashboard/users"
              className="p-4 rounded-xl border border-stone-200 hover:border-[#991B1B] bg-[#FAFAFA] flex items-center justify-between transition"
            >
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-purple-700" />
                <div>
                  <div className="font-bold text-sm text-[#991B1B]">จัดการผู้ใช้และสิทธิ์ (Admin)</div>
                  <div className="text-xs text-stone-500">เพิ่มบัญชีและกำหนดบทบาท</div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#991B1B]" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return <DashboardShell>{(user) => <OverviewContent user={user} />}</DashboardShell>;
}
