import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/db";

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const body = await req.json();
  const db = await readDb();

  const prevMediaUrl = db.settings.popupNotice?.mediaUrl || "";

  db.settings = {
    ...db.settings,
    ...(body.className !== undefined ? { className: String(body.className).trim() } : {}),
    ...(body.isOpen !== undefined ? { isOpen: Boolean(body.isOpen) } : {}),
    ...(body.scheduleEnabled !== undefined
      ? { scheduleEnabled: Boolean(body.scheduleEnabled) }
      : {}),
    ...(body.openDay !== undefined ? { openDay: Number(body.openDay) } : {}),
    ...(body.openTime !== undefined ? { openTime: String(body.openTime) } : {}),
    ...(body.closeDay !== undefined ? { closeDay: Number(body.closeDay) } : {}),
    ...(body.closeTime !== undefined ? { closeTime: String(body.closeTime) } : {}),
    ...(body.lineNotifyDay !== undefined
      ? { lineNotifyDay: Number(body.lineNotifyDay) }
      : {}),
    ...(body.lineNotifyTime !== undefined
      ? { lineNotifyTime: String(body.lineNotifyTime) }
      : {}),
    ...(body.lineGroupId !== undefined
      ? { lineGroupId: String(body.lineGroupId).trim() }
      : {}),
    ...(body.lineMessageTemplate !== undefined
      ? { lineMessageTemplate: String(body.lineMessageTemplate) }
      : {}),
    ...(body.siteUrl !== undefined ? { siteUrl: String(body.siteUrl).trim() } : {}),
    ...(body.announcement !== undefined
      ? { announcement: String(body.announcement) }
      : {}),
    ...(body.fixedNote !== undefined
      ? { fixedNote: String(body.fixedNote).trim() }
      : {}),
    ...(body.fixedItems !== undefined
      ? {
          fixedItems: Object.fromEntries(
            Object.entries(body.fixedItems as Record<string, number>)
              .map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))])
              .filter(([, v]) => Number(v) > 0)
          ),
        }
      : {}),
    ...(body.allowedIdStart !== undefined
      ? { allowedIdStart: String(body.allowedIdStart).trim() }
      : {}),
    ...(body.allowedIdEnd !== undefined
      ? { allowedIdEnd: String(body.allowedIdEnd).trim() }
      : {}),
    ...(body.bannedStudentIds !== undefined && Array.isArray(body.bannedStudentIds)
      ? {
          bannedStudentIds: Array.from(
            new Set(
              (body.bannedStudentIds as string[])
                .map((s) => String(s).trim().toUpperCase())
                .filter(Boolean)
            )
          ),
        }
      : {}),
    ...(body.siteLang === "zh" || body.siteLang === "en"
      ? { siteLang: body.siteLang }
      : {}),
    ...(body.popupNotice !== undefined
      ? {
          popupNotice: {
            enabled: Boolean(body.popupNotice.enabled),
            title: String(body.popupNotice.title || "").trim(),
            message: String(body.popupNotice.message || ""),
            mediaType:
              body.popupNotice.mediaType === "image" ||
              body.popupNotice.mediaType === "video"
                ? body.popupNotice.mediaType
                : "none",
            mediaUrl:
              body.popupNotice.mediaType === "none"
                ? ""
                : String(body.popupNotice.mediaUrl || "").trim(),
            requireCompletion: Boolean(body.popupNotice.requireCompletion),
            requireVideoEnd: Boolean(body.popupNotice.requireVideoEnd),
            minReadSeconds: Math.max(
              0,
              Math.min(300, Math.floor(Number(body.popupNotice.minReadSeconds) || 0))
            ),
          },
        }
      : {}),
  };

  await writeDb(db);

  // Clean up old file from Supabase Storage if replaced or removed
  const nextMediaUrl = db.settings.popupNotice?.mediaUrl || "";
  if (prevMediaUrl && prevMediaUrl !== nextMediaUrl && prevMediaUrl.includes("/popup-media/")) {
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (sbUrl && sbKey) {
      try {
        const { createClient } = await import("@supabase/supabase-js");
        const supabase = createClient(sbUrl, sbKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const oldName = prevMediaUrl.split("/popup-media/")[1]?.split("?")[0];
        if (oldName) {
          await supabase.storage.from("popup-media").remove([oldName]);
        }
      } catch {
        // Best-effort cleanup
      }
    }
  }
  return NextResponse.json({ ok: true, settings: db.settings });
}
