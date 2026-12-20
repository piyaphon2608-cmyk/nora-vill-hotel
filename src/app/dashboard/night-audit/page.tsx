"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import { Moon, CheckCircle2, Play, CalendarArrowUp, Presentation } from "lucide-react";

interface NightAuditRoom {
  id: number;
  booking_code: string;
  guest_name: string;
  room_number: string;
  room_type_name: string;
  rate_per_night: number;
  master_folio_number: string;
  balance: number;
  isPostedToday: boolean;
}

interface MeetingBooking {
  id: number;
  booking_code: string;
  meeting_room_name: string;
  event_title: string;
  total_amount: number;
  status: string;
}

interface DailyTx {
  id: number;
  folio_number: string;
  room_number: string;
  account_name: string;
  code: string;
  description: string;
  amount: number;
  tx_time: string;
}

function NightAuditContent() {
  const [businessDate, setBusinessDate] = useState("");
  const [rooms, setRooms] = useState<NightAuditRoom[]>([]);
  const [meetings, setMeetings] = useState<MeetingBooking[]>([]);
  const [dailyTx, setDailyTx] = useState<DailyTx[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res = await fetch("/api/night-audit");
    if (res.ok) {
      const d = await res.json();
      setBusinessDate(d.businessDate || "");
      setRooms(d.rooms || []);
      setMeetings(d.meetingBookings || []);
      setDailyTx(d.dailyTx || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const runAction = async (payload: Record<string, unknown>, successText: string) => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/night-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "ไม่สามารถดำเนินการได้");
      } else {
        setMsg(
          data.nextDate
            ? `ปิดรอบประจำวัน ${data.previousDate} สำเร็จ! เปลี่ยนวันที่ระบบเป็น ${data.nextDate} แล้ว`
            : `${successText} (บันทึกแล้ว ${data.postedCount ?? 0} ห้อง)`
        );
        load();
      }
    } finally {
      setBusy(false);
    }
  };

  const unpostedCount = rooms.filter((r) => !r.isPostedToday).length;
  const totalPostedCharges = dailyTx
    .filter((t) => t.amount > 0)
    .reduce((s, t) => s + Number(t.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <Moon className="w-6 h-6 text-[#DC2626]" />
            <span>Night Audit — ตรวจสอบบัญชีและปิดรอบประจำวัน</span>
          </h1>
          <p className="text-sm text-stone-600">
            วันที่ระบบปัจจุบัน (Business Date):{" "}
            <strong className="text-[#991B1B] font-mono">{businessDate}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy || unpostedCount === 0}
            onClick={() =>
              runAction({ action: "POST_ALL" }, "บันทึกค่าห้องพักประจำวัน (Posting 4001) ทุกห้อง")
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Posting ค่าห้องพร้อมกันทุกห้อง ({unpostedCount})</span>
          </button>

          <button
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  `ยืนยันปิดรอบประจำวันที่ ${businessDate} และเปลี่ยนวันที่ระบบเป็นวันถัดไป?`
                )
              ) {
                runAction({ action: "CLOSE_DAY" }, "");
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] disabled:opacity-40 cursor-pointer"
          >
            <CalendarArrowUp className="w-4 h-4" />
            <span>ปิดรอบประจำวัน (เปลี่ยนเป็นวันถัดไป)</span>
          </button>
        </div>
      </div>

      {msg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {err}
        </div>
      )}

      {/* Room Posting Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <div className="p-4 border-b border-stone-200 flex items-center justify-between">
          <span className="font-bold text-[#991B1B]">
            1. ตรวจสอบและบันทึกค่าห้องพักประจำวัน (4001 Room Charge) — {rooms.length} ห้อง
          </span>
          <span className="text-xs text-stone-500">รอ Posting: {unpostedCount} ห้อง</span>
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3 px-4">ห้อง</th>
              <th className="py-3 px-4">Master Folio</th>
              <th className="py-3 px-4">ผู้เข้าพัก</th>
              <th className="py-3 px-4 text-right">ค่าห้อง/คืน</th>
              <th className="py-3 px-4 text-right">ยอดคงค้าง Folio</th>
              <th className="py-3 px-4 text-center">สถานะ Posting วันนี้</th>
              <th className="py-3 px-4 text-right">ดำเนินการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rooms.map((r) => (
              <tr key={r.id}>
                <td className="py-3 px-4 font-bold text-[#991B1B]">ห้อง {r.room_number}</td>
                <td className="py-3 px-4 font-mono text-xs">{r.master_folio_number}</td>
                <td className="py-3 px-4 font-medium">{r.guest_name}</td>
                <td className="py-3 px-4 text-right">฿{r.rate_per_night.toLocaleString()}</td>
                <td className="py-3 px-4 text-right font-semibold">
                  ฿{r.balance.toLocaleString()}
                </td>
                <td className="py-3 px-4 text-center">
                  {r.isPostedToday ? (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      บันทึกแล้ว
                    </span>
                  ) : (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      รอบันทึก
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 text-right">
                  {!r.isPostedToday && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          { action: "POST_SINGLE", booking_id: r.id },
                          `Posting ห้อง ${r.room_number} เรียบร้อย`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] cursor-pointer"
                    >
                      Posting รายห้อง
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rooms.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-stone-400">
                  ไม่มีห้องที่กำลังเข้าพักในขณะนี้
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Meeting & Other Revenue Check */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 space-y-3">
          <h2 className="font-bold text-[#991B1B] flex items-center gap-2">
            <Presentation className="w-5 h-5" />
            <span>2. ตรวจสอบค่าห้องประชุมประจำวันที่ {businessDate}</span>
          </h2>
          {meetings.length === 0 ? (
            <div className="text-xs text-stone-400 py-4 text-center">
              ไม่มีรายการใช้ห้องประชุมในวันนี้
            </div>
          ) : (
            <div className="space-y-2">
              {meetings.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-stone-50 border border-stone-200 flex justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-[#991B1B]">{m.meeting_room_name}</div>
                    <div>{m.event_title}</div>
                  </div>
                  <div className="text-right font-bold">฿{m.total_amount.toLocaleString()}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#991B1B]">
              3. รายการบัญชีที่บันทึกในวันที่ {businessDate}
            </h2>
            <span className="text-xs font-bold text-emerald-700">
              ยอดค่าใช้จ่ายรวม ฿{totalPostedCharges.toLocaleString()}
            </span>
          </div>
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {dailyTx.map((t) => (
              <div
                key={t.id}
                className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 flex justify-between text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-[#991B1B]">{t.folio_number}</span> •{" "}
                  <span>{t.description}</span>
                </div>
                <span className="font-mono font-bold">
                  ฿{Number(t.amount).toLocaleString()}
                </span>
              </div>
            ))}
            {dailyTx.length === 0 && (
              <div className="text-xs text-stone-400 py-4 text-center">
                ยังไม่มีรายการบันทึกบัญชีในวันนี้
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function NightAuditPage() {
  return <DashboardShell>{() => <NightAuditContent />}</DashboardShell>;
}
