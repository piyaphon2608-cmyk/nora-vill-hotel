"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { FOLIO_TRANSACTION_CODES } from "@/lib/folioCodes";
import { Building, Plus, Printer, Lock, X } from "lucide-react";

interface FolioTx {
  id: number;
  tx_date: string;
  tx_time: string;
  code: string;
  description: string;
  remark: string;
  amount: number;
}

interface HouseFolio {
  id: number;
  folio_number: string;
  account_name: string;
  room_number: string;
  remark: string;
  balance: number;
  transactions: FolioTx[];
}

function fmtThaiShort(iso: string): string {
  if (!iso) return "-";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y + 543}`;
}

function HouseFolioContent({ user }: { user: DashboardUser }) {
  const [folios, setFolios] = useState<HouseFolio[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [newForm, setNewForm] = useState({
    account_name: "",
    room_number: "ห้องประชุมโนรา 1",
    remark: "",
  });

  const [txCode, setTxCode] = useState("4002");
  const [txAmount, setTxAmount] = useState("");
  const [txRemark, setTxRemark] = useState("");
  const [closeErr, setCloseErr] = useState("");
  const [closeMsg, setCloseMsg] = useState("");
  const [printedAt, setPrintedAt] = useState("");

  useEffect(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    setPrintedAt(
      `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(
        now.getHours()
      )}:${pad(now.getMinutes())}`
    );
  }, []);

  const load = async () => {
    const res = await fetch("/api/folios?category=HOUSE");
    if (res.ok) {
      const data = await res.json();
      const list = (data.folios || []) as HouseFolio[];
      setFolios(list);
      if (list.length > 0 && !selectedId) setSelectedId(list[0].id);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const activeFolio = folios.find((f) => f.id === selectedId) || folios[0];

  const createHouseFolio = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/folios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_HOUSE_FOLIO", ...newForm }),
    });
    if (res.ok) {
      const data = await res.json();
      setShowNew(false);
      setNewForm({ account_name: "", room_number: "ห้องประชุมโนรา 1", remark: "" });
      await load();
      setSelectedId(data.id);
    }
  };

  const postTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFolio) return;
    const res = await fetch("/api/folios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "POST_TRANSACTION",
        folio_id: activeFolio.id,
        code: txCode,
        amount: Number(txAmount),
        remark: txRemark,
      }),
    });
    if (res.ok) {
      setTxAmount("");
      setTxRemark("");
      load();
    }
  };

  const handleCloseFolio = async () => {
    if (!activeFolio) return;
    setCloseErr("");
    setCloseMsg("");
    if (Math.abs(activeFolio.balance) > 0.01) {
      setCloseErr(
        `ไม่สามารถ Close Folio ได้ เนื่องจากยอดคงเหลือคือ ฿${activeFolio.balance.toLocaleString()} (ต้องชำระให้เหลือ 0 บาทก่อน)`
      );
      return;
    }
    if (!confirm(`ยืนยัน Close Folio (${activeFolio.folio_number}) เพื่อย้ายไปบันทึกประวัติ?`)) return;
    const res = await fetch("/api/folios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CLOSE_FOLIO", folio_id: activeFolio.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCloseErr(data.error || "ไม่สามารถปิด Folio ได้");
    } else {
      setCloseMsg(`ปิด ${activeFolio.folio_number} และย้ายไปที่เมนูบันทึกประวัติเรียบร้อยแล้ว`);
      setSelectedId(null);
      load();
    }
  };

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
            <Building className="w-6 h-6 text-[#DC2626]" />
            <span>House Folio (บัญชีห้องประชุม / เช่าสถานที่)</span>
          </h1>
          <p className="text-sm text-stone-600">
            บันทึกค่าใช้จ่ายสำหรับลูกค้าที่ใช้ห้องประชุม เช่าสถานที่ หรือบริการอื่นๆ
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowNew(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#991B1B] text-[#991B1B] bg-white text-sm font-semibold hover:bg-red-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> เปิด House Folio ใหม่
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
          >
            <Printer className="w-4 h-4" /> พิมพ์ A4 แนวตั้ง
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-2 no-print">
          <div className="text-xs font-bold text-stone-600">รายการ House Folio ({folios.length})</div>
          {folios.map((f) => (
            <button
              key={f.id}
              onClick={() => setSelectedId(f.id)}
              className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                activeFolio?.id === f.id
                  ? "border-[#991B1B] bg-red-50/70 ring-1 ring-[#991B1B]"
                  : "border-stone-200 hover:bg-stone-50"
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="font-mono text-xs font-bold text-[#991B1B]">
                  {f.folio_number}
                </span>
                <span className="text-xs font-bold">฿{f.balance.toLocaleString()}</span>
              </div>
              <div className="text-sm font-semibold text-stone-900 mt-0.5">{f.account_name}</div>
              <div className="text-xs text-stone-500">{f.room_number}</div>
            </button>
          ))}
          {folios.length === 0 && (
            <div className="text-xs text-stone-400 text-center py-6">
              ยังไม่มี House Folio — กด &quot;เปิด House Folio ใหม่&quot; ด้านบน
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-4 print:col-span-12">
          {activeFolio && (
            <>
              <form
                onSubmit={postTx}
                className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm grid sm:grid-cols-12 gap-2 no-print"
              >
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    รหัสรายการ
                  </label>
                  <select
                    value={txCode}
                    onChange={(e) => setTxCode(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-stone-300 text-xs"
                  >
                    {FOLIO_TRANSACTION_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} {c.nameTh} ({c.type === "CHARGE" ? "+" : "-"})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    จำนวนเงิน *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-stone-300 text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    หมายเหตุ
                  </label>
                  <input
                    value={txRemark}
                    onChange={(e) => setTxRemark(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-stone-300 text-xs"
                  />
                </div>
                <div className="sm:col-span-2 flex items-end">
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    บันทึกรายการ
                  </button>
                </div>
              </form>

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
                    <div className="text-2xl font-bold text-[#7F1D1D]">House Folio</div>
                    <div className="text-xs font-mono font-bold text-[#7F1D1D] mt-1">
                      {activeFolio.folio_number}
                    </div>
                  </div>
                </div>

                <div className="border-t-[3px] border-[#7F1D1D]" />
                <div className="border-t border-[#C89D54] mt-0.5 mb-4" />

                <div className="border border-[#D6C7A9] bg-[#FFFDF7] p-3 mb-4 text-xs grid grid-cols-2 gap-3">
                  <div>
                    <span className="font-bold text-[#7F1D1D]">Account Name : </span>
                    <span>{activeFolio.account_name}</span>
                  </div>
                  <div>
                    <span className="font-bold text-[#7F1D1D]">Location / Room : </span>
                    <span>{activeFolio.room_number}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="font-bold text-[#7F1D1D]">Remark : </span>
                    <span>{activeFolio.remark || "-"}</span>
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

                <div className="mt-10 pt-2 border-t border-[#C89D54] flex justify-between text-[10px] text-stone-600">
                  <div>
                    Printed on: {printedAt} &nbsp;&nbsp; Printed by: {user.full_name}
                  </div>
                  <div>Nora Vill — Phatthalung Technical College</div>
                </div>
              </div>

              {/* Close Folio Bar at Bottom */}
              <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 no-print">
                <div className="text-xs text-stone-600">
                  เมื่อลูกค้าชำระยอดจนเหลือ <strong>0 บาท</strong> แล้ว สามารถกด Close Folio เพื่อย้ายไปยังเมนูบันทึกประวัติได้
                  {closeErr && <div className="text-rose-600 font-semibold mt-1">{closeErr}</div>}
                  {closeMsg && <div className="text-emerald-700 font-semibold mt-1">{closeMsg}</div>}
                </div>
                <button
                  type="button"
                  onClick={handleCloseFolio}
                  disabled={Math.abs(activeFolio.balance) > 0.01}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-black disabled:opacity-40 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Close Folio (ยอด ฿{activeFolio.balance.toLocaleString()})</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {showNew && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowNew(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">เปิด House Folio ใหม่</h2>
            <form onSubmit={createHouseFolio} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ชื่อบัญชี / หน่วยงาน *
                </label>
                <input
                  required
                  value={newForm.account_name}
                  onChange={(e) => setNewForm({ ...newForm, account_name: e.target.value })}
                  placeholder="เช่น สำนักงานอาชีวศึกษาจังหวัดพัทลุง"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  สถานที่ / ห้องประชุม
                </label>
                <input
                  value={newForm.room_number}
                  onChange={(e) => setNewForm({ ...newForm, room_number: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">หมายเหตุ</label>
                <input
                  value={newForm.remark}
                  onChange={(e) => setNewForm({ ...newForm, remark: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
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
                  สร้าง House Folio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function HouseFolioPage() {
  return <DashboardShell>{(user) => <HouseFolioContent user={user} />}</DashboardShell>;
}
