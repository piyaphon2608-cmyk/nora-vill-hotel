"use client";

import DashboardShell from "@/components/DashboardShell";
import { Role, ROLE_LABELS, ROLE_PERMISSIONS } from "@/lib/rbac";
import { ShieldCheck } from "lucide-react";

const ALL_ROLES: Role[] = [
  "ADMIN",
  "SUPPORT",
  "MANAGER",
  "FRONT_OFFICE_MANAGER",
  "NIGHT_AUDIT",
  "RECEPTIONIST",
  "HOUSEKEEPING",
  "MAINTENANCE",
  "ACCOUNTING",
  "ADVISOR",
  "TRAINEE",
  "GUEST",
];

function PermissionsContent() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-[#DC2626]" />
          <span>15. สิทธิ์ตามตำแหน่ง (Permission Matrix)</span>
        </h1>
        <p className="text-sm text-stone-600">
          ตารางแสดงสิทธิ์การเข้าถึงเมนูและฟังก์ชันการทำงานของผู้ใช้งานทุกตำแหน่งในระบบ
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-stone-50 border-b border-stone-200 text-stone-700">
            <tr>
              <th className="py-3 px-3">ตำแหน่ง / บทบาท</th>
              <th className="py-3 px-2 text-center">ปฏิทิน/จอง</th>
              <th className="py-3 px-2 text-center">เช็กอิน-เอาต์</th>
              <th className="py-3 px-2 text-center">ทะเบียนห้อง</th>
              <th className="py-3 px-2 text-center">แม่บ้าน/ตรวจห้อง</th>
              <th className="py-3 px-2 text-center">งานช่าง/ซ่อม</th>
              <th className="py-3 px-2 text-center">การเงิน/รายงาน</th>
              <th className="py-3 px-2 text-center">ผู้ใช้/ตั้งค่า/Log</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {ALL_ROLES.map((r) => {
              const p = ROLE_PERMISSIONS[r];
              const mark = (ok: boolean) =>
                ok ? (
                  <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                    ✓
                  </span>
                ) : (
                  <span className="text-stone-300">-</span>
                );
              return (
                <tr key={r} className="hover:bg-[#FAFAFA]">
                  <td className="py-3 px-3 font-bold text-[#991B1B]">{ROLE_LABELS[r]}</td>
                  <td className="py-3 px-2 text-center">
                    {mark(p.includes("bookings:view") || p.includes("guest:portal"))}
                  </td>
                  <td className="py-3 px-2 text-center">{mark(p.includes("checkin:manage"))}</td>
                  <td className="py-3 px-2 text-center">{mark(p.includes("rooms:manage"))}</td>
                  <td className="py-3 px-2 text-center">
                    {mark(p.includes("housekeeping:manage") || p.includes("inspections:manage"))}
                  </td>
                  <td className="py-3 px-2 text-center">
                    {mark(p.includes("maintenance:manage"))}
                  </td>
                  <td className="py-3 px-2 text-center">
                    {mark(p.includes("finance:view") || p.includes("reports:view"))}
                  </td>
                  <td className="py-3 px-2 text-center">
                    {mark(
                      p.includes("users:manage") ||
                        p.includes("settings:manage") ||
                        p.includes("logs:view")
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function PermissionsPage() {
  return <DashboardShell>{() => <PermissionsContent />}</DashboardShell>;
}
