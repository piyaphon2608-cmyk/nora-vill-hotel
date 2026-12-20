"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BedDouble,
  Calendar,
  CheckCircle2,
  Building2,
  Sparkles,
  Users,
  Phone,
  MapPin,
  LogIn,
  ArrowRight,
  Clock,
  Wifi,
  ShieldCheck,
  Presentation,
  X,
} from "lucide-react";

interface RoomType {
  id: number;
  name: string;
  slug: string;
  description: string;
  base_price: number;
  ovec_price: number;
  capacity: number;
  amenities_json: string;
  accent_color: string;
}

interface Room {
  id: number;
  room_number: string;
  floor: number;
  room_type_id: number;
  status: string;
  type_name: string;
  base_price: number;
  capacity: number;
}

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

export default function HomePage() {
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookedIds, setBookedIds] = useState<number[]>([]);
  const [meetingRooms, setMeetingRooms] = useState<MeetingRoom[]>([]);
  const [meetingTarget, setMeetingTarget] = useState<MeetingRoom | null>(null);
  const [meetingForm, setMeetingForm] = useState({
    organizer_name: "",
    organizer_phone: "",
    organization: "",
    event_title: "",
    event_date: "",
    time_slot: "FULL_DAY",
    attendees: 20,
    notes: "",
  });
  const [meetingResult, setMeetingResult] = useState<{
    booking_code: string;
    total_amount: number;
  } | null>(null);
  const [meetingErr, setMeetingErr] = useState("");
  const [meetingSubmitting, setMeetingSubmitting] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    full_name: string;
    role: string;
    phone?: string;
    email?: string;
  } | null>(null);

  const [today, setToday] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");

  useEffect(() => {
    const t = new Date().toISOString().slice(0, 10);
    const tm = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    setToday(t);
    setCheckIn(t);
    setCheckOut(tm);
    setMeetingForm((prev) => ({ ...prev, event_date: prev.event_date || t }));
  }, []);

  const [bookingTarget, setBookingTarget] = useState<{
    roomType: RoomType;
    room: Room | null;
  } | null>(null);
  const [customerType, setCustomerType] = useState<"GENERAL" | "OVEC_TEACHER">("GENERAL");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [company, setCompany] = useState("");
  const [numGuests, setNumGuests] = useState(1);
  const [numRooms, setNumRooms] = useState(1);
  const [specialRequests, setSpecialRequests] = useState("");
  const [bookingResult, setBookingResult] = useState<{
    booking_code: string;
    total_amount: number;
    rate_per_night: number;
    num_rooms?: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/meetings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.meetingRooms) setMeetingRooms(d.meetingRooms);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) {
          setCurrentUser(data.user);
          setGuestName(data.user.full_name || "");
          setGuestPhone(data.user.phone || "");
          setGuestEmail(data.user.email || "");
          setMeetingForm((prev) => ({
            ...prev,
            organizer_name: prev.organizer_name || data.user.full_name || "",
            organizer_phone: prev.organizer_phone || data.user.phone || "",
          }));
        }
      })
      .catch(() => {});
  }, []);

  const loadAvailability = async (cIn: string, cOut: string) => {
    const res = await fetch(`/api/rooms?checkIn=${cIn}&checkOut=${cOut}`);
    if (res.ok) {
      const data = await res.json();
      setRoomTypes(data.roomTypes || []);
      setRooms(data.rooms || []);
      setBookedIds(data.bookedRoomIds || []);
    }
  };

  useEffect(() => {
    if (checkIn && checkOut) {
      loadAvailability(checkIn, checkOut);
    }
  }, [checkIn, checkOut]);

  const nights =
    checkIn && checkOut
      ? Math.max(
          1,
          Math.ceil((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86400000)
        )
      : 1;

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingTarget) return;
    setErrorMsg("");

    const cleanPhone = guestPhone.replace(/[\s\-()]/g, "");
    if (!/^0\d{8,9}$/.test(cleanPhone)) {
      setErrorMsg("กรุณากรอกเบอร์โทรศัพท์ 9-10 หลักขึ้นต้นด้วย 0 (เช่น 0812345678)");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room_id: bookingTarget.room?.id ?? null,
          room_type_id: bookingTarget.roomType.id,
          customer_type: customerType,
          guest_name: guestName,
          guest_phone: guestPhone,
          guest_email: guestEmail,
          company,
          check_in_date: checkIn,
          check_out_date: checkOut,
          num_guests: numGuests,
          num_rooms: numRooms,
          special_requests: specialRequests,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "ไม่สามารถจองห้องพักได้");
      } else {
        setBookingResult(data);
        loadAvailability(checkIn, checkOut);
      }
    } catch {
      setErrorMsg("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setSubmitting(false);
    }
  };

  const availableRoomsForType = (typeId: number) =>
    rooms.filter(
      (r) =>
        r.room_type_id === typeId &&
        !["OOO", "OOI", "MAINTENANCE"].includes(r.status) &&
        !bookedIds.includes(r.id)
    );

  const totalAvailableCount = rooms.filter(
    (r) => !["OOO", "OOI", "MAINTENANCE"].includes(r.status) && !bookedIds.includes(r.id)
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-stone-900">
      {/* Modern Frosted Glass Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-stone-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/nora-vill-logo.png"
              alt="Nora Vill Logo"
              className="w-11 h-11 rounded-full object-contain bg-white border border-stone-200 shadow-xs"
            />
            <div>
              <div className="font-bold text-base sm:text-lg leading-tight text-stone-900">
                โรงแรมโนราวิลล์ <span className="text-[#991B1B] font-semibold text-sm hidden sm:inline">• Nora Vill</span>
              </div>
              <div className="text-xs text-stone-500">
                วิทยาลัยเทคนิคพัทลุง
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="#rooms"
              className="hidden md:inline-block text-sm font-medium text-stone-600 hover:text-[#991B1B] transition px-3 py-1.5"
            >
              ห้องพักและราคา
            </a>
            <a
              href="#meetings"
              className="hidden md:inline-block text-sm font-medium text-stone-600 hover:text-[#991B1B] transition px-3 py-1.5"
            >
              จองห้องประชุม
            </a>
            {currentUser ? (
              <Link
                href={currentUser.role === "GUEST" ? "/guest" : "/dashboard"}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#991B1B] text-white font-semibold text-sm hover:bg-[#7F1D1D] shadow-sm transition"
              >
                <span>{currentUser.role === "GUEST" ? "การจองของฉัน" : "เข้าสู่ระบบจัดการ"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#991B1B] text-white font-semibold text-sm hover:bg-[#7F1D1D] shadow-sm transition"
              >
                <LogIn className="w-4 h-4" />
                <span>เข้าสู่ระบบ</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Modern Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#7F1D1D] via-[#991B1B] to-[#450A0A] text-white py-16 sm:py-24">
        {/* Decorative subtle glow */}
        <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-red-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-white/10 blur-3xl" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 text-red-100 text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>ศูนย์ฝึกปฏิบัติการวิชาชีพการโรงแรม • วิทยาลัยเทคนิคพัทลุง</span>
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.15] tracking-tight">
              พักผ่อนอย่างมีระดับ
              <span className="block text-red-200 mt-1">ณ โรงแรมโนราวิลล์</span>
            </h1>
            <p className="text-red-100/90 text-base sm:text-lg max-w-xl leading-relaxed">
              ห้องพักมาตรฐานสะอาด ทันสมัย ใจกลางเมืองพัทลุง พร้อมบริการห้องพัก{" "}
              <strong className="text-white">Standard เตียงนอนคู่</strong> และ{" "}
              <strong className="text-white">เตียงนอนเดี่ยว</strong>
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#rooms"
                className="px-6 py-3.5 rounded-2xl bg-white text-[#991B1B] font-bold hover:bg-red-50 transition shadow-xl shadow-black/20 inline-flex items-center gap-2"
              >
                <span>จองห้องพักออนไลน์</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="#meetings"
                className="px-6 py-3.5 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/30 text-white font-semibold hover:bg-white/25 transition inline-flex items-center gap-2"
              >
                <Presentation className="w-4 h-4" />
                <span>จองห้องประชุม</span>
              </a>
              <Link
                href="/login"
                className="px-6 py-3.5 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/25 text-white font-semibold hover:bg-white/20 transition"
              >
                เข้าสู่ระบบ
              </Link>
            </div>
          </div>

          {/* Elevated Glass/White Booking Search Card */}
          <div className="lg:col-span-5 bg-white text-stone-900 rounded-3xl p-6 sm:p-7 shadow-2xl border border-white/40">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#991B1B]" />
                <span>ตรวจสอบห้องว่าง</span>
              </h2>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-red-50 text-[#991B1B]">
                ว่าง {totalAvailableCount} / {rooms.length} ห้อง
              </span>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200/80">
                  <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                    เช็คอิน
                  </label>
                  <input
                    type="date"
                    value={checkIn}
                    min={today}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full bg-transparent text-sm font-semibold text-stone-900 focus:outline-none"
                  />
                </div>
                <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200/80">
                  <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                    เช็คเอาท์
                  </label>
                  <input
                    type="date"
                    value={checkOut}
                    min={checkIn}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full bg-transparent text-sm font-semibold text-stone-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-gradient-to-r from-red-50 to-stone-50 border border-red-100 space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-stone-600">ระยะเวลาเข้าพัก</span>
                  <span className="font-bold text-[#991B1B] text-sm">{nights} คืน</span>
                </div>
                <div className="h-px bg-red-100" />
                <div className="flex justify-between items-center">
                  <span className="text-stone-600">บุคคลทั่วไป (฿700/คืน)</span>
                  <span className="font-bold text-stone-900">฿{(nights * 700).toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-stone-600">ข้าราชการครู สอศ. (฿600/คืน)</span>
                  <span className="font-bold text-emerald-700">฿{(nights * 600).toLocaleString()}</span>
                </div>
              </div>

              <a
                href="#rooms"
                className="block w-full text-center py-3.5 rounded-2xl bg-[#991B1B] text-white font-semibold hover:bg-[#7F1D1D] transition shadow-md shadow-red-900/15"
              >
                เลือกประเภทห้องพัก
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Bento Highlights Strip (Building Floor Guide) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-8 relative z-20 w-full">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-sm flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-[#991B1B] flex items-center justify-center shrink-0 font-bold text-xs">
              ชั้น 1
            </div>
            <div>
              <div className="font-bold text-sm text-stone-900">แผนกต้อนรับ &amp; ร้านกาแฟโรงแรม</div>
              <div className="text-xs text-stone-500">เช็กอิน 14:00 • เช็กเอาต์ 12:00 น.</div>
            </div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-sm flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-[#991B1B] flex items-center justify-center shrink-0 font-bold text-xs">
              ชั้น 2
            </div>
            <div>
              <div className="font-bold text-sm text-stone-900">ห้องประชุม 2 ห้อง</div>
              <div className="text-xs text-stone-500">รองรับการจัดอบรม สัมมนา และประชุมวิชาการ</div>
            </div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-stone-200/80 shadow-sm flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-[#991B1B] flex items-center justify-center shrink-0 font-bold text-xs">
              ชั้น 3-4
            </div>
            <div>
              <div className="font-bold text-sm text-stone-900">โซนห้องพัก 34 ห้อง (301–417)</div>
              <div className="text-xs text-stone-500">เงียบสงบ เป็นส่วนตัว พร้อม Wi-Fi ความเร็วสูง</div>
            </div>
          </div>
        </div>
      </section>

      {/* Room Types Showcase */}
      <section id="rooms" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#991B1B]">
              Accommodations
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
              ประเภทห้องพักโรงแรมโนราวิลล์
            </h2>
            <p className="text-stone-500 text-sm mt-1">
              เลือกประเภทห้องพักที่ต้องการ ผู้ดูแลระบบหรือผู้จัดการจะจัดสรรหมายเลขห้องพักให้ท่านก่อนวันเข้าพัก
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {roomTypes.map((rt) => {
            const availRooms = availableRoomsForType(rt.id);
            const amenities: string[] = (() => {
              try {
                return JSON.parse(rt.amenities_json);
              } catch {
                return [];
              }
            })();

            return (
              <div
                key={rt.id}
                className="group bg-white rounded-3xl border border-stone-200/90 shadow-sm overflow-hidden flex flex-col justify-between hover:-translate-y-1 hover:shadow-xl transition-all duration-300"
              >
                <div>
                  {/* Modern Room Visual Header */}
                  <div className="relative h-36 bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#7F1D1D] p-6 flex flex-col justify-between text-white">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm border border-white/20">
                        รองรับสูงสุด {rt.capacity} ท่าน/ห้อง
                      </span>
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full ${
                          availRooms.length > 0
                            ? "bg-white text-[#991B1B]"
                            : "bg-stone-900/60 text-stone-200"
                        }`}
                      >
                        ว่าง {availRooms.length} ห้อง
                      </span>
                    </div>
                    <div className="flex items-end justify-between">
                      <h3 className="text-2xl font-bold tracking-tight">{rt.name}</h3>
                      <BedDouble className="w-8 h-8 text-white/40 group-hover:scale-110 transition" />
                    </div>
                  </div>

                  <div className="p-6 space-y-5">
                    {/* Dual Pricing Strip */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200/80">
                        <div className="text-[11px] text-stone-500">บุคคลทั่วไป</div>
                        <div className="text-xl font-bold text-[#991B1B]">
                          ฿{rt.base_price.toLocaleString()}
                          <span className="text-xs font-normal text-stone-500"> / คืน</span>
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
                        <div className="text-[11px] text-emerald-700">ข้าราชการครู สอศ.</div>
                        <div className="text-xl font-bold text-emerald-700">
                          ฿{(rt.ovec_price ?? 600).toLocaleString()}
                          <span className="text-xs font-normal text-emerald-600"> / คืน</span>
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-stone-600 leading-relaxed">
                      {rt.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {amenities.map((item) => (
                        <span
                          key={item}
                          className="text-xs px-3 py-1 rounded-full bg-stone-100 text-stone-700 font-medium"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="px-6 pb-6 pt-2">
                  <button
                    onClick={() => {
                      setBookingTarget({ roomType: rt, room: null });
                      setNumRooms(1);
                      setNumGuests(1);
                      setBookingResult(null);
                      setErrorMsg("");
                    }}
                    disabled={availRooms.length === 0}
                    className="w-full py-3.5 rounded-2xl bg-[#991B1B] text-white text-sm font-bold hover:bg-[#7F1D1D] disabled:opacity-40 transition shadow-md shadow-red-900/15 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>
                      {availRooms.length > 0 ? `จองห้องพัก (${rt.name})` : "เต็มในช่วงวันที่เลือก"}
                    </span>
                    {availRooms.length > 0 && <ArrowRight className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Meeting Rooms Showcase Section */}
      <section id="meetings" className="bg-white border-t border-stone-200/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="mb-10">
            <span className="text-xs font-bold uppercase tracking-wider text-[#991B1B]">
              Conference &amp; Seminar
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
              จองห้องประชุม (ชั้น 2 โรงแรมโนราวิลล์)
            </h2>
            <p className="text-stone-500 text-sm mt-1">
              รองรับการจัดอบรม สัมมนา และประชุมวิชาการ พร้อมอุปกรณ์โสตทัศนูปกรณ์ครบชุด
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {meetingRooms.map((mr) => (
              <div
                key={mr.id}
                className="group bg-[#FAFAFA] rounded-3xl border border-stone-200/90 shadow-sm overflow-hidden flex flex-col justify-between hover:-translate-y-1 hover:shadow-xl transition-all duration-300"
              >
                <div>
                  <div className="relative h-32 bg-gradient-to-br from-stone-900 via-[#7F1D1D] to-[#991B1B] p-6 flex flex-col justify-between text-white">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white/15 border border-white/20">
                        ชั้น {mr.floor} • รองรับสูงสุด {mr.capacity} ท่าน
                      </span>
                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full ${
                          mr.status === "AVAILABLE"
                            ? "bg-white text-[#991B1B]"
                            : "bg-stone-900/70 text-stone-200"
                        }`}
                      >
                        {mr.status === "AVAILABLE" ? "พร้อมให้บริการ" : "ปิดปรับปรุง"}
                      </span>
                    </div>
                    <div className="flex items-end justify-between">
                      <h3 className="text-2xl font-bold tracking-tight">{mr.name}</h3>
                      <Presentation className="w-7 h-7 text-white/40" />
                    </div>
                  </div>

                  <div className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-2xl bg-white border border-stone-200/80">
                        <div className="text-[11px] text-stone-500">ครึ่งวัน (เช้า / บ่าย)</div>
                        <div className="text-xl font-bold text-[#991B1B]">
                          ฿{mr.half_day_price.toLocaleString()}
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl bg-white border border-stone-200/80">
                        <div className="text-[11px] text-stone-500">เต็มวัน (08:00–17:00)</div>
                        <div className="text-xl font-bold text-[#991B1B]">
                          ฿{mr.full_day_price.toLocaleString()}
                        </div>
                      </div>
                    </div>
                    <p className="text-sm text-stone-600">
                      <strong className="text-stone-800">อุปกรณ์ภายในห้อง:</strong>{" "}
                      {mr.equipment || "-"}
                    </p>
                  </div>
                </div>

                <div className="px-6 pb-6 pt-1">
                  <button
                    disabled={mr.status !== "AVAILABLE"}
                    onClick={() => {
                      setMeetingTarget(mr);
                      setMeetingResult(null);
                      setMeetingErr("");
                    }}
                    className="w-full py-3.5 rounded-2xl bg-[#991B1B] text-white text-sm font-bold hover:bg-[#7F1D1D] disabled:opacity-40 transition shadow-md shadow-red-900/15 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>
                      {mr.status === "AVAILABLE" ? `จอง ${mr.name}` : "ปิดปรับปรุงชั่วคราว"}
                    </span>
                    {mr.status === "AVAILABLE" && <ArrowRight className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modern Footer */}
      <footer className="bg-stone-900 text-stone-300 py-10 mt-auto border-t border-stone-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm">
          <div className="space-y-1">
            <div className="font-bold text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
              <span>โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง</span>
            </div>
            <div className="flex items-center gap-4 text-xs text-stone-400">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-red-400" /> อ.เมือง จ.พัทลุง
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-red-400" /> 074-613-001
              </span>
            </div>
          </div>
          <div className="text-xs text-stone-500">
            ระบบบริหารจัดการโรงแรมโนราวิลล์ • Next.js &amp; SQLite
          </div>
        </div>
      </footer>

      {/* Public Meeting Room Booking Modal */}
      {meetingTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl relative border border-stone-200">
            <button
              onClick={() => setMeetingTarget(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-stone-100 text-stone-500 hover:bg-stone-200 hover:text-stone-800 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {meetingResult ? (
              <div className="text-center py-4 space-y-4">
                <CheckCircle2 className="w-16 h-16 text-emerald-600 mx-auto" />
                <h3 className="text-xl font-bold text-stone-900">ส่งคำขอจองห้องประชุมสำเร็จ!</h3>
                <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 text-sm space-y-1.5">
                  <div>
                    รหัสการจอง:{" "}
                    <span className="font-bold text-[#991B1B]">{meetingResult.booking_code}</span>
                  </div>
                  <div>
                    ห้องประชุม: <span className="font-semibold">{meetingTarget.name}</span>
                  </div>
                  <div>
                    ค่าบริการ:{" "}
                    <span className="font-bold text-[#991B1B]">
                      ฿{meetingResult.total_amount.toLocaleString()}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed px-2">
                  ระบบได้รับคำขอจองห้องประชุมของท่านเรียบร้อยแล้ว กรุณารอเจ้าหน้าที่ของโรงแรมโนราวิลล์ติดต่อกลับเพื่อยืนยันรายละเอียดอีกครั้ง ผ่านช่องทางติดต่อที่ท่านได้ให้ไว้
                </p>
                <button
                  onClick={() => setMeetingTarget(null)}
                  className="px-6 py-2.5 rounded-xl bg-[#991B1B] text-white font-semibold text-sm cursor-pointer"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setMeetingErr("");
                  setMeetingSubmitting(true);
                  try {
                    const res = await fetch("/api/meetings", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        ...meetingForm,
                        meeting_room_id: meetingTarget.id,
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok) {
                      setMeetingErr(data.error || "ไม่สามารถจองห้องประชุมได้");
                    } else {
                      setMeetingResult(data);
                    }
                  } catch {
                    setMeetingErr("เกิดข้อผิดพลาดในการเชื่อมต่อ");
                  } finally {
                    setMeetingSubmitting(false);
                  }
                }}
                className="space-y-3.5"
              >
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                    Meeting Reservation
                  </span>
                  <h3 className="text-xl font-bold text-stone-900">จอง {meetingTarget.name}</h3>
                  <p className="text-xs text-stone-500">
                    ค่าบริการ:{" "}
                    <strong className="text-[#991B1B]">
                      ฿
                      {(meetingForm.time_slot === "FULL_DAY"
                        ? meetingTarget.full_day_price
                        : meetingTarget.half_day_price
                      ).toLocaleString()}
                    </strong>
                  </p>
                </div>

                {meetingErr && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                    {meetingErr}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ชื่อหัวข้อการประชุม / กิจกรรม *
                  </label>
                  <input
                    required
                    value={meetingForm.event_title}
                    onChange={(e) => setMeetingForm({ ...meetingForm, event_title: e.target.value })}
                    placeholder="เช่น โครงการอบรม / ประชุมวิชาการ"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      ชื่อผู้ติดต่อ *
                    </label>
                    <input
                      required
                      value={meetingForm.organizer_name}
                      onChange={(e) =>
                        setMeetingForm({ ...meetingForm, organizer_name: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      เบอร์โทรศัพท์ *
                    </label>
                    <input
                      required
                      value={meetingForm.organizer_phone}
                      onChange={(e) =>
                        setMeetingForm({ ...meetingForm, organizer_phone: e.target.value })
                      }
                      placeholder="0812345678"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      วันที่ใช้งาน *
                    </label>
                    <input
                      type="date"
                      required
                      min={today}
                      value={meetingForm.event_date}
                      onChange={(e) =>
                        setMeetingForm({ ...meetingForm, event_date: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      ช่วงเวลา *
                    </label>
                    <select
                      value={meetingForm.time_slot}
                      onChange={(e) =>
                        setMeetingForm({ ...meetingForm, time_slot: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    >
                      <option value="MORNING">
                        ช่วงเช้า 08:00-12:00 (฿{meetingTarget.half_day_price})
                      </option>
                      <option value="AFTERNOON">
                        ช่วงบ่าย 13:00-17:00 (฿{meetingTarget.half_day_price})
                      </option>
                      <option value="FULL_DAY">
                        เต็มวัน 08:00-17:00 (฿{meetingTarget.full_day_price})
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      หน่วยงาน / องค์กร
                    </label>
                    <input
                      value={meetingForm.organization}
                      onChange={(e) =>
                        setMeetingForm({ ...meetingForm, organization: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      จำนวนผู้เข้าร่วม (สูงสุด {meetingTarget.capacity})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={meetingTarget.capacity}
                      value={meetingForm.attendees}
                      onChange={(e) =>
                        setMeetingForm({ ...meetingForm, attendees: Number(e.target.value) })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setMeetingTarget(null)}
                    className="px-4 py-2.5 rounded-xl border border-stone-300 text-sm cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={meetingSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-bold hover:bg-[#7F1D1D] disabled:opacity-50 cursor-pointer"
                  >
                    {meetingSubmitting ? "กำลังบันทึก..." : "ยืนยันจองห้องประชุม"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modern Booking Modal */}
      {bookingTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl relative border border-stone-200">
            <button
              onClick={() => setBookingTarget(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-stone-100 text-stone-500 hover:bg-stone-200 hover:text-stone-800 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {bookingResult ? (
              <div className="text-center py-4 space-y-4">
                <CheckCircle2 className="w-16 h-16 text-emerald-600 mx-auto" />
                <h3 className="text-xl font-bold text-stone-900">ส่งคำขอจองห้องพักสำเร็จ!</h3>
                <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 text-sm space-y-1.5">
                  <div>
                    รหัสการจอง:{" "}
                    <span className="font-bold text-[#991B1B]">{bookingResult.booking_code}</span>
                  </div>
                  <div>
                    ประเภทห้อง: <span className="font-semibold">{bookingTarget.roomType.name}</span>{" "}
                    ({bookingResult.num_rooms || numRooms} ห้อง • รอจัดสรรหมายเลขห้อง)
                  </div>
                  <div>
                    อัตรา {bookingResult.num_rooms || numRooms} ห้อง x {nights} คืน x ฿{bookingResult.rate_per_night} ={" "}
                    <span className="font-bold text-[#991B1B]">
                      ฿{bookingResult.total_amount.toLocaleString()}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed px-2">
                  ระบบได้รับคำขอจองห้องพักของท่านเรียบร้อยแล้ว กรุณารอเจ้าหน้าที่ของโรงแรมโนราวิลล์ติดต่อกลับเพื่อยืนยันรายละเอียดอีกครั้ง ผ่านช่องทางติดต่อที่ท่านได้ให้ไว้
                </p>
                <div className="flex gap-2 justify-center pt-2">
                  <button
                    onClick={() => setBookingTarget(null)}
                    className="px-5 py-2.5 rounded-xl bg-[#991B1B] text-white font-semibold text-sm cursor-pointer"
                  >
                    ปิดหน้าต่าง
                  </button>
                  {currentUser?.role === "GUEST" && (
                    <Link
                      href="/guest"
                      className="px-5 py-2.5 rounded-xl bg-stone-900 text-white font-semibold text-sm"
                    >
                      ดูการจองของฉัน
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleBookSubmit} className="space-y-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                    Reservation
                  </span>
                  <h3 className="text-xl font-bold text-stone-900">
                    จอง {bookingTarget.roomType.name}
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {checkIn} ถึง {checkOut} ({nights} คืน • {numRooms} ห้อง) • รวม{" "}
                    <span className="font-bold text-[#991B1B] text-sm">
                      ฿
                      {(
                        nights *
                        numRooms *
                        (customerType === "OVEC_TEACHER"
                          ? bookingTarget.roomType.ovec_price ?? 600
                          : bookingTarget.roomType.base_price ?? 700)
                      ).toLocaleString()}
                    </span>
                  </p>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                    {errorMsg}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1.5">
                    ประเภทผู้เข้าพัก (คำนวณราคาอัตโนมัติ) *
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCustomerType("GENERAL")}
                      className={`p-3 rounded-2xl border text-xs font-semibold text-left transition cursor-pointer ${
                        customerType === "GENERAL"
                          ? "border-[#991B1B] bg-red-50/70 text-[#991B1B] ring-1 ring-[#991B1B]"
                          : "border-stone-200 text-stone-700 hover:border-stone-300"
                      }`}
                    >
                      <div>บุคคลทั่วไป</div>
                      <div className="text-base font-bold mt-0.5">฿700 / คืน</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomerType("OVEC_TEACHER")}
                      className={`p-3 rounded-2xl border text-xs font-semibold text-left transition cursor-pointer ${
                        customerType === "OVEC_TEACHER"
                          ? "border-[#991B1B] bg-red-50/70 text-[#991B1B] ring-1 ring-[#991B1B]"
                          : "border-stone-200 text-stone-700 hover:border-stone-300"
                      }`}
                    >
                      <div>ข้าราชการครูสังกัด สอศ.</div>
                      <div className="text-base font-bold mt-0.5">฿600 / คืน</div>
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      ชื่อ-นามสกุล ผู้เข้าพัก *
                    </label>
                    <input
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="เช่น นายสมศักดิ์ ใจดี"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      เบอร์โทรศัพท์ * (9-10 หลัก)
                    </label>
                    <input
                      required
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="0812345678"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    หน่วยงาน (Company)
                  </label>
                  <input
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="เช่น วิทยาลัยเทคนิคพัทลุง / อบจ.พัทลุง (ถ้ามี)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                  />
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      จำนวนห้อง * (1–34)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={34}
                      value={numRooms}
                      onChange={(e) => setNumRooms(Math.max(1, Math.min(34, Number(e.target.value))))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm font-bold text-[#991B1B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      ผู้เข้าพักรวม (สูงสุด {bookingTarget.roomType.capacity * numRooms})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={bookingTarget.roomType.capacity * numRooms}
                      value={numGuests}
                      onChange={(e) => setNumGuests(Math.max(1, Number(e.target.value)))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">อีเมล</label>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="email@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    คำขอเพิ่มเติม
                  </label>
                  <textarea
                    rows={2}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="เช่น ขอเตียงเสริม, เช็คอินช่วงค่ำ"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBookingTarget(null)}
                    className="px-4 py-2.5 rounded-xl border border-stone-300 text-sm font-medium cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-bold hover:bg-[#7F1D1D] disabled:opacity-50 cursor-pointer shadow-md shadow-red-900/15"
                  >
                    {submitting ? "กำลังบันทึก..." : "ยืนยันการจองห้องพัก"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
