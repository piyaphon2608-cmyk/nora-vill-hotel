"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import { CalendarPlus, Users, CheckCircle2, X } from "lucide-react";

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
  organizer_phone: string;
  organization: string;
  event_title: string;
  event_date: string;
  time_slot: string;
  attendees: number;
  total_amount: number;
  status: string;
}

const SLOT_LABELS: Record<string, string> = {
  MORNING: "ช่วงเช้า (08:00 - 12:00 น.)",
  AFTERNOON: "ช่วงบ่าย (13:00 - 17:00 น.)",
  FULL_DAY: "เต็มวัน (08:00 - 17:00 น.)",
};

function MeetingBookingContent() {
  const [rooms, setRooms] = useState<MeetingRoom[]>([]);
  const [bookings, setBookings] = useState<MeetingBooking[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<MeetingRoom | null>(null);
  const [form, setForm] = useState({
    organizer_name: "",
    organizer_phone: "",
    organization: "",
    event_title: "",
    event_date: "",
    time_slot: "FULL_DAY",
    attendees: 20,
    notes: "",
    deposit_code: "2002",
    deposit_amount: 0,
    deposit_method: "CASH",
    deposit_date: "",
    deposit_time: "",
    deposit_remark: "",
  });
  const [err, setErr] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    const t = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toTimeString().slice(0, 5);
    setForm((prev) => ({
      ...prev,
      event_date: prev.event_date || t,
      deposit_date: prev.deposit_date || t,
      deposit_time: prev.deposit_time || nowTime,
    }));
  }, []);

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

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;
    setErr("");
    setSuccessMsg("");
    const res = await fetch("/api/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, meeting_room_id: selectedRoom.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "ไม่สามารถจองห้องประชุมได้");
    } else {
      setSuccessMsg(`จองห้องประชุมสำเร็จ! รหัส ${data.booking_code} (฿${data.total_amount.toLocaleString()})`);
      setSelectedRoom(null);
      setForm({
        organizer_name: "",
        organizer_phone: "",
        organization: "",
        event_title: "",
        event_date: new Date().toISOString().slice(0, 10),
        time_slot: "FULL_DAY",
        attendees: 20,
        notes: "",
        deposit_code: "2002",
        deposit_amount: 0,
        deposit_method: "CASH",
        deposit_date: new Date().toISOString().slice(0, 10),
        deposit_time: new Date().toTimeString().slice(0, 5),
        deposit_remark: "",
      });
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
          <CalendarPlus className="w-6 h-6 text-[#DC2626]" />
          <span>จองห้องประชุม (ชั้น 2 โรงแรมโนราวิลล์)</span>
        </h1>
        <p className="text-sm text-stone-600">
          เลือกห้องประชุม วันที่ และช่วงเวลาที่ต้องการ (รองรับครึ่งวันเช้า/บ่าย และเต็มวัน)
        </p>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Meeting Room Cards */}
      <div className="grid md:grid-cols-2 gap-5">
        {rooms.map((r) => (
          <div
            key={r.id}
            className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-[#991B1B]">{r.name}</h2>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    r.status === "AVAILABLE"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {r.status === "AVAILABLE" ? "พร้อมใช้งาน" : "ปิดปรับปรุง"}
                </span>
              </div>
              <div className="text-xs text-stone-500 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#991B1B]" />
                <span>ชั้น {r.floor} • รองรับสูงสุด {r.capacity} ท่าน</span>
              </div>
              <div className="text-xs text-stone-600 bg-stone-50 p-3 rounded-xl">
                อุปกรณ์: {r.equipment || "-"}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <div className="p-2.5 rounded-xl bg-red-50/70 border border-red-100">
                  <div className="text-stone-500">ครึ่งวัน (เช้า/บ่าย)</div>
                  <div className="text-base font-bold text-[#991B1B]">
                    ฿{r.half_day_price.toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-red-50/70 border border-red-100">
                  <div className="text-stone-500">เต็มวัน (08:00-17:00)</div>
                  <div className="text-base font-bold text-[#991B1B]">
                    ฿{r.full_day_price.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            <button
              disabled={r.status !== "AVAILABLE"}
              onClick={() => {
                setSelectedRoom(r);
                setErr("");
              }}
              className="w-full py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] disabled:opacity-40 cursor-pointer"
            >
              {r.status === "AVAILABLE" ? `จอง ${r.name}` : "ปิดปรับปรุงชั่วคราว"}
            </button>
          </div>
        ))}
      </div>

      {/* Recent Meeting Bookings */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <div className="p-4 border-b border-stone-200 font-bold text-[#991B1B]">
          รายการจองห้องประชุมล่าสุด
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">รหัสจอง</th>
              <th className="py-3 px-4">ห้องประชุม</th>
              <th className="py-3 px-4">หัวข้องาน / หน่วยงาน</th>
              <th className="py-3 px-4">ผู้ติดต่อ</th>
              <th className="py-3 px-4">วันที่ / ช่วงเวลา</th>
              <th className="py-3 px-4">ค่าบริการ</th>
              <th className="py-3 px-4">สถานะ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {bookings.map((b) => (
              <tr key={b.id}>
                <td className="py-3 px-4 font-mono text-xs font-bold text-[#991B1B]">
                  {b.booking_code}
                </td>
                <td className="py-3 px-4 font-semibold">{b.meeting_room_name}</td>
                <td className="py-3 px-4">
                  <div className="font-medium">{b.event_title}</div>
                  <div className="text-xs text-stone-500">{b.organization || "-"}</div>
                </td>
                <td className="py-3 px-4 text-xs">
                  <div>{b.organizer_name}</div>
                  <div className="text-stone-500">{b.organizer_phone}</div>
                </td>
                <td className="py-3 px-4 text-xs">
                  <div className="font-semibold">{b.event_date}</div>
                  <div className="text-stone-500">{SLOT_LABELS[b.time_slot] || b.time_slot}</div>
                </td>
                <td className="py-3 px-4 font-bold text-[#991B1B]">
                  ฿{b.total_amount.toLocaleString()}
                </td>
                <td className="py-3 px-4 text-xs font-semibold">{b.status}</td>
              </tr>
            ))}
            {bookings.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-stone-400">
                  ยังไม่มีรายการจองห้องประชุม
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Booking Modal */}
      {selectedRoom && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setSelectedRoom(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-1">
              จอง {selectedRoom.name}
            </h2>
            <p className="text-xs text-stone-500 mb-4">
              ค่าบริการ:{" "}
              <strong className="text-[#991B1B]">
                ฿
                {(form.time_slot === "FULL_DAY"
                  ? selectedRoom.full_day_price
                  : selectedRoom.half_day_price
                ).toLocaleString()}
              </strong>
            </p>
            {err && (
              <div className="mb-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                {err}
              </div>
            )}
            <form onSubmit={submitBooking} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ชื่อหัวข้อการประชุม / กิจกรรม *
                </label>
                <input
                  required
                  value={form.event_title}
                  onChange={(e) => setForm({ ...form, event_title: e.target.value })}
                  placeholder="เช่น โครงการอบรมเชิงปฏิบัติการ"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ชื่อผู้ติดต่อ *
                  </label>
                  <input
                    required
                    value={form.organizer_name}
                    onChange={(e) => setForm({ ...form, organizer_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เบอร์โทรศัพท์ *
                  </label>
                  <input
                    required
                    value={form.organizer_phone}
                    onChange={(e) => setForm({ ...form, organizer_phone: e.target.value })}
                    placeholder="0812345678"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    วันที่ใช้งาน *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.event_date}
                    onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ช่วงเวลา *
                  </label>
                  <select
                    value={form.time_slot}
                    onChange={(e) => setForm({ ...form, time_slot: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="MORNING">ช่วงเช้า (฿{selectedRoom.half_day_price})</option>
                    <option value="AFTERNOON">ช่วงบ่าย (฿{selectedRoom.half_day_price})</option>
                    <option value="FULL_DAY">เต็มวัน (฿{selectedRoom.full_day_price})</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    หน่วยงาน (Company)
                  </label>
                  <input
                    value={form.organization}
                    onChange={(e) => setForm({ ...form, organization: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    จำนวนผู้เข้าร่วม (สูงสุด {selectedRoom.capacity})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={selectedRoom.capacity}
                    value={form.attendees}
                    onChange={(e) => setForm({ ...form, attendees: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                <div className="text-xs font-bold text-[#991B1B]">การมัดจำค่าห้องประชุม (ถ้ามี)</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      รหัสรายการ
                    </label>
                    <select
                      value={form.deposit_code}
                      onChange={(e) => setForm({ ...form, deposit_code: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    >
                      <option value="2002">2002 มัดจำค่าห้องประชุม</option>
                      <option value="2001">2001 มัดจำค่าห้องพัก</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      จำนวนเงินมัดจำ (บาท)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.deposit_amount}
                      onChange={(e) => setForm({ ...form, deposit_amount: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="date"
                    value={form.deposit_date}
                    onChange={(e) => setForm({ ...form, deposit_date: e.target.value })}
                    className="px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                  />
                  <input
                    type="time"
                    value={form.deposit_time}
                    onChange={(e) => setForm({ ...form, deposit_time: e.target.value })}
                    className="px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                  />
                  <select
                    value={form.deposit_method}
                    onChange={(e) => setForm({ ...form, deposit_method: e.target.value })}
                    className="px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                  >
                    <option value="CASH">เงินสด (Cash)</option>
                    <option value="TRANSFER">โอนเงิน (Transfer)</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedRoom(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  ยืนยันจองห้องประชุม
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MeetingBookingPage() {
  return <DashboardShell>{() => <MeetingBookingContent />}</DashboardShell>;
}
