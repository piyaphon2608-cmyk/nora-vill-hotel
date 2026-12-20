"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import { History } from "lucide-react";

interface AuditLog {
  id: number;
  user_name: string | null;
  username: string | null;
  role: string | null;
  action: string;
  target: string;
  details: string;
  created_at: string;
}

function LogsContent() {
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    fetch("/api/logs")
      .then((r) => (r.ok ? r.json() : { logs: [] }))
      .then((d) => setLogs(d.logs || []));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
          <History className="w-6 h-6 text-[#DC2626]" />
          <span>17. ตรวจสอบ Log</span>
        </h1>
        <p className="text-sm text-stone-600">
          ผู้ดูแลตรวจสอบประวัติการทำรายการและการแก้ไขข้อมูลทั้งหมดในระบบ
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">เวลา</th>
              <th className="py-3 px-4">ผู้ดำเนินการ</th>
              <th className="py-3 px-4">การกระทำ</th>
              <th className="py-3 px-4">เป้าหมาย</th>
              <th className="py-3 px-4">รายละเอียด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {logs.map((l) => (
              <tr key={l.id} className="hover:bg-[#FAFAFA]">
                <td className="py-3 px-4 text-xs text-stone-500 whitespace-nowrap">
                  {l.created_at}
                </td>
                <td className="py-3 px-4 text-xs">
                  <div className="font-semibold">{l.user_name || "ระบบ / บุคคลทั่วไป"}</div>
                  {l.role && <div className="text-stone-400">{l.role}</div>}
                </td>
                <td className="py-3 px-4 font-mono text-xs font-bold text-[#991B1B]">
                  {l.action}
                </td>
                <td className="py-3 px-4 font-mono text-xs">{l.target}</td>
                <td className="py-3 px-4 text-xs text-stone-700">{l.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function LogsPage() {
  return <DashboardShell>{() => <LogsContent />}</DashboardShell>;
}
