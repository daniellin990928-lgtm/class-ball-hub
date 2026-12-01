import { NextRequest, NextResponse } from "next/server";
import { getTaipeiNow, readDb } from "@/lib/db";
import { buildLineAnnouncementText } from "@/lib/line";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const db = await readDb();
  const { dateStr } = getTaipeiNow();
  const todayEvents = db.scheduledEvents.filter(
    (ev) => ev.targetDate === dateStr && !ev.isCompleted
  );

  const siteUrl =
    db.settings.siteUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    req.nextUrl.origin;

  const text = buildLineAnnouncementText(
    db.settings,
    todayEvents,
    db.ballTypes,
    siteUrl
  );

  return new NextResponse(text, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
