/**
 * Google Apps Script Webhook (อ่าน + เขียน 2 ทาง) สำหรับโรงแรมโนราวิลล์ (Nora Vill Hotel)
 * วิทยาลัยเทคนิคพัทลุง
 *
 * วิธีอัปเดตใน Google Sheets:
 * 1. เปิดไฟล์ Google Spreadsheet:
 *    https://docs.google.com/spreadsheets/d/1_DvDTLRNv6otaOb2VGif2t_Vemp7fcQw6XoWez3rGBY/edit
 * 2. ไปที่ ส่วนขยาย (Extensions) > Apps Script
 * 3. ลบโค้ดเดิมทั้งหมด แล้ววางโค้ดนี้ลงไปแทน จากนั้นกดบันทึก (Ctrl+S)
 * 4. กดปุ่ม ทำให้ใช้งานได้ (Deploy) > จัดการการทำให้ใช้งานได้ (Manage deployments)
 * 5. กดไอคอนรูปดินสอ (Edit) > เวอร์ชัน (Version) เลือก "เวอร์ชันใหม่" (New version) > กด ทำให้ใช้งานได้ (Deploy)
 */

const SHEET_NAMES = [
  "Users",
  "Settings",
  "Rooms",
  "Bookings",
  "Folios",
  "FolioTransactions",
  "Meetings",
  "DailyReports",
  "Housekeeping",
  "Inspections",
  "Maintenance",
  "TraineeLogs",
];

function doGet(e) {
  try {
    const action = e && e.parameter ? e.parameter.action : "";
    if (action === "export") {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const result = {};
      SHEET_NAMES.forEach(function (name) {
        const sheet = ss.getSheetByName(name);
        if (!sheet) {
          result[name] = [];
          return;
        }
        const values = sheet.getDataRange().getValues();
        if (values.length < 2) {
          result[name] = [];
          return;
        }
        const headers = values[0];
        const rows = [];
        for (var i = 1; i < values.length; i++) {
          var rowObj = {};
          var hasVal = false;
          for (var j = 0; j < headers.length; j++) {
            var key = String(headers[j] || "").trim();
            if (!key) continue;
            var val = values[i][j];
            if (val !== "" && val !== null && val !== undefined) hasVal = true;
            if (val instanceof Date) {
              val = Utilities.formatDate(val, Session.getScriptTimeZone(), "yyyy-MM-dd");
            }
            rowObj[key] = val;
          }
          if (hasVal) rows.push(rowObj);
        }
        result[name] = rows;
      });
      return jsonResponse({ ok: true, sheets: result });
    }

    return jsonResponse({
      ok: true,
      service: "Nora Vill Hotel Google Sheets Sync Webhook (2-Way)",
      sheets: SHEET_NAMES,
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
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
      if (!(sheetName in sheetsData)) return;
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
