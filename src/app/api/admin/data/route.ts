import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  computeSummary,
  getTaipeiNow,
  isRegistrationCurrentlyOpen,
  readDb,
} from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const db = await readDb();
  const { dateStr } = getTaipeiNow();
  const summary = computeSummary(db.registrations);
  const todayEvents = db.scheduledEvents.filter(
    (ev) => ev.targetDate === dateStr && !ev.isCompleted
  );

  return NextResponse.json({
    ...db,
    summary,
    todayDate: dateStr,
    todayEvents,
    isCurrentlyOpen: isRegistrationCurrentlyOpen(db.settings),
    lineEnvConfigured: Boolean(
      process.env.LINE_CHANNEL_ACCESS_TOKEN && process.env.LINE_CHANNEL_SECRET
    ),
  });
}
