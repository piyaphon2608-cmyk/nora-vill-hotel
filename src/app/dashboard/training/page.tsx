"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import { hasPermission } from "@/lib/rbac";
import { GraduationCap, Plus, CheckCircle2, AlertCircle, X, Trash2 } from "lucide-react";

interface TraineeLog {
  id: number;
  trainee_name: string;
  advisor_name: string | null;
  shift_date: string;
  department: string;
  task_summary: string;
  hours: number;
  status: string;
  advisor_comment: string;
}

const LOG_STATUS: Record<string, { label: string; cls: string }> = {
  SUBMITTED: { label: "รออาจารย์ตรวจ", cls: "bg-amber-100 text-amber-800" },
  APPROVED: { label: "ผ่านการประเมิน", cls: "bg-emerald-100 text-emerald-800" },
  NEEDS_REVISION: { label: "ขอข้อมูลเพิ่มเติม", cls: "bg-rose-100 text-rose-700" },
};

function TrainingContent({ user }: { user: DashboardUser }) {
  const canSubmit = hasPermission(user.role, "training:submit");
  const canApprove = hasPermission(user.role, "training:approve");
  const isAdmin = user.role === "ADMIN";

  const [logs, setLogs] = useState<TraineeLog[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({
    shift_date: "",
    department: "แผนกต้อนรับส่วนหน้า (Front Office)",
    task_summary: "",
    hours: 8,
  });

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      shift_date: prev.shift_date || new Date().toISOString().slice(0, 10),
    }));
  }, []);

  const [reviewTarget, setReviewTarget] = useState<TraineeLog | null>(null);
  const [comment, setComment] = useState("");

  const load = async () => {
    const res = await fetch("/api/training");
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/training", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setShowNew(false);
      setForm({ ...form, task_summary: "" });
      load();
    }
  };

  const evaluateLog = async (status: "APPROVED" | "NEEDS_REVISION") => {
    if (!reviewTarget) return;
    const res = await fetch("/api/training", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: reviewTarget.id,
        status,
        advisor_comment: comment,
      }),
    });
    if (res.ok) {
      setReviewTarget(null);
      setComment("");
      load();
    }
  };

  const deleteLog = async (id: number) => {
    if (!confirm("ยืนยันการลบบันทึกการฝึกปฏิบัติงานรายการนี้?")) return;
    const res = await fetch(`/api/training?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-[#DC2626]" />
            <span>ระบบฝึกปฏิบัติการนักศึกษา (วิทยาลัยเทคนิคพัทลุง)</span>
          </h1>
          <p className="text-sm text-stone-600">
            บันทึกการปฏิบัติงานรายวันของนักศึกษาฝึกงาน และการตรวจประเมินโดยอาจารย์ที่ปรึกษา
          </p>
        </div>
        {canSubmit && (
          <button
            onClick={() => setShowNew(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            ส่งบันทึกการฝึกงานวันนี้
          </button>
        )}
      </div>

      <div className="space-y-4">
        {logs.map((l) => {
          const st = LOG_STATUS[l.status] || { label: l.status, cls: "bg-stone-100" };
          return (
            <div
              key={l.id}
              className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[#991B1B]">{l.trainee_name}</span>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${st.cls}`}>
                    {st.label}
                  </span>
                  <span className="text-xs text-stone-500">
                    วันที่ {l.shift_date} • {l.hours} ชั่วโมง
                  </span>
                </div>
                <div className="text-xs font-semibold text-[#B91C1C]">{l.department}</div>
                <p className="text-sm text-stone-700 leading-relaxed">{l.task_summary}</p>
                {l.advisor_comment && (
                  <div className="text-xs bg-[#FAFAFA] border border-stone-200 p-2.5 rounded-lg text-stone-700 mt-2">
                    <span className="font-semibold">ความเห็นอาจารย์ ({l.advisor_name}):</span>{" "}
                    {l.advisor_comment}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {canApprove && (
                  <button
                    onClick={() => {
                      setReviewTarget(l);
                      setComment(l.advisor_comment || "");
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#991B1B] text-white text-xs font-semibold hover:bg-[#7F1D1D] cursor-pointer"
                  >
                    ตรวจ / ประเมินผล
                  </button>
                )}
                {isAdmin && (
                  <button
                    onClick={() => deleteLog(l.id)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-50 text-[#DC2626] border border-red-200 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                    title="ลบรายการ (เฉพาะผู้ดูแลระบบ)"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ลบ</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Submit Log Modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowNew(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">ส่งบันทึกการฝึกปฏิบัติงาน</h2>
            <form onSubmit={submitLog} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    วันที่ฝึกงาน
                  </label>
                  <input
                    type="date"
                    required
                    value={form.shift_date}
                    onChange={(e) => setForm({ ...form, shift_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    จำนวนชั่วโมง
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={form.hours}
                    onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">แผนก</label>
                <select
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  <option>แผนกต้อนรับส่วนหน้า (Front Office)</option>
                  <option>แผนกแม่บ้าน (Housekeeping)</option>
                  <option>แผนกบัญชีและการเงิน</option>
                  <option>แผนกบริการอาหารและเครื่องดื่ม</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  สรุปรายละเอียดงานที่ปฏิบัติ *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.task_summary}
                  onChange={(e) => setForm({ ...form, task_summary: e.target.value })}
                  placeholder="ระบุงานที่ได้ลงมือปฏิบัติและสิ่งที่ได้เรียนรู้..."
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
                  ส่งบันทึก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Advisor Evaluation Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setReviewTarget(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B]">
              ประเมินผลการฝึกงาน: {reviewTarget.trainee_name}
            </h2>
            <div className="text-xs bg-[#FAFAFA] p-3 rounded-xl text-stone-700">
              {reviewTarget.task_summary}
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                ข้อเสนอแนะจากอาจารย์ที่ปรึกษา
              </label>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="ระบุคำแนะนำหรือผลการประเมิน..."
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => evaluateLog("NEEDS_REVISION")}
                className="px-4 py-2 rounded-xl border border-rose-300 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <AlertCircle className="w-4 h-4" /> ขอแก้ไขเพิ่มเติม
              </button>
              <button
                onClick={() => evaluateLog("APPROVED")}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> อนุมัติผ่าน
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TrainingPage() {
  return <DashboardShell>{(user) => <TrainingContent user={user} />}</DashboardShell>;
}
