"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  LayoutDashboard,
  CalendarDays,
  CalendarCheck,
  ArrowLeftRight,
  BedDouble,
  ClipboardList,
  UserSearch,
  Sparkles,
  FileCheck2,
  Wrench,
  FileWarning,
  Wallet,
  BarChart3,
  Users,
  ShieldCheck,
  Settings,
  History,
  GraduationCap,
  Presentation,
  CalendarPlus,
  Printer,
  ReceiptText,
  Building,
  Moon,
  BellRing,
  FolderArchive,
  LogOut,
  Menu,
  X,
  ExternalLink,
} from "lucide-react";
import { hasPermission, Permission, Role, ROLE_BADGE_COLORS, ROLE_LABELS } from "@/lib/rbac";

export interface DashboardUser {
  id: number;
  username: string;
  full_name: string;
  role: Role;
  department: string;
}

interface NavItem {
  href: string;
  label: string;
  permission: Permission;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "1. ภาพรวมโรงแรม", permission: "dashboard:view", icon: LayoutDashboard },
  { href: "/dashboard/calendar", label: "2. ปฏิทินห้องพัก", permission: "calendar:view", icon: CalendarDays },
  { href: "/dashboard/bookings", label: "3. การจองห้องพัก", permission: "bookings:view", icon: CalendarCheck },
  { href: "/dashboard/checkin", label: "4. เช็กอิน / เช็กเอาต์", permission: "checkin:manage", icon: ArrowLeftRight },
  { href: "/dashboard/folios", label: "Guest Folio (บัญชีลูกค้า)", permission: "folio:manage", icon: ReceiptText },
  { href: "/dashboard/house-folio", label: "House Folio (ประชุม/สถานที่)", permission: "folio:manage", icon: Building },
  { href: "/dashboard/history", label: "บันทึกประวัติ (History Record)", permission: "folio:manage", icon: FolderArchive },
  { href: "/dashboard/night-audit", label: "Night Audit (ปิดรอบกลางคืน)", permission: "nightaudit:manage", icon: Moon },
  { href: "/dashboard/rooms", label: "5. ห้องพักและสถานะ", permission: "rooms:view", icon: BedDouble },
  { href: "/dashboard/room-registry", label: "6. ทะเบียนและจำนวนห้องพัก", permission: "rooms:manage", icon: ClipboardList },
  { href: "/dashboard/guests", label: "7. ข้อมูลผู้เข้าพัก", permission: "guests:view", icon: UserSearch },
  { href: "/dashboard/housekeeping", label: "8. งานแม่บ้าน", permission: "housekeeping:view", icon: Sparkles },
  { href: "/dashboard/inspections", label: "9. รายงานตรวจห้อง", permission: "inspections:view", icon: FileCheck2 },
  { href: "/dashboard/maintenance", label: "10. งานช่างและแจ้งซ่อม", permission: "maintenance:view", icon: Wrench },
  { href: "/dashboard/maintenance-reports", label: "11. รายงานการซ่อม", permission: "maintenance:view", icon: FileWarning },
  { href: "/dashboard/finance", label: "12. การเงิน / ชำระเงิน", permission: "finance:view", icon: Wallet },
  { href: "/dashboard/reports", label: "13. รายงานผู้บริหาร", permission: "reports:view", icon: BarChart3 },
  { href: "/dashboard/daily-reports", label: "รายงานประจำวัน (พิมพ์)", permission: "dashboard:view", icon: Printer },
  { href: "/dashboard/users", label: "14. บุคลากรและสิทธิ์", permission: "users:manage", icon: Users },
  { href: "/dashboard/permissions", label: "15. สิทธิ์ตามตำแหน่ง", permission: "permissions:view", icon: ShieldCheck },
  { href: "/dashboard/settings", label: "16. ตั้งค่าระบบ", permission: "settings:manage", icon: Settings },
  { href: "/dashboard/logs", label: "17. ตรวจสอบ Log", permission: "logs:view", icon: History },
  { href: "/dashboard/meeting-booking", label: "จองห้องประชุม", permission: "meeting:book", icon: CalendarPlus },
  { href: "/dashboard/meeting-rooms", label: "จัดการห้องประชุม", permission: "meeting:manage", icon: Presentation },
  { href: "/dashboard/training", label: "ระบบฝึกงานนักศึกษา", permission: "training:view", icon: GraduationCap },
];

