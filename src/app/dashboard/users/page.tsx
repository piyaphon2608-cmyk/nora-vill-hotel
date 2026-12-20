"use client";

import { useEffect, useState } from "react";
import DashboardShell, { DashboardUser } from "@/components/DashboardShell";
import {
  canManageTargetRole,
  hasPermission,
  Role,
  ROLE_BADGE_COLORS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
} from "@/lib/rbac";
import { Users, Plus, ShieldCheck, Eye, EyeOff, Edit3, Trash2, X } from "lucide-react";

interface UserRow {
  id: number;
  username: string;
  password_plain?: string;
  full_name: string;
  role: Role;
  department: string;
  email: string;
  phone: string;
  is_active: number;
}

const STAFF_ROLES: Role[] = [
  "ADMIN",
  "SUPPORT",
  "MANAGER",
  "FRONT_OFFICE_MANAGER",
  "NIGHT_AUDIT",
  "RECEPTIONIST",
  "HOUSEKEEPING",
  "MAINTENANCE",
  "ACCOUNTING",
  "ADVISOR",
  "TRAINEE",
];

function UsersContent({ user }: { user: DashboardUser }) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<number, boolean>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [editUser, setEditUser] = useState<(UserRow & { new_password?: string }) | null>(null);
  const [editErr, setEditErr] = useState("");
  const [err, setErr] = useState("");
  const [form, setForm] = useState({
    username: "",
    password: "",
    full_name: "",
    role: "RECEPTIONIST" as Role,
    department: "",
    email: "",
    phone: "",
  });

  const load = async () => {
    const res = await fetch("/api/users");
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (!hasPermission(user.role, "users:manage")) {
    const isAdmin = user.role === "ADMIN";
  const assignableRoles = STAFF_ROLES.filter((r) => canManageTargetRole(user.role, r));
  const staffUsers = users.filter((u) => u.role !== "GUEST");

  return (
      <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center text-rose-700">
        คุณไม่มีสิทธิ์เข้าถึงหน้าจัดการผู้ใช้งาน (เฉพาะผู้ดูแลระบบ)
      </div>
    );
  }

  const updateRole = async (id: number, role: Role) => {
    await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, role }),
    });
    load();
  };

  const toggleActive = async (id: number, currentActive: number) => {
    await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, is_active: currentActive === 1 ? 0 : 1 }),
    });
    load();
  };

  const resetPassword = async (id: number, username: string) => {
    const newPass = prompt(`กรอกรหัสผ่านใหม่สำหรับ ${username} (อย่างน้อย 4 ตัวอักษร):`);
    if (!newPass || newPass.trim().length < 4) return;
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, new_password: newPass.trim() }),
    });
    if (res.ok) alert(`เปลี่ยนรหัสผ่านของ ${username} เรียบร้อยแล้ว`);
  };

  const deleteUser = async (id: number, username: string) => {
    if (!confirm(`ยืนยันการลบบัญชี "${username}" ออกจากระบบถาวร?`)) return;
    const res = await fetch(`/api/users?id=${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "ไม่สามารถลบบัญชีได้");
    } else {
      load();
    }
  };

  const saveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setEditErr("");
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editUser.id,
        username: editUser.username,
        full_name: editUser.full_name,
        role: editUser.role,
        department: editUser.department,
        email: editUser.email,
        phone: editUser.phone,
        new_password: editUser.new_password || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setEditErr(data.error || "ไม่สามารถบันทึกการแก้ไขได้");
    } else {
      setEditUser(null);
      load();
    }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "ไม่สามารถสร้างบัญชีได้");
    } else {
      setShowAdd(false);
      setForm({
        username: "",
        password: "",
        full_name: "",
        role: "RECEPTIONIST",
        department: "",
        email: "",
        phone: "",
      });
      load();
    }
  };

  const isAdmin = user.role === "ADMIN";
  const assignableRoles = STAFF_ROLES.filter((r) => canManageTargetRole(user.role, r));
  const staffUsers = users.filter((u) => u.role !== "GUEST");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#991B1B] flex items-center gap-2">
            <Users className="w-6 h-6 text-[#DC2626]" />
            <span>จัดการผู้ใช้งานและกำหนดสิทธิ์บทบาท</span>
          </h1>
          <p className="text-sm text-stone-600">
            เพิ่มบัญชีบุคลากร นักศึกษาฝึกงาน และกำหนดบทบาทการเข้าถึงระบบ
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#991B1B] text-white text-sm font-semibold hover:bg-[#7F1D1D] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          เพิ่มผู้ใช้งานใหม่
        </button>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-stone-50 text-xs text-stone-600 border-b border-stone-200">
            <tr>
              <th className="py-3.5 px-4">ชื่อผู้ใช้</th>
              {isAdmin && <th className="py-3.5 px-4">รหัสผ่าน</th>}
              <th className="py-3.5 px-4">ชื่อ-นามสกุล</th>
              <th className="py-3.5 px-4">แผนก / หน่วยงาน</th>
              <th className="py-3.5 px-4">บทบาท (Role)</th>
              <th className="py-3.5 px-4">สถานะ</th>
              <th className="py-3.5 px-4 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {staffUsers.map((u) => {
              const canManageRow = canManageTargetRole(user.role, u.role);
              return (
              <tr key={u.id}>
                <td className="py-3 px-4 font-mono text-xs font-bold text-[#991B1B]">
                  {u.username}
                </td>
                {isAdmin && (
                  <td className="py-3 px-4">
                    <div className="inline-flex items-center gap-1.5 font-mono text-xs bg-stone-100 px-2.5 py-1 rounded-lg">
                      <span>
                        {visiblePasswords[u.id] ? u.password_plain || "123456" : "••••••"}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setVisiblePasswords((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                        }
                        className="text-stone-500 hover:text-[#991B1B] cursor-pointer"
                        title={visiblePasswords[u.id] ? "ซ่อนรหัสผ่าน" : "ดูรหัสผ่าน"}
                      >
                        {visiblePasswords[u.id] ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                )}
                <td className="py-3 px-4">
                  <div className="font-semibold">{u.full_name}</div>
                  <div className="text-xs text-stone-500">{u.phone || u.email}</div>
                </td>
                <td className="py-3 px-4 text-xs text-stone-600">{u.department || "-"}</td>
                <td className="py-3 px-4">
                  {canManageRow ? (
                    <select
                      value={u.role}
                      onChange={(e) => updateRole(u.id, e.target.value as Role)}
                      className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${ROLE_BADGE_COLORS[u.role]}`}
                    >
                      {assignableRoles.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-lg border ${ROLE_BADGE_COLORS[u.role]}`}
                    >
                      {ROLE_LABELS[u.role]}
                    </span>
                  )}
                </td>
                <td className="py-3 px-4">
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                      u.is_active === 1
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {u.is_active === 1 ? "ใช้งานอยู่" : "ระงับสิทธิ์"}
                  </span>
                </td>
                <td className="py-3 px-4 text-right">
                  {canManageRow ? (
                    <div className="inline-flex gap-1.5">
                      <button
                        onClick={() => {
                          setEditErr("");
                          setEditUser({ ...u, new_password: "" });
                        }}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-red-200 text-[#991B1B] hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> แก้ไข
                      </button>
                      <button
                        onClick={() => resetPassword(u.id, u.username)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-stone-300 hover:bg-stone-100 cursor-pointer"
                      >
                        รีเซ็ทรหัสผ่าน
                      </button>
                      {u.id !== user.id && (
                        <>
                          <button
                            onClick={() => toggleActive(u.id, u.is_active)}
                            className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-stone-300 hover:bg-stone-100 cursor-pointer"
                          >
                            {u.is_active === 1 ? "ระงับบัญชี" : "เปิดใช้งาน"}
                          </button>
                          <button
                            onClick={() => deleteUser(u.id, u.username)}
                            className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> ลบ
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] text-stone-400">ตำแหน่งสูงกว่า/เทียบเท่า</span>
                  )}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Role Permission Matrix */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 overflow-x-auto">
        <h2 className="font-bold text-[#991B1B] flex items-center gap-2 mb-4">
          <ShieldCheck className="w-5 h-5 text-[#DC2626]" />
          ตารางสรุปสิทธิ์การเข้าถึง (Permission Matrix)
        </h2>
        <table className="w-full text-xs text-left">
          <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
            <tr>
              <th className="py-2.5 px-3">บทบาท</th>
              <th className="py-2.5 px-3 text-center">การจอง</th>
              <th className="py-2.5 px-3 text-center">ห้องพัก</th>
              <th className="py-2.5 px-3 text-center">แม่บ้าน</th>
              <th className="py-2.5 px-3 text-center">การเงิน</th>
              <th className="py-2.5 px-3 text-center">ฝึกงาน</th>
              <th className="py-2.5 px-3 text-center">จัดการผู้ใช้</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {STAFF_ROLES.map((r) => {
              const perms = ROLE_PERMISSIONS[r];
              const mark = (v: boolean) => (v ? "✓" : "-");
              const isAdmin = user.role === "ADMIN";
  const assignableRoles = STAFF_ROLES.filter((r) => canManageTargetRole(user.role, r));
  const staffUsers = users.filter((u) => u.role !== "GUEST");

  return (
                <tr key={r}>
                  <td className="py-2.5 px-3 font-semibold text-[#991B1B]">{ROLE_LABELS[r]}</td>
                  <td className="py-2.5 px-3 text-center">
                    {mark(perms.includes("bookings:view") || perms.includes("guest:portal"))}
                  </td>
                  <td className="py-2.5 px-3 text-center">{mark(perms.includes("rooms:view"))}</td>
                  <td className="py-2.5 px-3 text-center">
                    {mark(perms.includes("housekeeping:view"))}
                  </td>
                  <td className="py-2.5 px-3 text-center">{mark(perms.includes("finance:view"))}</td>
                  <td className="py-2.5 px-3 text-center">{mark(perms.includes("training:view"))}</td>
                  <td className="py-2.5 px-3 text-center">{mark(perms.includes("users:manage"))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Edit User Modal */}
      {editUser && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setEditUser(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">
              แก้ไขข้อมูลบุคลากร: {editUser.username}
            </h2>
            {editErr && (
              <div className="mb-3 p-3 rounded-lg bg-rose-50 text-rose-700 text-sm">{editErr}</div>
            )}
            <form onSubmit={saveEditUser} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ชื่อผู้ใช้ *
                  </label>
                  <input
                    required
                    value={editUser.username}
                    onChange={(e) => setEditUser({ ...editUser, username: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)
                  </label>
                  <input
                    type="text"
                    value={editUser.new_password || ""}
                    onChange={(e) => setEditUser({ ...editUser, new_password: e.target.value })}
                    placeholder="อย่างน้อย 4 ตัว"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ชื่อ-นามสกุล *
                </label>
                <input
                  required
                  value={editUser.full_name}
                  onChange={(e) => setEditUser({ ...editUser, full_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ตำแหน่ง / บทบาท *
                </label>
                <select
                  value={editUser.role}
                  onChange={(e) => setEditUser({ ...editUser, role: e.target.value as Role })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  {assignableRoles.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  แผนก / หน่วยงาน
                </label>
                <input
                  value={editUser.department}
                  onChange={(e) => setEditUser({ ...editUser, department: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    เบอร์โทรศัพท์
                  </label>
                  <input
                    value={editUser.phone}
                    onChange={(e) => setEditUser({ ...editUser, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">อีเมล</label>
                  <input
                    type="email"
                    value={editUser.email}
                    onChange={(e) => setEditUser({ ...editUser, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  บันทึกการแก้ไข
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              onClick={() => setShowAdd(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-[#991B1B] mb-4">เพิ่มผู้ใช้งานใหม่</h2>
            {err && (
              <div className="mb-3 p-3 rounded-lg bg-rose-50 text-rose-700 text-sm">{err}</div>
            )}
            <form onSubmit={createUser} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    ชื่อผู้ใช้ *
                  </label>
                  <input
                    required
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    รหัสผ่าน *
                  </label>
                  <input
                    type="password"
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  ชื่อ-นามสกุล *
                </label>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  บทบาท (Role) *
                </label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                >
                  {assignableRoles.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  แผนก / หน่วยงาน
                </label>
                <input
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-xl border border-stone-300 text-sm cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#991B1B] text-white text-sm font-semibold cursor-pointer"
                >
                  สร้างบัญชี
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UsersPage() {
  return <DashboardShell>{(user) => <UsersContent user={user} />}</DashboardShell>;
}
