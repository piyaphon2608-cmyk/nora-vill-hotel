/**
 * Google Apps Script Webhook สำหรับระบบบริหารจัดการโรงแรมโนราวิลล์ (Nora Vill Hotel)
 * วิทยาลัยเทคนิคพัทลุง
 *
 * วิธีติดตั้ง:
 * 1. เปิดไฟล์ Google Spreadsheet ของโรงแรมโนราวิลล์:
 *    https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit
 * 2. ไปที่เมนู ส่วนขยาย (Extensions) > Apps Script
 * 3. ลบโค้ดเดิมทั้งหมด แล้ววางโค้ดไฟล์นี้ลงไปแทน จากนั้นกดบันทึก (Ctrl+S)
 * 4. กดปุ่ม ทำให้ใช้งานได้ (Deploy) > รายการใหม่ (New deployment)
 * 5. เลือกประเภทเป็น เว็บแอป (Web app)
 *    - ดำเนินการในชื่อ (Execute as): ฉัน (Me)
 *    - ผู้ที่มีสิทธิ์เข้าถึง (Who has access): ทุกคน (Anyone)
 * 6. กด "ทำให้ใช้งานได้" (Deploy) และอนุญาตสิทธิ์เข้าถึง Google Sheets
 * 7. คัดลอก Web app URL (https://script.google.com/macros/s/.../exec)
 *    ไปวางในหน้า "16. ตั้งค่าระบบ" ของเว็บ Nora Vill แล้วกดบันทึก + กดซิงค์ข้อมูลทันที
 */

const SHEET_NAMES = [
  "Rooms",
  "Bookings",
  "Folios",
  "FolioTransactions",
  "Meetings",
  "DailyReports",
];

function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({
      ok: true,
      service: "Nora Vill Hotel Google Sheets Sync Webhook",
      sheets: SHEET_NAMES,
    })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: "No payload received" });
    }

    const data = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetsData = data.sheets || {};
    const updatedCounts = {};

    SHEET_NAMES.forEach(function (sheetName) {
      const rows = Array.isArray(sheetsData[sheetName]) ? sheetsData[sheetName] : [];
      let sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
      }
      sheet.clearContents();

      if (rows.length === 0) {
        sheet.getRange(1, 1).setValue("ยังไม่มีข้อมูล (" + (data.syncedAt || "") + ")");
        updatedCounts[sheetName] = 0;
        return;
      }

      const headers = Object.keys(rows[0]);
      const values = [headers];
      rows.forEach(function (row) {
        values.push(
          headers.map(function (h) {
            const val = row[h];
            return val === null || val === undefined ? "" : val;
          })
        );
      });

      sheet.getRange(1, 1, values.length, headers.length).setValues(values);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#991B1B").setFontColor("#FFFFFF");
      sheet.setFrozenRows(1);
      updatedCounts[sheetName] = rows.length;
    });

    // อัปเดตแผ่นสรุปเวลาซิงค์ล่าสุดในแท็บ _SyncInfo
    let infoSheet = ss.getSheetByName("_SyncInfo");
    if (!infoSheet) {
      infoSheet = ss.insertSheet("_SyncInfo");
    }
    infoSheet.clearContents();
    infoSheet.getRange(1, 1, 3, 2).setValues([
      ["โรงแรม", data.hotelName || "โรงแรมโนราวิลล์ วิทยาลัยเทคนิคพัทลุง"],
      ["ซิงค์ล่าสุด (ISO)", data.syncedAt || new Date().toISOString()],
      ["สถานะ", "สำเร็จ"],
    ]);

    return jsonResponse({
      ok: true,
      syncedAt: data.syncedAt,
      updatedCounts: updatedCounts,
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
