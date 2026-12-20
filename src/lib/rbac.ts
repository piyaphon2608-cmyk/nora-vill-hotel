export type Role =
  | "ADMIN"
  | "SUPPORT"
  | "MANAGER"
  | "FRONT_OFFICE_MANAGER"
  | "ACCOUNTING"
  | "NIGHT_AUDIT"
  | "RECEPTIONIST"
  | "HOUSEKEEPING"
  | "MAINTENANCE"
  | "ADVISOR"
  | "TRAINEE"
  | "GUEST";

export const ROLE_LEVEL: Record<Role, number> = {
  ADMIN: 100,
  SUPPORT: 90,
  MANAGER: 80,
  FRONT_OFFICE_MANAGER: 75,
  ADVISOR: 70,
  ACCOUNTING: 60,
  NIGHT_AUDIT: 55,
  RECEPTIONIST: 50,
  HOUSEKEEPING: 40,
  MAINTENANCE: 40,
  TRAINEE: 30,
  GUEST: 10,
};

export type Permission =
  | "dashboard:view"
  | "calendar:view"
  | "bookings:view"
  | "bookings:manage"
  | "checkin:manage"
  | "rooms:view"
  | "rooms:manage"
  | "guests:view"
  | "housekeeping:view"
  | "housekeeping:manage"
  | "inspections:view"
  | "inspections:manage"
  | "maintenance:view"
  | "maintenance:manage"
  | "finance:view"
  | "finance:manage"
  | "reports:view"
  | "training:view"
  | "training:submit"
  | "training:approve"
  | "users:manage"
  | "permissions:view"
  | "settings:manage"
  | "logs:view"
  | "meeting:book"
  | "meeting:manage"
  | "folio:manage"
  | "folio:approve"
  | "nightaudit:manage"
  | "guest:portal";

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "ผู้ดูแลระบบ (Admin)",
  SUPPORT: "ซัพพอร์ท (Support)",
  MANAGER: "ผู้จัดการโรงแรม",
  FRONT_OFFICE_MANAGER: "ผู้จัดการงานส่วนหน้า",
  NIGHT_AUDIT: "พนักงานรอบกลางคืน (Night Audit)",
  RECEPTIONIST: "พนักงานต้อนรับ (Front Desk)",
  HOUSEKEEPING: "แม่บ้าน (Housekeeping)",
  MAINTENANCE: "ช่างซ่อมบำรุง",
  ACCOUNTING: "การเงินและบัญชี",
  ADVISOR: "อาจารย์ที่ปรึกษา",
  TRAINEE: "นักศึกษาฝึกงาน",
  GUEST: "ลูกค้า / ผู้เข้าพัก",
};

export const ROLE_BADGE_COLORS: Record<Role, string> = {
  ADMIN: "bg-red-100 text-red-800 border-red-200",
  SUPPORT: "bg-purple-100 text-purple-800 border-purple-200",
  MANAGER: "bg-amber-100 text-amber-800 border-amber-200",
  FRONT_OFFICE_MANAGER: "bg-rose-100 text-rose-900 border-rose-300",
  NIGHT_AUDIT: "bg-slate-800 text-white border-slate-700",
  RECEPTIONIST: "bg-emerald-100 text-emerald-800 border-emerald-200",
  HOUSEKEEPING: "bg-sky-100 text-sky-800 border-sky-200",
  MAINTENANCE: "bg-orange-100 text-orange-800 border-orange-200",
  ACCOUNTING: "bg-indigo-100 text-indigo-800 border-indigo-200",
  ADVISOR: "bg-rose-100 text-rose-800 border-rose-200",
  TRAINEE: "bg-teal-100 text-teal-800 border-teal-200",
  GUEST: "bg-stone-100 text-stone-700 border-stone-200",
};

