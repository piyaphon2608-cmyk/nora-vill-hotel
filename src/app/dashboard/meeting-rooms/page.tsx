"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import { Presentation, Plus, Edit3, CheckCircle, XCircle, X } from "lucide-react";

interface MeetingRoom {
  id: number;
  name: string;
  floor: number;
  capacity: number;
  half_day_price: number;
  full_day_price: number;
  equipment: string;
  status: string;
  notes: string;
}

interface MeetingBooking {
  id: number;
  booking_code: string;
  meeting_room_name: string;
  organizer_name: string;
  event_title: string;
  event_date: string;
  time_slot: string;
  total_amount: number;
  status: string;
}

function MeetingRoomsContent() {
  const [rooms, setRooms] = useState<MeetingRoom[]>([]);
  const [bookings, setBookings] = useState<MeetingBooking[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editRoom, setEditRoom] = useState<MeetingRoom | null>(null);
  const [newRoom, setNewRoom] = useState({
    name: "",
    floor: 2,
    capacity: 40,
    half_day_price: 1500,
    full_day_price: 2500,
    equipment: "",
    notes: "",
  });

  const load = async () => {
    const res = await fetch("/api/meetings");
    if (res.ok) {
      const data = await res.json();
      setRooms(data.meetingRooms || []);
      setBookings(data.meetingBookings || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newRoom, action: "CREATE_ROOM" }),
    });
    if (res.ok) {
      setShowAdd(false);
      setNewRoom({
        name: "",
        floor: 2,
        capacity: 40,
        half_day_price: 1500,
        full_day_price: 2500,
        equipment: "",
        notes: "",
      });
      load();
    }
  };

  const saveEditRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRoom) return;
    const res = await fetch("/api/meetings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...editRoom, type: "ROOM" }),
    });
    if (res.ok) {
      setEditRoom(null);
      load();
    }
  };

  const updateBookingStatus = async (id: number, status: string) => {
    await fetch("/api/meetings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "BOOKING", id, status }),
    });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <Presentation className="w-6 h-6 text-[#DC2626]" />
            <span>จัดการห้องประชุม</span>
          </h1>
          <p className="text-sm text-stone-600">
            แก้ไขข้อมูล ราคา อุปกรณ์ สถานะห้องประชุม และอนุมัติรายการจองห้องประชุม
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
        >
          <Plus className="w-4 h-4" /> เพิ่มห้องประชุม
        </button>
      </div>

      {/* Rooms Management Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <div className="p-4 border-b border-stone-200 font-bold text-[#991B1B]">
          ทะเบียนห้องประชุม ({rooms.length} ห้อง)
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">ชื่อห้องประชุม</th>
              <th className="py-3 px-4">ชั้น / ความจุ</th>
              <th className="py-3 px-4">ราคาครึ่งวัน / เต็มวัน</th>
              <th className="py-3 px-4">อุปกรณ์</th>
              <th className="py-3 px-4">สถานะ</th>
              <th className="py-3 px-4 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rooms.map((r) => (
              <tr key={r.id}>
                <td className="py-3 px-4 font-bold text-[#991B1B]">{r.name}</td>
                <td className="py-3 px-4 text-xs">
                  ชั้น {r.floor} • {r.capacity} ท่าน
                </td>
                <td className="py-3 px-4 text-xs font-semibold">
                  ฿{r.half_day_price.toLocaleString()} / ฿{r.full_day_price.toLocaleString()}
                </td>
                <td className="py-3 px-4 text-xs text-stone-600">{r.equipment || "-"}</td>
                <td className="py-3 px-4">
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      r.status === "AVAILABLE"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {r.status === "AVAILABLE" ? "พร้อมใช้งาน" : "ปิดปรับปรุง"}
                  </span>
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    onClick={() => setEditRoom(r)}
                    className="px-2.5 py-1 rounded-lg border border-stone-300 text-xs hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> แก้ไข
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bookings Approval Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <div className="p-4 border-b border-stone-200 font-bold text-[#991B1B]">
          จัดการคำขอจองห้องประชุม
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">รหัสจอง</th>
              <th className="py-3 px-4">ห้องประชุม</th>
              <th className="py-3 px-4">กิจกรรม / ผู้จอง</th>
              <th className="py-3 px-4">วันที่</th>
              <th className="py-3 px-4">สถานะ</th>
              <th className="py-3 px-4 text-right">อนุมัติ / ยกเลิก</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {bookings.map((b) => (
              <tr key={b.id}>
                <td className="py-3 px-4 font-mono text-xs font-bold text-[#991B1B]">
                  {b.booking_code}
                </td>
                <td className="py-3 px-4 font-medium">{b.meeting_room_name}</td>
                <td className="py-3 px-4 text-xs">
                  <div className="font-semibold">{b.event_title}</div>
                  <div className="text-stone-500">{b.organizer_name}</div>
                </td>
                <td className="py-3 px-4 text-xs">{b.event_date}</td>
                <td className="py-3 px-4 text-xs font-semibold">{b.status}</td>
                <td className="py-3 px-4 text-right">
                  <div className="inline-flex gap-1.5">
                    {b.status === "PENDING" && (
                      <button
                        onClick={() => updateBookingStatus(b.id, "CONFIRMED")}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> ยืนยัน
                      </button>
                    )}
                    {b.status !== "CANCELLED" && (
                      <button
                        onClick={() => updateBookingStatus(b.id, "CANCELLED")}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> ยกเลิก
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add Room Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowAdd(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">เพิ่มห้องประชุม</h2>
            <form onSubmit={createRoom} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ชื่อห้องประชุม *
                </label>
                <input
                  required
                  value={newRoom.name}
                  onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">ชั้น</label>
                  <input
                    type="number"
                    value={newRoom.floor}
                    onChange={(e) => setNewRoom({ ...newRoom, floor: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ความจุ (ท่าน)
                  </label>
                  <input
                    type="number"
                    value={newRoom.capacity}
                    onChange={(e) => setNewRoom({ ...newRoom, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ราคาครึ่งวัน (บาท)
                  </label>
                  <input
                    type="number"
                    value={newRoom.half_day_price}
                    onChange={(e) =>
                      setNewRoom({ ...newRoom, half_day_price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ราคาเต็มวัน (บาท)
                  </label>
                  <input
                    type="number"
                    value={newRoom.full_day_price}
                    onChange={(e) =>
                      setNewRoom({ ...newRoom, full_day_price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">อุปกรณ์</label>
                <input
                  value={newRoom.equipment}
                  onChange={(e) => setNewRoom({ ...newRoom, equipment: e.target.value })}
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
                  บันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Room Modal */}
      {editRoom && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setEditRoom(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">แก้ไขห้องประชุม</h2>
            <form onSubmit={saveEditRoom} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ชื่อห้องประชุม
                </label>
                <input
                  required
                  value={editRoom.name}
                  onChange={(e) => setEditRoom({ ...editRoom, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ความจุ (ท่าน)
                  </label>
                  <input
                    type="number"
                    value={editRoom.capacity}
                    onChange={(e) => setEditRoom({ ...editRoom, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">สถานะ</label>
                  <select
                    value={editRoom.status}
                    onChange={(e) => setEditRoom({ ...editRoom, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="AVAILABLE">พร้อมใช้งาน</option>
                    <option value="MAINTENANCE">ปิดปรับปรุง</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ครึ่งวัน (บาท)
                  </label>
                  <input
                    type="number"
                    value={editRoom.half_day_price}
                    onChange={(e) =>
                      setEditRoom({ ...editRoom, half_day_price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เต็มวัน (บาท)
                  </label>
                  <input
                    type="number"
                    value={editRoom.full_day_price}
                    onChange={(e) =>
                      setEditRoom({ ...editRoom, full_day_price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">อุปกรณ์</label>
                <input
                  value={editRoom.equipment}
                  onChange={(e) => setEditRoom({ ...editRoom, equipment: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditRoom(null)}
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

export default function MeetingRoomsPage() {
  return <DashboardShell>{() => <MeetingRoomsContent />}</DashboardShell>;
}
