import crypto from "crypto";
import { AppSettings, BallType, ScheduledEvent } from "@/types";

const DAY_NAMES = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];

export function formatDayName(day: number): string {
  return DAY_NAMES[day] ?? "週一";
}

export function verifyLineSignature(
  body: string,
  signature: string | null,
  channelSecret: string
): boolean {
  if (!signature || !channelSecret) return false;
  const hash = crypto
    .createHmac("sha256", channelSecret)
    .update(body)
    .digest("base64");
  try {
    return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(signature));
  } catch {
    return false;
  }
}

export async function pushLineMessage(
  to: string,
  messages: unknown[],
  accessToken: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ to, messages }),
  });

  if (!res.ok) {
    const text = await res.text();
    return { ok: false, error: `LINE API ${res.status}: ${text}` };
  }
  return { ok: true };
}

export async function replyLineMessage(
  replyToken: string,
  messages: unknown[],
  accessToken: string
): Promise<void> {
  await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ replyToken, messages }),
  });
}

function formatDeadlineWindows(settings: AppSettings): string {
  const windows =
    settings.scheduleWindows && settings.scheduleWindows.length > 0
      ? settings.scheduleWindows
      : [
          {
            id: "default",
            openDay: settings.openDay,
            openTime: settings.openTime,
            closeDay: settings.closeDay,
            closeTime: settings.closeTime,
          },
        ];
  return windows
    .map((w) => `${formatDayName(w.closeDay)} ${w.closeTime}`)
    .join(" / ");
}

export function buildLineAnnouncementText(
  settings: AppSettings,
  todayEvents: ScheduledEvent[],
  ballTypes: BallType[],
  siteUrl: string
): string {
  const deadlineText = settings.scheduleEnabled
    ? formatDeadlineWindows(settings)
    : "登記截止";

  let text = settings.lineMessageTemplate.replace("{deadline}", deadlineText);

  if (todayEvents.length > 0) {
    const ballMap = new Map(ballTypes.map((b) => [b.id, b]));
    text += "\n\n📌 今日特別排程提醒：";
    for (const ev of todayEvents) {
      const itemsText = Object.entries(ev.items)
        .filter(([, q]) => q > 0)
        .map(([id, q]) => {
          const b = ballMap.get(id);
          return b ? `${b.emoji}${b.name}×${q}` : `${id}×${q}`;
        })
        .join("、");
      text += `\n• ${ev.title}${itemsText ? `（${itemsText}）` : ""}`;
    }
  }

  if (siteUrl) {
    text += `\n\n👉 立即登記借球：\n${siteUrl}`;
  }
  return text;
}

export function buildReminderFlexMessage(
  settings: AppSettings,
  todayEvents: ScheduledEvent[],
  ballTypes: BallType[],
  siteUrl: string
) {
  const deadlineStr = formatDeadlineWindows(settings);
  const deadlineText = settings.scheduleEnabled
    ? `${deadlineStr} 截止`
    : "開放登記中";

  const bodyText = settings.lineMessageTemplate.replace(
    "{deadline}",
    settings.scheduleEnabled ? deadlineStr : "截止時間"
  );

  const ballMap = new Map(ballTypes.map((b) => [b.id, b]));
  const eventContents = todayEvents.map((ev) => {
    const itemsText = Object.entries(ev.items)
      .filter(([, q]) => q > 0)
      .map(([id, q]) => {
        const b = ballMap.get(id);
        return b ? `${b.emoji} ${b.name} × ${q}` : `${id} × ${q}`;
      })
      .join("、");
    return {
      type: "box",
      layout: "vertical",
      margin: "md",
      paddingAll: "10px",
      backgroundColor: "#FFF7ED",
      cornerRadius: "8px",
      contents: [
        {
          type: "text",
          text: `📌 今日排程：${ev.title}`,
          weight: "bold",
          size: "sm",
          color: "#C2410C",
          wrap: true,
        },
        ...(itemsText
          ? [
              {
                type: "text",
                text: itemsText,
                size: "xs",
                color: "#7C2D12",
                margin: "xs",
                wrap: true,
              },
            ]
          : []),
      ],
    };
  });

  const targetUrl = siteUrl || "https://example.com";

  return {
    type: "flex",
    altText: `🏀 ${settings.className}｜本週借球登記通知`,
    contents: {
      type: "bubble",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#EA580C",
        paddingAll: "16px",
        contents: [
          {
            type: "text",
            text: `🏀 ${settings.className}`,
            color: "#FFFFFF",
            weight: "bold",
            size: "lg",
            wrap: true,
          },
          {
            type: "text",
            text: `狀態：${deadlineText}`,
            color: "#FFEDD5",
            size: "xs",
            margin: "xs",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "16px",
        contents: [
          {
            type: "text",
            text: bodyText,
            size: "sm",
            color: "#334155",
            wrap: true,
          },
          ...eventContents,
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        paddingAll: "12px",
        contents: [
          {
            type: "button",
            style: "primary",
            color: "#EA580C",
            action: {
              type: "uri",
              label: "輸入學號登記借球 👉",
              uri: targetUrl,
            },
          },
        ],
      },
    },
  };
}
