import { NextRequest, NextResponse } from "next/server";
import { getTaipeiNow, readDb, writeDb } from "@/lib/db";
import { buildReminderFlexMessage, pushLineMessage } from "@/lib/line";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.get("authorization");
    const querySecret = req.nextUrl.searchParams.get("secret");
    if (authHeader !== `Bearer ${cronSecret}` && querySecret !== cronSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!accessToken) {
    return NextResponse.json({
      ok: false,
      skipped: true,
      reason: "LINE_CHANNEL_ACCESS_TOKEN not configured",
    });
  }

  const db = await readDb();
  const groupId = db.settings.lineGroupId || process.env.LINE_GROUP_ID;
  if (!groupId) {
    return NextResponse.json({
      ok: false,
      skipped: true,
      reason: "lineGroupId not bound",
    });
  }

  const force = req.nextUrl.searchParams.get("force") === "1";
  const { dateStr, dayOfWeek, hour } = getTaipeiNow();
  const [notifyHour] = db.settings.lineNotifyTime
    .split(":")
    .map((n) => parseInt(n, 10) || 0);

  const isWeeklyTime =
    dayOfWeek === db.settings.lineNotifyDay && hour === notifyHour;

  const todayEvents = db.scheduledEvents.filter(
    (ev) => ev.targetDate === dateStr && !ev.isCompleted
  );
  const hasTodayAutoNotifyEvent =
    todayEvents.some((ev) => ev.autoNotify) && hour >= 8 && hour <= 10;

  // Avoid duplicate sends within 10 hours
  let recentlySent = false;
  if (db.settings.lastNotifiedAt) {
    const diffMs = Date.now() - new Date(db.settings.lastNotifiedAt).getTime();
    if (diffMs < 10 * 60 * 60 * 1000) {
      recentlySent = true;
    }
  }

  if (!force && ((!isWeeklyTime && !hasTodayAutoNotifyEvent) || recentlySent)) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      taipeiNow: { dateStr, dayOfWeek, hour },
      scheduledFor: {
        day: db.settings.lineNotifyDay,
        hour: notifyHour,
      },
      recentlySent,
    });
  }

  const siteUrl =
    db.settings.siteUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    req.nextUrl.origin;

  const flexMsg = buildReminderFlexMessage(
    db.settings,
    todayEvents,
    db.ballTypes,
    siteUrl
  );

  const result = await pushLineMessage(groupId, [flexMsg], accessToken);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  db.settings.lastNotifiedAt = new Date().toISOString();
  await writeDb(db);

  return NextResponse.json({
    ok: true,
    sent: true,
    sentAt: db.settings.lastNotifiedAt,
    todayEventsCount: todayEvents.length,
  });
}
