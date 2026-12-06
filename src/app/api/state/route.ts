import { NextRequest, NextResponse } from "next/server";
import {
  computeSummary,
  getTaipeiNow,
  isRegistrationCurrentlyOpen,
  readDb,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const db = await readDb();
    const studentId = req.nextUrl.searchParams.get("studentId")?.trim().toUpperCase();
    const { dateStr } = getTaipeiNow();

    const activeBalls = db.ballTypes
      .filter((b) => b.active)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const summary = computeSummary(db.registrations);
    const isCurrentlyOpen = isRegistrationCurrentlyOpen(db.settings);

    const todayEvents = db.scheduledEvents.filter(
      (ev) => ev.targetDate === dateStr && !ev.isCompleted
    );

    const myRegistration = studentId
      ? db.registrations.find((r) => r.studentId.toUpperCase() === studentId) || null
      : null;

    return NextResponse.json({
      ballTypes: activeBalls,
      summary,
      totalStudents: db.registrations.length,
      isCurrentlyOpen,
      todayDate: dateStr,
      todayEvents,
      myRegistration,
      settings: {
        className: db.settings.className,
        isOpen: db.settings.isOpen,
        scheduleEnabled: db.settings.scheduleEnabled,
        manualOverride: db.settings.manualOverride || "auto",
        openDay: db.settings.openDay,
        openTime: db.settings.openTime,
        closeDay: db.settings.closeDay,
        closeTime: db.settings.closeTime,
        scheduleWindows: db.settings.scheduleWindows || [],
        announcement: db.settings.announcement,
        fixedItems: db.settings.fixedItems || {},
        fixedNote: db.settings.fixedNote || "",
        allowedIdStart: db.settings.allowedIdStart || "150314",
        allowedIdEnd: db.settings.allowedIdEnd || "150349",
        siteLang: db.settings.siteLang || "zh",
        popupNotice: db.settings.popupNotice || null,
      },
    });
  } catch (err) {
    console.error("GET /api/state error:", err);
    const { appendErrorLog } = await import("@/lib/db");
    await appendErrorLog("GET /api/state", err);
    return NextResponse.json({ error: "無法讀取系統資料" }, { status: 500 });
  }
}
