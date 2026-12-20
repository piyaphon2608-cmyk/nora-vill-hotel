"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import { normalizeRoomStatus } from "@/lib/roomStatus";
import {
  ArrowLeftRight,
  ArrowRightLeft,
  LogIn,
  LogOut,
  Users,
  Edit3,
  CheckSquare,
  Square,
  X,
} from "lucide-react";

interface Booking {
  id: number;
  booking_code: string;
  room_id: number | null;
  room_number: string | null;
  room_type_name: string;
  guest_name: string;
  guest_names_json?: string;
  company?: string;
  guest_dob?: string;
  guest_address?: string;
  guest_phone: string;
  guest_id_card?: string;
  checkin_note?: string;
  check_in_date: string;
  check_out_date: string;
  status: string;
}

interface RoomOption {
  id: number;
  room_number: string;
  type_name: string;
  status: string;
}

interface RegForm {
  guest1: string;
  guest2: string;
  guest3: string;
  company: string;
  guest_dob: string;
  guest_address: string;
  guest_phone: string;
  guest_id_card: string;
  checkin_note: string;
}

const EMPTY_REG: RegForm = {
  guest1: "",
  guest2: "",
  guest3: "",
  company: "",
  guest_dob: "",
  guest_address: "",
  guest_phone: "",
  guest_id_card: "",
  checkin_note: "",
};

function parseGuestNames(b: Booking): string[] {
  try {
    const arr = b.guest_names_json ? (JSON.parse(b.guest_names_json) as string[]) : [];
    return arr.length > 0 ? arr : [b.guest_name];
  } catch {
    return [b.guest_name];
  }
}

