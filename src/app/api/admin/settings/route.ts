import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { isRegistrationCurrentlyOpen, readDb, writeDb } from "@/lib/db";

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
    ...(body.manualOverride === "auto" ||
    body.manualOverride === "open" ||
    body.manualOverride === "closed"
      ? { manualOverride: body.manualOverride }
      : {}),
    ...(body.openDay !== undefined ? { openDay: Number(body.openDay) } : {}),
    ...(body.openTime !== undefined ? { openTime: String(body.openTime) } : {}),
    ...(body.closeDay !== undefined ? { closeDay: Number(body.closeDay) } : {}),
    ...(body.closeTime !== undefined ? { closeTime: String(body.closeTime) } : {}),
    ...(Array.isArray(body.scheduleWindows)
      ? (() => {
          const cleaned = (body.scheduleWindows as Array<Record<string, unknown>>)
            .slice(0, 14)
            .map((w, idx) => ({
              id: String(w.id || `win_${idx + 1}`).slice(0, 40),
              openDay: Math.max(0, Math.min(6, Math.floor(Number(w.openDay) || 0))),
              openTime: /^\d{2}:\d{2}$/.test(String(w.openTime || ""))
                ? String(w.openTime)
                : "12:00",
              closeDay: Math.max(0, Math.min(6, Math.floor(Number(w.closeDay) || 0))),
              closeTime: /^\d{2}:\d{2}$/.test(String(w.closeTime || ""))
                ? String(w.closeTime)
                : "08:50",
            }));
          return {
            scheduleWindows: cleaned,
            ...(cleaned[0]
              ? {
                  openDay: cleaned[0].openDay,
                  openTime: cleaned[0].openTime,
                  closeDay: cleaned[0].closeDay,
                  closeTime: cleaned[0].closeTime,
                }
              : {}),
          };
        })()
      : {}),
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

  // Clean up old & any orphaned files from Supabase Storage popup-media bucket when media URL changed
  const nextMediaUrl = db.settings.popupNotice?.mediaUrl || "";
  if (prevMediaUrl !== nextMediaUrl) {
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (sbUrl && sbKey) {
      try {
        const { createClient } = await import("@supabase/supabase-js");
        const supabase = createClient(sbUrl, sbKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const activeName = nextMediaUrl.includes("/popup-media/")
          ? nextMediaUrl.split("/popup-media/")[1]?.split("?")[0] || ""
          : "";
        const { data: files } = await supabase.storage
          .from("popup-media")
          .list("", { limit: 100 });
        const toRemove = (files || [])
          .map((f) => f.name)
          .filter((name) => name && name !== ".emptyFolderPlaceholder" && name !== activeName);
        if (toRemove.length > 0) {
          await supabase.storage.from("popup-media").remove(toRemove);
        }
      } catch {
        // Best-effort cleanup
      }
    }
  }
  return NextResponse.json({
    ok: true,
    settings: db.settings,
    isCurrentlyOpen: isRegistrationCurrentlyOpen(db.settings),
  });
}
