# ระบบบริหารจัดการโรงแรมโนราวิลล์ (Nora Vill Hotel Management System)

เว็บไซต์บริหารจัดการโรงแรมสำหรับ **โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง** พัฒนาด้วย Next.js (App Router) + TypeScript + Tailwind CSS + SQLite (`better-sqlite3`) พร้อมระบบซิงค์ข้อมูลไปยัง Google Spreadsheets

## คุณสมบัติหลัก
- **หน้าเว็บไซต์สำหรับลูกค้า**: จองห้องพักออนไลน์ (Standard เตียงนอนคู่ / เตียงนอนเดี่ยว, อัตราบุคคลทั่วไป ฿700 และข้าราชการครู สอศ. ฿600) และจองห้องประชุม
- **17+ เมนูบริหารจัดการโรงแรม**: ภาพรวมโรงแรม, ปฏิทินห้องพัก, การจอง, เช็กอิน/เช็กเอาต์ (รายห้องและแบบกรุ๊ป), ห้องพักและสถานะ (`VC`, `VD`, `OC`, `OD`, `OOO`, `OOI`), ทะเบียนห้องพัก 34 ห้อง, ข้อมูลผู้เข้าพัก, งานแม่บ้าน, งานช่างซ่อมบำรุง, การเงิน, รายงานประจำวัน, บุคลากรและสิทธิ์, ตั้งค่าระบบ, Audit Log
- **ระบบบัญชี Folio & Night Audit**:
  - **Guest Folio** (Master Folio + Sub-Folio `#A`, `#B`, ...), **Group Folio**, **House Folio**
  - พิมพ์แบบฟอร์ม A4 แนวตั้ง และ **History Record**
  - **Night Audit**: Posting ค่าห้องประจำวัน และปิดรอบประจำวันเปลี่ยน Business Date
- **ซิงค์ข้อมูลไปยัง Google Spreadsheets**: ส่งข้อมูล `Rooms`, `Bookings`, `Folios`, `FolioTransactions`, `Meetings`, `DailyReports` ผ่าน Google Apps Script Webhook (`google-apps-script.gs`)

## การรันบนเครื่อง (Local Development)
```bash
npm install
npm run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

## การเชื่อมต่อ Google Spreadsheets และนำขึ้นออนไลน์
ดูขั้นตอนโดยละเอียดได้ในไฟล์ [DEPLOY_GUIDE.md](./DEPLOY_GUIDE.md)
