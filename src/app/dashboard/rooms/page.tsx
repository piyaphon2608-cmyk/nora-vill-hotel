"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import {
  ROOM_COLUMN_STATUSES,
  getRoomStatusMeta,
  normalizeRoomStatus,
} from "@/lib/roomStatus";
import { BedDouble, CalendarRange, LayoutGrid, ChevronLeft, ChevronRight, ArrowRightLeft, Search, X } from "lucide-react";

interface Room {
  id: number;
  room_number: string;
  floor: number;
  room_type_id: number;
  type_name: string;
  base_price: number;
  status: string;
  notes: string;
}

interface Booking {
  id: number;
  booking_code: string;
  room_id: number | null;
  room_number: string | null;
  room_type_name?: string;
  effective_room_type_id?: number;
  guest_name: string;
  company?: string;
  check_in_date: string;
  check_out_date: string;
  status: string;
}

const THAI_DAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

function formatIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function RoomsContent({ user }: { user: DashboardUser }) {
  const canUpdateStatus =
    hasPermission(user.role, "rooms:manage") || hasPermission(user.role, "checkin:manage");

  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [viewMode, setViewMode] = useState<"tape" | "rack">("tape");
  const [filterCode, setFilterCode] = useState<string>("ALL");
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editStatus, setEditStatus] = useState("");

  // Room transfer state
  const [transferMode, setTransferMode] = useState(false);
  const [transferTargetRoomId, setTransferTargetRoomId] = useState("");
  const [transferOldStatus, setTransferOldStatus] = useState<"OOO" | "VD">("OOO");
  const [transferReason, setTransferReason] = useState("");
  const [transferErr, setTransferErr] = useState("");

  // Start date for the 14-day / 30-day Tape Chart
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [daysToShow, setDaysToShow] = useState<14 | 30>(14);

  // Searchable operational lists (Reserved / In-house / Due Check-out)
  const [listTab, setListTab] = useState<"inhouse" | "checkout" | "reserved">("inhouse");
  const [listSearchText, setListSearchText] = useState("");
  const [listSearchIn, setListSearchIn] = useState("");
  const [listSearchOut, setListSearchOut] = useState("");

  useEffect(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    setStartDate(now);
  }, []);

  const load = async () => {
    const [rRes, bRes] = await Promise.all([
      fetch("/api/rooms"),
      fetch("/api/bookings").catch(() => null),
    ]);
    if (rRes.ok) {
      const data = await rRes.json();
      setRooms(data.rooms || []);
    }
    if (bRes && bRes.ok) {
      const bData = await bRes.json();
      setBookings(bData.bookings || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveRoomStatus = async (status: string) => {
    if (!selectedRoom) return;
    await fetch("/api/rooms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selectedRoom.id, status, notes: editNotes }),
    });
    setSelectedRoom(null);
    load();
  };

  const openRoomModal = (room: Room, openTransfer = false) => {
    const meta = getRoomStatusMeta(room.status);
    setSelectedRoom(room);
    setEditStatus(meta.code);
    setEditNotes(room.notes || "");
    setTransferMode(openTransfer);
    setTransferTargetRoomId("");
    setTransferOldStatus("OOO");
    setTransferReason("");
    setTransferErr("");
  };

  const activeBookingOnSelected = selectedRoom
    ? bookings.find(
        (b) =>
          b.room_id === selectedRoom.id &&
          (b.status === "CHECKED_IN" || b.status === "CONFIRMED")
      )
    : undefined;

  const submitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBookingOnSelected || !transferTargetRoomId) return;
    setTransferErr("");
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: activeBookingOnSelected.id,
        transfer_to_room_id: Number(transferTargetRoomId),
        old_room_status: transferOldStatus,
        transfer_reason: transferReason || "ห้องพักมีปัญหา/แจ้งซ่อม",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setTransferErr(data.error || "ไม่สามารถย้ายห้องได้");
    } else {
      setSelectedRoom(null);
      setTransferMode(false);
      load();
    }
  };

  const shiftDays = (delta: number) => {
    if (!startDate) return;
    const next = new Date(startDate);
    next.setDate(next.getDate() + delta);
    setStartDate(next);
  };

  const dateColumns: Array<{ iso: string; dayNum: number; thaiDay: string; isWeekend: boolean }> = [];
  if (startDate) {
    for (let i = 0; i < daysToShow; i++) {
      const d = new Date(startDate);
      d.setDate(d.getDate() + i);
      const dow = d.getDay();
      dateColumns.push({
        iso: formatIsoDate(d),
        dayNum: d.getDate(),
        thaiDay: THAI_DAYS[dow],
        isWeekend: dow === 0 || dow === 6,
      });
    }
  }

  const filteredRooms =
    filterCode === "ALL"
      ? rooms
      : rooms.filter((r) => normalizeRoomStatus(r.status) === filterCode);

  const floors = Array.from(new Set(filteredRooms.map((r) => r.floor))).sort((a, b) => a - b);

  // Active bookings lookup for a room + date
  const getBookingForCell = (roomId: number, isoDate: string): Booking | undefined => {
    return bookings.find(
      (b) =>
        b.room_id === roomId &&
        b.status !== "CANCELLED" &&
        b.check_in_date <= isoDate &&
        b.check_out_date > isoDate
    );
  };

  const oooCount = rooms.filter((r) => normalizeRoomStatus(r.status) === "OOO").length;
  const ooiCount = rooms.filter((r) => normalizeRoomStatus(r.status) === "OOI").length;

  const isDblRoom = (r: Room) => r.type_name.includes("คู่");
  const dblRooms = filteredRooms.filter(isDblRoom);
  const twnRooms = filteredRooms.filter((r) => !isDblRoom(r));

  const getUnassignedCount = (isoDate: string, isDbl: boolean) =>
    bookings.filter((b) => {
      if (b.room_id !== null) return false;
      if (b.status === "CANCELLED" || b.status === "CHECKED_OUT") return false;
      if (!(b.check_in_date <= isoDate && b.check_out_date > isoDate)) return false;
      const typeName = b.room_type_name || "";
      return isDbl ? typeName.includes("คู่") : !typeName.includes("คู่");
    }).length;

  const getAvailDbl = (isoDate: string) => {
    const blocked = dblRooms.filter((r) => {
      const code = normalizeRoomStatus(r.status);
      if (code === "OOO" || code === "OOI") return true;
      const bk = getBookingForCell(r.id, isoDate);
      return Boolean(bk && bk.status !== "CHECKED_OUT");
    }).length;
    return Math.max(0, dblRooms.length - blocked - getUnassignedCount(isoDate, true));
  };

  const getAvailTwn = (isoDate: string) => {
    const blocked = twnRooms.filter((r) => {
      const code = normalizeRoomStatus(r.status);
      if (code === "OOO" || code === "OOI") return true;
      const bk = getBookingForCell(r.id, isoDate);
      return Boolean(bk && bk.status !== "CHECKED_OUT");
    }).length;
    return Math.max(0, twnRooms.length - blocked - getUnassignedCount(isoDate, false));
  };

  // Lists for In-house, Due Check-out, and Reserved
  const filterBookingList = (list: Booking[]) => {
    const q = listSearchText.trim().toLowerCase();
    return list.filter((b) => {
      const matchText =
        !q ||
        b.guest_name.toLowerCase().includes(q) ||
        (b.company || "").toLowerCase().includes(q) ||
        (b.room_number || "").toLowerCase().includes(q) ||
        b.booking_code.toLowerCase().includes(q);
      const matchIn = !listSearchIn || b.check_in_date === listSearchIn;
      const matchOut = !listSearchOut || b.check_out_date === listSearchOut;
      return matchText && matchIn && matchOut;
    });
  };

  const reservedList = bookings.filter((b) => b.status === "PENDING" || b.status === "CONFIRMED");
  const inhouseList = bookings.filter((b) => b.status === "CHECKED_IN");
  const dueCheckoutList = [...inhouseList].sort((a, b) =>
    a.check_out_date.localeCompare(b.check_out_date)
  );

  return (
    <div className="space-y-5">
      {/* Header & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <BedDouble className="w-6 h-6 text-[#DC2626]" />
            <span>5. ห้องพักและสถานะ ({rooms.length} ห้อง)</span>
          </h1>
          <p className="text-sm text-stone-600">
            ดูสถานะห้องพักรวมรายวันแบบ Tape Chart หรือผังห้องพักรายชั้น
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-stone-200 shadow-xs">
          <button
            onClick={() => setViewMode("tape")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === "tape"
                ? "bg-[#991B1B] text-white shadow-xs"
                : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            <CalendarRange className="w-3.5 h-3.5" />
            <span>ตารางสถานะรวม (Tape Chart)</span>
          </button>
          <button
            onClick={() => setViewMode("rack")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === "rack"
                ? "bg-[#991B1B] text-white shadow-xs"
                : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>ผังห้องรายชั้น</span>
          </button>
        </div>
      </div>

      {/* Compact 9-Status Legend & Filter */}
      <div className="bg-white rounded-2xl border border-stone-200 p-3.5 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-stone-700">
            รหัสสถานะห้องพัก (คลิกเพื่อกรอง)
          </span>
          {filterCode !== "ALL" && (
            <button
              onClick={() => setFilterCode("ALL")}
              className="text-xs font-semibold text-[#991B1B] hover:underline cursor-pointer"
            >
              แสดงทั้งหมด ({rooms.length} ห้อง)
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {ROOM_COLUMN_STATUSES.map((st) => {
            const count = rooms.filter((r) => normalizeRoomStatus(r.status) === st.code).length;
            const active = filterCode === st.code;
            return (
              <button
                key={st.code}
                type="button"
                onClick={() => setFilterCode(active ? "ALL" : st.code)}
                className={`flex items-center gap-2 p-1.5 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? "border-[#991B1B] bg-red-50/60 ring-1 ring-[#991B1B]"
                    : "border-stone-200 hover:border-stone-300 bg-[#FAFAFA]"
                }`}
              >
                <span
                  className="w-10 py-0.5 rounded-md text-center font-bold text-[11px] shrink-0"
                  style={{ backgroundColor: st.bg, color: st.text }}
                >
                  {st.code}
                </span>
                <span className="text-[11px] text-stone-700 flex-1 truncate" title={st.label}>
                  {st.label}
                </span>
                <span className="text-xs font-bold text-stone-900 pr-1">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-stone-500">
          <span className="font-semibold text-stone-600">สถานะในตารางรายวัน:</span>
          <span className="inline-flex items-center gap-1">
            <span className="px-1.5 py-0.5 rounded bg-[#38761D] text-white font-mono text-[10px] font-bold">i/h</span>
            ห้องที่มีลูกค้าพักอยู่
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="px-1.5 py-0.5 rounded bg-[#B45309] text-white font-mono text-[10px] font-bold">c/i</span>
            เตรียมเข้าพัก (Check in)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="px-1.5 py-0.5 rounded bg-[#9CA3AF] text-stone-900 font-mono text-[10px] font-bold">c/o</span>
            คืนห้องพักแล้ว (Check out)
          </span>
        </div>
      </div>

      {/* VIEW 1: Modern Tape Chart (Spreadsheet-style Matrix) */}
      {viewMode === "tape" && startDate && (
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          {/* Toolbar */}
          <div className="px-4 py-3 border-b border-stone-200 bg-stone-50/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => shiftDays(-7)}
                className="p-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 cursor-pointer"
                title="ย้อนหลัง 7 วัน"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-bold text-[#991B1B] min-w-[140px] text-center">
                {THAI_MONTHS[startDate.getMonth()]} {startDate.getFullYear() + 543}
              </span>
              <button
                onClick={() => shiftDays(7)}
                className="p-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 cursor-pointer"
                title="ถัดไป 7 วัน"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  const now = new Date();
                  now.setHours(0, 0, 0, 0);
                  setStartDate(now);
                }}
                className="px-2.5 py-1 rounded-lg border border-stone-300 bg-white text-xs font-semibold hover:bg-stone-100 cursor-pointer"
              >
                วันนี้
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-stone-500">แสดง:</span>
              <button
                onClick={() => setDaysToShow(14)}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  daysToShow === 14
                    ? "bg-[#991B1B] text-white"
                    : "bg-white border border-stone-300 text-stone-700"
                }`}
              >
                14 วัน
              </button>
              <button
                onClick={() => setDaysToShow(30)}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  daysToShow === 30
                    ? "bg-[#991B1B] text-white"
                    : "bg-white border border-stone-300 text-stone-700"
                }`}
              >
                30 วัน
              </button>
            </div>
          </div>

          {/* Scrollable Matrix Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#991B1B] text-white">
                  <th className="sticky left-0 z-20 bg-[#991B1B] py-2 px-2.5 border-r border-red-800 text-center w-10">
                    No
                  </th>
                  <th className="sticky left-10 z-20 bg-[#991B1B] py-2 px-2.5 border-r border-red-800 text-center w-16">
                    Room
                  </th>
                  <th className="sticky left-[104px] z-20 bg-[#991B1B] py-2 px-2.5 border-r border-red-800 text-center w-16">
                    Bed
                  </th>
                  <th className="sticky left-[168px] z-20 bg-[#991B1B] py-2 px-2.5 border-r border-red-800 text-center w-20">
                    Status
                  </th>
                  {dateColumns.map((col) => (
                    <th
                      key={col.iso}
                      className={`py-1.5 px-2 border-r border-red-800/50 text-center min-w-[68px] ${
                        col.isWeekend ? "bg-[#7F1D1D]" : ""
                      }`}
                    >
                      <div className="text-[10px] text-red-200">{col.thaiDay}</div>
                      <div className="font-bold text-xs">{col.dayNum}</div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-200">
                {filteredRooms.map((room, idx) => {
                  const meta = getRoomStatusMeta(room.status);
                  const bedCode = room.type_name.includes("คู่") ? "DBL" : "TWN";
                  return (
                    <tr key={room.id} className="hover:bg-red-50/30 transition-colors">
                      <td className="sticky left-0 z-10 bg-white py-1.5 px-2 border-r border-stone-200 text-center text-stone-500">
                        {idx + 1}
                      </td>
                      <td className="sticky left-10 z-10 bg-white py-1.5 px-2 border-r border-stone-200 text-center font-bold text-[#991B1B]">
                        {room.room_number}
                      </td>
                      <td className="sticky left-[104px] z-10 bg-white py-1.5 px-2 border-r border-stone-200 text-center font-semibold text-stone-600">
                        <span className="px-1.5 py-0.5 rounded bg-stone-100 text-[10px]">
                          {bedCode}
                        </span>
                      </td>
                      <td className="sticky left-[168px] z-10 bg-white py-1 px-1.5 border-r border-stone-300 text-center">
                        <button
                          type="button"
                          onClick={() => openRoomModal(room, false)}
                          className="w-full py-1 rounded-md font-mono font-bold text-[11px] cursor-pointer hover:opacity-90 shadow-2xs"
                          style={{ backgroundColor: meta.bg, color: meta.text }}
                          title={`คลิกเพื่อเปลี่ยนสถานะ (${meta.label})`}
                        >
                          {meta.code}
                        </button>
                      </td>

                      {dateColumns.map((col) => {
                        const bk = getBookingForCell(room.id, col.iso);
                        const isCheckedIn = bk?.status === "CHECKED_IN";
                        const isCheckedOut = bk?.status === "CHECKED_OUT";
                        const badgeCls = isCheckedIn
                          ? "bg-[#38761D] text-white"
                          : isCheckedOut
                          ? "bg-[#9CA3AF] text-stone-900"
                          : "bg-[#B45309] text-white";
                        const badgeCode = isCheckedIn ? "i/h" : isCheckedOut ? "c/o" : "c/i";
                        return (
                          <td
                            key={col.iso}
                            className={`py-1 px-1 border-r border-stone-100 text-center align-middle ${
                              col.isWeekend ? "bg-stone-50/70" : ""
                            }`}
                          >
                            {bk ? (
                              <button
                                type="button"
                                onClick={() => openRoomModal(room, canUpdateStatus)}
                                title={`${bk.guest_name} (${bk.booking_code}) — คลิกเพื่อย้ายห้อง/จัดการ`}
                                className={`px-1.5 py-1 rounded-md text-[10px] font-semibold truncate max-w-[82px] mx-auto block cursor-pointer hover:opacity-90 ${badgeCls}`}
                              >
                                {bk.guest_name.split(" ")[0]} {badgeCode}
                              </button>
                            ) : meta.code === "OOO" ? (
                              <div className="text-[10px] text-red-400 font-mono">OOO</div>
                            ) : meta.code === "OOI" ? (
                              <div className="text-[10px] text-pink-500 font-mono">OOI</div>
                            ) : null}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>

              {/* Summary Footer Rows */}
              <tfoot className="border-t-2 border-stone-300 font-bold text-[11px]">
                <tr className="bg-emerald-50 text-emerald-900">
                  <td colSpan={4} className="sticky left-0 z-10 bg-emerald-50 py-2 px-3 border-r border-stone-300 text-right">
                    รวมเข้าพัก (In-house)
                  </td>
                  {dateColumns.map((col) => {
                    const cnt = filteredRooms.filter((r) => {
                      const b = getBookingForCell(r.id, col.iso);
                      return Boolean(b && b.status !== "CHECKED_OUT");
                    }).length;
                    return (
                      <td key={col.iso} className="py-2 px-1 border-r border-stone-200 text-center">
                        {cnt}
                      </td>
                    );
                  })}
                </tr>
                <tr className="bg-amber-50 text-amber-900">
                  <td colSpan={4} className="sticky left-0 z-10 bg-amber-50 py-1.5 px-3 border-r border-stone-300 text-right">
                    ว่างเตียงคู่ (DBL) หักจองแล้ว
                  </td>
                  {dateColumns.map((col) => (
                    <td key={col.iso} className="py-1.5 px-1 border-r border-stone-200 text-center">
                      {getAvailDbl(col.iso)}
                    </td>
                  ))}
                </tr>
                <tr className="bg-amber-50/70 text-amber-900">
                  <td colSpan={4} className="sticky left-0 z-10 bg-amber-50/70 py-1.5 px-3 border-r border-stone-300 text-right">
                    ว่างเตียงเดี่ยว (TWN) หักจองแล้ว
                  </td>
                  {dateColumns.map((col) => (
                    <td key={col.iso} className="py-1.5 px-1 border-r border-stone-200 text-center">
                      {getAvailTwn(col.iso)}
                    </td>
                  ))}
                </tr>
                <tr className="bg-yellow-100 text-stone-900">
                  <td colSpan={4} className="sticky left-0 z-10 bg-yellow-100 py-2 px-3 border-r border-stone-300 text-right">
                    รวมห้องว่างสุทธิ (Available Room)
                  </td>
                  {dateColumns.map((col) => (
                    <td key={col.iso} className="py-2 px-1 border-r border-stone-200 text-center">
                      {getAvailDbl(col.iso) + getAvailTwn(col.iso)}
                    </td>
                  ))}
                </tr>
                <tr className="bg-red-50 text-red-800">
                  <td colSpan={4} className="sticky left-0 z-10 bg-red-50 py-1.5 px-3 border-r border-stone-300 text-right">
                    ห้องรอซ่อม (OOO)
                  </td>
                  {dateColumns.map((col) => (
                    <td key={col.iso} className="py-1.5 px-1 border-r border-stone-200 text-center">
                      {oooCount}
                    </td>
                  ))}
                </tr>
                <tr className="bg-pink-50 text-pink-800">
                  <td colSpan={4} className="sticky left-0 z-10 bg-pink-50 py-1.5 px-3 border-r border-stone-300 text-right">
                    ห้องพักครูเวร (OOI)
                  </td>
                  {dateColumns.map((col) => (
                    <td key={col.iso} className="py-1.5 px-1 border-r border-stone-200 text-center">
                      {ooiCount}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: Compact Room Rack Grid */}
      {viewMode === "rack" && (
        <div className="space-y-4">
          {floors.map((floor) => {
            const floorRooms = filteredRooms.filter((r) => r.floor === floor);
            return (
              <div
                key={floor}
                className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                  <h2 className="text-sm font-bold text-[#991B1B]">
                    ชั้นที่ {floor} ({floorRooms.length} ห้อง)
                  </h2>
                  <span className="text-[11px] text-stone-500">
                    ว่างพร้อมขาย (VC):{" "}
                    <strong className="text-stone-900">
                      {floorRooms.filter((r) => normalizeRoomStatus(r.status) === "VC").length}
                    </strong>{" "}
                    ห้อง
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-9 gap-2.5">
                  {floorRooms.map((room) => {
                    const meta = getRoomStatusMeta(room.status);
                    const isDouble = room.type_name.includes("คู่");
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => openRoomModal(room, false)}
                        title={`ห้อง ${room.room_number} (${room.type_name}) — ${meta.label}`}
                        className="rounded-xl p-2.5 text-left transition hover:scale-[1.03] hover:shadow-md cursor-pointer border border-black/10 flex flex-col justify-between min-h-[78px]"
                        style={{ backgroundColor: meta.bg, color: meta.text }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-base leading-none">
                            {room.room_number}
                          </span>
                          <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-black/15">
                            {meta.code}
                          </span>
                        </div>
                        <div className="text-[10px] opacity-90 mt-2 truncate font-medium">
                          {isDouble ? "DBL (คู่)" : "TWN (เดี่ยว)"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Searchable Operational Lists: In-house, Due Check-out, Reserved */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setListTab("inhouse")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                listTab === "inhouse"
                  ? "bg-[#38761D] text-white border-[#38761D]"
                  : "bg-stone-50 text-stone-700 border-stone-200"
              }`}
            >
              ห้องที่เข้าพักอยู่ In-house ({inhouseList.length})
            </button>
            <button
              onClick={() => setListTab("checkout")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                listTab === "checkout"
                  ? "bg-amber-600 text-white border-amber-600"
                  : "bg-stone-50 text-stone-700 border-stone-200"
              }`}
            >
              ห้องที่กำลังจะ Check-out ({dueCheckoutList.length})
            </button>
            <button
              onClick={() => setListTab("reserved")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                listTab === "reserved"
                  ? "bg-[#B45309] text-white border-[#B45309]"
                  : "bg-stone-50 text-stone-700 border-stone-200"
              }`}
            >
              ห้องที่อยู่ในสถานะการจอง ({reservedList.length})
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-4 gap-2.5">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
            <input
              value={listSearchText}
              onChange={(e) => setListSearchText(e.target.value)}
              placeholder="ค้นหาชื่อผู้เข้าพัก, หมายเลขห้อง, หน่วยงาน (Company)..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-stone-300 text-xs"
            />
          </div>
          <input
            type="date"
            value={listSearchIn}
            onChange={(e) => setListSearchIn(e.target.value)}
            title="ค้นหาจากวันเข้าพัก"
            className="px-3 py-1.5 rounded-xl border border-stone-300 text-xs"
          />
          <div className="flex gap-1.5">
            <input
              type="date"
              value={listSearchOut}
              onChange={(e) => setListSearchOut(e.target.value)}
              title="ค้นหาจากวันออก"
              className="w-full px-3 py-1.5 rounded-xl border border-stone-300 text-xs"
            />
            {(listSearchText || listSearchIn || listSearchOut) && (
              <button
                onClick={() => {
                  setListSearchText("");
                  setListSearchIn("");
                  setListSearchOut("");
                }}
                className="px-2.5 py-1.5 rounded-xl border border-stone-300 text-xs cursor-pointer"
              >
                ล้าง
              </button>
            )}
          </div>
        </div>

        {listTab === "reserved" && !listSearchText && !listSearchIn && !listSearchOut ? (
          <div className="text-xs text-stone-500 bg-stone-50 p-4 rounded-xl text-center">
            กรุณาพิมพ์ค้นหาด้วย <strong>ชื่อผู้เข้าพัก</strong>, <strong>หน่วยงาน</strong>,{" "}
            <strong>วันเข้าพัก</strong> หรือ <strong>วันออก</strong> เพื่อแสดงรายการจอง (มีทั้งหมด {reservedList.length} รายการ)
          </div>
        ) : (
          <div className="overflow-x-auto border border-stone-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
                <tr>
                  <th className="py-2 px-3">ห้องพัก</th>
                  <th className="py-2 px-3">รหัสจอง</th>
                  <th className="py-2 px-3">ชื่อผู้เข้าพัก</th>
                  <th className="py-2 px-3">หน่วยงาน (Company)</th>
                  <th className="py-2 px-3">วันเข้าพัก</th>
                  <th className="py-2 px-3">วันออก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filterBookingList(
                  listTab === "inhouse"
                    ? inhouseList
                    : listTab === "checkout"
                    ? dueCheckoutList
                    : reservedList
                ).map((b) => (
                  <tr key={b.id} className="hover:bg-[#FAFAFA]">
                    <td className="py-2 px-3 font-bold text-[#991B1B]">
                      {b.room_number ? `ห้อง ${b.room_number}` : "รอจัดสรรห้อง"}
                    </td>
                    <td className="py-2 px-3 font-mono">{b.booking_code}</td>
                    <td className="py-2 px-3 font-semibold">{b.guest_name}</td>
                    <td className="py-2 px-3 text-stone-600">{b.company || "-"}</td>
                    <td className="py-2 px-3">{b.check_in_date}</td>
                    <td className="py-2 px-3 font-semibold">{b.check_out_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Room Inspect / Status Modal */}
      {selectedRoom && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setSelectedRoom(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="text-xl font-bold text-[#991B1B]">
                ห้อง {selectedRoom.room_number} (ชั้น {selectedRoom.floor})
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">{selectedRoom.type_name}</p>
            </div>

            {activeBookingOnSelected && canUpdateStatus && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                <div className="text-xs">
                  <div className="font-bold text-emerald-900">
                    ผู้เข้าพัก: {activeBookingOnSelected.guest_name}
                  </div>
                  <div className="text-emerald-700 font-mono">
                    {activeBookingOnSelected.booking_code} ({activeBookingOnSelected.check_in_date} →{" "}
                    {activeBookingOnSelected.check_out_date})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTransferMode(!transferMode)}
                  className="px-3 py-1.5 rounded-lg bg-[#991B1B] text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  {transferMode ? "กลับไปแก้สถานะ" : "ย้ายห้องพัก"}
                </button>
              </div>
            )}

            {transferMode && activeBookingOnSelected ? (
              <form onSubmit={submitTransfer} className="space-y-3 border-t border-stone-200 pt-3">
                <div className="text-sm font-bold text-[#991B1B]">
                  ย้ายผู้เข้าพักจากห้อง {selectedRoom.room_number} ไปห้องใหม่
                </div>
                {transferErr && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                    {transferErr}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เลือกห้องพักปลายทาง *
                  </label>
                  <select
                    required
                    value={transferTargetRoomId}
                    onChange={(e) => setTransferTargetRoomId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="">-- เลือกห้องว่าง (VC) --</option>
                    {rooms
                      .filter(
                        (r) =>
                          r.id !== selectedRoom.id &&
                          !["OOO", "OOI", "MAINTENANCE", "i/h", "OC"].includes(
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
                    สถานะของห้องเดิม ({selectedRoom.room_number}) หลังย้ายออก
                  </label>
                  <select
                    value={transferOldStatus}
                    onChange={(e) => setTransferOldStatus(e.target.value as "OOO" | "VD")}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="OOO">OOO — ห้องรอซ่อม (สร้างใบแจ้งซ่อมให้อัตโนมัติ)</option>
                    <option value="VD">VD — ห้องว่างไม่พร้อมขาย (รอแม่บ้านทำความสะอาด)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    สาเหตุการย้ายห้อง
                  </label>
                  <input
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    placeholder="เช่น แอร์เสีย, น้ำไม่ไหล, ไฟดับ"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setTransferMode(false)}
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
            ) : canUpdateStatus ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1.5">
                    เปลี่ยนสถานะห้องพัก
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ROOM_COLUMN_STATUSES.map((st) => (
                      <button
                        key={st.code}
                        type="button"
                        onClick={() => setEditStatus(st.code)}
                        className={`p-2 rounded-xl text-left border transition cursor-pointer ${
                          editStatus === st.code
                            ? "ring-2 ring-[#991B1B] border-[#991B1B]"
                            : "border-stone-200 opacity-85 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: st.bg, color: st.text }}
                      >
                        <div className="font-mono font-bold text-xs">{st.code}</div>
                        <div className="text-[10px] truncate">{st.label}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    หมายเหตุห้องพัก
                  </label>
                  <input
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedRoom(null)}
                    className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                  >
                    ปิด
                  </button>
                  <button
                    type="button"
                    onClick={() => saveRoomStatus(editStatus)}
                    className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                  >
                    บันทึกสถานะ
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-sm text-stone-700 space-y-2">
                <div>
                  สถานะปัจจุบัน:{" "}
                  <strong>
                    {getRoomStatusMeta(selectedRoom.status).code} —{" "}
                    {getRoomStatusMeta(selectedRoom.status).label}
                  </strong>
                </div>
                <div className="text-xs text-stone-500">
                  หมายเหตุ: {selectedRoom.notes || "-"}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RoomsPage() {
  return <DashboardShell>{(user) => <RoomsContent user={user} />}</DashboardShell>;
}
