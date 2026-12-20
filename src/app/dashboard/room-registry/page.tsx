"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import { ROOM_COLUMN_STATUSES, getRoomStatusMeta, normalizeRoomStatus } from "@/lib/roomStatus";
import { ClipboardList, Plus, Layers, Edit3, Trash2, RefreshCw, X } from "lucide-react";

interface Room {
  id: number;
  room_number: string;
  floor: number;
  room_type_id: number;
  type_name: string;
  status: string;
  notes: string;
}

interface RoomType {
  id: number;
  name: string;
  slug: string;
}

interface Summary {
  total: number;
  doubleCount: number;
  twinCount: number;
}

function RoomRegistryContent() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [summary, setSummary] = useState<Summary>({ total: 0, doubleCount: 0, twinCount: 0 });
  const [lastSynced, setLastSynced] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [showAdd, setShowAdd] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [editTarget, setEditTarget] = useState<Room | null>(null);

  const [singleForm, setSingleForm] = useState({
    room_number: "",
    floor: 3,
    room_type_id: 1,
    status: "VC",
  });

  const [bulkForm, setBulkForm] = useState({
    start_number: 318,
    count: 5,
    floor: 3,
    room_type_id: 1,
    status: "VC",
  });

  const load = async () => {
    const res = await fetch("/api/rooms");
    if (res.ok) {
      const data = await res.json();
      setRooms(data.rooms || []);
      setRoomTypes(data.roomTypes || []);
      setSummary(data.summary || { total: 0, doubleCount: 0, twinCount: 0 });
      setLastSynced(data.settings?.last_synced_at || "");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(singleForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "ไม่สามารถเพิ่มห้องได้");
    } else {
      setShowAdd(false);
      setSingleForm({ room_number: "", floor: 3, room_type_id: 1, status: "VC" });
      setMsg("เพิ่มห้องพักและอัปเดตจำนวนห้องเรียบร้อยแล้ว");
      load();
    }
  };

  const handleBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...bulkForm, bulk: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "ไม่สามารถเพิ่มหลายห้องได้");
    } else {
      setShowBulk(false);
      setMsg(`เพิ่มห้องพักสำเร็จ ${data.created} ห้อง (ข้ามห้องซ้ำ ${data.skipped?.length || 0} ห้อง)`);
      load();
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setErr("");
    const res = await fetch("/api/rooms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editTarget.id,
        room_number: editTarget.room_number,
        floor: editTarget.floor,
        room_type_id: editTarget.room_type_id,
        status: editTarget.status,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "แก้ไขไม่สำเร็จ");
    } else {
      setEditTarget(null);
      setMsg("แก้ไขข้อมูลห้องพักเรียบร้อยแล้ว");
      load();
    }
  };

  const handleDelete = async (room: Room) => {
    if (!confirm(`ยืนยันการลบห้อง ${room.room_number}? (ลบได้เฉพาะห้องที่ไม่มีประวัติผูกอยู่)`)) return;
    setErr("");
    setMsg("");
    const res = await fetch(`/api/rooms?id=${room.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "ไม่สามารถลบห้องพักได้");
    } else {
      setMsg(`ลบห้อง ${room.room_number} เรียบร้อยแล้ว`);
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-[#DC2626]" />
            <span>6. ทะเบียนและจำนวนห้องพัก</span>
          </h1>
          <p className="text-sm text-stone-600">
            จัดการทะเบียนห้องพัก เพิ่มทีละห้อง หรือเพิ่มหลายห้องพร้อมกัน (สูงสุด 50 ห้อง/ครั้ง)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setErr("");
              setShowAdd(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> เพิ่มห้องพัก
          </button>
          <button
            onClick={() => {
              setErr("");
              setShowBulk(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#991B1B] text-[#991B1B] bg-white text-sm font-semibold hover:bg-red-50 cursor-pointer"
          >
            <Layers className="w-4 h-4" /> เพิ่มหลายห้องพร้อมกัน (สูงสุด 50)
          </button>
        </div>
      </div>

      {/* Auto-calculated Summary */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="text-xs font-semibold text-stone-500">จำนวนห้องทั้งหมดในฐานข้อมูล</div>
          <div className="text-3xl font-bold text-[#991B1B] mt-1">{summary.total} ห้อง</div>
          <div className="text-[11px] text-stone-400 mt-1 flex items-center gap-1">
            <RefreshCw className="w-3 h-3" /> คำนวณอัตโนมัติล่าสุด: {lastSynced || "-"}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="text-xs font-semibold text-stone-500">Standard เตียงนอนคู่</div>
          <div className="text-3xl font-bold text-stone-900 mt-1">{summary.doubleCount} ห้อง</div>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm">
          <div className="text-xs font-semibold text-stone-500">Standard เตียงนอนเดี่ยว</div>
          <div className="text-3xl font-bold text-stone-900 mt-1">{summary.twinCount} ห้อง</div>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {err}
        </div>
      )}

      {/* Registry Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">หมายเลขห้อง</th>
              <th className="py-3 px-4">ประเภทห้องพัก</th>
              <th className="py-3 px-4">ชั้น</th>
              <th className="py-3 px-4">สถานะ</th>
              <th className="py-3 px-4 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rooms.map((r) => {
              const meta = getRoomStatusMeta(r.status);
              return (
              <tr key={r.id} className="hover:bg-[#FAFAFA]">
                <td className="py-3 px-4 font-bold text-[#991B1B]">ห้อง {r.room_number}</td>
                <td className="py-3 px-4">{r.type_name}</td>
                <td className="py-3 px-4">ชั้น {r.floor}</td>
                <td className="py-3 px-4">
                  <span
                    className="inline-block text-xs font-bold px-2.5 py-0.5 rounded-md"
                    style={{ backgroundColor: meta.bg, color: meta.text }}
                  >
                    {meta.code} — {meta.label}
                  </span>
                </td>
                <td className="py-3 px-4 text-right">
                  <div className="inline-flex gap-1.5">
                    <button
                      onClick={() => setEditTarget({ ...r, status: normalizeRoomStatus(r.status) })}
                      className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> แก้ไข
                    </button>
                    <button
                      onClick={() => handleDelete(r)}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-xs hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> ลบ
                    </button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add Single Room Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowAdd(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">เพิ่มห้องพัก</h2>
            <form onSubmit={handleAddSingle} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    หมายเลขห้อง *
                  </label>
                  <input
                    required
                    value={singleForm.room_number}
                    onChange={(e) => setSingleForm({ ...singleForm, room_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">ชั้น *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={singleForm.floor}
                    onChange={(e) => setSingleForm({ ...singleForm, floor: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">ประเภท *</label>
                <select
                  value={singleForm.room_type_id}
                  onChange={(e) =>
                    setSingleForm({ ...singleForm, room_type_id: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  {roomTypes.map((rt) => (
                    <option key={rt.id} value={rt.id}>
                      {rt.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">สถานะ *</label>
                <select
                  value={singleForm.status}
                  onChange={(e) => setSingleForm({ ...singleForm, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  {ROOM_COLUMN_STATUSES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} — {st.label}
                    </option>
                  ))}
                </select>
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
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Add Modal */}
      {showBulk && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowBulk(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">
              เพิ่มหลายห้องพร้อมกัน (สูงสุด 50 ห้อง)
            </h2>
            <form onSubmit={handleBulkAdd} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เลขห้องเริ่มต้น *
                  </label>
                  <input
                    type="number"
                    required
                    value={bulkForm.start_number}
                    onChange={(e) =>
                      setBulkForm({ ...bulkForm, start_number: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    จำนวนห้อง (1-50) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={bulkForm.count}
                    onChange={(e) => setBulkForm({ ...bulkForm, count: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">ชั้น *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={bulkForm.floor}
                    onChange={(e) => setBulkForm({ ...bulkForm, floor: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ประเภทห้อง *
                  </label>
                  <select
                    value={bulkForm.room_type_id}
                    onChange={(e) =>
                      setBulkForm({ ...bulkForm, room_type_id: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    {roomTypes.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulk(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  สร้างห้องชุด
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setEditTarget(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">แก้ไขข้อมูลห้องพัก</h2>
            <form onSubmit={handleEditSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    หมายเลขห้อง
                  </label>
                  <input
                    required
                    value={editTarget.room_number}
                    onChange={(e) => setEditTarget({ ...editTarget, room_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">ชั้น</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editTarget.floor}
                    onChange={(e) =>
                      setEditTarget({ ...editTarget, floor: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">ประเภท</label>
                <select
                  value={editTarget.room_type_id}
                  onChange={(e) =>
                    setEditTarget({ ...editTarget, room_type_id: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  {roomTypes.map((rt) => (
                    <option key={rt.id} value={rt.id}>
                      {rt.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">สถานะ</label>
                <select
                  value={editTarget.status}
                  onChange={(e) => setEditTarget({ ...editTarget, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  {ROOM_COLUMN_STATUSES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} — {st.label}
                    </option>
                  ))}
                </select>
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
                  บันทึกการแก้ไข
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RoomRegistryPage() {
  return <DashboardShell>{() => <RoomRegistryContent />}</DashboardShell>;
}
