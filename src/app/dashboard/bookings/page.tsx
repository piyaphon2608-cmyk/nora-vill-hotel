"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import { CalendarCheck, Plus, CheckCircle, XCircle, Search, BedDouble, Edit3, X, Trash2 } from "lucide-react";

interface Booking {
  id: number;
  booking_code: string;
  room_id: number | null;
  room_number: string | null;
  room_type_name: string;
  effective_room_type_id: number;
  guest_name: string;
  guest_phone: string;
  company?: string;
  customer_type: string;
  rate_per_night: number;
  check_in_date: string;
  check_out_date: string;
  total_amount: number;
  status: string;
  payment_status: string;
  special_requests: string;
  deposit_code?: string;
  deposit_amount?: number;
  deposit_method?: string;
  deposit_date?: string;
  deposit_time?: string;
  deposit_remark?: string;
}

interface RoomOption {
  id: number;
  room_number: string;
  room_type_id: number;
  type_name: string;
  status: string;
}

interface RoomType {
  id: number;
  name: string;
  base_price: number;
  ovec_price: number;
}

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "รอยืนยัน", cls: "bg-amber-100 text-amber-800" },
  CONFIRMED: { label: "ยืนยันแล้ว", cls: "bg-emerald-100 text-emerald-800" },
  CHECKED_IN: { label: "เช็คอินแล้ว", cls: "bg-sky-100 text-sky-800" },
  CHECKED_OUT: { label: "เช็คเอาท์แล้ว", cls: "bg-stone-200 text-stone-700" },
  CANCELLED: { label: "ยกเลิก", cls: "bg-rose-100 text-rose-700" },
};

