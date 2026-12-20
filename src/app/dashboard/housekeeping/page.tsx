"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import { getRoomStatusMeta, normalizeRoomStatus } from "@/lib/roomStatus";
import { Sparkles, CheckCircle2, Wrench, Play, Plus, X } from "lucide-react";

interface Room {
  id: number;
  room_number: string;
  floor: number;
  room_type_name: string;
  status: string;
  notes: string;
}

interface HKLog {
  id: number;
  room_id: number;
  room_number: string;
  room_type_name: string;
  priority: string;
  status: string;
  notes: string;
  assigned_name: string | null;
  updated_at: string;
}

interface StaffOption {
  id: number;
  full_name: string;
}

function HousekeepingContent({ user }: { user: DashboardUser }) {
  const canManage = hasPermission(user.role, "housekeeping:manage");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [logs, setLogs] = useState<HKLog[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [showAssign, setShowAssign] = useState(false);
  const [assignForm, setAssignForm] = useState({
    room_id: "",
    assigned_to_user_id: "",
    priority: "NORMAL",
    notes: "",
  });

  const load = async () => {
    const res = await fetch("/api/housekeeping");
    if (res.ok) {
      const data = await res.json();
      setRooms(data.rooms || []);
      setLogs(data.logs || []);
      setStaff(data.staff || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateRoomHK = async (
    roomId: number,
    roomStatus: string,
    logStatus: string,
    notes: string
  ) => {
    const res = await fetch("/api/housekeeping", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_id: roomId,
        room_status: roomStatus,
        log_status: logStatus,
        notes,
      }),
    });
    if (res.ok) load();
  };

  const submitAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/housekeeping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(assignForm),
    });
    if (res.ok) {
      setShowAssign(false);
      setAssignForm({ room_id: "", assigned_to_user_id: "", priority: "NORMAL", notes: "" });
      load();
    }
  };

  const priorityRooms = rooms.filter((r) => {
    const code = normalizeRoomStatus(r.status);
    return code === "VD" || code === "c/o" || code === "OD" || code === "OOO";
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-[#DC2626]" />
            <span>8. งานแม่บ้าน</span>
          </h1>
          <p className="text-sm text-stone-600">
            มอบหมายงานทำความสะอาด กำหนดระดับปกติ/เร่งด่วน และติดตามงาน
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowAssign(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> มอบหมายงานทำความสะอาด
          </button>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="font-bold text-base text-[#991B1B]">
          ห้องพักที่ต้องดำเนินการ ({priorityRooms.length} ห้อง)
        </h2>
        {priorityRooms.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-stone-500">
            ทุกห้องสะอาดและพร้อมให้บริการเรียบร้อยแล้ว
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {priorityRooms.map((r) => {
              const meta = getRoomStatusMeta(r.status);
              return (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="text-lg font-bold text-[#991B1B]">ห้อง {r.room_number}</div>
                  <span
                    className="text-xs font-bold px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: meta.bg, color: meta.text }}
                  >
                    {meta.code} — {meta.label}
                  </span>
                </div>
                <div className="text-xs text-stone-600">{r.room_type_name}</div>
                {r.notes && (
                  <div className="text-xs bg-[#FAFAFA] p-2.5 rounded-lg text-stone-700">
                    {r.notes}
                  </div>
                )}

                {canManage && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {meta.code !== "c/o" && (
                      <button
                        onClick={() =>
                          updateRoomHK(r.id, "VD", "IN_PROGRESS", "กำลังทำความสะอาด")
                        }
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" /> กำลังทำความสะอาด
                      </button>
                    )}
                    <button
                      onClick={() =>
                        updateRoomHK(r.id, "VC", "COMPLETED", "ทำความสะอาดเรียบร้อย พร้อมขาย (VC)")
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> เสร็จสิ้น (VC)
                    </button>
                    {meta.code !== "OOO" && (
                      <button
                        onClick={() =>
                          updateRoomHK(r.id, "OOO", "PENDING", "แจ้งซ่อมบำรุง (OOO)")
                        }
                        className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" /> แจ้งซ่อม (OOO)
                      </button>
                    )}
                  </div>
                )}
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* History Log */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <div className="p-4 border-b border-stone-200 font-bold text-[#991B1B]">
          รายการมอบหมายและประวัติงานแม่บ้าน
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">ห้อง</th>
              <th className="py-3 px-4">ความเร่งด่วน</th>
              <th className="py-3 px-4">รายละเอียด</th>
              <th className="py-3 px-4">ผู้รับผิดชอบ</th>
              <th className="py-3 px-4">สถานะงาน</th>
              <th className="py-3 px-4">เวลาอัปเดต</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="py-3 px-4 font-bold text-[#991B1B]">ห้อง {l.room_number}</td>
                <td className="py-3 px-4">
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      l.priority === "URGENT"
                        ? "bg-red-100 text-red-800"
                        : "bg-stone-100 text-stone-700"
                    }`}
                  >
                    {l.priority === "URGENT" ? "เร่งด่วน" : "ปกติ"}
                  </span>
                </td>
                <td className="py-3 px-4 text-stone-700">{l.notes || "-"}</td>
                <td className="py-3 px-4 text-stone-600">{l.assigned_name || "รอรับงาน"}</td>
                <td className="py-3 px-4 text-xs font-semibold">{l.status}</td>
                <td className="py-3 px-4 text-xs text-stone-500">{l.updated_at}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAssign && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowAssign(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">มอบหมายงานแม่บ้าน</h2>
            <form onSubmit={submitAssign} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">ห้องพัก *</label>
                <select
                  required
                  value={assignForm.room_id}
                  onChange={(e) => setAssignForm({ ...assignForm, room_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  <option value="">-- เลือกห้อง --</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      ห้อง {r.room_number} ({r.status})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    มอบหมายให้
                  </label>
                  <select
                    value={assignForm.assigned_to_user_id}
                    onChange={(e) =>
                      setAssignForm({ ...assignForm, assigned_to_user_id: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="">-- ไม่ระบุ --</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ระดับความสำคัญ
                  </label>
                  <select
                    value={assignForm.priority}
                    onChange={(e) => setAssignForm({ ...assignForm, priority: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="NORMAL">ปกติ</option>
                    <option value="URGENT">เร่งด่วน</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  รายละเอียดงาน
                </label>
                <textarea
                  rows={2}
                  value={assignForm.notes}
                  onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssign(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  บันทึกมอบหมาย
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function HousekeepingPage() {
  return <DashboardShell>{(user) => <HousekeepingContent user={user} />}</DashboardShell>;
}
