import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getTaipeiNow, readDb, writeDb } from "@/lib/db";
import { buildReminderFlexMessage, pushLineMessage } from "@/lib/line";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!accessToken) {
    return NextResponse.json(
      {
        error:
          "尚未設定 LINE_CHANNEL_ACCESS_TOKEN 環境變數，請先於部署平台設定 LINE Bot Token。",
      },
      { status: 400 }
    );
  }

  const db = await readDb();
  const body = await req.json().catch(() => ({}));
  const groupId = String(body.groupId || db.settings.lineGroupId || "").trim();

  if (!groupId) {
    return NextResponse.json(
      {
        error:
          "尚未綁定 LINE 群組 ID。請將官方帳號 Bot 加入班級群組（或在群組輸入 !綁定群組）。",
      },
      { status: 400 }
    );
  }

  const { dateStr } = getTaipeiNow();
  const todayEvents = db.scheduledEvents.filter(
    (ev) => ev.targetDate === dateStr && !ev.isCompleted
  );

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

  return NextResponse.json({ ok: true, sentAt: db.settings.lastNotifiedAt });
}
