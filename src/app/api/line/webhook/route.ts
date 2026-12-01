import { NextRequest, NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/db";
import { replyLineMessage, verifyLineSignature } from "@/lib/line";

interface LineEvent {
  type: string;
  replyToken?: string;
  source?: {
    type: string;
    groupId?: string;
    roomId?: string;
    userId?: string;
  };
  message?: {
    type: string;
    text?: string;
  };
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const channelSecret = process.env.LINE_CHANNEL_SECRET || "";
  const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN || "";
  const signature = req.headers.get("x-line-signature");

  if (channelSecret && !verifyLineSignature(rawBody, signature, channelSecret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: { events?: LineEvent[] };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const events = payload.events || [];
  if (events.length === 0) {
    return NextResponse.json({ ok: true });
  }

  const db = await readDb();
  let dbChanged = false;

  for (const event of events) {
    const groupId = event.source?.groupId || event.source?.roomId;

    // Auto-bind when Bot joins a group
    if (event.type === "join" && groupId) {
      db.settings.lineGroupId = groupId;
      dbChanged = true;

      if (accessToken && event.replyToken) {
        const siteUrl =
          db.settings.siteUrl ||
          process.env.NEXT_PUBLIC_SITE_URL ||
          req.nextUrl.origin;
        await replyLineMessage(
          event.replyToken,
          [
            {
              type: "text",
              text: `🏀 大家好！我是「${db.settings.className}」小幫手！\n已自動綁定本群組，每週固定時間會提醒大家登記借球。\n\n👉 登記網址：${siteUrl}`,
            },
          ],
          accessToken
        );
      }
    }

    // Manual bind or link command in group
    if (event.type === "message" && event.message?.type === "text") {
      const text = (event.message.text || "").trim();

      if (
        groupId &&
        (text === "!綁定群組" || text === "!bind" || text === "綁定借球")
      ) {
        db.settings.lineGroupId = groupId;
        dbChanged = true;

        if (accessToken && event.replyToken) {
          await replyLineMessage(
            event.replyToken,
            [
              {
                type: "text",
                text: `✅ 群組綁定成功！\nGroup ID: ${groupId}\n康樂股長現在可以從後台自動推播借球連結到這個群組了。`,
              },
            ],
            accessToken
          );
        }
      } else if (text === "!借球" || text === "借球連結") {
        if (accessToken && event.replyToken) {
          const siteUrl =
            db.settings.siteUrl ||
            process.env.NEXT_PUBLIC_SITE_URL ||
            req.nextUrl.origin;
          await replyLineMessage(
            event.replyToken,
            [
              {
                type: "text",
                text: `🏀 ${db.settings.className}\n請點此輸入學號登記要借的球類：\n${siteUrl}`,
              },
            ],
            accessToken
          );
        }
      }
    }
  }

  if (dbChanged) {
    await writeDb(db);
  }

  return NextResponse.json({ ok: true });
}
