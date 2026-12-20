export interface FolioCodeDef {
  code: string;
  nameTh: string;
  nameEn: string;
  type: "CHARGE" | "PAYMENT" | "ADJUSTMENT" | "VOID";
  sign: 1 | -1;
}

export const FOLIO_TRANSACTION_CODES: FolioCodeDef[] = [
  { code: "4001", nameTh: "ค่าห้องพัก", nameEn: "Room Charge", type: "CHARGE", sign: 1 },
  { code: "4002", nameTh: "ค่าห้องประชุม", nameEn: "Meeting Room Charge", type: "CHARGE", sign: 1 },
  { code: "4003", nameTh: "ค่าใช้จ่ายอื่น", nameEn: "Miscellaneous Charge", type: "CHARGE", sign: 1 },
  { code: "4004", nameTh: "ค่าเช่าสถานที่", nameEn: "Rental Charge", type: "CHARGE", sign: 1 },
  { code: "2001", nameTh: "มัดจำค่าห้องพัก", nameEn: "Room Deposit", type: "PAYMENT", sign: -1 },
  { code: "2002", nameTh: "มัดจำค่าห้องประชุม", nameEn: "Meeting Room Deposit", type: "PAYMENT", sign: -1 },
  { code: "1001", nameTh: "ชำระเป็นเงินสด", nameEn: "Cash Payment", type: "PAYMENT", sign: -1 },
  { code: "1002", nameTh: "ชำระเป็นเงินโอน", nameEn: "Transfer", type: "PAYMENT", sign: -1 },
  { code: "1003", nameTh: "เข้าบัญชีลูกหนี้ (City Ledger)/ A/R", nameEn: "City Ledger / A/R", type: "PAYMENT", sign: -1 },
  { code: "6001", nameTh: "การปรับปรุงรายการ", nameEn: "Adjustment", type: "ADJUSTMENT", sign: -1 },
  { code: "6002", nameTh: "การยกเลิกรายการ", nameEn: "Void", type: "VOID", sign: -1 },
];

export function getFolioCodeDef(code: string): FolioCodeDef | undefined {
  return FOLIO_TRANSACTION_CODES.find((c) => c.code === code);
}

export function formatFolioNumber(num: number): string {
  return `#${String(num).padStart(7, "0")}`;
}