export default function DashboardShell({
  children,
}: {
  children: (user: DashboardUser) => React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<DashboardUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifications, setNotifications] = useState<
    Array<{ id: number; title: string; message: string; created_at: string }>
  >([]);

  const loadNotifications = () => {
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : { notifications: [] }))
      .then((d) => setNotifications(d.notifications || []))
      .catch(() => {});
  };

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.user) {
          router.push("/login");
          return;
        }
        if (data.user.role === "GUEST") {
          router.push("/guest");
          return;
        }
        setUser(data.user);
        loadNotifications();
      })
      .finally(() => setLoading(false));
  }, [router]);

  const dismissNotification = async (id: number) => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    loadNotifications();
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] text-stone-500">
        กำลังตรวจสอบสิทธิ์การเข้าใช้งาน...
      </div>
    );
  }

  const allowedNav = NAV_ITEMS.filter((item) => hasPermission(user.role, item.permission));

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#991B1B] text-white">
      <div className="p-4 border-b border-white/15 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img
            src="/nora-vill-logo.png"
            alt="Nora Vill Logo"
            className="w-10 h-10 rounded-full object-contain bg-white shadow-xs shrink-0"
          />
          <div>
            <div className="font-bold text-sm leading-tight">โรงแรมโนราวิลล์</div>
            <div className="text-[11px] text-[#FECACA]">วิทยาลัยเทคนิคพัทลุง</div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-white/70 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-3.5 border-b border-white/15">
        <div className="text-[11px] text-red-100">ผู้ใช้งานปัจจุบัน</div>
        <div className="font-semibold text-sm mt-0.5 truncate">{user.full_name}</div>
        <div className="mt-1.5">
          <span
            className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
              ROLE_BADGE_COLORS[user.role]
            }`}
          >
            {ROLE_LABELS[user.role]}
          </span>
        </div>
      </div>

      <nav className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
        {allowedNav.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition ${
                active
                  ? "bg-white text-[#991B1B] font-bold shadow"
                  : "text-red-50 hover:bg-white/10"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/15 space-y-1">
        <Link
          href="/"
          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-red-50 hover:bg-white/10 transition"
        >
          <ExternalLink className="w-4 h-4" />
          <span>หน้าจองห้องพัก (Public)</span>
        </Link>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-red-100 hover:bg-black/20 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>ออกจากระบบ / สลับบทบาท</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAFAFA]">
      <aside className="hidden lg:block w-68 shrink-0 no-print">{SidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-72 h-full">{SidebarContent}</div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-stone-200 px-4 sm:px-6 flex items-center justify-between lg:hidden no-print">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm text-[#991B1B]">โรงแรมโนราวิลล์</span>
          <div className="w-8" />
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {notifications.length > 0 && (
            <div className="mb-5 space-y-2 no-print">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex items-start justify-between gap-3 shadow-xs"
                >
                  <div className="flex items-start gap-2.5 text-xs">
                    <BellRing className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">{n.title}</div>
                      <div className="text-amber-900 mt-0.5">{n.message}</div>
                      <div className="text-[10px] text-amber-700 mt-0.5">{n.created_at}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => dismissNotification(n.id)}
                    className="px-2.5 py-1 rounded-lg bg-amber-200/70 hover:bg-amber-300 text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    รับทราบ
                  </button>
                </div>
              ))}
            </div>
          )}
          {children(user)}
        </main>
      </div>
    </div>
  );
}
