# คู่มือเชื่อมต่อ Google Spreadsheets และนำเว็บขึ้นออนไลน์ผ่าน GitHub

> **หมายเหตุสำคัญเรื่อง GitHub Pages:**  
> GitHub ใช้สำหรับเก็บโค้ด (Repository) และ GitHub Pages รองรับเฉพาะเว็บสถิต (Static HTML) จึงไม่สามารถรัน Next.js API Routes (`/api/...`) และ SQLite ได้โดยตรง  
> ดังนั้นวิธีมาตรฐานสำหรับระบบนี้คือ **1) เชื่อมต่อ Google Spreadsheets**, **2) อัปโหลดโค้ดขึ้น GitHub**, และ **3) นำขึ้นออนไลน์จาก GitHub ผ่าน Render หรือ Vercel**

---

## ส่วนที่ 1: เชื่อมต่อ Google Spreadsheets (ทำครั้งเดียว)

ระบบได้สร้างไฟล์ Google Spreadsheet ให้เรียบร้อยแล้วที่:  
https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit

1. เปิดลิงก์ Google Spreadsheet ด้านบน (ล็อกอินด้วยบัญชี `piyaphon2608@gmail.com`)
2. ที่แถบเมนูด้านบน เลือก **ส่วนขยาย (Extensions)** > **Apps Script**
3. ลบโค้ดเดิมในหน้าต่าง Apps Script ออกทั้งหมด แล้วคัดลอกโค้ดทั้งหมดจากไฟล์ `google-apps-script.gs` ในโปรเจกต์นี้ไปวางแทน จากนั้นกด **บันทึก (Ctrl+S)**
4. กดปุ่ม **ทำให้ใช้งานได้ (Deploy)** > **รายการใหม่ (New deployment)**
5. กดไอคอนรูปเฟือง เลือกประเภทเป็น **เว็บแอป (Web app)** แล้วตั้งค่าดังนี้:
   - **ดำเนินการในชื่อ (Execute as):** ฉัน (Me)
   - **ผู้ที่มีสิทธิ์เข้าถึง (Who has access):** ทุกคน (Anyone)
6. กด **ทำให้ใช้งานได้ (Deploy)** และกดอนุญาตสิทธิ์เข้าถึง Google Sheets
7. คัดลอก **Web app URL** ที่ได้ (ขึ้นต้นด้วย `https://script.google.com/macros/s/.../exec`)
8. เปิดหน้าเว็บโรงแรมโนราวิลล์ เข้าสู่ระบบแอดมิน > เมนู **16. ตั้งค่าระบบ**
9. วาง URL ในช่อง **Google Apps Script Web App URL** แล้วกด **บันทึกการตั้งค่า** และกดปุ่ม **ซิงค์ข้อมูลไป Google Sheets ทันที**

---

## ส่วนที่ 2: นำโค้ดขึ้น GitHub (Git & GitHub CLI)

เครื่องนี้ติดตั้ง `Git` และ `GitHub CLI (gh)` และสร้าง Local Repository พร้อม Commit แรกให้เรียบร้อยแล้ว ขั้นตอนที่เหลือคือล็อกอิน GitHub และ Push ขึ้น Repository ของคุณ:

1. เปิด PowerShell ในโฟลเดอร์โปรเจกต์:
   ```powershell
   cd "C:\Users\piyap\.gemini\antigravity\scratch\nora-ville-hotel"
   ```
2. ล็อกอิน GitHub (จะเปิดหน้าเบราว์เซอร์ให้กดยืนยัน):
   ```powershell
   gh auth login
   ```
   เลือก `GitHub.com` -> `HTTPS` -> `Login with a web browser`
3. สร้าง Repository บน GitHub และอัปโหลดโค้ดทั้งหมดในคำสั่งเดียว:
   ```powershell
   gh repo create nora-vill-hotel --public --source=. --remote=origin --push
   ```
   *(หากต้องการให้เป็น Private Repository ให้เปลี่ยน `--public` เป็น `--private`)*

---

## ส่วนที่ 3: นำเว็บขึ้นออนไลน์จาก GitHub (Render / Vercel)

### ทางเลือก A: Render.com (แนะนำสำหรับระบบที่ใช้ SQLite + Persistent Disk)
1. สมัครและเข้าสู่ระบบที่ https://render.com ด้วยบัญชี GitHub
2. กด **New +** > **Web Service** แล้วเลือก Repository `nora-vill-hotel`
3. ตั้งค่า:
   - **Runtime:** `Node`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
4. เพิ่ม Environment Variable (ถ้าต้องการ):
   - `GOOGLE_SHEETS_WEBHOOK_URL` = *(Web app URL จากส่วนที่ 1)*
5. กด **Create Web Service** รอ Build เสร็จ จะได้ลิงก์ `.onrender.com` พร้อมใช้งานออนไลน์

### ทางเลือก B: Vercel (รัน Next.js รวดเร็วที่สุด)
1. สมัครและเข้าสู่ระบบที่ https://vercel.com ด้วยบัญชี GitHub
2. กด **Add New...** > **Project** แล้วเลือก `nora-vill-hotel`
3. กด **Deploy**
   > **ข้อควรทราบสำหรับ Vercel:** Vercel เป็น Serverless ไม่มีไฟล์ระบบถาวร (SQLite ใน `/tmp` หรือ `data/` จะรีเซ็ตเมื่อ Server พักตัว) แนะนำให้กดซิงค์ข้อมูลเข้า Google Spreadsheets เป็นประจำ หรือใช้ **Render** / **Railway** ที่มี Persistent Disk หากต้องการเก็บ SQLite ถาวรบนคลาวด์
