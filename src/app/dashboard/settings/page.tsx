"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import { Settings, Save, RefreshCw, ExternalLink, FileSpreadsheet, ShieldAlert, Trash2, AlertTriangle } from "lucide-react";

const DEFAULT_SPREADSHEET_URL =
  "https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit";

function SettingsContent({ user }: { user: { role: string } }) {
  const isAdmin = user.role === "ADMIN";
  const [form, setForm] = useState({
    hotel_name: "",
    contact_phone: "",
    contact_email: "",
    address: "",
    check_in_time: "14:00",
    check_out_time: "12:00",
    general_price: 700,
    ovec_price: 600,
    google_sheets_url: "",
    google_spreadsheet_url: DEFAULT_SPREADSHEET_URL,
  });
  const [saved, setSaved] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [dbMode, setDbMode] = useState<string | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [includeAuditLogs, setIncludeAuditLogs] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const loadSyncStatus = () => {
    fetch("/api/sheets-sync")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          if (d.last_synced_at) setLastSyncedAt(d.last_synced_at);
          if (d.counts) setCounts(d.counts);
          if (d.dbMode) setDbMode(d.dbMode);
        }
      });
  };

  useEffect(() => {
    if (!isAdmin) return;
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.settings) {
          setForm({
            hotel_name: d.settings.hotel_name || "",
            contact_phone: d.settings.contact_phone || "",
            contact_email: d.settings.contact_email || "",
            address: d.settings.address || "",
            check_in_time: d.settings.check_in_time || "14:00",
            check_out_time: d.settings.check_out_time || "12:00",
            general_price: Number(d.settings.general_price ?? 700),
            ovec_price: Number(d.settings.ovec_price ?? 600),
            google_sheets_url: d.settings.google_sheets_url || "",
            google_spreadsheet_url:
              d.settings.google_spreadsheet_url || DEFAULT_SPREADSHEET_URL,
          });
          if (d.settings.last_synced_at) {
            setLastSyncedAt(d.settings.last_synced_at);
          }
        }
      });
    loadSyncStatus();
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="max-w-xl bg-white rounded-2xl border border-red-200 p-8 shadow-sm text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-red-50 text-[#991B1B] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-[#991B1B]">ไม่มีสิทธิ์เข้าถึงเมนูตั้งค่าระบบ</h1>
        <p className="text-sm text-stone-600">
          เมนู 16. ตั้งค่าระบบ สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น ตำแหน่งอื่นไม่สามารถเข้าดูหรือแก้ไขข้อมูลได้
        </p>
      </div>
    );
  }

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncMessage(null);
    setSyncError(null);
    try {
      // Save current URLs first so sync uses latest input
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          google_sheets_url: form.google_sheets_url,
          google_spreadsheet_url: form.google_spreadsheet_url,
        }),
      });
      const res = await fetch("/api/sheets-sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setSyncError(data.error || "ซิงค์ข้อมูลไม่สำเร็จ");
      } else {
        setSyncMessage(data.message || "ซิงค์ข้อมูลเรียบร้อยแล้ว");
        if (data.counts) setCounts(data.counts);
        loadSyncStatus();
      }
    } catch {
      setSyncError("ไม่สามารถเชื่อมต่อระบบซิงค์ได้");
    } finally {
      setSyncing(false);
    }
  };

  const handleResetCustomerData = async () => {
    setResetting(true);
    setResetMessage(null);
    setResetError(null);
    try {
      const res = await fetch("/api/admin/reset-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ includeAuditLogs }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetError(data.error || "ไม่สามารถลบข้อมูลได้");
      } else {
        setResetMessage(data.message || "ล้างข้อมูลเรียบร้อยแล้ว");
        setShowResetModal(false);
        setIncludeAuditLogs(false);
        loadSyncStatus();
      }
    } catch {
      setResetError("เกิดข้อผิดพลาดในการเชื่อมต่อระบบ");
    } finally {
      setResetting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) setSaved(true);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#DC2626]" />
          <span>16. ตั้งค่าระบบ</span>
        </h1>
        <p className="text-sm text-stone-600">
          ตั้งชื่อโรงแรม เบอร์ติดต่อ เวลาเช็กอิน–เช็กเอาต์ และอัตราค่าห้องพัก
        </p>
        {dbMode && (
          <div
            className={`mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              dbMode === "TURSO_CLOUD" || dbMode === "GOOGLE_SHEETS_SYNC"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : dbMode === "VERCEL_TEMP_SQLITE"
                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                  : "bg-stone-100 text-stone-700 border border-stone-200"
            }`}
          >
            <span>
              {dbMode === "TURSO_CLOUD"
                ? "ฐานข้อมูล: Turso Cloud (เก็บข้อมูลถาวร)"
                : dbMode === "GOOGLE_SHEETS_SYNC"
                  ? "ฐานข้อมูล: Google Spreadsheets (ซิงค์อัตโนมัติ 2 ทาง)"
                  : dbMode === "VERCEL_TEMP_SQLITE"
                    ? "คำเตือน: ยังไม่ได้ใส่ GOOGLE_SHEETS_WEBHOOK_URL ใน Vercel"
                    : "ฐานข้อมูล: SQLite บนเครื่อง (Local)"}
            </span>
          </div>
        )}
      </div>

      {saved && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          บันทึกการตั้งค่าระบบและอัปเดตราคาห้องพักเรียบร้อยแล้ว
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1">ชื่อโรงแรม</label>
          <input
            required
            value={form.hotel_name}
            onChange={(e) => setForm({ ...form, hotel_name: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">เบอร์ติดต่อ</label>
            <input
              required
              value={form.contact_phone}
              onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">อีเมลติดต่อ</label>
            <input
              value={form.contact_email}
              onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">เวลาเช็กอิน</label>
            <input
              value={form.check_in_time}
              onChange={(e) => setForm({ ...form, check_in_time: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">เวลาเช็กเอาต์</label>
            <input
              value={form.check_out_time}
              onChange={(e) => setForm({ ...form, check_out_time: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              ราคาห้องพัก: บุคคลทั่วไป (บาท/คืน)
            </label>
            <input
              type="number"
              required
              value={form.general_price}
              onChange={(e) => setForm({ ...form, general_price: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              ราคาห้องพัก: ข้าราชการครูสังกัด สอศ. (บาท/คืน)
            </label>
            <input
              type="number"
              required
              value={form.ovec_price}
              onChange={(e) => setForm({ ...form, ovec_price: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
        </div>
        <div className="grid sm:grid-cols-1 gap-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              ลิงก์ไฟล์ Google Spreadsheet ของโรงแรม
            </label>
            <div className="flex gap-2">
              <input
                value={form.google_spreadsheet_url}
                onChange={(e) =>
                  setForm({ ...form, google_spreadsheet_url: e.target.value })
                }
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 px-3 py-2 rounded-lg border border-stone-300 text-sm"
              />
              <a
                href={form.google_spreadsheet_url || DEFAULT_SPREADSHEET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>เปิด Google Sheets</span>
              </a>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Google Apps Script Web App URL (สำหรับซิงค์ข้อมูลอัตโนมัติ)
            </label>
            <input
              value={form.google_sheets_url}
              onChange={(e) => setForm({ ...form, google_sheets_url: e.target.value })}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
        </div>
        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
          >
            <Save className="w-4 h-4" /> บันทึกการตั้งค่า
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#991B1B] flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
              <span>ซิงค์ฐานข้อมูลไปยัง Google Spreadsheets</span>
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              ส่งข้อมูลห้องพัก การจอง Folio รายการบัญชี ห้องประชุม และรายงานประจำวันไปยัง Google Sheets
            </p>
          </div>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncNow}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncing ? "กำลังซิงค์ข้อมูล..." : "ซิงค์ข้อมูลไป Google Sheets ทันที"}</span>
          </button>
        </div>

        {syncMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            {syncMessage}
          </div>
        )}
        {syncError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
            {syncError}
          </div>
        )}

        {counts && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {Object.entries(counts).map(([sheet, count]) => (
              <div
                key={sheet}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-stone-50 border border-stone-200"
              >
                <span className="font-semibold text-stone-700">{sheet}</span>
                <span className="text-[#991B1B] font-bold">{count} รายการ</span>
              </div>
            ))}
          </div>
        )}

        <div className="text-xs text-stone-500 space-y-1 bg-stone-50 p-3 rounded-xl border border-stone-200">
          <p className="font-semibold text-stone-700">วิธีเชื่อมต่อครั้งแรก (ทำครั้งเดียว):</p>
          <p>1. เปิดไฟล์ Google Spreadsheet จากปุ่ม &quot;เปิด Google Sheets&quot; ด้านบน</p>
          <p>2. ไปที่ ส่วนขยาย (Extensions) &gt; Apps Script แล้ววางโค้ดจากไฟล์ <code className="px-1 py-0.5 bg-stone-200 rounded">google-apps-script.gs</code></p>
          <p>3. กด Deploy &gt; New deployment &gt; Web app (Execute as: Me, Who has access: Anyone)</p>
          <p>4. นำ Web app URL ที่ได้มาวางในช่อง &quot;Google Apps Script Web App URL&quot; แล้วกดซิงค์</p>
          {lastSyncedAt && (
            <p className="pt-1 text-emerald-700 font-medium">
              อัปเดตล่าสุด: {lastSyncedAt}
            </p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-red-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#991B1B] flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-[#DC2626]" />
              <span>จัดการและลบข้อมูลลูกค้า (เฉพาะผู้ดูแลระบบ)</span>
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              ล้างข้อมูลการจอง ห้องประชุม Folio รายการบัญชี การชำระเงิน งานแม่บ้าน/ซ่อม และรายงานประจำวัน พร้อมรีเซ็ตห้องพักเป็น VC
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setResetMessage(null);
              setResetError(null);
              setShowResetModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#DC2626] text-white text-sm font-semibold hover:bg-[#991B1B] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>ล้างข้อมูลลูกค้าทั้งหมด</span>
          </button>
        </div>

        {resetMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            {resetMessage}
          </div>
        )}
        {resetError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
            {resetError}
          </div>
        )}

        <div className="text-xs text-stone-500 bg-red-50/50 p-3 rounded-xl border border-red-100 space-y-1">
          <p className="font-semibold text-[#991B1B]">หมายเหตุ:</p>
          <p>• ข้อมูลห้องพัก 38 ห้อง, บัญชีพนักงาน, และตั้งค่าระบบ จะยังคงอยู่ตามเดิม</p>
          <p>• เลขที่ Folio และรหัสการจองจะถูกรีเซ็ตให้เริ่มนับใหม่ตั้งแต่ 1</p>
        </div>
      </div>

      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-red-200 space-y-4">
            <div className="flex items-center gap-3 text-[#991B1B]">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#DC2626]" />
              </div>
              <div>
                <h3 className="font-bold text-base">ยืนยันการลบข้อมูลลูกค้าทั้งหมด</h3>
                <p className="text-xs text-stone-500">การดำเนินการนี้ไม่สามารถย้อนกลับได้</p>
              </div>
            </div>

            <div className="text-xs text-stone-600 bg-stone-50 p-3 rounded-xl border border-stone-200 space-y-1">
              <p>ระบบจะลบข้อมูลต่อไปนี้ทั้งหมด:</p>
              <p>• ข้อมูลการจองห้องพักและการจองห้องประชุม</p>
              <p>• Guest Folio, Group Folio, House Folio และรายการเดินบัญชีทั้งหมด</p>
              <p>• ประวัติการชำระเงิน งานแม่บ้าน งานซ่อมบำรุง และรายงานประจำวัน</p>
              <p>• รีเซ็ตสถานะห้องพักทั้งหมดเป็น <strong>VC (ห้องว่างพร้อมขาย)</strong></p>
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAuditLogs}
                onChange={(e) => setIncludeAuditLogs(e.target.checked)}
                className="rounded border-stone-300"
              />
              <span>ลบประวัติการใช้งาน (Audit Log) ด้วย</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 text-sm font-medium hover:bg-stone-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetCustomerData}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#DC2626] text-white text-sm font-semibold hover:bg-[#991B1B] disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{resetting ? "กำลังลบข้อมูล..." : "ยืนยันลบข้อมูลทั้งหมด"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return <DashboardShell>{(user) => <SettingsContent user={user} />}</DashboardShell>;
}
