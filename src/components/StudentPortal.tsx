"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Search,
  Settings,
  Trash2,
  AlertCircle,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  BallType,
  PopupNoticeConfig,
  Registration,
  ScheduleWindow,
  ScheduledEvent,
} from "@/types";
import {
  STUDENT_I18N,
  translateAnnouncement,
  translateBallName,
  translateClassName,
  translateUnit,
} from "@/lib/i18n";

interface PublicState {
  ballTypes: BallType[];
  summary: Record<string, number>;
  totalStudents: number;
  isCurrentlyOpen: boolean;
  todayDate: string;
  todayEvents: ScheduledEvent[];
  myRegistration: Registration | null;
  settings: {
    className: string;
    isOpen: boolean;
    scheduleEnabled: boolean;
    manualOverride?: "auto" | "open" | "closed";
    openDay: number;
    openTime: string;
    closeDay: number;
    closeTime: string;
    scheduleWindows?: ScheduleWindow[];
    announcement: string;
    fixedItems: Record<string, number>;
    fixedNote: string;
    allowedIdStart: string;
    allowedIdEnd: string;
    siteLang?: "zh" | "en";
    popupNotice?: PopupNoticeConfig | null;
  };
}

const DAY_NAMES_ZH = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];
const DAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function renderTextWithLinks(text: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) => {
    if (/^https?:\/\/[^\s]+$/.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: "var(--primary)",
            textDecoration: "underline",
            fontWeight: 600,
            wordBreak: "break-all",
          }}
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function StudentPortal() {
  const [data, setData] = useState<PublicState | null>(null);
  const [loading, setLoading] = useState(true);
  const [studentId, setStudentId] = useState("");
  const [studentName, setStudentName] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<Record<string, number>>({});
  const [hasExisting, setHasExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "danger" | "info";
    text: string;
  } | null>(null);

  // Startup Popup Notice state
  const [showPopupNotice, setShowPopupNotice] = useState(false);
  const [popupDismissed, setPopupDismissed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [videoEnded, setVideoEnded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const popupVideoRef = useRef<HTMLVideoElement | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const maxWatchedTimeRef = useRef(0);
  const watchedSecondsRef = useRef(0);
  const lastWallTickRef = useRef(0);
  const popupInitializedRef = useRef(false);

  const fetchState = useCallback(async (lookupId?: string) => {
    try {
      const qs = lookupId ? `?studentId=${encodeURIComponent(lookupId)}` : "";
      const res = await fetch(`/api/state${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const json: PublicState = await res.json();
      setData(json);

      const pn = json.settings.popupNotice;
      if (pn?.enabled && !popupDismissed && !popupInitializedRef.current) {
        popupInitializedRef.current = true;
        setShowPopupNotice(true);
        setSecondsLeft(
          pn.requireCompletion && pn.minReadSeconds > 0 ? pn.minReadSeconds : 0
        );
        setVideoEnded(false);
        setVideoError(false);
      }

      if (lookupId) {
        setStudentId(lookupId);
        const isEn = (json.settings.siteLang || "zh") === "en";
        if (json.myRegistration) {
          setHasExisting(true);
          setStudentName(json.myRegistration.studentName || "");
          setNote(json.myRegistration.note || "");
          setItems(json.myRegistration.items || {});
          setFeedback({
            type: "info",
            text: isEn
              ? `Loaded existing reservation for ${json.myRegistration.studentId}. You can update quantities or cancel below.`
              : `已載入學號 ${json.myRegistration.studentId} 目前的登記資料，您可以直接修改數量後重新送出，或取消登記。`,
          });
        } else {
          setHasExisting(false);
          setItems({});
          setNote("");
          setFeedback({
            type: "info",
            text: isEn
              ? `No reservation found for ${lookupId.toUpperCase()} this week. Select equipment below to submit.`
              : `學號 ${lookupId.toUpperCase()} 本週尚未登記，請選擇需要的球類後送出。`,
          });
        }
      }
    } catch {
      setFeedback({
        type: "danger",
        text:
          data?.settings.siteLang === "en"
            ? "Unable to connect to server. Please refresh."
            : "無法連線至伺服器，請重新整理。",
      });
    } finally {
      setLoading(false);
    }
  }, [data?.settings.siteLang, popupDismissed]);

  useEffect(() => {
    if (!showPopupNotice || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [showPopupNotice, secondsLeft]);

  const videoBlobUrl = useMemo(() => {
    const mediaUrl = data?.settings.popupNotice?.mediaUrl || "";
    const mediaType = data?.settings.popupNotice?.mediaType;
    if (
      typeof window === "undefined" ||
      mediaType !== "video" ||
      !mediaUrl.startsWith("data:")
    ) {
      return null;
    }
    try {
      const [header, b64] = mediaUrl.split(",");
      const mimeMatch = header.match(/data:([^;]+);base64/);
      const mime = mimeMatch?.[1] || "video/mp4";
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mime });
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }, [data?.settings.popupNotice?.mediaUrl, data?.settings.popupNotice?.mediaType]);

  useEffect(() => {
    return () => {
      if (videoBlobUrl) URL.revokeObjectURL(videoBlobUrl);
    };
  }, [videoBlobUrl]);

  useEffect(() => {
    const pn = data?.settings.popupNotice;
    const isMandatoryVideo = Boolean(
      showPopupNotice &&
        pn?.enabled &&
        pn.requireCompletion &&
        pn.requireVideoEnd &&
        pn.mediaType === "video" &&
        pn.mediaUrl &&
        !videoError
    );
    if (!isMandatoryVideo) return;

    if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
      const ms = navigator.mediaSession;
      try {
        ms.setActionHandler("seekto", (details) => {
          const el = popupVideoRef.current;
          if (!el) return;
          const target = details.seekTime ?? 0;
          if (target <= maxWatchedTimeRef.current + 0.5) {
            el.currentTime = Math.max(0, target);
          } else {
            el.currentTime = maxWatchedTimeRef.current;
          }
        });
        ms.setActionHandler("seekforward", () => {
          const el = popupVideoRef.current;
          if (el) el.currentTime = maxWatchedTimeRef.current;
        });
        ms.setActionHandler("nexttrack", () => {
          const el = popupVideoRef.current;
          if (el) el.currentTime = maxWatchedTimeRef.current;
        });
      } catch {
        // Ignore browsers that don't support specific mediaSession actions
      }
    }

    const timer = window.setInterval(() => {
      const el = popupVideoRef.current;
      if (!el) return;
      if (el.playbackRate !== 1) {
        el.playbackRate = 1;
      }

      if (el.currentTime > maxWatchedTimeRef.current + 0.8) {
        el.currentTime = maxWatchedTimeRef.current;
        lastWallTickRef.current = 0;
        return;
      }

      const now = performance.now();
      if (!el.paused && !el.ended && !el.seeking && el.readyState >= 2) {
        if (lastWallTickRef.current > 0) {
          const deltaSec = Math.min(0.25, Math.max(0, (now - lastWallTickRef.current) / 1000));
          watchedSecondsRef.current += deltaSec;
          const allowedMax = maxWatchedTimeRef.current + deltaSec * 1.15;
          if (el.currentTime <= allowedMax + 0.3) {
            maxWatchedTimeRef.current = Math.max(
              maxWatchedTimeRef.current,
              Math.min(el.currentTime, allowedMax)
            );
          }
        }
        lastWallTickRef.current = now;
      } else {
        lastWallTickRef.current = 0;
      }
    }, 100);

    return () => {
      window.clearInterval(timer);
      if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
        try {
          navigator.mediaSession.setActionHandler("seekto", null);
          navigator.mediaSession.setActionHandler("seekforward", null);
          navigator.mediaSession.setActionHandler("nexttrack", null);
        } catch {}
      }
    };
  }, [showPopupNotice, data?.settings.popupNotice, videoError]);

  useEffect(() => {
    const init = async () => {
      const savedId =
        typeof window !== "undefined"
          ? window.localStorage.getItem("ball_hub_student_id") || ""
          : "";
      await fetchState(savedId || undefined);
    };
    void init();
  }, [fetchState]);

  useEffect(() => {
    if (!data?.settings.scheduleEnabled || showPopupNotice) return;
    const timer = window.setInterval(() => {
      void fetchState();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [data?.settings.scheduleEnabled, showPopupNotice, fetchState]);

  const totalSelected = useMemo(
    () => Object.values(items).reduce((acc, v) => acc + (v || 0), 0),
    [items]
  );

  const popupBlocking = Boolean(
    data?.settings.popupNotice?.enabled && !popupDismissed
  );

  const handleQtyChange = (ball: BallType, delta: number) => {
    if (popupBlocking) return;
    setItems((prev) => {
      const curr = prev[ball.id] || 0;
      const next = Math.max(0, Math.min(ball.maxPerStudent, curr + delta));
      return { ...prev, [ball.id]: next };
    });
  };

  const handleLookup = () => {
    if (popupBlocking) return;
    const isEn = data?.settings.siteLang === "en";
    const clean = studentId.trim().toUpperCase();
    if (!clean) {
      setFeedback({
        type: "danger",
        text: isEn ? "Please enter a Student ID first." : "請先輸入學號再查詢。",
      });
      return;
    }
    setStudentId(clean);
    window.localStorage.setItem("ball_hub_student_id", clean);
    fetchState(clean);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (popupBlocking) return;
    const isEn = data?.settings.siteLang === "en";
    const cleanId = studentId.trim().toUpperCase();
    if (!cleanId) {
      setFeedback({
        type: "danger",
        text: isEn ? "Please enter your Student ID!" : "請輸入學號！",
      });
      return;
    }
    if (totalSelected === 0) {
      setFeedback({
        type: "danger",
        text: isEn
          ? "Please select at least one item."
          : "請至少選擇一項要借的球類。",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: cleanId,
          studentName: studentName.trim(),
          items,
          note: note.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "danger",
          text: json.error || (isEn ? "Submission failed" : "送出失敗"),
        });
        return;
      }

      window.localStorage.setItem("ball_hub_student_id", cleanId);
      setHasExisting(true);
      setFeedback({
        type: "success",
        text: json.isUpdate
          ? isEn
            ? `✅ Updated reservation for ${cleanId}!`
            : `✅ 已更新學號 ${cleanId} 的借球登記！`
          : isEn
            ? `✅ Reservation submitted for ${cleanId}!`
            : `✅ 登記成功！學號 ${cleanId} 已加入本週借球清單。`,
      });
      await fetchState();
    } catch {
      setFeedback({
        type: "danger",
        text: isEn
          ? "Network error, please try again."
          : "網路錯誤，請稍後再試。",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRegistration = async () => {
    if (popupBlocking) return;
    const isEn = data?.settings.siteLang === "en";
    const cleanId = studentId.trim().toUpperCase();
    if (!cleanId) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/registrations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: cleanId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "danger",
          text: json.error || (isEn ? "Cancellation failed" : "取消失敗"),
        });
        return;
      }
      setHasExisting(false);
      setItems({});
      setNote("");
      setFeedback({
        type: "info",
        text: isEn
          ? `Reservation cancelled for ${cleanId}.`
          : `已取消學號 ${cleanId} 的本週借球登記。`,
      });
      await fetchState();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="page-shell">
        <div className="container" style={{ textAlign: "center", paddingTop: 80 }}>
          <p className="helper-text">載入班級借球資料中...</p>
        </div>
      </div>
    );
  }

  const lang = data.settings.siteLang || "zh";
  const st = STUDENT_I18N[lang];
  const dayNames = lang === "en" ? DAY_NAMES_EN : DAY_NAMES_ZH;
  const ballMap = new Map(data.ballTypes.map((b) => [b.id, b]));
  const activeWindows =
    data.settings.scheduleWindows && data.settings.scheduleWindows.length > 0
      ? data.settings.scheduleWindows
      : [
          {
            id: "default",
            openDay: data.settings.openDay,
            openTime: data.settings.openTime,
            closeDay: data.settings.closeDay,
            closeTime: data.settings.closeTime,
          },
        ];
  const deadlineLabel = data.settings.scheduleEnabled
    ? activeWindows
        .map(
          (w) =>
            `${dayNames[w.openDay]} ${w.openTime} ～ ${dayNames[w.closeDay]} ${w.closeTime}`
        )
        .join(" / ")
    : st.manualOpen;

  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-icon" aria-hidden="true">
              🏀
            </div>
            <div>
              <div className="brand-title">
                {translateClassName(data.settings.className, lang)}
              </div>
              <div className="brand-sub">{st.scheduleLabel}{deadlineLabel}</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              className={`status-badge ${data.isCurrentlyOpen ? "open" : "closed"}`}
            >
              {data.isCurrentlyOpen ? st.openBadge : st.closedBadge}
            </span>
            <Link href="/admin" className="btn btn-secondary btn-sm">
              <Settings size={15} />
              {st.adminBtn}
            </Link>
          </div>
        </div>
      </header>

      <main className="container">
        {data.todayEvents.length > 0 && (
          <div className="banner info">
            <CalendarClock size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>
                {st.todayScheduleTitle}
                {lang === "en" ? ` (${data.todayDate}):` : `（${data.todayDate}）：`}
              </strong>
              {data.todayEvents.map((ev) => {
                const list = Object.entries(ev.items)
                  .filter(([, q]) => q > 0)
                  .map(([id, q]) => {
                    const b = ballMap.get(id);
                    return b
                      ? `${b.emoji}${translateBallName(b.name, lang)}×${q}`
                      : `${id}×${q}`;
                  })
                  .join(lang === "en" ? ", " : "、");
                return (
                  <div key={ev.id} style={{ marginTop: 4 }}>
                    📌 {ev.title}
                    {list ? (lang === "en" ? ` (${list})` : `（${list}）`) : ""}
                    {ev.note ? ` — ${ev.note}` : ""}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {data.settings.announcement && (
          <div className="banner info" style={{ background: "#fff", borderColor: "var(--border)", color: "var(--text)" }}>
            <ClipboardList size={18} style={{ flexShrink: 0, marginTop: 2, color: "var(--primary)" }} />
            <div>{translateAnnouncement(data.settings.announcement, lang)}</div>
          </div>
        )}

        {!data.isCurrentlyOpen && (
          <div className="banner danger">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              {data.settings.manualOverride === "closed" ||
              (!data.settings.scheduleEnabled && !data.settings.isOpen)
                ? st.lockedMsg
                : st.scheduleClosedMsg}
            </div>
          </div>
        )}

        {feedback && (
          <div className={`banner ${feedback.type}`}>
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>{feedback.text}</div>
          </div>
        )}

        {popupBlocking && (
          <div className="banner danger">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              {lang === "en"
                ? "🔒 Please finish reading the popup notice and click ✕ to unlock the form. (If you hid the popup, please refresh the page.)"
                : "🔒 請先看完通知視窗並按右上角「✕」關閉後才可操作（若已使用隱藏干擾項目跳過，請重新整理頁面）。"}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <fieldset
            disabled={popupBlocking}
            style={{
              border: "none",
              padding: 0,
              margin: 0,
              pointerEvents: popupBlocking ? "none" : "auto",
              opacity: popupBlocking ? 0.45 : 1,
            }}
          >
          <section className="card">
            <div className="card-header">
              <h1 className="card-title">{st.step1Title}</h1>
              {hasExisting && (
                <span className="status-badge open">{st.hasExistingBadge}</span>
              )}
            </div>

            <div className="field-grid">
              <div className="field">
                <label htmlFor="studentId">
                  {lang === "en"
                    ? `Student ID (Range ${data.settings.allowedIdStart} - ${data.settings.allowedIdEnd})`
                    : `${st.studentIdLabel} ${data.settings.allowedIdStart} ～ ${data.settings.allowedIdEnd}）`}
                </label>
                <div className="input-row">
                  <input
                    id="studentId"
                    className="input"
                    inputMode="numeric"
                    placeholder={`${st.studentIdPlaceholder}${data.settings.allowedIdStart}`}
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleLookup}
                    title={st.lookupBtn}
                  >
                    <Search size={16} />
                    {st.lookupBtn}
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="studentName">{st.studentNameLabel}</label>
                <input
                  id="studentName"
                  className="input"
                  placeholder={st.studentNamePlaceholder}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">{st.summaryTitle}</h2>
              <span className="helper-text">
                {st.totalStudentsPrefix} <strong>{data.totalStudents}</strong> {st.totalStudentsSuffix}
                {Object.values(data.settings.fixedItems || {}).some((v) => v > 0)
                  ? st.includesFixed
                  : ""}
              </span>
            </div>

            <div className="summary-grid">
              {data.ballTypes.map((ball) => {
                const studentCount = data.summary[ball.id] || 0;
                const fixedCount = data.settings.fixedItems?.[ball.id] || 0;
                const totalCount = studentCount + fixedCount;
                return (
                  <div
                    key={ball.id}
                    className={`summary-tile ${totalCount > 0 ? "has-count" : ""}`}
                  >
                    <div className="summary-tile-top">
                      <span>{ball.emoji}</span>
                      <span>{translateBallName(ball.name, lang)}</span>
                    </div>
                    <div className="summary-tile-num">
                      {totalCount}{" "}
                      <span style={{ fontSize: 13, fontWeight: 500 }}>
                        {translateUnit(ball.unit, lang)}
                      </span>
                    </div>
                    {fixedCount > 0 && (
                      <div className="helper-text" style={{ fontSize: 11 }}>
                        {st.fixedShort} {fixedCount} ＋ {st.studentShort} {studentCount}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">{st.step2Title}</h2>
              <span className="helper-text">
                {st.selectedTotal}<strong>{totalSelected}</strong>
              </span>
            </div>

            <div className="ball-grid">
              {data.ballTypes.map((ball) => {
                const qty = items[ball.id] || 0;
                const studentBooked = data.summary[ball.id] || 0;
                const fixedBooked = data.settings.fixedItems?.[ball.id] || 0;
                const totalBooked = studentBooked + fixedBooked;
                const bName = translateBallName(ball.name, lang);
                const bUnit = translateUnit(ball.unit, lang);
                return (
                  <div
                    key={ball.id}
                    className={`ball-card ${qty > 0 ? "selected" : ""}`}
                  >
                    <div className="ball-card-top">
                      <div className="ball-emoji">{ball.emoji}</div>
                      <div style={{ flex: 1 }}>
                        <div className="ball-name" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                          <span>{bName}</span>
                          {totalBooked > 0 && (
                            <span
                              className={`status-badge ${totalBooked >= ball.totalStock ? "pending" : "borrowed"}`}
                              style={{ fontSize: 11, padding: "2px 7px" }}
                            >
                              {st.bookedBadge} {totalBooked} {bUnit}
                            </span>
                          )}
                        </div>
                        <div className="ball-meta">
                          {fixedBooked > 0
                            ? `${st.fixedShort} ${fixedBooked} ＋ ${st.studentShort} ${studentBooked} · ${st.maxPerStudent} ${ball.maxPerStudent}`
                            : `${st.currentlyBooked} ${totalBooked} ${bUnit} · ${st.maxPerStudent} ${ball.maxPerStudent}`}
                        </div>
                      </div>
                    </div>

                    <div className="stepper">
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`- ${ball.name}`}
                        disabled={qty <= 0 || !data.isCurrentlyOpen}
                        onClick={() => handleQtyChange(ball, -1)}
                      >
                        −
                      </button>
                      <span className="stepper-val">{qty}</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`+ ${ball.name}`}
                        disabled={
                          qty >= ball.maxPerStudent || !data.isCurrentlyOpen
                        }
                        onClick={() => handleQtyChange(ball, 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="field" style={{ marginTop: 16 }}>
              <label htmlFor="note">{st.noteLabel}</label>
              <input
                id="note"
                className="input"
                placeholder={st.notePlaceholder}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={!data.isCurrentlyOpen}
              />
            </div>

            <div
              style={{
                display: "flex",
                gap: 10,
                marginTop: 18,
                flexWrap: "wrap",
              }}
            >
              <button
                type="submit"
                className="btn btn-primary btn-lg"
                style={{ flex: 1, minWidth: 200 }}
                disabled={submitting || !data.isCurrentlyOpen}
              >
                {submitting
                  ? st.submittingBtn
                  : hasExisting
                    ? st.updateBtn
                    : st.submitBtn}
              </button>

              {hasExisting && data.isCurrentlyOpen && (
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={handleCancelRegistration}
                  disabled={submitting}
                  style={{ color: "var(--danger)", borderColor: "var(--danger-border)" }}
                >
                  <Trash2 size={17} />
                  {st.cancelBtn}
                </button>
              )}
            </div>
          </section>
          </fieldset>
        </form>
      </main>

      {showPopupNotice && data.settings.popupNotice?.enabled && (() => {
        const pn = data.settings.popupNotice;
        const needVideo =
          pn.requireCompletion &&
          pn.requireVideoEnd &&
          pn.mediaType === "video" &&
          Boolean(pn.mediaUrl);
        const needTimer = pn.requireCompletion && secondsLeft > 0;
        const canClose = !needTimer && (!needVideo || videoEnded);

        return (
          <div className="modal-backdrop">
            <div
              className="modal-box"
              style={{ maxWidth: 540, position: "relative", maxHeight: "90vh", overflowY: "auto" }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <h3 className="modal-title" style={{ margin: 0 }}>
                  {pn.title || "📢 Notice"}
                </h3>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {!canClose && (
                    <span className="status-badge pending" style={{ fontSize: 11 }}>
                      {needTimer
                        ? lang === "en"
                          ? `${secondsLeft}s`
                          : `剩餘 ${secondsLeft} 秒`
                        : lang === "en"
                          ? "Watch video"
                          : "請看完影片"}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="Close"
                    disabled={!canClose}
                    onClick={() => {
                      setShowPopupNotice(false);
                      setPopupDismissed(true);
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{
                      width: 34,
                      height: 34,
                      padding: 0,
                      borderRadius: "50%",
                      opacity: canClose ? 1 : 0.35,
                    }}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {pn.message && (
                <div
                  style={{
                    whiteSpace: "pre-wrap",
                    fontSize: 15,
                    lineHeight: 1.65,
                    marginBottom: pn.mediaUrl ? 14 : 4,
                    color: "var(--text)",
                  }}
                >
                  {renderTextWithLinks(pn.message)}
                </div>
              )}

              {pn.mediaUrl && pn.mediaType === "image" && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={pn.mediaUrl}
                  alt={pn.title || "Notice media"}
                  style={{
                    width: "100%",
                    maxHeight: 360,
                    objectFit: "contain",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--border)",
                    background: "#00000008",
                  }}
                />
              )}

              {pn.mediaUrl && pn.mediaType === "video" && (
                <div>
                  {!videoError ? (
                    <>
                      <video
                        ref={popupVideoRef}
                        src={videoBlobUrl || pn.mediaUrl}
                        controls={!needVideo}
                        controlsList={needVideo ? "nodownload noplaybackrate" : undefined}
                        disablePictureInPicture={needVideo}
                        playsInline
                        muted={videoMuted}
                        preload="auto"
                        onClick={() => {
                          if (!needVideo || !popupVideoRef.current) return;
                          if (popupVideoRef.current.paused) {
                            void popupVideoRef.current.play().catch(() => {});
                          } else {
                            popupVideoRef.current.pause();
                          }
                        }}
                        onLoadedMetadata={(e) => {
                          setVideoDuration(e.currentTarget.duration || 0);
                        }}
                        onPlay={() => setVideoPlaying(true)}
                        onPause={() => setVideoPlaying(false)}
                        onRateChange={(e) => {
                          if (needVideo && e.currentTarget.playbackRate !== 1) {
                            e.currentTarget.playbackRate = 1;
                          }
                        }}
                        onSeeking={(e) => {
                          if (
                            needVideo &&
                            e.currentTarget.currentTime > maxWatchedTimeRef.current + 0.8
                          ) {
                            e.currentTarget.currentTime = maxWatchedTimeRef.current;
                          }
                        }}
                        onSeeked={(e) => {
                          if (
                            needVideo &&
                            e.currentTarget.currentTime > maxWatchedTimeRef.current + 0.8
                          ) {
                            e.currentTarget.currentTime = maxWatchedTimeRef.current;
                          }
                        }}
                        onTimeUpdate={(e) => {
                          const el = e.currentTarget;
                          if (needVideo && el.currentTime > maxWatchedTimeRef.current + 0.8) {
                            el.currentTime = maxWatchedTimeRef.current;
                            return;
                          }
                          setVideoTime(
                            needVideo
                              ? Math.min(el.currentTime, maxWatchedTimeRef.current + 0.8)
                              : el.currentTime
                          );
                        }}
                        onEnded={(e) => {
                          const el = e.currentTarget;
                          if (
                            needVideo &&
                            el.duration > 0 &&
                            (maxWatchedTimeRef.current < el.duration - 1.5 ||
                              watchedSecondsRef.current < el.duration - 1.8)
                          ) {
                            el.currentTime = maxWatchedTimeRef.current;
                            setVideoEnded(false);
                            void el.play().catch(() => {});
                            return;
                          }
                          setVideoPlaying(false);
                          setVideoEnded(true);
                        }}
                        onError={() => {
                          setVideoError(true);
                          setVideoEnded(true);
                          const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
                          const isBot =
                            (typeof navigator !== "undefined" && navigator.webdriver) ||
                            /HeadlessChrome|bot|crawler|spider/i.test(ua);
                          if (!isBot) {
                            void fetch("/api/error-log", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                source: "StudentPortal:video",
                                message: `Video failed to play in browser (${ua})`,
                              }),
                            });
                          }
                        }}
                        style={{
                          width: "100%",
                          maxHeight: 360,
                          borderRadius: "var(--radius-md)",
                          background: "#000",
                          cursor: needVideo ? "pointer" : "default",
                          display: "block",
                        }}
                      />

                      {needVideo && videoEnded && !videoPlaying && (
                        <div
                          style={{
                            position: "relative",
                            marginTop: -56,
                            marginBottom: 16,
                            display: "flex",
                            justifyContent: "center",
                            pointerEvents: "none",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              const el = popupVideoRef.current;
                              if (!el) return;
                              el.currentTime = 0;
                              setVideoTime(0);
                              void el.play().catch(() => {});
                            }}
                            title={lang === "en" ? "Replay" : "重新播放"}
                            style={{
                              pointerEvents: "auto",
                              width: 44,
                              height: 44,
                              borderRadius: "50%",
                              border: "2px solid rgba(255,255,255,0.85)",
                              background: "rgba(0,0,0,0.68)",
                              color: "#fff",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
                            }}
                          >
                            <RotateCcw size={20} />
                          </button>
                        </div>
                      )}

                      {needVideo && (
                        <div style={{ marginTop: 8 }}>
                          <div
                            style={{
                              width: "100%",
                              height: 6,
                              background: "var(--border, #e5e7eb)",
                              borderRadius: 999,
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                width:
                                  videoDuration > 0
                                    ? `${Math.min(100, (videoTime / videoDuration) * 100)}%`
                                    : "0%",
                                height: "100%",
                                background: "var(--primary)",
                                transition: "width 0.2s linear",
                              }}
                            />
                          </div>
                        </div>
                      )}

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 8,
                          marginTop: 8,
                          padding: "8px 12px",
                          background: "var(--bg-muted, #f3f4f6)",
                          borderRadius: "var(--radius-sm)",
                        }}
                      >
                        {needVideo ? (
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              onClick={() => {
                                const el = popupVideoRef.current;
                                if (!el) return;
                                if (el.paused) {
                                  void el.play().catch(() => {});
                                } else {
                                  el.pause();
                                }
                              }}
                              className="btn btn-primary btn-sm"
                              style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                            >
                              {videoPlaying ? <Pause size={15} /> : <Play size={15} />}
                              {videoPlaying
                                ? lang === "en"
                                  ? "Pause"
                                  : "暫停"
                                : lang === "en"
                                  ? "Play"
                                  : "播放"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const el = popupVideoRef.current;
                                if (!el) return;
                                el.currentTime = 0;
                                setVideoTime(0);
                                void el.play().catch(() => {});
                              }}
                              className="btn btn-secondary btn-sm"
                              style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                              title={lang === "en" ? "Replay from start" : "從頭重新播放"}
                            >
                              <RotateCcw size={14} />
                              {lang === "en" ? "Replay" : "重播"}
                            </button>
                            <span style={{ fontSize: "0.82rem", color: "var(--text-muted, #6b7280)", fontVariantNumeric: "tabular-nums" }}>
                              {Math.floor(videoTime / 60)}:{String(Math.floor(videoTime % 60)).padStart(2, "0")}
                              {" / "}
                              {Math.floor(videoDuration / 60)}:{String(Math.floor(videoDuration % 60)).padStart(2, "0")}
                            </span>
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
                            {lang === "en" ? "Video Sound" : "影片聲音"}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            const next = !videoMuted;
                            setVideoMuted(next);
                            if (popupVideoRef.current) {
                              popupVideoRef.current.muted = next;
                            }
                          }}
                          className={`btn btn-sm ${videoMuted ? "btn-secondary" : "btn-primary"}`}
                          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                        >
                          {videoMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                          {videoMuted
                            ? lang === "en"
                              ? "Muted"
                              : "靜音中"
                            : lang === "en"
                              ? "Sound On"
                              : "聲音已開啟"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="banner info" style={{ marginBottom: 0 }}>
                      <span>
                        {lang === "en"
                          ? "⚠️ Video unavailable in this browser. Please finish reading the notice above to close."
                          : "⚠️ 影片無法在此瀏覽器播放，請閱讀上方文字後即可關閉。"}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