function BookingsContent({ user }: { user: DashboardUser }) {
  const canManage = hasPermission(user.role, "bookings:manage");
  const canAssignRoom = user.role === "ADMIN" || user.role === "MANAGER";
  const isAdmin = user.role === "ADMIN";
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [assignTarget, setAssignTarget] = useState<Booking | null>(null);
  const [assignRoomId, setAssignRoomId] = useState("");
  const [assignErr, setAssignErr] = useState("");
  const [editTarget, setEditTarget] = useState<Booking | null>(null);
  const [editErr, setEditErr] = useState("");

  const [form, setForm] = useState({
    room_type_id: "",
    room_id: "",
    customer_type: "GENERAL",
    guest_name: "",
    guest_phone: "",
    guest_email: "",
    company: "",
    check_in_date: "",
    check_out_date: "",
    num_guests: 1,
    num_rooms: 1,
    special_requests: "",
    deposit_code: "2001",
    deposit_amount: 0,
    deposit_method: "CASH",
    deposit_date: "",
    deposit_time: "",
    deposit_remark: "",
  });
  const [err, setErr] = useState("");

  useEffect(() => {
    const t = new Date().toISOString().slice(0, 10);
    const tm = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const nowTime = new Date().toTimeString().slice(0, 5);
    setForm((prev) => ({
      ...prev,
      check_in_date: prev.check_in_date || t,
      check_out_date: prev.check_out_date || tm,
      deposit_date: prev.deposit_date || t,
      deposit_time: prev.deposit_time || nowTime,
    }));
  }, []);

  const load = async () => {
    const [bRes, rRes] = await Promise.all([fetch("/api/bookings"), fetch("/api/rooms")]);
    if (bRes.ok) {
      const bData = await bRes.json();
      setBookings(bData.bookings || []);
    }
    if (rRes.ok) {
      const rData = await rRes.json();
      setRooms(rData.rooms || []);
      setRoomTypes(rData.roomTypes || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id: number, status: string) => {
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) load();
  };

  const assignRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || !assignRoomId) return;
    setAssignErr("");
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: assignTarget.id, room_id: Number(assignRoomId) }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAssignErr(data.error || "ไม่สามารถจัดสรรห้องได้");
    } else {
      setAssignTarget(null);
      setAssignRoomId("");
      load();
    }
  };

  const createBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        room_id: form.room_id ? Number(form.room_id) : null,
        room_type_id: form.room_type_id ? Number(form.room_type_id) : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "ไม่สามารถสร้างการจองได้");
    } else {
      setShowNew(false);
      const t = new Date().toISOString().slice(0, 10);
      const tm = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const nowTime = new Date().toTimeString().slice(0, 5);
      setForm({
        room_type_id: "",
        room_id: "",
        customer_type: "GENERAL",
        guest_name: "",
        guest_phone: "",
        guest_email: "",
        company: "",
        check_in_date: t,
        check_out_date: tm,
        num_guests: 1,
        num_rooms: 1,
        special_requests: "",
        deposit_code: "2001",
        deposit_amount: 0,
        deposit_method: "CASH",
        deposit_date: t,
        deposit_time: nowTime,
        deposit_remark: "",
      });
      load();
    }
  };

  const saveEditBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditErr("");
    const res = await fetch("/api/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editTarget.id,
        guest_name: editTarget.guest_name,
        guest_phone: editTarget.guest_phone,
        company: editTarget.company || "",
        special_requests: editTarget.special_requests,
        deposit_code: editTarget.deposit_code || "2001",
        deposit_amount: Number(editTarget.deposit_amount || 0),
        deposit_method: editTarget.deposit_method || "CASH",
        deposit_date: editTarget.deposit_date || "",
        deposit_time: editTarget.deposit_time || "",
        deposit_remark: editTarget.deposit_remark || "",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setEditErr(data.error || "ไม่สามารถบันทึกการแก้ไขได้");
    } else {
      setEditTarget(null);
      load();
    }
  };

  const deleteBooking = async (b: Booking) => {
    if (!confirm(`ยืนยันการลบข้อมูลการจอง ${b.booking_code} (${b.guest_name})?`)) return;
    const res = await fetch(`/api/bookings?id=${b.id}`, { method: "DELETE" });
    if (res.ok) {
      load();
    }
  };

  const filtered = bookings.filter((b) => {
    const matchStatus = filter === "ALL" || b.status === filter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      b.booking_code.toLowerCase().includes(q) ||
      b.guest_name.toLowerCase().includes(q) ||
      b.guest_phone.includes(q) ||
      (b.room_number || "").includes(q);
    return matchStatus && matchSearch;
  });

  const calcNights =
    form.check_in_date && form.check_out_date
      ? Math.max(
          1,
          Math.ceil(
            (new Date(form.check_out_date).getTime() - new Date(form.check_in_date).getTime()) /
              86400000
          )
        )
      : 1;
  const previewRate = form.customer_type === "OVEC_TEACHER" ? 600 : 700;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <CalendarCheck className="w-6 h-6 text-[#DC2626]" />
            <span>3. การจองห้องพัก</span>
          </h1>
          <p className="text-sm text-stone-600">
            สร้าง แก้ไข ค้นหา กำหนดหมายเลขห้องพักภายหลัง และยกเลิกการจองตามสิทธิ์
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowNew(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            สร้างการจองใหม่
          </button>
        )}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "ALL", label: "ทั้งหมด" },
            { key: "PENDING", label: "รอยืนยัน" },
            { key: "CONFIRMED", label: "ยืนยันแล้ว" },
            { key: "CHECKED_IN", label: "เข้าพักอยู่" },
            { key: "CHECKED_OUT", label: "เช็คเอาท์แล้ว" },
            { key: "CANCELLED", label: "ยกเลิก" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                filter === tab.key
                  ? "bg-[#991B1B] text-white border-[#991B1B]"
                  : "bg-white text-stone-600 border-stone-200 hover:border-stone-400"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อ, เบอร์โทร, รหัส..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-stone-300 text-sm bg-white"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
            <tr>
              <th className="py-3.5 px-4">รหัสจอง</th>
              <th className="py-3.5 px-4">ผู้เข้าพัก / ประเภท</th>
              <th className="py-3.5 px-4">ห้องพัก</th>
              <th className="py-3.5 px-4">วันที่เข้าพัก</th>
              <th className="py-3.5 px-4">ยอดรวม</th>
              <th className="py-3.5 px-4">สถานะ</th>
              {canManage && <th className="py-3.5 px-4 text-right">จัดการ</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filtered.map((b) => {
              const st = STATUS_BADGES[b.status] || { label: b.status, cls: "bg-stone-100" };
              return (
                <tr key={b.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-3.5 px-4 font-mono text-xs font-bold text-[#991B1B]">
                    {b.booking_code}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-stone-900">{b.guest_name}</div>
                    {b.company && <div className="text-[11px] font-medium text-[#991B1B]">{b.company}</div>}
                    <div className="text-xs text-stone-500">
                      {b.guest_phone} •{" "}
                      {b.customer_type === "OVEC_TEACHER" ? "ครู สอศ. (฿600)" : "บุคคลทั่วไป (฿700)"}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    {b.room_number ? (
                      <div className="font-semibold text-[#991B1B]">ห้อง {b.room_number}</div>
                    ) : (
                      <div className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded inline-block">
                        รอจัดสรรห้อง
                      </div>
                    )}
                    <div className="text-xs text-stone-500">{b.room_type_name}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-stone-700">
                    {b.check_in_date} → {b.check_out_date}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-[#991B1B]">
                      ฿{b.total_amount.toLocaleString()}
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {b.payment_status === "PAID" ? "ชำระแล้ว" : "ยังไม่ชำระ"}
                    </div>
                    {Number(b.deposit_amount || 0) > 0 && (
                      <div className="text-[10px] font-semibold text-emerald-700">
                        มัดจำ ฿{Number(b.deposit_amount).toLocaleString()} ({b.deposit_code || "2001"})
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${st.cls}`}>
                      {st.label}
                    </span>
                  </td>
                  {canManage && (
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                        <button
                          onClick={() => {
                            const t = new Date().toISOString().slice(0, 10);
                            const nowTime = new Date().toTimeString().slice(0, 5);
                            setEditErr("");
                            setEditTarget({
                              ...b,
                              deposit_code: b.deposit_code || "2001",
                              deposit_amount: b.deposit_amount || 0,
                              deposit_method: b.deposit_method || "CASH",
                              deposit_date: b.deposit_date || t,
                              deposit_time: b.deposit_time || nowTime,
                              deposit_remark: b.deposit_remark || "",
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg border border-stone-300 text-stone-700 text-xs font-semibold hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit / มัดจำ
                        </button>
                        {canAssignRoom && (b.status === "PENDING" || b.status === "CONFIRMED") && (
                          <button
                            onClick={() => {
                              setAssignTarget(b);
                              setAssignRoomId(b.room_id ? String(b.room_id) : "");
                              setAssignErr("");
                            }}
                            className="px-2.5 py-1 rounded-lg border border-red-200 text-[#991B1B] text-xs font-semibold hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <BedDouble className="w-3.5 h-3.5" />
                            {b.room_number ? "เปลี่ยนห้อง" : "จัดสรรห้อง"}
                          </button>
                        )}
                        {b.status === "PENDING" && (
                          <button
                            onClick={() => updateStatus(b.id, "CONFIRMED")}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle className="w-3.5 h-3.5" /> ยืนยัน
                          </button>
                        )}
                        {(b.status === "PENDING" || b.status === "CONFIRMED") && (
                          <button
                            onClick={() => updateStatus(b.id, "CANCELLED")}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> ยกเลิก
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            onClick={() => deleteBooking(b)}
                            className="px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-[#DC2626] text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1 cursor-pointer"
                            title="ลบข้อมูลการจอง (เฉพาะผู้ดูแลระบบ)"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> ลบ
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create Booking Modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowNew(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-1">สร้างการจองห้องพักใหม่</h2>
            <p className="text-xs text-stone-500 mb-3">
              ยอดคำนวณอัตโนมัติ: {form.num_rooms} ห้อง x {calcNights} คืน x ฿{previewRate} ={" "}
              <strong className="text-[#991B1B]">
                ฿{(form.num_rooms * calcNights * previewRate).toLocaleString()}
              </strong>
            </p>
            {err && (
              <div className="mb-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                {err}
              </div>
            )}
            <form onSubmit={createBooking} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ประเภทห้องพัก *
                  </label>
                  <select
                    required
                    value={form.room_type_id}
                    onChange={(e) => setForm({ ...form, room_type_id: e.target.value, room_id: "" })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="">-- เลือกประเภทห้อง --</option>
                    {roomTypes.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.name}
                      </option>
                    ))}
                  </select>
                </div>
                {canAssignRoom && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      หมายเลขห้อง (ผู้ดูแล/ผู้จัดการเลือก)
                    </label>
                    <select
                      value={form.room_id}
                      onChange={(e) => setForm({ ...form, room_id: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                    >
                      <option value="">-- กำหนดภายหลัง --</option>
                      {rooms
                        .filter(
                          (r) => !form.room_type_id || r.room_type_id === Number(form.room_type_id)
                        )
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            ห้อง {r.room_number}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ประเภทผู้เข้าพัก *
                  </label>
                  <select
                    value={form.customer_type}
                    onChange={(e) => setForm({ ...form, customer_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  >
                    <option value="GENERAL">บุคคลทั่วไป (฿700 / คืน)</option>
                    <option value="OVEC_TEACHER">ข้าราชการครูสังกัด สอศ. (฿600 / คืน)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    จำนวนห้อง *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={34}
                    required
                    value={form.num_rooms}
                    onChange={(e) =>
                      setForm({ ...form, num_rooms: Math.max(1, Math.min(34, Number(e.target.value))) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-semibold text-[#991B1B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ชื่อผู้เข้าพัก *
                  </label>
                  <input
                    required
                    value={form.guest_name}
                    onChange={(e) => setForm({ ...form, guest_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เบอร์โทร * (ขึ้นต้นด้วย 0)
                  </label>
                  <input
                    required
                    value={form.guest_phone}
                    onChange={(e) => setForm({ ...form, guest_phone: e.target.value })}
                    placeholder="0812345678"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  หน่วยงาน (Company)
                </label>
                <input
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  placeholder="เช่น วิทยาลัยเทคนิคพัทลุง (ถ้ามี)"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เช็คอิน *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.check_in_date}
                    onChange={(e) => setForm({ ...form, check_in_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เช็คเอาท์ *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.check_out_date}
                    onChange={(e) => setForm({ ...form, check_out_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">หมายเหตุ</label>
                <input
                  value={form.special_requests}
                  onChange={(e) => setForm({ ...form, special_requests: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              {/* Deposit Section */}
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                <div className="text-xs font-bold text-[#991B1B]">
                  การมัดจำล่วงหน้า (เชื่อมเข้า Master Folio อัตโนมัติเมื่อเช็กอิน)
                </div>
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
                      <option value="2001">2001 มัดจำค่าห้องพัก</option>
                      <option value="2002">2002 มัดจำค่าห้องประชุม</option>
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
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      วันที่มัดจำ
                    </label>
                    <input
                      type="date"
                      value={form.deposit_date}
                      onChange={(e) => setForm({ ...form, deposit_date: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      เวลามัดจำ
                    </label>
                    <input
                      type="time"
                      value={form.deposit_time}
                      onChange={(e) => setForm({ ...form, deposit_time: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      ช่องทางมัดจำ
                    </label>
                    <select
                      value={form.deposit_method}
                      onChange={(e) => setForm({ ...form, deposit_method: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    >
                      <option value="CASH">เงินสด (Cash payment)</option>
                      <option value="TRANSFER">โอนเงิน (Transfer)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNew(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  บันทึกการจอง
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Booking & Deposit Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setEditTarget(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B]">
              แก้ไขการจอง / เพิ่มเงินมัดจำ: {editTarget.booking_code}
            </h2>
            {editErr && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {editErr}
              </div>
            )}
            <form onSubmit={saveEditBooking} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ชื่อผู้เข้าพัก
                  </label>
                  <input
                    required
                    value={editTarget.guest_name}
                    onChange={(e) => setEditTarget({ ...editTarget, guest_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เบอร์โทร
                  </label>
                  <input
                    required
                    value={editTarget.guest_phone}
                    onChange={(e) => setEditTarget({ ...editTarget, guest_phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  หน่วยงาน (Company)
                </label>
                <input
                  value={editTarget.company || ""}
                  onChange={(e) => setEditTarget({ ...editTarget, company: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>

              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                <div className="text-xs font-bold text-[#991B1B]">ข้อมูลการวางเงินมัดจำ</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      รหัสรายการ
                    </label>
                    <select
                      value={editTarget.deposit_code || "2001"}
                      onChange={(e) => setEditTarget({ ...editTarget, deposit_code: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    >
                      <option value="2001">2001 มัดจำค่าห้องพัก</option>
                      <option value="2002">2002 มัดจำค่าห้องประชุม</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      จำนวนเงินมัดจำ (บาท)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editTarget.deposit_amount || 0}
                      onChange={(e) =>
                        setEditTarget({ ...editTarget, deposit_amount: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      วันที่มัดจำ
                    </label>
                    <input
                      type="date"
                      value={editTarget.deposit_date || ""}
                      onChange={(e) => setEditTarget({ ...editTarget, deposit_date: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      เวลามัดจำ
                    </label>
                    <input
                      type="time"
                      value={editTarget.deposit_time || ""}
                      onChange={(e) => setEditTarget({ ...editTarget, deposit_time: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      ช่องทางมัดจำ
                    </label>
                    <select
                      value={editTarget.deposit_method || "CASH"}
                      onChange={(e) =>
                        setEditTarget({ ...editTarget, deposit_method: e.target.value })
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                    >
                      <option value="CASH">เงินสด (Cash payment)</option>
                      <option value="TRANSFER">โอนเงิน (Transfer)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    หมายเหตุมัดจำ
                  </label>
                  <input
                    value={editTarget.deposit_remark || ""}
                    onChange={(e) =>
                      setEditTarget({ ...editTarget, deposit_remark: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs bg-white"
                  />
                </div>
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
                  บันทึกข้อมูล
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Room Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setAssignTarget(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B]">
              จัดสรรหมายเลขห้อง: {assignTarget.booking_code}
            </h2>
            <div className="text-xs text-stone-600">
              ผู้เข้าพัก: <strong>{assignTarget.guest_name}</strong> • ประเภท:{" "}
              <strong>{assignTarget.room_type_name}</strong>
              <br />
              วันที่: {assignTarget.check_in_date} ถึง {assignTarget.check_out_date}
            </div>
            {assignErr && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {assignErr}
              </div>
            )}
            <form onSubmit={assignRoomSubmit} className="space-y-3">
              <select
                required
                value={assignRoomId}
                onChange={(e) => setAssignRoomId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
              >
                <option value="">-- เลือกหมายเลขห้องพัก --</option>
                {rooms
                  .filter((r) => r.status !== "MAINTENANCE")
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      ห้อง {r.room_number} ({r.type_name})
                    </option>
                  ))}
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignTarget(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  บันทึกหมายเลขห้อง
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BookingsPage() {
  return <DashboardShell>{(user) => <BookingsContent user={user} />}</DashboardShell>;
}
