import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";
import { buildSheetsPayload, syncToGoogleSheets } from "@/lib/sheetsSync";

export async function GET() {
  const { error } = await requirePermission("settings:manage");
  if (error) return error;

  try {
    const { payload, webhookUrl, spreadsheetUrl, lastSyncedAt } = await buildSheetsPayload();
    const hasValidTurso = Boolean(
      process.env.TURSO_DATABASE_URL?.trim() &&
        process.env.TURSO_AUTH_TOKEN?.trim().replace(/^['"]|['"]$/g, "").startsWith("eyJ")
    );
    return NextResponse.json({
      hasWebhook: Boolean(webhookUrl),
      dbMode: hasValidTurso
        ? "TURSO_CLOUD"
        : webhookUrl && webhookUrl.includes("script.google.com")
          ? "GOOGLE_SHEETS_SYNC"
          : process.env.VERCEL
            ? "VERCEL_TEMP_SQLITE"
            : "LOCAL_SQLITE",
      google_sheets_url: webhookUrl,
      google_spreadsheet_url: spreadsheetUrl,
      last_synced_at: lastSyncedAt,
      counts: {
        Rooms: payload.sheets.Rooms.length,
        Bookings: payload.sheets.Bookings.length,
        Folios: payload.sheets.Folios.length,
        FolioTransactions: payload.sheets.FolioTransactions.length,
        Meetings: payload.sheets.Meetings.length,
        DailyReports: payload.sheets.DailyReports.length,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "ไม่สามารถอ่านสถานะการซิงค์ได้" },
      { status: 500 }
    );
  }
}

export async function POST() {
  const { user, error } = await requirePermission("settings:manage");
  if (error) return error;

  try {
    const result = await syncToGoogleSheets(user.id);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "ซิงค์ข้อมูลไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