const ALL_STAFF_PERMS: Permission[] = [
  "dashboard:view",
  "calendar:view",
  "bookings:view",
  "bookings:manage",
  "checkin:manage",
  "rooms:view",
  "rooms:manage",
  "guests:view",
  "housekeeping:view",
  "housekeeping:manage",
  "inspections:view",
  "inspections:manage",
  "maintenance:view",
  "maintenance:manage",
  "finance:view",
  "finance:manage",
  "reports:view",
  "training:view",
  "training:submit",
  "training:approve",
  "users:manage",
  "permissions:view",
  "settings:manage",
  "logs:view",
  "meeting:book",
  "meeting:manage",
  "folio:manage",
  "folio:approve",
  "nightaudit:manage",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  ADMIN: ALL_STAFF_PERMS,
  SUPPORT: ALL_STAFF_PERMS,
  MANAGER: [
    "dashboard:view",
    "calendar:view",
    "bookings:view",
    "bookings:manage",
    "checkin:manage",
    "rooms:view",
    "rooms:manage",
    "guests:view",
    "housekeeping:view",
    "housekeeping:manage",
    "inspections:view",
    "inspections:manage",
    "maintenance:view",
    "maintenance:manage",
    "finance:view",
    "reports:view",
    "training:view",
    "training:approve",
    "permissions:view",
    "settings:manage",
    "meeting:book",
    "meeting:manage",
    "folio:manage",
    "folio:approve",
  ],
  FRONT_OFFICE_MANAGER: [
    "dashboard:view",
    "calendar:view",
    "bookings:view",
    "bookings:manage",
    "checkin:manage",
    "rooms:view",
    "rooms:manage",
    "guests:view",
    "housekeeping:view",
    "maintenance:view",
    "finance:view",
    "finance:manage",
    "reports:view",
    "meeting:book",
    "meeting:manage",
    "folio:manage",
    "folio:approve",
  ],
  NIGHT_AUDIT: [
    "dashboard:view",
    "calendar:view",
    "bookings:view",
    "bookings:manage",
    "checkin:manage",
    "rooms:view",
    "guests:view",
    "finance:view",
    "finance:manage",
    "reports:view",
    "meeting:book",
    "meeting:manage",
    "folio:manage",
    "nightaudit:manage",
  ],
  RECEPTIONIST: [
    "dashboard:view",
    "calendar:view",
    "bookings:view",
    "bookings:manage",
    "checkin:manage",
    "rooms:view",
    "guests:view",
    "housekeeping:view",
    "maintenance:view",
    "finance:view",
    "finance:manage",
    "meeting:book",
    "meeting:manage",
    "folio:manage",
  ],
  HOUSEKEEPING: [
    "dashboard:view",
    "rooms:view",
    "housekeeping:view",
    "housekeeping:manage",
    "inspections:view",
    "inspections:manage",
    "maintenance:view",
  ],
  MAINTENANCE: [
    "dashboard:view",
    "rooms:view",
    "maintenance:view",
    "maintenance:manage",
  ],
  ACCOUNTING: [
    "dashboard:view",
    "bookings:view",
    "guests:view",
    "finance:view",
    "finance:manage",
    "reports:view",
  ],
  ADVISOR: [
    "dashboard:view",
    "calendar:view",
    "bookings:view",
    "rooms:view",
    "reports:view",
    "training:view",
    "training:approve",
    "meeting:book",
  ],
  TRAINEE: [
    "dashboard:view",
    "calendar:view",
    "bookings:view",
    "rooms:view",
    "housekeeping:view",
    "training:view",
    "training:submit",
    "meeting:book",
    "folio:manage",
  ],
  GUEST: ["guest:portal"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canManageTargetRole(actorRole: Role, targetRole: Role): boolean {
  if (actorRole === "ADMIN") return true;
  return ROLE_LEVEL[actorRole] > ROLE_LEVEL[targetRole];
}

export function getDefaultRouteForRole(role: Role): string {
  if (role === "GUEST") return "/guest";
  return "/dashboard";
}
