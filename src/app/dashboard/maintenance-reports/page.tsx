"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import { FileWarning, Edit3, X } from "lucide-react";

interface Task {
  id: number;
  room_number: string;
  title: string;
  urgency: string;
  status: string;
  resolution_notes: string;
  cost: number;
  updated_at: string;
}

function MaintenanceReportsContent({ user }: { user: DashboardUser }) {
  const canManage = hasPermission(user.role, "maintenance:manage");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [editTarget, setEditTarget] = useState<Task | null>(null);
  const [notes, setNotes] = useState("");
  const [cost, setCost] = useState(0);
  const [status, setStatus] = useState("COMPLETED");

  const load = async () => {
    const res = await fetch("/api/maintenance");
    if (res.ok) {
      const d = await res.json();
      setTasks(d.tasks || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const res = await fetch("/api/maintenance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editTarget.id,
        status,
        resolution_notes: notes,
        cost,
      }),
    });
    if (res.ok) {
      setEditTarget(null);
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
          <FileWarning className="w-6 h-6 text-[#DC2626]" />
          <span>11. รายงานการซ่อม</span>
        </h1>
        <p className="text-sm text-stone-600">
          บันทึกรายละเอียด ค่าใช้จ่าย และผลการซ่อมบำรุงห้องพัก
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">ห้อง</th>
              <th className="py-3 px-4">รายการซ่อม</th>
              <th className="py-3 px-4">ผลการซ่อมบำรุง</th>
              <th className="py-3 px-4">ค่าใช้จ่าย</th>
              <th className="py-3 px-4">สถานะ</th>
              {canManage && <th className="py-3 px-4 text-right">บันทึกผล</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {tasks.map((t) => (
              <tr key={t.id}>
                <td className="py-3 px-4 font-bold text-[#991B1B]">ห้อง {t.room_number}</td>
                <td className="py-3 px-4 font-medium">{t.title}</td>
                <td className="py-3 px-4 text-stone-600">{t.resolution_notes || "-"}</td>
                <td className="py-3 px-4 font-semibold">฿{Number(t.cost || 0).toLocaleString()}</td>
                <td className="py-3 px-4 text-xs font-semibold">{t.status}</td>
                {canManage && (
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => {
                        setEditTarget(t);
                        setNotes(t.resolution_notes || "");
                        setCost(Number(t.cost || 0));
                        setStatus(t.status);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> บันทึกผลซ่อม
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setEditTarget(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">
              บันทึกรายงานการซ่อม: ห้อง {editTarget.room_number}
            </h2>
            <form onSubmit={saveReport} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">สถานะ</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  <option value="PENDING">รอดำเนินการ</option>
                  <option value="IN_PROGRESS">กำลังซ่อม</option>
                  <option value="COMPLETED">ซ่อมเสร็จสิ้น</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ค่าใช้จ่าย (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  value={cost}
                  onChange={(e) => setCost(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  รายละเอียดผลการซ่อม
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  บันทึกรายงาน
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MaintenanceReportsPage() {
  return <DashboardShell>{(user) => <MaintenanceReportsContent user={user} />}</DashboardShell>;
}
