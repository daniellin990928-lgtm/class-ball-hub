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
  const prevMediaItems = db.settings.popupNotice?.mediaItems || [];
  const prevMediaSignature = JSON.stringify([
    prevMediaUrl,
    ...prevMediaItems.map((m) => m.url),
  ]);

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
      ? (() => {
          const pn = body.popupNotice as Record<string, unknown>;
          const rawItems = Array.isArray(pn.mediaItems)
            ? (pn.mediaItems as Array<Record<string, unknown>>)
                .slice(0, 10)
                .map((m, idx) => ({
                  id: String(m.id || `m_${idx + 1}`).slice(0, 40),
                  type: (m.type === "video" ? "video" : "image") as "image" | "video",
                  url: String(m.url || "").trim(),
                }))
                .filter((m) => Boolean(m.url))
            : [];
          const legacyType: "none" | "image" | "video" =
            pn.mediaType === "image" || pn.mediaType === "video"
              ? pn.mediaType
              : "none";
          const legacyUrl =
            legacyType === "none" ? "" : String(pn.mediaUrl || "").trim();
          const finalItems: Array<{ id: string; type: "image" | "video"; url: string }> =
            rawItems.length > 0
              ? rawItems
              : legacyUrl && legacyType !== "none"
                ? [{ id: "m_1", type: legacyType, url: legacyUrl }]
                : [];
          const first = finalItems[0];
          return {
            popupNotice: {
              enabled: Boolean(pn.enabled),
              title: String(pn.title || "").trim(),
              message: String(pn.message || ""),
              mediaType: first ? first.type : ("none" as const),
              mediaUrl: first ? first.url : "",
              mediaItems: finalItems,
              requireCompletion: Boolean(pn.requireCompletion),
              requireVideoEnd: Boolean(pn.requireVideoEnd),
              minReadSeconds: Math.max(
                0,
                Math.min(300, Math.floor(Number(pn.minReadSeconds) || 0))
              ),
            },
          };
        })()
      : {}),
  };

  await writeDb(db);

  // Clean up old & any orphaned files from Supabase Storage popup-media bucket when media list changed
  const nextMediaUrl = db.settings.popupNotice?.mediaUrl || "";
  const nextMediaItems = db.settings.popupNotice?.mediaItems || [];
  const nextMediaSignature = JSON.stringify([
    nextMediaUrl,
    ...nextMediaItems.map((m) => m.url),
  ]);
  if (prevMediaSignature !== nextMediaSignature) {
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (sbUrl && sbKey) {
      try {
        const { createClient } = await import("@supabase/supabase-js");
        const supabase = createClient(sbUrl, sbKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const activeNames = new Set<string>();
        for (const u of [nextMediaUrl, ...nextMediaItems.map((m) => m.url)]) {
          if (u && u.includes("/popup-media/")) {
            const name = u.split("/popup-media/")[1]?.split("?")[0];
            if (name) activeNames.add(name);
          }
        }
        const { data: files } = await supabase.storage
          .from("popup-media")
          .list("", { limit: 100 });
        const toRemove = (files || [])
          .map((f) => f.name)
          .filter(
            (name) =>
              name &&
              name !== ".emptyFolderPlaceholder" &&
              !activeNames.has(name)
          );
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
