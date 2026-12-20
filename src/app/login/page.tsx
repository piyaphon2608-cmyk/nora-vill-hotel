"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { KeyRound, UserPlus, ArrowLeft } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const url = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body =
        mode === "login"
          ? { username, password }
          : { username, password, full_name: fullName, phone, email };

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "เกิดข้อผิดพลาด");
      } else {
        router.push(data.redirectTo || "/dashboard");
        router.refresh();
      }
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col justify-center py-10 px-4">
      <div className="max-w-md mx-auto w-full space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-[#991B1B] font-medium hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับหน้าหลักโรงแรมโนราวิลล์
        </Link>

        {/* Login / Register Card */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-lg p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-6">
              <img
                src="/nora-vill-logo.png"
                alt="Nora Vill Logo"
                className="w-12 h-12 rounded-full object-contain bg-white border border-stone-200 shadow-xs"
              />
              <div>
                <h1 className="text-xl font-bold text-[#991B1B]">โรงแรมโนราวิลล์</h1>
                <p className="text-xs text-stone-500">วิทยาลัยเทคนิคพัทลุง</p>
              </div>
            </div>

            <div className="flex rounded-xl bg-stone-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition cursor-pointer ${
                  mode === "login"
                    ? "bg-white text-[#991B1B] shadow-sm"
                    : "text-stone-600"
                }`}
              >
                เข้าสู่ระบบ
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition cursor-pointer ${
                  mode === "register"
                    ? "bg-white text-[#991B1B] shadow-sm"
                    : "text-stone-600"
                }`}
              >
                สมัครสมาชิก (ลูกค้า)
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "register" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      ชื่อ-นามสกุล *
                    </label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                      placeholder="เช่น นายสมชาย ใจดี"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-600 mb-1">
                        เบอร์โทรศัพท์ *
                      </label>
                      <input
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                        placeholder="08X-XXX-XXXX"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-600 mb-1">
                        อีเมล
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                        placeholder="email@example.com"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ชื่อผู้ใช้ (Username) *
                </label>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                  placeholder="กรอกชื่อผู้ใช้"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  รหัสผ่าน (Password) *
                </label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                  placeholder="••••••"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#991B1B] text-white font-semibold text-sm hover:bg-[#7F1D1D] transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {mode === "login" ? (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>{loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>{loading ? "กำลังสมัคร..." : "สมัครสมาชิกผู้เข้าพัก"}</span>
                  </>
                )}
              </button>
            </form>
        </div>
      </div>
    </div>
  );
}
