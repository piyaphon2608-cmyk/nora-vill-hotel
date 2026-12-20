export type FrontOfficeRoomStatus =
  | "i/h"
  | "c/i"
  | "c/o"
  | "VC"
  | "VD"
  | "OC"
  | "OD"
  | "OOO"
  | "OOI";

export interface RoomStatusMeta {
  code: FrontOfficeRoomStatus;
  label: string;
  bg: string;
  text: string;
}

export const FRONT_OFFICE_STATUSES: RoomStatusMeta[] = [
  { code: "i/h", label: "ห้องที่มีลูกค้าพักอยู่", bg: "#38761D", text: "#FFFFFF" },
  { code: "c/i", label: "ห้องที่ลูกค้าเตรียมเข้าพัก (Check in)", bg: "#B45309", text: "#FFFFFF" },
  { code: "c/o", label: "ห้องที่ลูกค้าคืนห้องพักแล้ว (Check out)", bg: "#9CA3AF", text: "#111827" },
  { code: "VC", label: "ห้องว่างพร้อมขาย", bg: "#FACC15", text: "#111827" },
  { code: "VD", label: "ห้องว่างไม่พร้อมขาย", bg: "#785233", text: "#FFFFFF" },
  { code: "OC", label: "ห้องที่ลูกค้าเข้าพักแล้ว", bg: "#15803D", text: "#FFFFFF" },
  {
    code: "OD",
    label: "ห้องที่ลูกค้าเข้าพักข้ามคืนแล้ว หรือ ไม่ประสงค์ทำห้องพัก",
    bg: "#FDBA74",
    text: "#111827",
  },
  { code: "OOO", label: "ห้องรอซ่อม", bg: "#EF4444", text: "#FFFFFF" },
  { code: "OOI", label: "ห้องพักครูเวร", bg: "#EC4899", text: "#FFFFFF" },
];

export const ROOM_COLUMN_STATUSES: RoomStatusMeta[] = [
  { code: "VC", label: "ห้องว่างพร้อมขาย", bg: "#FACC15", text: "#111827" },
  { code: "VD", label: "ห้องว่างไม่พร้อมขาย", bg: "#785233", text: "#FFFFFF" },
  { code: "OC", label: "ห้องที่ลูกค้าเข้าพักแล้ว", bg: "#15803D", text: "#FFFFFF" },
  {
    code: "OD",
    label: "ห้องที่ลูกค้าเข้าพักข้ามคืนแล้ว หรือ ไม่ประสงค์ทำห้องพัก",
    bg: "#FDBA74",
    text: "#111827",
  },
  { code: "OOO", label: "ห้องรอซ่อม", bg: "#EF4444", text: "#FFFFFF" },
  { code: "OOI", label: "ห้องพักครูเวร", bg: "#EC4899", text: "#FFFFFF" },
];

const LEGACY_MAP: Record<string, FrontOfficeRoomStatus> = {
  AVAILABLE: "VC",
  OCCUPIED: "OC",
  DIRTY: "VD",
  CLEANING: "VD",
  MAINTENANCE: "OOO",
  "i/h": "OC",
  "c/i": "VC",
  "c/o": "VD",
};

export function normalizeRoomStatus(status: string): FrontOfficeRoomStatus {
  if (LEGACY_MAP[status]) return LEGACY_MAP[status];
  const found = ROOM_COLUMN_STATUSES.find((s) => s.code === status);
  return found ? found.code : "VC";
}

export function getRoomStatusMeta(status: string): RoomStatusMeta {
  const code = normalizeRoomStatus(status);
  return FRONT_OFFICE_STATUSES.find((s) => s.code === code) || FRONT_OFFICE_STATUSES[3];
}
