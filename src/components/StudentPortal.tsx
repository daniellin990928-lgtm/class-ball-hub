"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Search,
  Settings,
  Trash2,
  AlertCircle,
} from "lucide-react";
import { BallType, Registration, ScheduledEvent } from "@/types";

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
    openDay: number;
    openTime: string;
    closeDay: number;
    closeTime: string;
    announcement: string;
    fixedItems: Record<string, number>;
    fixedNote: string;
    allowedIdStart: string;
    allowedIdEnd: string;
  };
}

const DAY_NAMES = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];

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

  const fetchState = useCallback(async (lookupId?: string) => {
    try {
      const qs = lookupId ? `?studentId=${encodeURIComponent(lookupId)}` : "";
      const res = await fetch(`/api/state${qs}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const json: PublicState = await res.json();
      setData(json);

      if (lookupId) {
        setStudentId(lookupId);
        if (json.myRegistration) {
          setHasExisting(true);
          setStudentName(json.myRegistration.studentName || "");
          setNote(json.myRegistration.note || "");
          setItems(json.myRegistration.items || {});
          setFeedback({
            type: "info",
            text: `已載入學號 ${json.myRegistration.studentId} 目前的登記資料，您可以直接修改數量後重新送出，或取消登記。`,
          });
        } else {
          setHasExisting(false);
          setItems({});
          setNote("");
          setFeedback({
            type: "info",
            text: `學號 ${lookupId.toUpperCase()} 本週尚未登記，請選擇需要的球類後送出。`,
          });
        }
      }
    } catch {
      setFeedback({ type: "danger", text: "無法連線至伺服器，請重新整理。" });
    } finally {
      setLoading(false);
    }
  }, []);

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

  const totalSelected = useMemo(
    () => Object.values(items).reduce((acc, v) => acc + (v || 0), 0),
    [items]
  );

  const handleQtyChange = (ball: BallType, delta: number) => {
    setItems((prev) => {
      const curr = prev[ball.id] || 0;
      const next = Math.max(0, Math.min(ball.maxPerStudent, curr + delta));
      return { ...prev, [ball.id]: next };
    });
  };

  const handleLookup = () => {
    const clean = studentId.trim().toUpperCase();
    if (!clean) {
      setFeedback({ type: "danger", text: "請先輸入學號再查詢。" });
      return;
    }
    setStudentId(clean);
    window.localStorage.setItem("ball_hub_student_id", clean);
    fetchState(clean);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = studentId.trim().toUpperCase();
    if (!cleanId) {
      setFeedback({ type: "danger", text: "請輸入學號！" });
      return;
    }
    if (totalSelected === 0) {
      setFeedback({ type: "danger", text: "請至少選擇一項要借的球類。" });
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
        setFeedback({ type: "danger", text: json.error || "送出失敗" });
        return;
      }

      window.localStorage.setItem("ball_hub_student_id", cleanId);
      setHasExisting(true);
      setFeedback({
        type: "success",
        text: json.isUpdate
          ? `✅ 已更新學號 ${cleanId} 的借球登記！`
          : `✅ 登記成功！學號 ${cleanId} 已加入本週借球清單。`,
      });
      await fetchState();
    } catch {
      setFeedback({ type: "danger", text: "網路錯誤，請稍後再試。" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRegistration = async () => {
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
        setFeedback({ type: "danger", text: json.error || "取消失敗" });
        return;
      }
      setHasExisting(false);
      setItems({});
      setNote("");
      setFeedback({
        type: "info",
        text: `已取消學號 ${cleanId} 的本週借球登記。`,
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

  const ballMap = new Map(data.ballTypes.map((b) => [b.id, b]));
  const deadlineLabel = data.settings.scheduleEnabled
    ? `${DAY_NAMES[data.settings.openDay]} ${data.settings.openTime} ～ ${DAY_NAMES[data.settings.closeDay]} ${data.settings.closeTime}`
    : "康樂股長手動開放中";

  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-icon" aria-hidden="true">
              🏀
            </div>
            <div>
              <div className="brand-title">{data.settings.className}</div>
              <div className="brand-sub">時段：{deadlineLabel}</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              className={`status-badge ${data.isCurrentlyOpen ? "open" : "closed"}`}
            >
              {data.isCurrentlyOpen ? "● 開放登記中" : "● 已截止登記"}
            </span>
            <Link href="/admin" className="btn btn-secondary btn-sm">
              <Settings size={15} />
              康樂後台
            </Link>
          </div>
        </div>
      </header>

      <main className="container">
        {data.todayEvents.length > 0 && (
          <div className="banner info">
            <CalendarClock size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>今日特別排程（{data.todayDate}）：</strong>
              {data.todayEvents.map((ev) => {
                const list = Object.entries(ev.items)
                  .filter(([, q]) => q > 0)
                  .map(([id, q]) => {
                    const b = ballMap.get(id);
                    return b ? `${b.emoji}${b.name}×${q}` : `${id}×${q}`;
                  })
                  .join("、");
                return (
                  <div key={ev.id} style={{ marginTop: 4 }}>
                    📌 {ev.title}
                    {list ? `（康樂已排程：${list}）` : ""}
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
            <div>{data.settings.announcement}</div>
          </div>
        )}

        {!data.isCurrentlyOpen && (
          <div className="banner danger">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              {!data.settings.isOpen
                ? "🔒 康樂股長目前已暫停借球登記（系統鎖定中），如需臨時借球請直接私訊康樂股長。"
                : "目前已超過本週登記時段，如需臨時補登記請直接私訊康樂股長。"}
            </div>
          </div>
        )}

        {feedback && (
          <div className={`banner ${feedback.type}`}>
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>{feedback.text}</div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <section className="card">
            <div className="card-header">
              <h1 className="card-title">1. 輸入學號登記 / 查詢</h1>
              {hasExisting && (
                <span className="status-badge open">已有本週登記紀錄</span>
              )}
            </div>

            <div className="field-grid">
              <div className="field">
                <label htmlFor="studentId">
                  學號（限定 {data.settings.allowedIdStart} ～ {data.settings.allowedIdEnd}）
                </label>
                <div className="input-row">
                  <input
                    id="studentId"
                    className="input"
                    inputMode="numeric"
                    placeholder={`例如：${data.settings.allowedIdStart}`}
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleLookup}
                    title="查詢我已登記的紀錄"
                  >
                    <Search size={16} />
                    查詢
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="studentName">姓名或暱稱（選填）</label>
                <input
                  id="studentName"
                  className="input"
                  placeholder="方便康樂股長辨識"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                />
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">📊 目前全班已被預約總覽</h2>
              <span className="helper-text">
                共 <strong>{data.totalStudents}</strong> 位同學已登記
                {Object.values(data.settings.fixedItems || {}).some((v) => v > 0)
                  ? "（已含每堂固定必借）"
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
                      <span>{ball.name}</span>
                    </div>
                    <div className="summary-tile-num">
                      {totalCount}{" "}
                      <span style={{ fontSize: 13, fontWeight: 500 }}>
                        {ball.unit}
                      </span>
                    </div>
                    {fixedCount > 0 && (
                      <div className="helper-text" style={{ fontSize: 11 }}>
                        固定 {fixedCount} ＋ 同學 {studentCount}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">2. 選擇要借的球類與數量</h2>
              <span className="helper-text">
                已選總數：<strong>{totalSelected}</strong>
              </span>
            </div>

            <div className="ball-grid">
              {data.ballTypes.map((ball) => {
                const qty = items[ball.id] || 0;
                const studentBooked = data.summary[ball.id] || 0;
                const fixedBooked = data.settings.fixedItems?.[ball.id] || 0;
                const totalBooked = studentBooked + fixedBooked;
                return (
                  <div
                    key={ball.id}
                    className={`ball-card ${qty > 0 ? "selected" : ""}`}
                  >
                    <div className="ball-card-top">
                      <div className="ball-emoji">{ball.emoji}</div>
                      <div style={{ flex: 1 }}>
                        <div className="ball-name" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                          <span>{ball.name}</span>
                          {totalBooked > 0 && (
                            <span
                              className={`status-badge ${totalBooked >= ball.totalStock ? "pending" : "borrowed"}`}
                              style={{ fontSize: 11, padding: "2px 7px" }}
                            >
                              已被預約 {totalBooked} {ball.unit}
                            </span>
                          )}
                        </div>
                        <div className="ball-meta">
                          {fixedBooked > 0
                            ? `固定 ${fixedBooked} ＋ 同學 ${studentBooked} · 每人上限 ${ball.maxPerStudent}`
                            : `目前已被預約 ${totalBooked} ${ball.unit} · 每人上限 ${ball.maxPerStudent}`}
                        </div>
                      </div>
                    </div>

                    <div className="stepper">
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`減少 ${ball.name}`}
                        disabled={qty <= 0 || !data.isCurrentlyOpen}
                        onClick={() => handleQtyChange(ball, -1)}
                      >
                        −
                      </button>
                      <span className="stepper-val">{qty}</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`增加 ${ball.name}`}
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
              <label htmlFor="note">備註（選填，例如：要帶比賽用球、哪一節課要用）</label>
              <input
                id="note"
                className="input"
                placeholder="有特殊需求可寫在這裡"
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
                  ? "送出中..."
                  : hasExisting
                    ? "更新我的借球登記"
                    : "送出借球登記"}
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
                  取消登記
                </button>
              )}
            </div>
          </section>
        </form>
      </main>
    </div>
  );
}