function CheckInOutContent() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [businessDate, setBusinessDate] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  // Single Check-in / Post-check-in Edit Modal
  const [regModal, setRegModal] = useState<{
    mode: "checkin" | "edit";
    booking: Booking;
  } | null>(null);
  const [regForm, setRegForm] = useState<RegForm>(EMPTY_REG);
  const [regErr, setRegErr] = useState("");

  // Group Check-in Modal
  const [showGroupIn, setShowGroupIn] = useState(false);
  const [groupInIds, setGroupInIds] = useState<number[]>([]);
  const [groupInForm, setGroupInForm] = useState<RegForm>(EMPTY_REG);
  const [groupInErr, setGroupInErr] = useState("");

  // Group Check-out Modal
  const [showGroupOut, setShowGroupOut] = useState(false);
  const [groupOutIds, setGroupOutIds] = useState<number[]>([]);
  const [groupOutCompanyFilter, setGroupOutCompanyFilter] = useState("ALL");
  const [groupOutErr, setGroupOutErr] = useState("");

  // Transfer Room Modal
  const [transferTarget, setTransferTarget] = useState<Booking | null>(null);
  const [newRoomId, setNewRoomId] = useState("");
  const [oldStatus, setOldStatus] = useState<"OOO" | "VD">("OOO");
  const [reason, setReason] = useState("");
  const [transferErr, setTransferErr] = useState("");

  const load = async () => {
    const [bRes, rRes] = await Promise.all([fetch("/api/bookings"), fetch("/api/rooms")]);
    if (bRes.ok) {
      const data = await bRes.json();
      setBookings(data.bookings || []);
      setBusinessDate(data.businessDate || new Date().toISOString().slice(0, 10));
    }
    if (rRes.ok) {
      const rData = await rRes.json();
      setRooms(rData.rooms || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openRegModal = (booking: Booking, mode: "checkin" | "edit") => {
    const names = parseGuestNames(booking);
    setRegErr("");
    setRegForm({
      guest1: names[0] || booking.guest_name || "",
      guest2: names[1] || "",
      guest3: names[2] || "",
      company: booking.company || "",
      guest_dob: booking.guest_dob || "",
      guest_address: booking.guest_address || "",
      guest_phone: booking.guest_phone || "",
      guest_id_card: booking.guest_id_card || "",
      checkin_note: booking.checkin_note || "",
    });
    setRegModal({ mode, booking });
  };

  const submitSingleReg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regModal) return;
    setRegErr("");
    const guestNames = [regForm.guest1, regForm.guest2, regForm.guest3]
      .map((s) => s.trim())
      .filter(Boolean);
    if (guestNames.length === 0) {
      setRegErr("กรุณากรอกชื่อ-นามสกุลผู้เข้าพักคนที่ 1");
      return;
    }

    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: regModal.booking.id,
        status: regModal.mode === "checkin" ? "CHECKED_IN" : undefined,
        guest_names: guestNames,
        company: regForm.company,
        guest_dob: regForm.guest_dob,
        guest_address: regForm.guest_address,
        guest_phone: regForm.guest_phone,
        guest_id_card: regForm.guest_id_card,
        checkin_note: regForm.checkin_note,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setRegErr(data.error || "ไม่สามารถบันทึกได้");
    } else {
      setRegModal(null);
      setMsg(
        regModal.mode === "checkin"
          ? `เช็กอินห้อง ${regModal.booking.room_number} เรียบร้อยแล้ว`
          : `แก้ไขข้อมูลผู้เข้าพักห้อง ${regModal.booking.room_number} เรียบร้อยแล้ว`
      );
      load();
    }
  };

  const handleSingleCheckOut = async (b: Booking) => {
    setErr("");
    setMsg("");
    if (businessDate && b.check_out_date !== businessDate) {
      const ok = confirm(
        `วันเช็กเอาท์ในระบบของห้อง ${b.room_number} คือวันที่ ${b.check_out_date} ซึ่งไม่ตรงกับวันที่ระบบปัจจุบัน (${businessDate})\n\nต้องการยืนยันการเช็กเอาท์หรือไม่?`
      );
      if (!ok) return;
    }
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: b.id, status: "CHECKED_OUT" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "ไม่สามารถเช็กเอาท์ได้");
    } else {
      setMsg(`เช็กเอาท์ห้อง ${b.room_number} เรียบร้อยแล้ว (ย้าย Folio ไปบันทึกประวัติ)`);
      load();
    }
  };

  const submitGroupCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupInErr("");
    if (groupInIds.length === 0) {
      setGroupInErr("กรุณาเลือกอย่างน้อย 1 ห้องสำหรับ Group Check in");
      return;
    }
    const guestNames = [groupInForm.guest1, groupInForm.guest2, groupInForm.guest3]
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "GROUP_CHECK_IN",
        booking_ids: groupInIds,
        guest_names: guestNames,
        company: groupInForm.company,
        guest_dob: groupInForm.guest_dob,
        guest_address: groupInForm.guest_address,
        guest_phone: groupInForm.guest_phone,
        guest_id_card: groupInForm.guest_id_card,
        checkin_note: groupInForm.checkin_note,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setGroupInErr(data.error || "ไม่สามารถเช็กอินกรุ๊ปได้");
    } else {
      setShowGroupIn(false);
      setGroupInIds([]);
      setMsg(`Group Check-in สำเร็จ ${data.checkedInCount} ห้อง`);
      load();
    }
  };

  const submitGroupCheckOut = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupOutErr("");
    if (groupOutIds.length === 0) {
      setGroupOutErr("กรุณาเลือกอย่างน้อย 1 ห้องสำหรับ Group Check out");
      return;
    }

    const selected = bookings.filter((b) => groupOutIds.includes(b.id));
    const mismatch = selected.filter((b) => businessDate && b.check_out_date !== businessDate);
    if (mismatch.length > 0) {
      const ok = confirm(
        `มี ${mismatch.length} ห้องในกลุ่มที่วันเช็กเอาท์ในระบบไม่ตรงกับวันที่ปัจจุบัน (${businessDate})\n\nต้องการยืนยันการ Check out กรุ๊ปหรือไม่?`
      );
      if (!ok) return;
    }

    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "GROUP_CHECK_OUT",
        booking_ids: groupOutIds,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setGroupOutErr(data.error || "ไม่สามารถเช็กเอาท์กรุ๊ปได้");
    } else {
      setShowGroupOut(false);
      setGroupOutIds([]);
      setMsg(`Group Check-out สำเร็จ ${data.checkedOutCount} ห้อง`);
      load();
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget || !newRoomId) return;
    setTransferErr("");
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: transferTarget.id,
        transfer_to_room_id: Number(newRoomId),
        old_room_status: oldStatus,
        transfer_reason: reason || "ห้องพักมีปัญหา/แจ้งซ่อม",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setTransferErr(data.error || "ไม่สามารถย้ายห้องได้");
    } else {
      setTransferTarget(null);
      setNewRoomId("");
      setReason("");
      load();
    }
  };

  const readyToCheckIn = bookings.filter(
    (b) => b.status === "CONFIRMED" || b.status === "PENDING"
  );
  const currentlyIn = bookings.filter((b) => b.status === "CHECKED_IN");
  const companiesInHouse = Array.from(
    new Set(currentlyIn.map((b) => b.company || "").filter(Boolean))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <ArrowLeftRight className="w-6 h-6 text-[#DC2626]" />
            <span>4. เช็กอิน / เช็กเอาต์ / ย้ายห้องพัก</span>
          </h1>
          <p className="text-sm text-stone-600">
            วันที่ระบบ: <strong className="font-mono text-[#991B1B]">{businessDate}</strong> • รองรับผู้เข้าพัก 3 คนต่อห้อง, Group Check in และ Group Check out
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setGroupInErr("");
              setGroupInForm(EMPTY_REG);
              setGroupInIds([]);
              setShowGroupIn(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            <Users className="w-4 h-4" /> Group Check in
          </button>
          <button
            onClick={() => {
              setGroupOutErr("");
              setGroupOutCompanyFilter("ALL");
              setGroupOutIds([]);
              setShowGroupOut(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Group Check out
          </button>
        </div>
      </div>

      {err && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {err}
        </div>
      )}
      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 space-y-4">
          <h2 className="font-bold text-[#991B1B] flex items-center gap-2">
            <LogIn className="w-5 h-5 text-emerald-600" />
            <span>รอเช็กอิน ({readyToCheckIn.length} รายการ)</span>
          </h2>
          <div className="space-y-3">
            {readyToCheckIn.map((b) => (
              <div
                key={b.id}
                className="p-4 rounded-xl bg-[#FAFAFA] border border-stone-200 flex items-center justify-between gap-3"
              >
                <div className="text-xs space-y-0.5">
                  <div className="font-mono font-bold text-[#991B1B]">{b.booking_code}</div>
                  <div className="text-sm font-bold text-stone-900">{b.guest_name}</div>
                  {b.company && <div className="text-[#991B1B] font-semibold">{b.company}</div>}
                  <div className="text-stone-600">
                    {b.room_number ? `ห้อง ${b.room_number}` : "ยังไม่ระบุเลขห้อง"} • {b.room_type_name}
                  </div>
                  <div className="text-stone-500">
                    {b.check_in_date} → {b.check_out_date}
                  </div>
                </div>
                <button
                  onClick={() => openRegModal(b, "checkin")}
                  disabled={!b.room_id}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-40 shrink-0 cursor-pointer"
                >
                  {b.room_id ? "เช็กอินเข้าพัก" : "รอจัดสรรห้อง"}
                </button>
              </div>
            ))}
            {readyToCheckIn.length === 0 && (
              <div className="text-sm text-stone-400 text-center py-6">ไม่มีรายการรอเช็กอิน</div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 space-y-4">
          <h2 className="font-bold text-[#991B1B] flex items-center gap-2">
            <LogOut className="w-5 h-5 text-amber-600" />
            <span>กำลังเข้าพัก / แก้ไขข้อมูล / เช็กเอาต์ ({currentlyIn.length} รายการ)</span>
          </h2>
          <div className="space-y-3">
            {currentlyIn.map((b) => {
              const names = parseGuestNames(b);
              return (
                <div
                  key={b.id}
                  className="p-4 rounded-xl bg-[#FAFAFA] border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="text-xs space-y-0.5">
                    <div className="font-mono font-bold text-[#991B1B]">{b.booking_code}</div>
                    <div className="text-sm font-bold text-stone-900">
                      {names.join(", ")}
                    </div>
                    {b.company && <div className="text-[#991B1B] font-semibold">{b.company}</div>}
                    <div className="text-stone-600">
                      ห้อง {b.room_number} • {b.room_type_name}
                    </div>
                    <div className="text-stone-500">กำหนดออก: {b.check_out_date}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    <button
                      onClick={() => openRegModal(b, "edit")}
                      className="px-2.5 py-1.5 rounded-xl border border-stone-300 bg-white text-stone-700 text-xs font-semibold hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> แก้ไขผู้พัก
                    </button>
                    <button
                      onClick={() => {
                        setTransferTarget(b);
                        setNewRoomId("");
                        setOldStatus("OOO");
                        setReason("");
                        setTransferErr("");
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-red-200 text-[#991B1B] bg-white text-xs font-semibold hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" /> ย้ายห้อง
                    </button>
                    <button
                      onClick={() => handleSingleCheckOut(b)}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                    >
                      เช็กเอาต์
                    </button>
                  </div>
                </div>
              );
            })}
            {currentlyIn.length === 0 && (
              <div className="text-sm text-stone-400 text-center py-6">ไม่มีผู้เข้าพักในขณะนี้</div>
            )}
          </div>
        </div>
      </div>

      {/* Single Check-in / Post-check-in Edit Modal */}
      {regModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl relative space-y-4 my-6">
            <button
              onClick={() => setRegModal(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B]">
              {regModal.mode === "checkin"
                ? `ลงทะเบียนเช็กอิน: ห้อง ${regModal.booking.room_number}`
                : `แก้ไขข้อมูลผู้เข้าพัก: ห้อง ${regModal.booking.room_number}`}
            </h2>
            {regErr && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {regErr}
              </div>
            )}
            <form onSubmit={submitSingleReg} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ชื่อ-นามสกุล ผู้เข้าพักคนที่ 1 * (บังคับกรอก)
                </label>
                <input
                  required
                  value={regForm.guest1}
                  onChange={(e) => setRegForm({ ...regForm, guest1: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ผู้เข้าพักคนที่ 2 (ถ้ามี)
                  </label>
                  <input
                    value={regForm.guest2}
                    onChange={(e) => setRegForm({ ...regForm, guest2: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ผู้เข้าพักคนที่ 3 (ถ้ามี)
                  </label>
                  <input
                    value={regForm.guest3}
                    onChange={(e) => setRegForm({ ...regForm, guest3: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    หน่วยงาน (Company)
                  </label>
                  <input
                    value={regForm.company}
                    onChange={(e) => setRegForm({ ...regForm, company: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    วันเดือนปีเกิด (Date of Birth)
                  </label>
                  <input
                    type="date"
                    value={regForm.guest_dob}
                    onChange={(e) => setRegForm({ ...regForm, guest_dob: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    หมายเลขโทรศัพท์ (Telephone No.)
                  </label>
                  <input
                    value={regForm.guest_phone}
                    onChange={(e) => setRegForm({ ...regForm, guest_phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เลขบัตรประชาชน / พาสปอร์ต (ID Card / Passport)
                  </label>
                  <input
                    value={regForm.guest_id_card}
                    onChange={(e) => setRegForm({ ...regForm, guest_id_card: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ที่อยู่ (Address)
                </label>
                <input
                  value={regForm.guest_address}
                  onChange={(e) => setRegForm({ ...regForm, guest_address: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  บันทึก (Note)
                </label>
                <textarea
                  rows={2}
                  value={regForm.checkin_note}
                  onChange={(e) => setRegForm({ ...regForm, checkin_note: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRegModal(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
                >
                  {regModal.mode === "checkin" ? "ยืนยันเช็กอิน" : "บันทึกข้อมูล"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Group Check-in Modal */}
      {showGroupIn && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative space-y-4 my-6">
            <button
              onClick={() => setShowGroupIn(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B]">
              Group Check in — เช็กอินห้องพักแบบกลุ่ม
            </h2>
            {groupInErr && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {groupInErr}
              </div>
            )}
            <form onSubmit={submitGroupCheckIn} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1.5">
                  เลือกห้องพักของกรุ๊ปที่ต้องการเช็กอินพร้อมกัน ({groupInIds.length} ห้อง):
                </label>
                <div className="grid sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 rounded-xl bg-stone-50 border border-stone-200">
                  {readyToCheckIn
                    .filter((b) => b.room_id)
                    .map((b) => {
                      const checked = groupInIds.includes(b.id);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() =>
                            setGroupInIds((prev) =>
                              prev.includes(b.id) ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                            )
                          }
                          className={`p-2 rounded-lg border text-left text-xs flex items-center gap-2 cursor-pointer ${
                            checked
                              ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                              : "border-stone-200 bg-white"
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 shrink-0" />
                          )}
                          <div className="truncate">
                            <strong>ห้อง {b.room_number}</strong> • {b.guest_name}{" "}
                            {b.company ? `(${b.company})` : ""}
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ชื่อหัวหน้ากรุ๊ป / ผู้เข้าพัก (ถ้าต้องการเขียนทับ)
                  </label>
                  <input
                    value={groupInForm.guest1}
                    onChange={(e) => setGroupInForm({ ...groupInForm, guest1: e.target.value })}
                    placeholder="เว้นว่างเพื่อใช้ชื่อเดิมจากการจองแต่ละห้อง"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    หน่วยงาน (Company)
                  </label>
                  <input
                    value={groupInForm.company}
                    onChange={(e) => setGroupInForm({ ...groupInForm, company: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  value={groupInForm.guest_phone}
                  onChange={(e) => setGroupInForm({ ...groupInForm, guest_phone: e.target.value })}
                  placeholder="เบอร์โทรศัพท์"
                  className="px-3 py-2 rounded-lg border border-stone-300 text-xs"
                />
                <input
                  value={groupInForm.guest_id_card}
                  onChange={(e) =>
                    setGroupInForm({ ...groupInForm, guest_id_card: e.target.value })
                  }
                  placeholder="เลขบัตร / พาสปอร์ต"
                  className="px-3 py-2 rounded-lg border border-stone-300 text-xs"
                />
                <input
                  value={groupInForm.checkin_note}
                  onChange={(e) => setGroupInForm({ ...groupInForm, checkin_note: e.target.value })}
                  placeholder="บันทึก (Note)"
                  className="px-3 py-2 rounded-lg border border-stone-300 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGroupIn(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
                >
                  ยืนยัน Group Check in ({groupInIds.length} ห้อง)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Group Check-out Modal */}
      {showGroupOut && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setShowGroupOut(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B]">
              Group Check out — เช็กเอาต์แบบกลุ่ม
            </h2>
            <p className="text-xs text-stone-500">
              ทุกห้องที่เลือกต้องมียอดในทุก Folio เป็น 0 บาทจึงจะสามารถ Check out กรุ๊ปได้
            </p>
            {groupOutErr && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {groupOutErr}
              </div>
            )}
            <form onSubmit={submitGroupCheckOut} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  กรองตามหน่วยงาน (Company):
                </label>
                <select
                  value={groupOutCompanyFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setGroupOutCompanyFilter(val);
                    if (val !== "ALL") {
                      setGroupOutIds(
                        currentlyIn.filter((b) => b.company === val).map((b) => b.id)
                      );
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs"
                >
                  <option value="ALL">-- แสดงทุกห้องที่กำลังเข้าพัก --</option>
                  {companiesInHouse.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-2 rounded-xl bg-stone-50 border border-stone-200">
                {currentlyIn
                  .filter(
                    (b) => groupOutCompanyFilter === "ALL" || b.company === groupOutCompanyFilter
                  )
                  .map((b) => {
                    const checked = groupOutIds.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() =>
                          setGroupOutIds((prev) =>
                            prev.includes(b.id) ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                          )
                        }
                        className={`p-2 rounded-lg border text-left text-xs flex items-center gap-2 cursor-pointer ${
                          checked
                            ? "border-amber-600 bg-amber-50 text-amber-950"
                            : "border-stone-200 bg-white"
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 shrink-0" />
                        )}
                        <div className="truncate">
                          <strong>ห้อง {b.room_number}</strong> • {b.guest_name}
                        </div>
                      </button>
                    );
                  })}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGroupOut(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold cursor-pointer"
                >
                  ยืนยัน Group Check out ({groupOutIds.length} ห้อง)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Room Modal */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setTransferTarget(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-lg font-bold text-[#991B1B]">
                ย้ายห้องพัก: {transferTarget.guest_name}
              </h2>
              <p className="text-xs text-stone-500">
                ห้องเดิม: ห้อง {transferTarget.room_number} • {transferTarget.booking_code}
              </p>
            </div>
            {transferErr && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {transferErr}
              </div>
            )}
            <form onSubmit={handleTransfer} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  เลือกห้องพักปลายทาง *
                </label>
                <select
                  required
                  value={newRoomId}
                  onChange={(e) => setNewRoomId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  <option value="">-- เลือกห้องว่าง (VC) --</option>
                  {rooms
                    .filter(
                      (r) =>
                        r.id !== transferTarget.room_id &&
                        !["OOO", "OOI", "MAINTENANCE", "OC", "OD"].includes(
                          normalizeRoomStatus(r.status)
                        )
                    )
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        ห้อง {r.room_number} ({r.type_name}) — {normalizeRoomStatus(r.status)}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  สถานะของห้องเดิมหลังย้ายออก
                </label>
                <select
                  value={oldStatus}
                  onChange={(e) => setOldStatus(e.target.value as "OOO" | "VD")}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  <option value="OOO">OOO — ห้องรอซ่อม (สร้างใบแจ้งซ่อมให้อัตโนมัติ)</option>
                  <option value="VD">VD — ห้องว่างไม่พร้อมขาย (รอทำความสะอาด)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  สาเหตุการย้ายห้อง
                </label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="เช่น แอร์เสีย, น้ำไม่ไหล"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferTarget(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  ยืนยันย้ายห้องพัก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CheckInOutPage() {
  return <DashboardShell>{() => <CheckInOutContent />}</DashboardShell>;
}
