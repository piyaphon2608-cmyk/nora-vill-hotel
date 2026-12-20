"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { FolderArchive, Search, Printer } from "lucide-react";

interface FolioTx {
  id: number;
  tx_date: string;
  tx_time: string;
  code: string;
  description: string;
  remark: string;
  amount: number;
}

interface HistoryFolio {
  id: number;
  folio_number: string;
  folio_category: string;
  folio_label: string;
  booking_code: string | null;
  account_name: string;
  guest_name: string | null;
  guest_names_json: string | null;
  company: string | null;
  room_number: string;
  current_room_number: string | null;
  check_in_date: string | null;
  check_out_date: string | null;
  rate_per_night: number | null;
  closed_at: string | null;
  balance: number;
  transactions: FolioTx[];
}

function fmtThaiShort(iso: string | null): string {
  if (!iso) return "-";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y + 543}`;
}

function HistoryRecordContent({ user }: { user: DashboardUser }) {
  const [folios, setFolios] = useState<HistoryFolio[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [searchText, setSearchText] = useState("");
  const [searchCheckIn, setSearchCheckIn] = useState("");
  const [searchCheckOut, setSearchCheckOut] = useState("");
  const [printedAt, setPrintedAt] = useState("");

  useEffect(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    setPrintedAt(
      `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(
        now.getHours()
      )}:${pad(now.getMinutes())}`
    );

    fetch("/api/folios?scope=history")
      .then((r) => (r.ok ? r.json() : { folios: [] }))
      .then((d) => {
        const list = (d.folios || []) as HistoryFolio[];
        setFolios(list);
        if (list.length > 0) setSelectedId(list[0].id);
      });
  }, []);

  const filtered = folios.filter((f) => {
    const q = searchText.trim().toLowerCase();
    const names = [f.guest_name, f.account_name, f.guest_names_json, f.company, f.folio_number]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const matchText = !q || names.includes(q);
    const matchIn = !searchCheckIn || f.check_in_date === searchCheckIn;
    const matchOut = !searchCheckOut || f.check_out_date === searchCheckOut;
    return matchText && matchIn && matchOut;
  });

  const activeFolio = filtered.find((f) => f.id === selectedId) || filtered[0];

  return (
    <div className="space-y-5">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body {
            background: #ffffff !important;
          }
        }
      `}</style>

      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <FolderArchive className="w-6 h-6 text-[#DC2626]" />
            <span>บันทึกประวัติ (History Record)</span>
          </h1>
          <p className="text-sm text-stone-600">
            รวบรวม Guest Folio ที่ Check out แล้ว และ House Folio ที่ Close Folio แล้ว สามารถค้นหาและพิมพ์ย้อนหลังได้
          </p>
        </div>

        <button
          onClick={() => window.print()}
          disabled={!activeFolio}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] disabled:opacity-40 cursor-pointer"
        >
          <Printer className="w-4 h-4" /> พิมพ์ A4 ย้อนหลัง
        </button>
      </div>

      {/* Multi-criteria Search Bar */}
      <div className="no-print bg-white rounded-2xl border border-stone-200 p-4 shadow-sm grid sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="ค้นหาชื่อผู้เข้าพัก / ผู้ใช้บริการ / หน่วยงาน / เลข Folio..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-xs"
          />
        </div>
        <div>
          <input
            type="date"
            value={searchCheckIn}
            onChange={(e) => setSearchCheckIn(e.target.value)}
            title="ค้นหาตามวันที่เข้าพัก"
            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs"
          />
        </div>
        <div className="flex gap-2">
          <input
            type="date"
            value={searchCheckOut}
            onChange={(e) => setSearchCheckOut(e.target.value)}
            title="ค้นหาตามวันที่ออก"
            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs"
          />
          {(searchText || searchCheckIn || searchCheckOut) && (
            <button
              onClick={() => {
                setSearchText("");
                setSearchCheckIn("");
                setSearchCheckOut("");
              }}
              className="px-3 py-2 rounded-xl border border-stone-300 text-xs hover:bg-stone-100 shrink-0 cursor-pointer"
            >
              ล้าง
            </button>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-2 max-h-[560px] overflow-y-auto no-print">
          <div className="text-xs font-bold text-stone-600">
            รายการประวัติทั้งหมด ({filtered.length} รายการ)
          </div>
          {filtered.map((f) => (
            <button
              key={f.id}
              onClick={() => setSelectedId(f.id)}
              className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                activeFolio?.id === f.id
                  ? "border-[#991B1B] bg-red-50/70 ring-1 ring-[#991B1B]"
                  : "border-stone-200 hover:bg-stone-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#991B1B]">
                  {f.folio_number}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold">
                  {f.folio_category === "HOUSE" ? "House Folio" : `${f.folio_label} • ห้อง ${f.current_room_number || f.room_number}`}
                </span>
              </div>
              <div className="text-xs font-bold text-stone-900 mt-1">
                {f.guest_name || f.account_name}
              </div>
              {f.company && <div className="text-[11px] text-stone-500">{f.company}</div>}
              {f.check_in_date && (
                <div className="text-[10px] text-stone-400 mt-0.5">
                  {fmtThaiShort(f.check_in_date)} → {fmtThaiShort(f.check_out_date)}
                </div>
              )}
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="text-xs text-stone-400 text-center py-8">
              ไม่พบประวัติที่ตรงกับเงื่อนไขการค้นหา
            </div>
          )}
        </div>

        <div className="lg:col-span-8 print:col-span-12">
          {activeFolio ? (
            <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 sm:p-8 print:border-0 print:shadow-none print:p-0">
              <div className="flex items-start justify-between gap-4 pb-3">
                <div className="flex items-start gap-3">
                  <img
                    src="/nora-vill-logo.png"
                    alt="Nora Vill Logo"
                    className="w-16 h-16 rounded-full object-contain shrink-0"
                  />
                  <div>
                    <div className="text-xl font-bold text-[#7F1D1D]">Nora Vill</div>
                    <div className="text-[11px] font-bold text-[#9A7B3E] uppercase">
                      PHATTHALUNG TECHNICAL COLLEGE
                    </div>
                    <div className="text-xs font-bold text-stone-800">
                      อาคารปฏิบัติการเรียนการสอนแผนกวิชาการโรงแรมและการท่องเที่ยว (โนราวิลล์)
                    </div>
                    <div className="text-[11px] text-stone-600">
                      248 ถนนราเมศวร์ ตำบลคูหาสวรรค์ อำเภอเมือง จังหวัดพัทลุง 93000 | Tel. 096 246 9986
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-bold text-[#7F1D1D]">
                    {activeFolio.folio_category === "HOUSE" ? "House Folio" : "Guest Folio"}
                  </div>
                  <div className="text-xs font-mono font-bold text-[#7F1D1D]">
                    {activeFolio.folio_number} ({activeFolio.folio_label})
                  </div>
                </div>
              </div>

              <div className="border-t-[3px] border-[#7F1D1D]" />
              <div className="border-t border-[#C89D54] mt-0.5 mb-4" />

              <div className="border border-[#D6C7A9] bg-[#FFFDF7] p-3 mb-4 text-xs grid grid-cols-2 gap-2">
                <div>
                  <span className="font-bold text-[#7F1D1D]">Name : </span>
                  {activeFolio.guest_name || activeFolio.account_name}
                </div>
                <div>
                  <span className="font-bold text-[#7F1D1D]">Room / Location : </span>
                  {activeFolio.current_room_number || activeFolio.room_number}
                </div>
                <div>
                  <span className="font-bold text-[#7F1D1D]">Arrival / Departure : </span>
                  {fmtThaiShort(activeFolio.check_in_date)} → {fmtThaiShort(activeFolio.check_out_date)}
                </div>
                <div>
                  <span className="font-bold text-[#7F1D1D]">Company : </span>
                  {activeFolio.company || "-"}
                </div>
              </div>

              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#7F1D1D] text-white">
                    <th className="py-2 px-2.5 border border-[#7F1D1D] w-24 text-center">Date</th>
                    <th className="py-2 px-2.5 border border-[#7F1D1D] w-16 text-center">Time</th>
                    <th className="py-2 px-2.5 border border-[#7F1D1D] w-16 text-center">No.</th>
                    <th className="py-2 px-2.5 border border-[#7F1D1D] text-left">Description</th>
                    <th className="py-2 px-2.5 border border-[#7F1D1D] w-28 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {activeFolio.transactions.map((t, idx) => (
                    <tr key={t.id} className={idx % 2 === 0 ? "bg-[#FFFDF7]" : "bg-white"}>
                      <td className="py-1.5 px-2.5 border border-[#D6C7A9] text-center">
                        {fmtThaiShort(t.tx_date)}
                      </td>
                      <td className="py-1.5 px-2.5 border border-[#D6C7A9] text-center">
                        {t.tx_time}
                      </td>
                      <td className="py-1.5 px-2.5 border border-[#D6C7A9] text-center font-mono">
                        {t.code}
                      </td>
                      <td className="py-1.5 px-2.5 border border-[#D6C7A9]">
                        {t.description}
                        {t.remark ? <span className="text-stone-500"> — {t.remark}</span> : ""}
                      </td>
                      <td className="py-1.5 px-2.5 border border-[#D6C7A9] text-right font-mono font-semibold">
                        {t.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#FFFDF7] font-bold text-sm">
                    <td colSpan={4} className="py-2 px-3 border border-[#7F1D1D] text-right text-[#7F1D1D]">
                      Balance :
                    </td>
                    <td className="py-2 px-2.5 border border-[#7F1D1D] text-right font-mono text-[#7F1D1D]">
                      {activeFolio.balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-8 pt-2 border-t border-[#C89D54] flex justify-between text-[10px] text-stone-600">
                <div>
                  Printed on: {printedAt} &nbsp;&nbsp; Printed by: {user.full_name}
                </div>
                <div>Nora Vill — History Record</div>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-400">
              เลือกรายการประวัติทางด้านซ้ายเพื่อดูรายละเอียดและพิมพ์ย้อนหลัง
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function HistoryRecordPage() {
  return <DashboardShell>{(user) => <HistoryRecordContent user={user} />}</DashboardShell>;
}
