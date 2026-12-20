"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import { FileCheck2, Plus, X } from "lucide-react";

interface Inspection {
  id: number;
  room_number: string;
  room_type_name: string;
  inspector_name: string;
  result: string;
  cleanliness_score: number;
  findings: string;
  inspected_at: string;
}

interface RoomOption {
  id: number;
  room_number: string;
}

function InspectionsContent({ user }: { user: DashboardUser }) {
  const canManage = hasPermission(user.role, "inspections:manage");
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    room_id: "",
    result: "PASSED",
    cleanliness_score: 5,
    findings: "",
  });

  const load = async () => {
    const [iRes, rRes] = await Promise.all([fetch("/api/inspections"), fetch("/api/rooms")]);
    if (iRes.ok) {
      const d = await iRes.json();
      setInspections(d.inspections || []);
    }
    if (rRes.ok) {
      const r = await rRes.json();
      setRooms(r.rooms || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/inspections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setShowAdd(false);
      setForm({ room_id: "", result: "PASSED", cleanliness_score: 5, findings: "" });
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <FileCheck2 className="w-6 h-6 text-[#DC2626]" />
            <span>9. รายงานตรวจห้อง</span>
          </h1>
          <p className="text-sm text-stone-600">
            บันทึกผลการตรวจห้องพักและรายงานของผู้จัดการแม่บ้าน
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> บันทึกผลตรวจห้อง
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">ห้องพัก</th>
              <th className="py-3 px-4">ผลการตรวจ</th>
              <th className="py-3 px-4">คะแนนความสะอาด</th>
              <th className="py-3 px-4">รายละเอียด / ข้อสังเกต</th>
              <th className="py-3 px-4">ผู้ตรวจ</th>
              <th className="py-3 px-4">วันที่ตรวจ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {inspections.map((i) => (
              <tr key={i.id}>
                <td className="py-3 px-4 font-bold text-[#991B1B]">ห้อง {i.room_number}</td>
                <td className="py-3 px-4">
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      i.result === "PASSED"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {i.result === "PASSED" ? "ผ่านมาตรฐาน" : "ไม่ผ่าน (ต้องแก้ไข)"}
                  </span>
                </td>
                <td className="py-3 px-4 font-semibold">{i.cleanliness_score} / 5</td>
                <td className="py-3 px-4 text-stone-700">{i.findings || "-"}</td>
                <td className="py-3 px-4 text-xs text-stone-600">{i.inspector_name}</td>
                <td className="py-3 px-4 text-xs text-stone-500">{i.inspected_at}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">บันทึกผลการตรวจห้องพัก</h2>
            <form onSubmit={submitInspection} className="space-y-3">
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">ผลการตรวจ</label>
                  <select
                    value={form.result}
                    onChange={(e) => setForm({ ...form, result: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="PASSED">ผ่าน (พร้อมเข้าพัก)</option>
                    <option value="FAILED">ไม่ผ่าน (ส่งกลับทำความสะอาด)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    คะแนน (1-5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={form.cleanliness_score}
                    onChange={(e) =>
                      setForm({ ...form, cleanliness_score: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  รายละเอียด / ข้อสังเกต
                </label>
                <textarea
                  rows={3}
                  value={form.findings}
                  onChange={(e) => setForm({ ...form, findings: e.target.value })}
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
                  บันทึกผลตรวจ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function InspectionsPage() {
  return <DashboardShell>{(user) => <InspectionsContent user={user} />}</DashboardShell>;
}
