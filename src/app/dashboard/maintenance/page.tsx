"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import { Wrench, Plus, X } from "lucide-react";

interface Task {
  id: number;
  room_number: string;
  title: string;
  description: string;
  urgency: string;
  status: string;
  assigned_to_name: string | null;
  reported_by_name: string | null;
  created_at: string;
}

interface RoomOption {
  id: number;
  room_number: string;
}

interface TechOption {
  id: number;
  full_name: string;
}

function MaintenanceContent({ user }: { user: DashboardUser }) {
  const canManage = hasPermission(user.role, "maintenance:manage");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [techs, setTechs] = useState<TechOption[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    room_id: "",
    title: "",
    description: "",
    urgency: "NORMAL",
    assigned_to_user_id: "",
  });

  const load = async () => {
    const [mRes, rRes] = await Promise.all([fetch("/api/maintenance"), fetch("/api/rooms")]);
    if (mRes.ok) {
      const d = await mRes.json();
      setTasks(d.tasks || []);
      setTechs(d.technicians || []);
    }
    if (rRes.ok) {
      const r = await rRes.json();
      setRooms(r.rooms || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/maintenance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setShowAdd(false);
      setForm({ room_id: "", title: "", description: "", urgency: "NORMAL", assigned_to_user_id: "" });
      load();
    }
  };

  const updateStatus = async (id: number, status: string) => {
    await fetch("/api/maintenance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <Wrench className="w-6 h-6 text-[#DC2626]" />
            <span>10. งานช่างและแจ้งซ่อม</span>
          </h1>
          <p className="text-sm text-stone-600">
            มอบหมายงานซ่อม กำหนดความเร่งด่วน และอัปเดตความคืบหน้า
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
        >
          <Plus className="w-4 h-4" /> แจ้งซ่อมใหม่
        </button>
      </div>

      <div className="space-y-3">
        {tasks.map((t) => (
          <div
            key={t.id}
            className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-[#991B1B]">ห้อง {t.room_number}</span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    t.urgency === "URGENT" ? "bg-red-100 text-red-800" : "bg-stone-100 text-stone-700"
                  }`}
                >
                  {t.urgency === "URGENT" ? "เร่งด่วน" : "ปกติ"}
                </span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  {t.status}
                </span>
              </div>
              <div className="font-bold text-stone-900">{t.title}</div>
              <div className="text-xs text-stone-600">{t.description}</div>
              <div className="text-[11px] text-stone-400">
                ผู้แจ้ง: {t.reported_by_name} • ช่างผู้รับผิดชอบ: {t.assigned_to_name || "รอรับงาน"}
              </div>
            </div>

            {canManage && t.status !== "COMPLETED" && (
              <div className="flex gap-2 shrink-0">
                {t.status === "PENDING" && (
                  <button
                    onClick={() => updateStatus(t.id, "IN_PROGRESS")}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    กำลังดำเนินการซ่อม
                  </button>
                )}
                <button
                  onClick={() => updateStatus(t.id, "COMPLETED")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                >
                  ซ่อมเสร็จสิ้น
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowAdd(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">แจ้งซ่อมบำรุง</h2>
            <form onSubmit={createTask} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">ห้องพัก *</label>
                  <select
                    required
                    value={form.room_id}
                    onChange={(e) => setForm({ ...form, room_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="">-- เลือกห้อง --</option>
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        ห้อง {r.room_number}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ความเร่งด่วน
                  </label>
                  <select
                    value={form.urgency}
                    onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="NORMAL">ปกติ</option>
                    <option value="URGENT">เร่งด่วน</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  หัวข้อปัญหา *
                </label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="เช่น แอร์ไม่เย็น, ก๊อกน้ำรั่ว"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  มอบหมายช่าง
                </label>
                <select
                  value={form.assigned_to_user_id}
                  onChange={(e) => setForm({ ...form, assigned_to_user_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  <option value="">-- รอมอบหมาย --</option>
                  {techs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  รายละเอียดเพิ่มเติม
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  บันทึกใบแจ้งซ่อม
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MaintenancePage() {
  return <DashboardShell>{(user) => <MaintenanceContent user={user} />}</DashboardShell>;
}
