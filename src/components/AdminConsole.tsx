"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  Bell,
  CalendarPlus,
  Check,
  CheckCheck,
  Copy,
  Globe,
  History,
  KeyRound,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Settings2,
  Trash2,
  Trophy,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import {
  ADMIN_I18N,
  AdminLang,
  translateBallName,
  translateClassName,
  translateUnit,
} from "@/lib/i18n";
import {
  AppSettings,
  BallType,
  BorrowArchive,
  ErrorLogEntry,
  PopupMediaItem,
  Registration,
  RegistrationStatus,
  ScheduledEvent,
} from "@/types";

interface AdminData {
  ballTypes: BallType[];
  registrations: Registration[];
  scheduledEvents: ScheduledEvent[];
  archives: BorrowArchive[];
  passkeys: Array<{ id: string; deviceName: string; createdAt: string }>;
  unacknowledgedErrors: ErrorLogEntry[];
  settings: AppSettings;
  summary: Record<string, number>;
  todayDate: string;
  todayEvents: ScheduledEvent[];
  isCurrentlyOpen: boolean;
  lineEnvConfigured: boolean;
}

const DAY_NAMES = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];

const SPORTS_EMOJIS = [
  { emoji: "🏀", label: "籃球" },
  { emoji: "🏐", label: "排球" },
  { emoji: "🏸", label: "羽球" },
  { emoji: "🏓", label: "桌球 / 匹克球拍" },
  { emoji: "🎾", label: "網球" },
  { emoji: "⚽", label: "足球" },
  { emoji: "🔴", label: "躲避球" },
  { emoji: "⚾", label: "棒球" },
  { emoji: "🥎", label: "壘球" },
  { emoji: "🏈", label: "美式足球" },
  { emoji: "🏉", label: "橄欖球" },
  { emoji: "🥏", label: "飛盤" },
  { emoji: "🏏", label: "板球 / 木球" },
  { emoji: "🏑", label: "曲棍球" },
  { emoji: "🥍", label: "袋棍球" },
  { emoji: "🎱", label: "撞球" },
  { emoji: "🎳", label: "保齡球" },
  { emoji: "⛳", label: "高爾夫" },
  { emoji: "🥊", label: "拳擊" },
  { emoji: "🏃", label: "田徑 / 接力棒" },
];

export default function AdminConsole({
  initialLang = "zh",
  initialHasPasskeys = false,
}: {
  initialLang?: AdminLang;
  initialHasPasskeys?: boolean;
}) {
  const router = useRouter();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<"overview" | "schedules" | "line" | "balls">(
    "overview"
  );
  const [toast, setToast] = useState<{
    type: "success" | "danger" | "info";
    text: string;
  } | null>(null);

  // Modals
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showTodayPopup, setShowTodayPopup] = useState(false);
  const [popupDismissed, setPopupDismissed] = useState(false);
  const [showErrorPopup, setShowErrorPopup] = useState(false);
  const [errorDismissed, setErrorDismissed] = useState(false);

  // New schedule form
  const [schedTitle, setSchedTitle] = useState("");
  const [schedDate, setSchedDate] = useState("");
  const [schedNote, setSchedNote] = useState("");
  const [schedAutoNotify, setSchedAutoNotify] = useState(true);
  const [schedItems, setSchedItems] = useState<Record<string, number>>({});

  // New ball form & inline edit
  const [newBallName, setNewBallName] = useState("");
  const [newBallEmoji, setNewBallEmoji] = useState("🏀");
  const [newBallUnit, setNewBallUnit] = useState("顆");
  const [newBallMax, setNewBallMax] = useState(2);
  const [emojiPickerTarget, setEmojiPickerTarget] = useState<"new" | "edit" | null>(null);
  const [editingBallId, setEditingBallId] = useState<string | null>(null);
  const [ballDraft, setBallDraft] = useState<{
    name: string;
    emoji: string;
    unit: string;
    maxPerStudent: number;
    totalStock: number;
  }>({ name: "", emoji: "🏀", unit: "顆", maxPerStudent: 2, totalStock: 10 });

  // Fixed per-class items draft
  const [fixedItemsDraft, setFixedItemsDraft] = useState<Record<string, number>>({});
  const [banInput, setBanInput] = useState("");

  // Language & Passkey
  const [lang, setLang] = useState<AdminLang>(initialLang);
  const [hasPasskeys, setHasPasskeys] = useState(initialHasPasskeys);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [showFallbackPassword, setShowFallbackPassword] = useState(false);
  const autoPasskeyTriggered = useRef(false);
  const [deviceNameInput, setDeviceNameInput] = useState("我的裝置 (iPhone/Mac)");
  const [passkeyMsg, setPasskeyMsg] = useState<{
    type: "success" | "danger" | "info";
    text: string;
  } | null>(null);

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<AppSettings | null>(null);
  const [pushingLine, setPushingLine] = useState(false);
  const [videoCompressing, setVideoCompressing] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [includeVideoAudio, setIncludeVideoAudio] = useState(true);
  const [videoStatusMsg, setVideoStatusMsg] = useState<{
    type: "success" | "danger" | "info";
    text: string;
  } | null>(null);
  const [popupUrlInput, setPopupUrlInput] = useState("");

  const t = ADMIN_I18N[lang];

  const notify = (type: "success" | "danger" | "info", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const toggleLang = async () => {
    const next: AdminLang = lang === "zh" ? "en" : "zh";
    setLang(next);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ siteLang: next }),
    });
    if (res.ok) {
      notify(
        "success",
        next === "en"
          ? "🌐 Global site language switched to English for all users!"
          : "🌐 全站語言已切換為繁體中文（所有同學與後台同步生效）！"
      );
    }
  };

  const loadAdminData = useCallback(async () => {
    const res = await fetch("/api/admin/data", { cache: "no-store" });
    if (res.status === 401) {
      setAuthed(false);
      return false;
    }
    const json: AdminData = await res.json();
    setAuthed(true);
    setData(json);
    setSettingsDraft(json.settings);
    if (json.settings.siteLang === "en" || json.settings.siteLang === "zh") {
      setLang(json.settings.siteLang);
    }
    setFixedItemsDraft(json.settings.fixedItems || {});
    if (!schedDate) setSchedDate(json.todayDate);
    if (json.todayEvents.length > 0 && !popupDismissed) {
      setShowTodayPopup(true);
    }
    if ((json.unacknowledgedErrors || []).length > 0 && !errorDismissed) {
      setShowErrorPopup(true);
    }
    return true;
  }, [errorDismissed, popupDismissed, schedDate]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!active) return;
      const isLoggedIn = await loadAdminData();
      const pkRes = await fetch("/api/admin/passkey/login", { cache: "no-store" });
      if (!pkRes.ok || !active) return;
      const pkJson = await pkRes.json();
      if (!active) return;

      const bound = Boolean(pkJson.hasPasskeys);
      setHasPasskeys(bound);
      if (pkJson.siteLang === "en" || pkJson.siteLang === "zh") {
        setLang(pkJson.siteLang);
      }

      if (
        !isLoggedIn &&
        bound &&
        pkJson.options &&
        !autoPasskeyTriggered.current &&
        typeof window !== "undefined" &&
        window.PublicKeyCredential
      ) {
        autoPasskeyTriggered.current = true;
        setPasskeyLoading(true);
        try {
          const assertion = await startAuthentication({
            optionsJSON: pkJson.options,
          });
          const verifyRes = await fetch("/api/admin/passkey/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ response: assertion }),
          });
          if (verifyRes.ok && active) {
            await loadAdminData();
          }
        } catch {
          // User cancelled or dismissed auto-prompt; they can click retry or use backup password
        } finally {
          if (active) setPasskeyLoading(false);
        }
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
      setAuthError("管理密碼錯誤（預設為 1234）");
      return;
    }
    setPassword("");
    await loadAdminData();
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthed(false);
    setData(null);
  };

  const handleBackToStudent = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" }).catch(() => {});
    setAuthed(false);
    setData(null);
    router.push("/");
  };

  const handlePasskeyLogin = async () => {
    setAuthError("");
    if (typeof window === "undefined" || !window.PublicKeyCredential) {
      setAuthError(
        lang === "zh"
          ? "此瀏覽器不支援密碼金鑰（請改用 Safari 或 Chrome 開啟，勿用 LINE 內建瀏覽器）"
          : "Passkeys are not supported in this browser. Please open in Safari or Chrome."
      );
      return;
    }
    setPasskeyLoading(true);
    try {
      const optRes = await fetch("/api/admin/passkey/login", { cache: "no-store" });
      const optJson = await optRes.json();
      if (!optJson.hasPasskeys || !optJson.options) {
        setAuthError(t.passkeyNotBound);
        return;
      }
      const assertion = await startAuthentication({ optionsJSON: optJson.options });
      const verifyRes = await fetch("/api/admin/passkey/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: assertion }),
      });
      if (!verifyRes.ok) {
        const err = await verifyRes.json().catch(() => ({}));
        setAuthError(err.error || "密碼金鑰驗證失敗");
        return;
      }
      await loadAdminData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setAuthError(
        lang === "zh"
          ? `密碼金鑰驗證未完成：${msg}`
          : `Passkey sign-in failed: ${msg}`
      );
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleRegisterPasskey = async () => {
    setPasskeyMsg(null);
    if ((data?.passkeys || []).length > 0) {
      setPasskeyMsg({
        type: "danger",
        text:
          lang === "zh"
            ? "目前已存在一組密碼金鑰，請先刪除舊的密碼金鑰後才能建立新的。"
            : "A Passkey is already bound. Please delete the existing Passkey before creating a new one.",
      });
      return;
    }
    if (typeof window === "undefined" || !window.PublicKeyCredential) {
      setPasskeyMsg({
        type: "danger",
        text:
          lang === "zh"
            ? "此瀏覽器不支援密碼金鑰（例如 LINE 內建瀏覽器）。請改用 Safari 或 Chrome 開啟後台再綁定！"
            : "This browser does not support Passkeys. Please open in Safari or Chrome.",
      });
      return;
    }
    setPasskeyLoading(true);
    try {
      const optRes = await fetch("/api/admin/passkey/register", { cache: "no-store" });
      if (!optRes.ok) {
        const err = await optRes.json().catch(() => ({}));
        setPasskeyMsg({
          type: "danger",
          text: err.error || (lang === "zh" ? "無法取得密碼金鑰設定" : "Failed to get Passkey options"),
        });
        return;
      }
      const options = await optRes.json();
      const attResp = await startRegistration({ optionsJSON: options });
      const verifyRes = await fetch("/api/admin/passkey/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          response: attResp,
          deviceName: deviceNameInput || "我的裝置",
        }),
      });
      if (!verifyRes.ok) {
        const err = await verifyRes.json().catch(() => ({}));
        setPasskeyMsg({
          type: "danger",
          text: err.error || (lang === "zh" ? "綁定失敗" : "Registration failed"),
        });
        return;
      }
      setHasPasskeys(true);
      setPasskeyMsg({
        type: "success",
        text:
          lang === "zh"
            ? "🔑 已成功綁定密碼金鑰！下次可直接用 Face ID / 指紋登入。"
            : "🔑 Passkey bound! You can now sign in with biometrics.",
      });
      await loadAdminData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPasskeyMsg({
        type: "danger",
        text:
          lang === "zh"
            ? `無法綁定密碼金鑰：${msg}`
            : `Could not bind Passkey: ${msg}`,
      });
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleDeletePasskey = async (id: string) => {
    await fetch("/api/admin/passkey/register", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setPasskeyMsg(null);
    const remaining = (data?.passkeys || []).filter((pk) => pk.id !== id);
    if (remaining.length === 0) setHasPasskeys(false);
    notify("info", lang === "zh" ? "已移除密碼金鑰" : "Passkey removed");
    await loadAdminData();
  };

  const ballMap = useMemo(
    () => new Map((data?.ballTypes || []).map((b) => [b.id, b])),
    [data?.ballTypes]
  );

  const copyBorrowList = () => {
    if (!data) return;
    const isEn = lang === "en";
    const fixed = data.settings.fixedItems || {};
    const lines = data.ballTypes
      .map((b) => {
        const sQty = data.summary[b.id] || 0;
        const fQty = fixed[b.id] || 0;
        const total = sQty + fQty;
        if (total <= 0) return null;
        const bName = translateBallName(b.name, lang);
        const bUnit = translateUnit(b.unit, lang);
        if (fQty > 0) {
          return isEn
            ? `${b.emoji} ${bName}: ${total} ${bUnit} (Fixed ${fQty} + Students ${sQty})`
            : `${b.emoji} ${bName}：${total} ${bUnit}（固定 ${fQty} ＋ 同學 ${sQty}）`;
        }
        return `${b.emoji} ${bName}: ${total} ${bUnit}`;
      })
      .filter(Boolean);

    if (lines.length === 0) {
      notify("info", isEn ? "No equipment requests yet." : "目前沒有任何借球登記。");
      return;
    }

    const text = isEn
      ? `📋 ${translateClassName(data.settings.className, lang)} Borrow List (${data.registrations.length} students)\n${lines.join("\n")}`
      : `📋 ${data.settings.className} 借球總清單（${data.registrations.length} 人登記）\n${lines.join("\n")}`;
    navigator.clipboard.writeText(text);
    notify(
      "success",
      isEn
        ? "Copied weekly borrow list (including fixed items)!"
        : "已複製本週借球總清單（含固定必借）！"
    );
  };

  const handleBorrowAndReset = async () => {
    const isEn = lang === "en";
    const res = await fetch("/api/admin/borrow-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: "康樂股長確認借球並重置" }),
    });
    setShowResetConfirm(false);
    if (res.ok) {
      notify(
        "success",
        isEn
          ? "✅ Weekly list archived and all student registrations cleared to 0!"
          : "✅ 已歸檔本週清單，並將所有同學登記洗掉重置為 0！"
      );
      await loadAdminData();
    } else {
      notify("danger", isEn ? "Reset failed, please try again." : "重置失敗，請重試。");
    }
  };

  const handleRegStatus = async (
    status: RegistrationStatus,
    id?: string,
    applyAll?: boolean
  ) => {
    await fetch("/api/admin/registrations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, applyAll }),
    });
    await loadAdminData();
  };

  const handleDeleteReg = async (id: string) => {
    await fetch("/api/admin/registrations", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await loadAdminData();
  };

  const handleBanStudent = async (targetId: string, alsoDeleteRegId?: string) => {
    const clean = targetId.trim().toUpperCase();
    if (!clean || !data) return;
    const isEn = lang === "en";
    const nextList = Array.from(
      new Set([...(data.settings.bannedStudentIds || []), clean])
    );
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bannedStudentIds: nextList }),
    });
    if (alsoDeleteRegId) {
      await fetch("/api/admin/registrations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: alsoDeleteRegId }),
      });
    }
    setBanInput("");
    notify(
      "info",
      isEn
        ? `🚫 Student ID ${clean} has been banned from borrowing.`
        : `🚫 已將學號 ${clean} 加入黑名單（禁止借球）`
    );
    await loadAdminData();
  };

  const handleUnbanStudent = async (targetId: string) => {
    if (!data) return;
    const isEn = lang === "en";
    const nextList = (data.settings.bannedStudentIds || []).filter(
      (id) => id !== targetId
    );
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bannedStudentIds: nextList }),
    });
    notify(
      "success",
      isEn ? `✅ Unbanned student ID ${targetId}.` : `✅ 已解除學號 ${targetId} 的封鎖`
    );
    await loadAdminData();
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: schedTitle,
        targetDate: schedDate,
        note: schedNote,
        autoNotify: schedAutoNotify,
        items: schedItems,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("danger", json.error || (lang === "en" ? "Failed to add schedule" : "新增排程失敗"));
      return;
    }
    setSchedTitle("");
    setSchedNote("");
    setSchedItems({});
    notify(
      "success",
      lang === "en"
        ? "Schedule added! An alert will pop up on the target date."
        : "已新增預約排程！日期當天打開後台將會自動跳出提醒。"
    );
    await loadAdminData();
  };

  const handleToggleSchedule = async (ev: ScheduledEvent) => {
    await fetch("/api/admin/schedules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: ev.id, isCompleted: !ev.isCompleted }),
    });
    await loadAdminData();
  };

  const handleDeleteSchedule = async (id: string) => {
    await fetch("/api/admin/schedules", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await loadAdminData();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    const payload = { ...settingsDraft, manualOverride: "auto" as const };
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      if (json?.settings) {
        setSettingsDraft(json.settings);
        setData((prev) =>
          prev
            ? {
                ...prev,
                settings: json.settings,
                isCurrentlyOpen:
                  typeof json.isCurrentlyOpen === "boolean"
                    ? json.isCurrentlyOpen
                    : prev.isCurrentlyOpen,
              }
            : prev
        );
      }
      notify("success", lang === "en" ? "✅ Settings saved!" : "✅ 設定已儲存！");
    } else {
      notify("danger", lang === "en" ? "Failed to save settings" : "儲存設定失敗");
    }
  };

  const handleToggleOpenNow = async () => {
    if (!data) return;
    const prevData = data;
    const nextOpen = !data.isCurrentlyOpen;
    const body = data.settings.scheduleEnabled
      ? { manualOverride: (nextOpen ? "open" : "closed") as "open" | "closed" }
      : { isOpen: nextOpen, manualOverride: "auto" as const };

    // Optimistic immediate UI update
    setData({
      ...data,
      isCurrentlyOpen: nextOpen,
      settings: {
        ...data.settings,
        ...body,
      },
    });
    setSettingsDraft((prev) => (prev ? { ...prev, ...body } : prev));

    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      if (json?.settings) {
        setSettingsDraft(json.settings);
        setData((curr) =>
          curr
            ? {
                ...curr,
                settings: json.settings,
                isCurrentlyOpen:
                  typeof json.isCurrentlyOpen === "boolean"
                    ? json.isCurrentlyOpen
                    : nextOpen,
              }
            : curr
        );
      }
      notify(
        "info",
        nextOpen
          ? lang === "en"
            ? "🔓 Registration unlocked"
            : "🔓 已手動開放登記"
          : lang === "en"
            ? "🔒 Registration locked"
            : "🔒 已手動鎖定登記"
      );
    } else {
      setData(prevData);
      notify("danger", lang === "en" ? "Update failed" : "切換失敗");
    }
  };

  const handleResetToAutoSchedule = async () => {
    if (!data) return;
    setData({
      ...data,
      settings: { ...data.settings, manualOverride: "auto" },
    });
    setSettingsDraft((prev) => (prev ? { ...prev, manualOverride: "auto" } : prev));
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ manualOverride: "auto" }),
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      if (json?.settings) {
        setSettingsDraft(json.settings);
        setData((curr) =>
          curr
            ? {
                ...curr,
                settings: json.settings,
                isCurrentlyOpen:
                  typeof json.isCurrentlyOpen === "boolean"
                    ? json.isCurrentlyOpen
                    : curr.isCurrentlyOpen,
              }
            : curr
        );
      }
    }
    notify(
      "info",
      lang === "en" ? "⏰ Restored auto schedule" : "⏰ 已恢復自動排程控制"
    );
  };

  const handlePushLineNow = async () => {
    setPushingLine(true);
    try {
      const res = await fetch("/api/line/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId: settingsDraft?.lineGroupId }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify("danger", json.error || (lang === "en" ? "Push failed" : "發送失敗"));
      } else {
        notify(
          "success",
          lang === "en"
            ? "🚀 Notification sent to LINE group!"
            : "🚀 已成功推播借球通知到 LINE 班級群組！"
        );
        await loadAdminData();
      }
    } finally {
      setPushingLine(false);
    }
  };

  const formatScheduleDeadlines = (s: AppSettings) => {
    const wins =
      s.scheduleWindows && s.scheduleWindows.length > 0
        ? s.scheduleWindows
        : [
            {
              id: "default",
              openDay: s.openDay,
              openTime: s.openTime,
              closeDay: s.closeDay,
              closeTime: s.closeTime,
            },
          ];
    return wins.map((w) => `${DAY_NAMES[w.closeDay]} ${w.closeTime}`).join(" / ");
  };

  const copyAnnouncementText = () => {
    if (!data || !settingsDraft) return;
    const origin =
      settingsDraft.siteUrl ||
      (typeof window !== "undefined" ? window.location.origin : "");
    const deadline = settingsDraft.scheduleEnabled
      ? formatScheduleDeadlines(settingsDraft)
      : "登記截止";
    const msg =
      settingsDraft.lineMessageTemplate.replace("{deadline}", deadline) +
      `\n\n👉 立即用學號登記：\n${origin}`;
    navigator.clipboard.writeText(msg);
    notify(
      "success",
      lang === "en"
        ? "Copied announcement text!"
        : "已複製 LINE 群組公告文案，可直接貼到群組！"
    );
  };

  const handleAddBall = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/balls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newBallName,
        emoji: newBallEmoji,
        unit: newBallUnit,
        maxPerStudent: newBallMax,
      }),
    });
    if (res.ok) {
      setNewBallName("");
      notify("success", lang === "en" ? "Equipment item added" : "已新增球類項目");
      await loadAdminData();
    }
  };

  const handleToggleBall = async (ball: BallType) => {
    await fetch("/api/admin/balls", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: ball.id, active: !ball.active }),
    });
    await loadAdminData();
  };

  const handleSaveFixedItems = async () => {
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fixedItems: fixedItemsDraft }),
    });
    if (res.ok) {
      notify(
        "success",
        lang === "en"
          ? "✅ Fixed per-class equipment updated!"
          : "✅ 已更新「固定每堂課必借」數量！"
      );
      await loadAdminData();
    } else {
      notify("danger", lang === "en" ? "Save failed" : "儲存失敗");
    }
  };

  const compressVideoInBrowser = (
    file: File,
    includeAudio: boolean,
    prewarmAudioCtx: AudioContext | null,
    onProgress: (pct: number) => void
  ): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      if (typeof MediaRecorder === "undefined") {
        if (prewarmAudioCtx) prewarmAudioCtx.close().catch(() => {});
        reject(new Error("MediaRecorder unsupported"));
        return;
      }

      const candidates = includeAudio
        ? [
            "video/mp4",
            "video/webm;codecs=vp9,opus",
            "video/webm;codecs=vp8,opus",
            "video/webm",
          ]
        : [
            "video/mp4",
            "video/webm;codecs=vp9",
            "video/webm;codecs=vp8",
            "video/webm",
          ];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m));
      if (!mimeType) {
        if (prewarmAudioCtx) prewarmAudioCtx.close().catch(() => {});
        reject(new Error("No supported video recorder mimeType"));
        return;
      }

      const video = document.createElement("video");
      video.playsInline = true;
      const objUrl = URL.createObjectURL(file);
      video.src = objUrl;

      let audioCtx: AudioContext | null = prewarmAudioCtx;
      let stopFallbackTimer: ReturnType<typeof setTimeout> | null = null;
      let settled = false;

      const cleanupAll = (tracks?: MediaStreamTrack[]) => {
        if (stopFallbackTimer) {
          clearTimeout(stopFallbackTimer);
          stopFallbackTimer = null;
        }
        if (tracks) {
          tracks.forEach((t) => {
            try {
              t.stop();
            } catch {}
          });
        }
        if (audioCtx) {
          audioCtx.close().catch(() => {});
          audioCtx = null;
        }
        URL.revokeObjectURL(objUrl);
      };

      video.onloadedmetadata = () => {
        const maxW = 720;
        const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
        const w = Math.max(2, Math.floor((video.videoWidth * scale) / 2) * 2);
        const h = Math.max(2, Math.floor((video.videoHeight * scale) / 2) * 2);

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx || !canvas.captureStream) {
          cleanupAll();
          reject(new Error("Canvas captureStream unsupported"));
          return;
        }

        const videoStream = canvas.captureStream(24);
        const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

        if (includeAudio) {
          try {
            const AudioCtx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext;
            if (!audioCtx && AudioCtx) {
              audioCtx = new AudioCtx();
            }
            if (audioCtx) {
              const source = audioCtx.createMediaElementSource(video);
              const dest = audioCtx.createMediaStreamDestination();
              source.connect(dest);
              // Do NOT connect to audioCtx.destination so compression stays silent locally
              const audioTracks = dest.stream.getAudioTracks();
              if (audioTracks.length > 0) {
                combinedTracks.push(...audioTracks);
              }
              video.muted = false;
            } else {
              video.muted = true;
            }
          } catch {
            if (audioCtx) {
              audioCtx.close().catch(() => {});
              audioCtx = null;
            }
            video.muted = true;
          }
        } else {
          if (audioCtx) {
            audioCtx.close().catch(() => {});
            audioCtx = null;
          }
          video.muted = true;
        }

        const stream = new MediaStream(combinedTracks);
        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 1_500_000,
          ...(includeAudio ? { audioBitsPerSecond: 128_000 } : {}),
        });
        const chunks: BlobPart[] = [];

        const finishSuccess = () => {
          if (settled) return;
          settled = true;
          cleanupAll(combinedTracks);
          const outBlob = new Blob(chunks, { type: mimeType.split(";")[0] });
          if (outBlob.size === 0) {
            reject(new Error("Empty compressed video"));
          } else {
            resolve(outBlob);
          }
        };

        const finishError = (err: Error) => {
          if (settled) return;
          settled = true;
          cleanupAll(combinedTracks);
          reject(err);
        };

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = finishSuccess;
        recorder.onerror = () => finishError(new Error("Recording error"));

        const drawFrame = () => {
          if (settled || video.paused || video.ended) return;
          ctx.drawImage(video, 0, 0, w, h);
          if (video.duration > 0) {
            onProgress(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
          }
          requestAnimationFrame(drawFrame);
        };

        video.onended = () => {
          onProgress(100);
          try {
            if (recorder.state === "recording") {
              try {
                recorder.requestData();
              } catch {}
              recorder.stop();
            }
          } catch {}
          // iOS Safari WebKit sometimes never fires recorder.onstop; force-finish after 1.5s
          stopFallbackTimer = setTimeout(() => {
            finishSuccess();
          }, 1500);
        };

        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume().catch(() => {});
        }

        recorder.start(250);
        video.play().then(() => {
          requestAnimationFrame(drawFrame);
        }).catch(() => {
          // If unmuted autoplay was blocked by browser policy, retry muted so upload never fails
          if (!video.muted) {
            video.muted = true;
            video.play().then(() => {
              requestAnimationFrame(drawFrame);
            }).catch((err2) => {
              try {
                if (recorder.state !== "inactive") recorder.stop();
              } catch {}
              finishError(err2 instanceof Error ? err2 : new Error("Video playback failed"));
            });
          } else {
            try {
              if (recorder.state !== "inactive") recorder.stop();
            } catch {}
            finishError(new Error("Video playback failed"));
          }
        });
      };

      video.onerror = () => {
        if (settled) return;
        settled = true;
        cleanupAll();
        reject(new Error("Failed to load video"));
      };
    });
  };

  const getPopupMediaList = (
    pn?: AppSettings["popupNotice"]
  ): PopupMediaItem[] => {
    if (!pn) return [];
    if (pn.mediaItems && pn.mediaItems.length > 0) return pn.mediaItems;
    if (pn.mediaUrl && pn.mediaType !== "none") {
      return [{ id: "m_1", type: pn.mediaType, url: pn.mediaUrl }];
    }
    return [];
  };

  const cleanupUnsavedMedia = (oldUrl: string) => {
    const savedList = getPopupMediaList(data?.settings.popupNotice);
    const savedUrls = new Set(
      [
        data?.settings.popupNotice?.mediaUrl || "",
        ...savedList.map((m) => m.url),
      ].filter(Boolean)
    );
    if (oldUrl && !savedUrls.has(oldUrl) && oldUrl.includes("/popup-media/")) {
      void fetch("/api/admin/media/upload-url", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: oldUrl }),
      }).catch(() => {});
    }
  };

  const appendPopupMediaItem = (item: PopupMediaItem) => {
    setSettingsDraft((prev) => {
      if (!prev) return prev;
      const currPopup = prev.popupNotice || {
        enabled: false,
        title: "📢 康樂股長重要通知",
        message: "",
        mediaType: "none" as const,
        mediaUrl: "",
        mediaItems: [],
        requireCompletion: false,
        requireVideoEnd: false,
        minReadSeconds: 5,
      };
      const existing = getPopupMediaList(currPopup);
      const nextList = [...existing, item].slice(0, 10);
      const first = nextList[0];
      return {
        ...prev,
        popupNotice: {
          ...currPopup,
          mediaType: first ? first.type : "none",
          mediaUrl: first ? first.url : "",
          mediaItems: nextList,
        },
      };
    });
  };

  const readFileAsDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("FileReader error"));
      reader.readAsDataURL(blob);
    });

  const compressImageDataUrl = (dataUrl: string): Promise<string> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1000;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = dataUrl;
    });

  const handlePopupMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !settingsDraft) return;
    const isEn = lang === "en";
    setVideoStatusMsg(null);

    // Pre-warm AudioContext synchronously inside user gesture if audio is requested
    let prewarmAudioCtx: AudioContext | null = null;
    if (includeVideoAudio) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          prewarmAudioCtx = new AudioCtx();
          prewarmAudioCtx.resume().catch(() => {});
        }
      } catch {
        prewarmAudioCtx = null;
      }
    }

    try {
      for (const file of files) {
        const isImage =
          file.type.startsWith("image/") ||
          /\.(jpg|jpeg|png|gif|webp|heic)$/i.test(file.name);
        const isVideo =
          file.type.startsWith("video/") ||
          /\.(mp4|mov|m4v|webm|avi|3gp|3g2|mkv|mpeg|mpg|ts|flv|wmv)$/i.test(
            file.name
          );

        if (isImage) {
          const rawUrl = await readFileAsDataUrl(file);
          const compressed = await compressImageDataUrl(rawUrl);
          appendPopupMediaItem({
            id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: "image",
            url: compressed,
          });
          const msg = isEn
            ? "Image compressed & added! Click Save."
            : "圖片已壓縮加入！記得按「儲存彈出通知設定」。";
          setVideoStatusMsg({ type: "success", text: msg });
          notify("success", msg);
          continue;
        }

        if (!isVideo) {
          const msg = isEn
            ? `Unsupported file type: ${file.name}`
            : `不支援的檔案格式：${file.name}`;
          setVideoStatusMsg({ type: "danger", text: msg });
          notify("danger", msg);
          continue;
        }

        let targetBlob: Blob = file;
        const shouldCompress720p =
          file.size > 35 * 1024 * 1024 || !includeVideoAudio;

        if (shouldCompress720p) {
          setVideoCompressing(true);
          setVideoProgress(0);
          setVideoStatusMsg({
            type: "info",
            text: isEn
              ? `Compressing ${file.name} to 720p...`
              : `正在將 ${file.name} 壓縮為 720p...`,
          });
          try {
            const compressed = await compressVideoInBrowser(
              file,
              includeVideoAudio,
              prewarmAudioCtx,
              (pct) => setVideoProgress(pct)
            );
            prewarmAudioCtx = null;
            if (!includeVideoAudio || compressed.size < file.size) {
              targetBlob = compressed;
            }
          } catch {
            if (prewarmAudioCtx) {
              prewarmAudioCtx.close().catch(() => {});
              prewarmAudioCtx = null;
            }
            let retrySucceeded = false;
            if (includeVideoAudio) {
              try {
                setVideoProgress(0);
                const compressedMuted = await compressVideoInBrowser(
                  file,
                  false,
                  null,
                  (pct) => setVideoProgress(pct)
                );
                if (compressedMuted.size < file.size) {
                  targetBlob = compressedMuted;
                  retrySucceeded = true;
                }
              } catch {
                // handled below
              }
            }
            if (!retrySucceeded && file.size > 48 * 1024 * 1024) {
              const msg = isEn
                ? "Auto-compression failed and video exceeds 48MB. Please trim it shorter or paste an MP4 URL."
                : "此瀏覽器無法自動壓縮且影片超過 48MB，請稍微剪短或直接貼上 MP4 網址。";
              setVideoStatusMsg({ type: "danger", text: msg });
              notify("danger", msg);
              continue;
            }
          } finally {
            setVideoCompressing(false);
          }
        }

        const rawExt = file.name.split(".").pop()?.toLowerCase() || "mp4";
        const finalExt = targetBlob.type.includes("webm")
          ? "webm"
          : targetBlob.type.includes("mp4")
            ? "mp4"
            : rawExt;

        let uploadMeta: {
          useDirectStorage: boolean;
          signedUrl?: string;
          publicUrl?: string;
        } = { useDirectStorage: false };

        try {
          const metaRes = await fetch("/api/admin/media/upload-url", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ext: finalExt }),
          });
          if (metaRes.ok) {
            uploadMeta = await metaRes.json();
          }
        } catch {
          // Fallback to base64 flow if endpoint unreachable
        }

        if (
          uploadMeta.useDirectStorage &&
          uploadMeta.signedUrl &&
          uploadMeta.publicUrl
        ) {
          if (targetBlob.size > 48 * 1024 * 1024) {
            const sizeMb = (targetBlob.size / (1024 * 1024)).toFixed(1);
            const msg = isEn
              ? `Video is ${sizeMb}MB (limit 48MB). Please trim the video shorter or paste an MP4 URL.`
              : `影片為 ${sizeMb}MB（上限 48MB），請稍微剪短或直接貼上 MP4 網址。`;
            setVideoStatusMsg({ type: "danger", text: msg });
            notify("danger", msg);
            continue;
          }

          setVideoStatusMsg({
            type: "info",
            text: isEn
              ? "Uploading 720p video to cloud..."
              : "正在上傳 720p 影片至雲端...",
          });

          try {
            const putRes = await fetch(uploadMeta.signedUrl, {
              method: "PUT",
              headers: { "Content-Type": targetBlob.type || "video/mp4" },
              body: targetBlob,
            });
            if (!putRes.ok) {
              throw new Error(`Upload failed (${putRes.status})`);
            }
            appendPopupMediaItem({
              id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type: "video",
              url: uploadMeta.publicUrl,
            });
            const msg = isEn
              ? "720p video uploaded & added! Remember to click Save Popup Notice."
              : "720p 影片已上傳並加入！記得按「儲存彈出通知設定」。";
            setVideoStatusMsg({ type: "success", text: msg });
            notify("success", msg);
          } catch {
            const msg = isEn
              ? "Direct video upload failed. Please try again or paste an MP4 URL."
              : "影片直傳失敗，請重試或直接貼上 MP4 網址。";
            setVideoStatusMsg({ type: "danger", text: msg });
            notify("danger", msg);
          }
          continue;
        }

        // Fallback: local dev or no Supabase Storage configured -> base64 Data URL
        if (!shouldCompress720p && targetBlob.size > 2.4 * 1024 * 1024) {
          setVideoCompressing(true);
          setVideoProgress(0);
          try {
            const compressed = await compressVideoInBrowser(
              file,
              includeVideoAudio,
              null,
              (pct) => setVideoProgress(pct)
            );
            targetBlob = compressed.size < file.size ? compressed : file;
          } catch {
            // handled below by size check
          } finally {
            setVideoCompressing(false);
          }
        }

        if (targetBlob.size > 3.2 * 1024 * 1024) {
          const sizeMb = (targetBlob.size / (1024 * 1024)).toFixed(1);
          const msg = isEn
            ? `Video is ${sizeMb}MB (local mode limit 3.2MB). Please trim shorter or paste an MP4 URL.`
            : `影片為 ${sizeMb}MB（本地模式上限 3.2MB），請稍微剪短或直接貼上 MP4 網址。`;
          setVideoStatusMsg({ type: "danger", text: msg });
          notify("danger", msg);
          continue;
        }

        const dataUrl = await readFileAsDataUrl(targetBlob);
        appendPopupMediaItem({
          id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: "video",
          url: dataUrl,
        });
        const msg = isEn
          ? "Video added! Remember to click Save Popup Notice."
          : "影片已壓縮並加入！記得按「儲存彈出通知設定」。";
        setVideoStatusMsg({ type: "success", text: msg });
        notify("success", msg);
      }
    } finally {
      if (prewarmAudioCtx) {
        (prewarmAudioCtx as AudioContext).close().catch(() => {});
      }
      if (inputEl) inputEl.value = "";
    }
  };

  const startEditBall = (ball: BallType) => {
    setEditingBallId(ball.id);
    setBallDraft({
      name: ball.name,
      emoji: ball.emoji,
      unit: ball.unit,
      maxPerStudent: ball.maxPerStudent,
      totalStock: ball.totalStock,
    });
  };

  const handleSaveBallEdit = async (id: string) => {
    if (!ballDraft.name.trim()) {
      notify("danger", "球類名稱不可空白");
      return;
    }
    const res = await fetch("/api/admin/balls", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...ballDraft }),
    });
    if (res.ok) {
      setEditingBallId(null);
      notify("success", "✅ 已更新球類設定！");
      await loadAdminData();
    }
  };

  const handleDeleteBall = async (id: string) => {
    await fetch("/api/admin/balls", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await loadAdminData();
  };

  // Loading state
  if (authed === null) {
    return (
      <div className="page-shell">
        <div className="container" style={{ textAlign: "center", paddingTop: 80 }}>
          <p className="helper-text">{t.verifying}</p>
        </div>
      </div>
    );
  }

  // Login Gate
  if (!authed) {
    const showPasswordForm = !hasPasskeys || showFallbackPassword;
    return (
      <div className="page-shell">
        <div className="container" style={{ maxWidth: 420, paddingTop: 64 }}>
          <div className="card">
            <div style={{ textAlign: "center", marginBottom: 18 }}>
              <div
                className="brand-icon"
                style={{ margin: "0 auto 12px", width: 48, height: 48 }}
              >
                {hasPasskeys ? <KeyRound size={22} /> : <Lock size={22} />}
              </div>
              <h1 style={{ fontSize: 20, fontWeight: 800 }}>{t.adminTitle}</h1>
              <p className="helper-text" style={{ marginTop: 4 }}>
                {hasPasskeys && !showFallbackPassword
                  ? lang === "en"
                    ? "Verify with your Passkey to continue"
                    : "請使用已綁定的密碼金鑰驗證登入"
                  : t.passwordHint}
              </p>
            </div>

            {authError && (
              <div className="banner danger" style={{ marginBottom: 12 }}>
                {authError}
              </div>
            )}

            {hasPasskeys && (
              <div className="field" style={{ gap: 8, marginBottom: showPasswordForm ? 12 : 0 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={handlePasskeyLogin}
                  disabled={passkeyLoading}
                  style={{ width: "100%" }}
                >
                  <KeyRound size={17} />
                  {passkeyLoading
                    ? lang === "en"
                      ? "Verifying..."
                      : "驗證中..."
                    : t.passkeyLoginBtn}
                </button>
              </div>
            )}

            {showPasswordForm && (
              <form onSubmit={handleLogin} className="field" style={{ gap: 12 }}>
                <input
                  type="password"
                  className="input"
                  placeholder={t.passwordPlaceholder}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus={!hasPasskeys}
                  required
                />
                <button type="submit" className="btn btn-primary btn-lg">
                  {t.loginBtn}
                </button>
              </form>
            )}

            <div className="divider" />

            <div className="field" style={{ gap: 6, alignItems: "center" }}>
              {hasPasskeys && !showFallbackPassword && (
                <button
                  type="button"
                  onClick={() => setShowFallbackPassword(true)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--text-muted)",
                    fontSize: 12,
                    cursor: "pointer",
                    textDecoration: "underline",
                    padding: "4px 6px",
                  }}
                >
                  {lang === "en"
                    ? "Forgot / Passkey unavailable? Use backup password"
                    : "忘記密碼或金鑰失效？改用備用密碼登入"}
                </button>
              )}
              <Link
                href="/"
                className="btn btn-ghost"
                style={{ justifyContent: "center", width: "100%" }}
              >
                <ArrowLeft size={16} />
                {t.backToStudent}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!data || !settingsDraft) return null;

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/line/webhook`
      : "/api/line/webhook";

  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-icon">
              <Trophy size={20} />
            </div>
            <div>
              <div className="brand-title">{t.consoleTitle}</div>
              <div className="brand-sub">
                {translateClassName(data.settings.className, lang)}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={handleToggleOpenNow}
              className={`status-badge ${data.isCurrentlyOpen ? "open" : "closed"}`}
              style={{ cursor: "pointer" }}
              title={
                lang === "en"
                  ? "Click to toggle open / locked"
                  : "點擊切換開放／鎖定登記"
              }
            >
              {data.isCurrentlyOpen ? t.openBadge : t.closedBadge}
            </button>
            {data.settings.scheduleEnabled &&
              (data.settings.manualOverride === "open" ||
                data.settings.manualOverride === "closed") && (
                <button
                  type="button"
                  onClick={handleResetToAutoSchedule}
                  className="btn btn-secondary btn-sm"
                  title={
                    lang === "en"
                      ? "Currently manually overridden; click to restore auto schedule"
                      : "目前為手動覆蓋中，點擊恢復自動排程"
                  }
                >
                  <RotateCcw size={13} />{" "}
                  {lang === "en" ? "Auto" : "恢復排程"}
                </button>
              )}
            <button
              type="button"
              onClick={toggleLang}
              className="btn btn-secondary btn-sm"
              title="Switch 中文 / English"
            >
              <Globe size={14} /> {t.langToggle}
            </button>
            <button
              type="button"
              onClick={handleBackToStudent}
              className="btn btn-secondary btn-sm"
            >
              <ArrowLeft size={15} />
              {t.frontendBtn}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="btn btn-ghost btn-sm"
              title={t.logoutBtn}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </header>

      <main className="container">
        {toast && <div className={`banner ${toast.type}`}>{toast.text}</div>}

        {data.todayEvents.length > 0 && (
          <div className="banner info">
            <Sparkles size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <strong>今日預約排程提醒（{data.todayDate}）！</strong>
              {data.todayEvents.map((ev) => {
                const itemsStr = Object.entries(ev.items)
                  .filter(([, q]) => q > 0)
                  .map(([id, q]) => {
                    const b = ballMap.get(id);
                    return b ? `${b.emoji}${b.name}×${q}` : `${id}×${q}`;
                  })
                  .join("、");
                return (
                  <div
                    key={ev.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      marginTop: 6,
                      flexWrap: "wrap",
                    }}
                  >
                    <span>
                      📌 <strong>{ev.title}</strong>：{itemsStr || "無指定球數"}
                      {ev.note ? `（${ev.note}）` : ""}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleToggleSchedule(ev)}
                    >
                      <Check size={14} /> 標記已處理
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!data.isCurrentlyOpen && (
          <div className="banner danger">
            <Lock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span>
                <strong>{t.lockedBannerTitle}</strong> {t.lockedBannerDesc}
              </span>
              <button
                type="button"
                className="btn btn-success btn-sm"
                onClick={handleToggleOpenNow}
              >
                <Unlock size={14} /> {t.unlockBtn}
              </button>
            </div>
          </div>
        )}

        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${tab === "overview" ? "active" : ""}`}
            onClick={() => setTab("overview")}
          >
            📊 {t.tabOverview} ({data.registrations.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "schedules" ? "active" : ""}`}
            onClick={() => setTab("schedules")}
          >
            <CalendarPlus size={16} /> {t.tabSchedules} ({data.scheduledEvents.filter((e) => !e.isCompleted).length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "line" ? "active" : ""}`}
            onClick={() => setTab("line")}
          >
            <Bell size={16} /> {t.tabLine}
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "balls" ? "active" : ""}`}
            onClick={() => setTab("balls")}
          >
            <Settings2 size={16} /> {t.tabBalls}
          </button>
        </div>

        {/* TAB 1: OVERVIEW */}
        {tab === "overview" && (
          <>
            <section className="card">
              <div className="card-header">
                <h1 className="card-title">{t.weeklyTotalTitle}</h1>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${data.isCurrentlyOpen ? "btn-secondary" : "btn-success"}`}
                    onClick={handleToggleOpenNow}
                  >
                    {data.isCurrentlyOpen ? (
                      <>
                        <Lock size={15} /> {t.lockSystemBtn}
                      </>
                    ) : (
                      <>
                        <Unlock size={15} /> {t.unlockSystemBtn}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={copyBorrowList}
                  >
                    <Copy size={15} /> {t.copyListBtn}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => setShowResetConfirm(true)}
                  >
                    <RotateCcw size={15} /> {t.resetBtn}
                  </button>
                </div>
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
                <h2 className="card-title">🔒 {t.fixedSectionTitle}</h2>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSaveFixedItems}
                >
                  <Check size={15} /> {t.saveFixedBtn}
                </button>
              </div>
              <p className="helper-text" style={{ marginBottom: 12 }}>
                {t.fixedDesc}
              </p>
              <div className="ball-grid">
                {data.ballTypes
                  .filter((b) => b.active)
                  .map((ball) => {
                    const q = fixedItemsDraft[ball.id] || 0;
                    return (
                      <div
                        key={ball.id}
                        className={`ball-card ${q > 0 ? "selected" : ""}`}
                        style={{ padding: 10 }}
                      >
                        <div className="ball-card-top">
                          <span>{ball.emoji}</span>
                          <span style={{ fontWeight: 700, fontSize: 14 }}>
                            {ball.name}
                          </span>
                        </div>
                        <div className="stepper">
                          <button
                            type="button"
                            className="stepper-btn"
                            onClick={() =>
                              setFixedItemsDraft((p) => ({
                                ...p,
                                [ball.id]: Math.max(0, (p[ball.id] || 0) - 1),
                              }))
                            }
                          >
                            −
                          </button>
                          <span className="stepper-val">{q}</span>
                          <button
                            type="button"
                            className="stepper-btn"
                            onClick={() =>
                              setFixedItemsDraft((p) => ({
                                ...p,
                                [ball.id]: (p[ball.id] || 0) + 1,
                              }))
                            }
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">
                  {t.studentRegTitle} ({data.registrations.length})
                </h2>
                {data.registrations.length > 0 && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleRegStatus("borrowed", undefined, true)}
                    >
                      {t.markAllBorrowed}
                    </button>
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      onClick={() => handleRegStatus("returned", undefined, true)}
                    >
                      <CheckCheck size={14} /> {t.markAllReturned}
                    </button>
                  </div>
                )}
              </div>

              {data.registrations.length === 0 ? (
                <p className="helper-text" style={{ padding: "20px 0", textAlign: "center" }}>
                  {t.noRegs}
                </p>
              ) : (
                <div className="reg-list">
                  {data.registrations.map((reg) => {
                    const itemsText = Object.entries(reg.items)
                      .filter(([, q]) => q > 0)
                      .map(([id, q]) => {
                        const b = ballMap.get(id);
                        return b
                          ? `${b.emoji} ${translateBallName(b.name, lang)}×${q}`
                          : `${id}×${q}`;
                      })
                      .join("、");

                    const statusText =
                      reg.status === "pending"
                        ? t.statusPending
                        : reg.status === "borrowed"
                          ? t.statusBorrowed
                          : t.statusReturned;

                    return (
                      <div key={reg.id} className="reg-row">
                        <div className="reg-info">
                          <div className="reg-student">
                            <span>{reg.studentId}</span>
                            {reg.studentName && (
                              <span style={{ color: "var(--text-muted)", fontWeight: 500 }}>
                                ({reg.studentName})
                              </span>
                            )}
                            <span className={`status-badge ${reg.status}`}>
                              {statusText}
                            </span>
                          </div>
                          <div className="reg-items-text">{itemsText}</div>
                          {reg.note && (
                            <div className="reg-note">
                              {t.notePrefix}
                              {reg.note}
                            </div>
                          )}
                        </div>

                        <div className="reg-actions">
                          <select
                            className="select"
                            style={{ width: "auto", padding: "6px 10px", fontSize: 13 }}
                            value={reg.status}
                            onChange={(e) =>
                              handleRegStatus(
                                e.target.value as RegistrationStatus,
                                reg.id
                              )
                            }
                          >
                            <option value="pending">{t.statusPending}</option>
                            <option value="borrowed">{t.statusBorrowed}</option>
                            <option value="returned">{t.statusReturned}</option>
                          </select>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ color: "var(--danger)", borderColor: "var(--danger-border)" }}
                            onClick={() => handleBanStudent(reg.studentId, reg.id)}
                            title={t.banBtn}
                          >
                            <Ban size={13} /> {t.banBtn}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleDeleteReg(reg.id)}
                            title="Delete"
                          >
                            <Trash2 size={15} color="var(--danger)" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <Ban size={18} color="var(--danger)" /> {t.blacklistTitle}
                </h2>
                <span className="helper-text">
                  {t.allowedRange} {data.settings.allowedIdStart} ～ {data.settings.allowedIdEnd}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleBanStudent(banInput);
                }}
                style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}
              >
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder={t.banPlaceholder}
                  value={banInput}
                  onChange={(e) => setBanInput(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-danger btn-sm">
                  <Ban size={14} /> {t.addBanBtn}
                </button>
              </form>

              {(data.settings.bannedStudentIds || []).length === 0 ? (
                <p className="helper-text">{t.noBanned}</p>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {(data.settings.bannedStudentIds || []).map((id) => (
                    <span
                      key={id}
                      className="status-badge closed"
                      style={{ padding: "6px 10px", gap: 8 }}
                    >
                      <span>🚫 {id}</span>
                      <button
                        type="button"
                        onClick={() => handleUnbanStudent(id)}
                        style={{
                          background: "none",
                          border: "none",
                          color: "inherit",
                          fontWeight: 700,
                          cursor: "pointer",
                          textDecoration: "underline",
                        }}
                      >
                        {t.unbanBtn}
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* TAB 2: SCHEDULES */}
        {tab === "schedules" && settingsDraft && (
          <>
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">
                  {lang === "en"
                    ? "⏰ Weekly Auto Unlock / Lock Windows"
                    : "⏰ 每週自動解鎖／鎖定時段"}
                </h2>
                <span
                  className={`status-badge ${settingsDraft.scheduleEnabled ? "open" : "closed"}`}
                >
                  {settingsDraft.scheduleEnabled
                    ? lang === "en"
                      ? "● Enabled"
                      : "● 已啟用"
                    : lang === "en"
                      ? "● Off"
                      : "● 未啟用"}
                </span>
              </div>
              <form onSubmit={handleSaveSettings}>
                <div className="field" style={{ marginBottom: 12 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={settingsDraft.scheduleEnabled}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          scheduleEnabled: e.target.checked,
                        })
                      }
                    />
                    {lang === "en"
                      ? "Enable weekly auto open / close registration windows"
                      : "啟用每週自動開放（解鎖）／截止（鎖定）登記時段"}
                  </label>
                </div>

                {settingsDraft.scheduleEnabled && (() => {
                  const windows =
                    settingsDraft.scheduleWindows && settingsDraft.scheduleWindows.length > 0
                      ? settingsDraft.scheduleWindows
                      : [
                          {
                            id: "win_1",
                            openDay: settingsDraft.openDay,
                            openTime: settingsDraft.openTime,
                            closeDay: settingsDraft.closeDay,
                            closeTime: settingsDraft.closeTime,
                          },
                        ];
                  const dayLabels =
                    lang === "en"
                      ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
                      : DAY_NAMES;

                  const setWindows = (next: typeof windows) => {
                    setSettingsDraft({
                      ...settingsDraft,
                      scheduleWindows: next,
                      ...(next[0]
                        ? {
                            openDay: next[0].openDay,
                            openTime: next[0].openTime,
                            closeDay: next[0].closeDay,
                            closeTime: next[0].closeTime,
                          }
                        : {}),
                    });
                  };

                  return (
                    <div style={{ marginBottom: 14 }}>
                      <p className="helper-text" style={{ marginBottom: 10 }}>
                        {lang === "en"
                          ? "System automatically unlocks during any window below and locks once outside all windows (Taiwan time)."
                          : "系統會在以下任一時段內自動解鎖開放，時段結束即自動鎖定（以台灣時間為準）。"}
                      </p>
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {windows.map((win, idx) => (
                          <div
                            key={win.id || idx}
                            style={{
                              padding: 12,
                              borderRadius: "var(--radius-md)",
                              border: "1px solid var(--border)",
                              background: "var(--surface-muted)",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                marginBottom: 8,
                              }}
                            >
                              <strong style={{ fontSize: "0.85rem" }}>
                                {lang === "en"
                                  ? `Window #${idx + 1}`
                                  : `開放時段 #${idx + 1}`}
                              </strong>
                              {windows.length > 1 && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ color: "var(--danger)" }}
                                  onClick={() =>
                                    setWindows(windows.filter((_, i) => i !== idx))
                                  }
                                >
                                  <Trash2 size={14} />{" "}
                                  {lang === "en" ? "Delete" : "刪除"}
                                </button>
                              )}
                            </div>
                            <div className="field-grid">
                              <div className="field">
                                <label>
                                  {lang === "en"
                                    ? "Auto Unlock (Open)"
                                    : "自動解鎖（開放）"}
                                </label>
                                <div className="input-row">
                                  <select
                                    className="select"
                                    value={win.openDay}
                                    onChange={(e) => {
                                      const next = [...windows];
                                      next[idx] = {
                                        ...win,
                                        openDay: Number(e.target.value),
                                      };
                                      setWindows(next);
                                    }}
                                  >
                                    {dayLabels.map((d, i) => (
                                      <option key={d} value={i}>
                                        {d}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="time"
                                    className="input"
                                    value={win.openTime}
                                    onChange={(e) => {
                                      const next = [...windows];
                                      next[idx] = { ...win, openTime: e.target.value };
                                      setWindows(next);
                                    }}
                                  />
                                </div>
                              </div>
                              <div className="field">
                                <label>
                                  {lang === "en"
                                    ? "Auto Lock (Close)"
                                    : "自動鎖定（截止）"}
                                </label>
                                <div className="input-row">
                                  <select
                                    className="select"
                                    value={win.closeDay}
                                    onChange={(e) => {
                                      const next = [...windows];
                                      next[idx] = {
                                        ...win,
                                        closeDay: Number(e.target.value),
                                      };
                                      setWindows(next);
                                    }}
                                  >
                                    {dayLabels.map((d, i) => (
                                      <option key={d} value={i}>
                                        {d}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="time"
                                    className="input"
                                    value={win.closeTime}
                                    onChange={(e) => {
                                      const next = [...windows];
                                      next[idx] = { ...win, closeTime: e.target.value };
                                      setWindows(next);
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ marginTop: 10 }}
                        onClick={() =>
                          setWindows([
                            ...windows,
                            {
                              id: `win_${Date.now()}`,
                              openDay: 2,
                              openTime: "12:00",
                              closeDay: 3,
                              closeTime: "08:50",
                            },
                          ])
                        }
                      >
                        <Plus size={14} />{" "}
                        {lang === "en" ? "Add Open Window" : "新增開放時段"}
                      </button>
                    </div>
                  );
                })()}

                <button type="submit" className="btn btn-primary">
                  <Check size={16} />{" "}
                  {lang === "en" ? "Save Schedule Windows" : "儲存自動排程時段"}
                </button>
              </form>
            </section>

            <section className="card">
              <div className="card-header">
                <h1 className="card-title">{t.addScheduleTitle}</h1>
              </div>
              <p className="helper-text" style={{ marginBottom: 14 }}>
                {t.addScheduleDesc}
              </p>

              <form onSubmit={handleCreateSchedule}>
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="schedTitle">{t.schedTitleLabel}</label>
                    <input
                      id="schedTitle"
                      className="input"
                      placeholder={t.schedTitlePlaceholder}
                      value={schedTitle}
                      onChange={(e) => setSchedTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="schedDate">{t.schedDateLabel}</label>
                    <input
                      id="schedDate"
                      type="date"
                      className="input"
                      value={schedDate}
                      onChange={(e) => setSchedDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="field" style={{ marginTop: 14 }}>
                  <label>{t.schedItemsLabel}</label>
                  <div className="ball-grid">
                    {data.ballTypes.map((ball) => {
                      const q = schedItems[ball.id] || 0;
                      return (
                        <div
                          key={ball.id}
                          className={`ball-card ${q > 0 ? "selected" : ""}`}
                          style={{ padding: 10 }}
                        >
                          <div className="ball-card-top">
                            <span>{ball.emoji}</span>
                            <span style={{ fontWeight: 700, fontSize: 14 }}>
                              {translateBallName(ball.name, lang)}
                            </span>
                          </div>
                          <div className="stepper">
                            <button
                              type="button"
                              className="stepper-btn"
                              onClick={() =>
                                setSchedItems((p) => ({
                                  ...p,
                                  [ball.id]: Math.max(0, (p[ball.id] || 0) - 1),
                                }))
                              }
                            >
                              −
                            </button>
                            <span className="stepper-val">{q}</span>
                            <button
                              type="button"
                              className="stepper-btn"
                              onClick={() =>
                                setSchedItems((p) => ({
                                  ...p,
                                  [ball.id]: (p[ball.id] || 0) + 1,
                                }))
                              }
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="field-grid" style={{ marginTop: 14 }}>
                  <div className="field">
                    <label htmlFor="schedNote">{t.schedNoteLabel}</label>
                    <input
                      id="schedNote"
                      className="input"
                      placeholder={t.schedNotePlaceholder}
                      value={schedNote}
                      onChange={(e) => setSchedNote(e.target.value)}
                    />
                  </div>
                  <div className="field" style={{ justifyContent: "flex-end" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={schedAutoNotify}
                        onChange={(e) => setSchedAutoNotify(e.target.checked)}
                      />
                      {t.schedAutoNotifyLabel}
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ marginTop: 16 }}
                >
                  <Plus size={16} /> {t.addScheduleBtn}
                </button>
              </form>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">{t.scheduledListTitle}</h2>
              </div>
              {data.scheduledEvents.length === 0 ? (
                <p className="helper-text">{t.noSchedules}</p>
              ) : (
                <div className="reg-list">
                  {data.scheduledEvents.map((ev) => {
                    const isToday = ev.targetDate === data.todayDate;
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
                      <div
                        key={ev.id}
                        className="reg-row"
                        style={{
                          borderColor: isToday ? "var(--primary)" : undefined,
                          background: isToday ? "var(--primary-soft)" : undefined,
                          opacity: ev.isCompleted ? 0.6 : 1,
                        }}
                      >
                        <div className="reg-info">
                          <div className="reg-student">
                            <span>{ev.targetDate}</span>
                            <span>{ev.title}</span>
                            {isToday && !ev.isCompleted && (
                              <span className="status-badge pending">{t.isTodayBadge}</span>
                            )}
                            {ev.isCompleted && (
                              <span className="status-badge returned">{t.handledBadge}</span>
                            )}
                          </div>
                          <div className="reg-items-text">
                            {list || t.noSpecifiedItems}
                          </div>
                          {ev.note && (
                            <div className="reg-note">
                              {t.notePrefix}
                              {ev.note}
                            </div>
                          )}
                        </div>
                        <div className="reg-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleToggleSchedule(ev)}
                          >
                            {ev.isCompleted ? t.restorePendingBtn : t.markHandledBtn}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleDeleteSchedule(ev.id)}
                          >
                            <Trash2 size={15} color="var(--danger)" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {/* TAB 3: LINE & IPHONE SHORTCUTS */}
        {tab === "line" && (() => {
          const pn = settingsDraft.popupNotice || {
            enabled: false,
            title: "📢 康樂股長重要通知",
            message: "",
            mediaType: "none" as const,
            mediaUrl: "",
            requireCompletion: false,
            requireVideoEnd: false,
            minReadSeconds: 5,
          };
          const updatePopup = (patch: Partial<typeof pn>) =>
            setSettingsDraft({
              ...settingsDraft,
              popupNotice: { ...pn, ...patch },
            });

          return (
          <>
            <section className="card">
              <div className="card-header">
                <h1 className="card-title">
                  {lang === "en"
                    ? "📢 Startup Popup Notice (Auto-opens on visit)"
                    : "📢 首頁彈出通知設定（打開網站立即跳出）"}
                </h1>
                <span className={`status-badge ${pn.enabled ? "open" : "closed"}`}>
                  {pn.enabled
                    ? lang === "en"
                      ? "● Active"
                      : "● 已開啟"
                    : lang === "en"
                      ? "● Off"
                      : "● 未開啟"}
                </span>
              </div>

              <form onSubmit={handleSaveSettings}>
                <div className="field" style={{ marginBottom: 14 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={pn.enabled}
                      onChange={(e) => updatePopup({ enabled: e.target.checked })}
                    />
                    {lang === "en"
                      ? "Enable startup popup notice for all visitors"
                      : "啟用首頁彈出通知（同學打開網站會先跳出此視窗，右上角可按 ✕ 關閉）"}
                  </label>
                </div>

                <div className="field" style={{ marginBottom: 12 }}>
                  <label htmlFor="popupTitle">
                    {lang === "en" ? "Notice Title (not auto-translated)" : "通知標題（不會自動翻譯）"}
                  </label>
                  <input
                    id="popupTitle"
                    className="input"
                    value={pn.title}
                    onChange={(e) => updatePopup({ title: e.target.value })}
                    placeholder={lang === "en" ? "e.g. Important Notice" : "例如：📢 重要通知"}
                  />
                </div>

                <div className="field" style={{ marginBottom: 12 }}>
                  <label htmlFor="popupMsg">
                    {lang === "en" ? "Notice Message (not auto-translated)" : "通知文字內容（不會自動翻譯）"}
                  </label>
                  <textarea
                    id="popupMsg"
                    className="textarea"
                    rows={3}
                    value={pn.message}
                    onChange={(e) => updatePopup({ message: e.target.value })}
                    placeholder={
                      lang === "en"
                        ? "Enter notice content..."
                        : "輸入想通知同學的文字..."
                    }
                  />
                </div>

                <div className="field-grid" style={{ marginBottom: 12 }}>
                  <div className="field">
                    <label htmlFor="popupFile">
                      {lang === "en"
                        ? "Upload Image or Video (Auto-compresses large files)"
                        : "上傳圖片或影片（過大時會自動壓縮）"}
                    </label>
                    <input
                      id="popupFile"
                      type="file"
                      multiple
                      accept="image/*,video/*,.mov,.mp4,.m4v,.webm,.3gp,.avi,.mkv"
                      className="input"
                      disabled={videoCompressing}
                      onChange={handlePopupMediaFile}
                    />
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginTop: 6,
                        fontSize: "0.84rem",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={includeVideoAudio}
                        disabled={videoCompressing}
                        onChange={(e) => setIncludeVideoAudio(e.target.checked)}
                      />
                      {lang === "en"
                        ? "Include audio when uploading/compressing video"
                        : "上傳／壓縮影片時包含聲音"}
                    </label>
                    {videoCompressing && (
                      <span className="helper-text" style={{ color: "var(--primary)", fontWeight: 600 }}>
                        {lang === "en"
                          ? `🎬 Compressing video (720p)... ${videoProgress}%`
                          : `🎬 影片正在壓縮為 720p... ${videoProgress}%`}
                      </span>
                    )}
                    {!videoCompressing && videoStatusMsg && (
                      <span
                        className="helper-text"
                        style={{
                          color:
                            videoStatusMsg.type === "danger"
                              ? "var(--danger, #dc2626)"
                              : videoStatusMsg.type === "success"
                                ? "var(--success, #16a34a)"
                                : "var(--primary)",
                          fontWeight: 600,
                        }}
                      >
                        {videoStatusMsg.text}
                      </span>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="popupMediaUrl">
                      {lang === "en"
                        ? "Or Add Image / Video URL (Multiple allowed)"
                        : "或貼上圖片 / 影片網址（可新增多個）"}
                    </label>
                    <div className="input-row">
                      <input
                        id="popupMediaUrl"
                        className="input"
                        value={popupUrlInput}
                        onChange={(e) => setPopupUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const val = popupUrlInput.trim();
                            if (!val) return;
                            const isVid = /\.(mp4|mov|m4v|webm|3gp|avi|mkv)(\?|$)/i.test(val);
                            appendPopupMediaItem({
                              id: `url_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                              type: isVid ? "video" : "image",
                              url: val,
                            });
                            setPopupUrlInput("");
                          }
                        }}
                        placeholder="https://..."
                      />
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          const val = popupUrlInput.trim();
                          if (!val) return;
                          const isVid = /\.(mp4|mov|m4v|webm|3gp|avi|mkv)(\?|$)/i.test(val);
                          appendPopupMediaItem({
                            id: `url_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                            type: isVid ? "video" : "image",
                            url: val,
                          });
                          setPopupUrlInput("");
                        }}
                      >
                        <Plus size={14} /> {lang === "en" ? "Add" : "加入"}
                      </button>
                    </div>
                  </div>
                </div>

                {(() => {
                  const mediaList = getPopupMediaList(pn);
                  if (mediaList.length === 0) return null;
                  return (
                    <div
                      style={{
                        marginBottom: 14,
                        padding: 10,
                        borderRadius: "var(--radius-md)",
                        border: "1px solid var(--border)",
                        background: "var(--surface-muted)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          marginBottom: 10,
                        }}
                      >
                        <strong style={{ fontSize: "0.86rem" }}>
                          {lang === "en"
                            ? `Attached Media (${mediaList.length})`
                            : `已附加媒體（共 ${mediaList.length} 項）`}
                        </strong>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => {
                            mediaList.forEach((m) => cleanupUnsavedMedia(m.url));
                            updatePopup({
                              mediaUrl: "",
                              mediaType: "none",
                              mediaItems: [],
                              requireVideoEnd: false,
                            });
                            const fileInput = document.getElementById("popupFile") as HTMLInputElement | null;
                            if (fileInput) fileInput.value = "";
                          }}
                        >
                          <X size={14} />{" "}
                          {lang === "en"
                            ? "Remove All (Text Only)"
                            : "✕ 全部移除（改回純文字）"}
                        </button>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {mediaList.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            style={{
                              padding: 8,
                              borderRadius: "var(--radius-sm)",
                              border: "1px solid var(--border)",
                              background: "var(--surface, #fff)",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                marginBottom: 6,
                              }}
                            >
                              <span className="helper-text">
                                #{idx + 1}{" "}
                                {item.type === "video"
                                  ? lang === "en"
                                    ? "Video"
                                    : "影片"
                                  : lang === "en"
                                    ? "Image"
                                    : "圖片"}
                                {item.url.startsWith("data:")
                                  ? ` (~${Math.round((item.url.length * 0.75) / 1024)} KB)`
                                  : ""}
                              </span>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ color: "var(--danger)" }}
                                onClick={() => {
                                  cleanupUnsavedMedia(item.url);
                                  const nextList = mediaList.filter((_, i) => i !== idx);
                                  const first = nextList[0];
                                  updatePopup({
                                    mediaItems: nextList,
                                    mediaType: first ? first.type : "none",
                                    mediaUrl: first ? first.url : "",
                                    requireVideoEnd: nextList.some((m) => m.type === "video")
                                      ? pn.requireVideoEnd
                                      : false,
                                  });
                                }}
                              >
                                <X size={14} /> {lang === "en" ? "Remove" : "移除"}
                              </button>
                            </div>
                            {item.type === "image" ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.url}
                                alt={`Preview ${idx + 1}`}
                                style={{
                                  maxHeight: 160,
                                  borderRadius: "var(--radius-sm)",
                                  border: "1px solid var(--border)",
                                }}
                              />
                            ) : (
                              <video
                                src={item.url}
                                controls
                                style={{
                                  maxHeight: 160,
                                  borderRadius: "var(--radius-sm)",
                                  background: "#000",
                                }}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div
                  style={{
                    background: "var(--surface-muted)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-md)",
                    padding: 12,
                    marginBottom: 14,
                  }}
                >
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontWeight: 600, fontSize: 14 }}>
                    <input
                      type="checkbox"
                      checked={pn.requireCompletion}
                      onChange={(e) =>
                        updatePopup({ requireCompletion: e.target.checked })
                      }
                    />
                    {lang === "en"
                      ? "Require reading time or full video before closing (✕)"
                      : "🔒 強制閱讀時間／看完影片後才能按右上角「✕」關閉"}
                  </label>

                  {pn.requireCompletion && (
                    <div className="field-grid" style={{ marginTop: 10 }}>
                      <div className="field">
                        <label htmlFor="minReadSeconds">
                          {lang === "en" ? "Minimum Reading Time (seconds)" : "自訂最少閱讀時間（秒）"}
                        </label>
                        <input
                          id="minReadSeconds"
                          type="number"
                          min={0}
                          max={300}
                          className="input"
                          value={pn.minReadSeconds}
                          onChange={(e) =>
                            updatePopup({ minReadSeconds: Number(e.target.value) })
                          }
                        />
                      </div>
                      <div className="field" style={{ justifyContent: "flex-end" }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={pn.requireVideoEnd}
                            onChange={(e) =>
                              updatePopup({ requireVideoEnd: e.target.checked })
                            }
                          />
                          {lang === "en"
                            ? "Must watch video to the end"
                            : "必須完整看完影片才解鎖關閉"}
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <button type="submit" className="btn btn-primary" disabled={videoCompressing}>
                  <Check size={16} />{" "}
                  {videoCompressing
                    ? lang === "en"
                      ? `Processing video (${videoProgress}%)...`
                      : `影片壓縮中 (${videoProgress}%)，請稍候...`
                    : lang === "en"
                      ? "Save Popup Notice"
                      : "儲存彈出通知設定"}
                </button>
              </form>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">{t.shortcutCardTitle}</h2>
                <span className="status-badge open">{t.recommendedBadge}</span>
              </div>
              <p className="helper-text" style={{ marginBottom: 12 }}>
                {t.shortcutCardDesc}
              </p>

              <div className="banner success" style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 13, width: "100%" }}>
                  <strong>
                    {lang === "en"
                      ? "🍎 iPhone Shortcuts Setup (1 minute):"
                      : "🍎 iPhone 捷徑設定步驟（只需 1 分鐘）："}
                  </strong>
                  <ol style={{ paddingLeft: 18, marginTop: 6, lineHeight: 1.75 }}>
                    <li>
                      {lang === "en" ? (
                        <>
                          Open <strong>Shortcuts App → Automation → + → Time of Day</strong>, pick your weekly schedule (e.g. Mon 12:00), and select Run Immediately.
                        </>
                      ) : (
                        <>
                          打開 iPhone <strong>「捷徑」App →「自動化」→ 右上角「+」→「特定時間」</strong>，選擇每週固定星期與時間（例如每週一 12:00），並選「立即執行」。
                        </>
                      )}
                    </li>
                    <li>
                      {lang === "en" ? (
                        <>
                          Add action <strong>Get Contents of URL</strong> with this endpoint:
                        </>
                      ) : (
                        <>
                          加入動作 <strong>「取得 URL 內容」</strong>，貼上這個專屬文字網址（會自動帶入截止時間與當日考試排程）：
                        </>
                      )}
                      <div
                        className="code-box"
                        style={{
                          marginTop: 6,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <span>
                          {typeof window !== "undefined"
                            ? `${window.location.origin}/api/shortcut-text`
                            : "/api/shortcut-text"}
                        </span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            const url =
                              typeof window !== "undefined"
                                ? `${window.location.origin}/api/shortcut-text`
                                : "/api/shortcut-text";
                            navigator.clipboard.writeText(url);
                            notify(
                              "success",
                              lang === "en"
                                ? "Copied iPhone Shortcut URL!"
                                : "已複製 iPhone 捷徑專用網址！"
                            );
                          }}
                        >
                          <Copy size={14} /> {t.copyBtn}
                        </button>
                      </div>
                    </li>
                    <li>
                      {lang === "en" ? (
                        <>
                          Add action <strong>Send Message (LINE)</strong>, select your class group, and pass the URL contents as the message!
                        </>
                      ) : (
                        <>
                          再加入動作 <strong>「傳送訊息」（LINE）</strong>，收件人選「班級群組」，訊息內容放入上一步的「URL 內容」即可！
                        </>
                      )}
                    </li>
                  </ol>
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={copyAnnouncementText}
                >
                  <Copy size={16} /> {t.copyAnnouncementBtn}
                </button>
              </div>

              <div className="divider" />

              <form onSubmit={handleSaveSettings}>
                <h2 className="card-title" style={{ fontSize: 15, marginBottom: 10 }}>
                  {t.editPublishTitle}
                </h2>
                <div className="field" style={{ marginBottom: 12 }}>
                  <label htmlFor="shortcutTemplate">
                    {t.publishTemplateLabel}
                  </label>
                  <textarea
                    id="shortcutTemplate"
                    className="textarea"
                    rows={3}
                    value={settingsDraft.lineMessageTemplate}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        lineMessageTemplate: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="field" style={{ marginBottom: 12 }}>
                  <label htmlFor="shortcutSiteUrl">{t.publishUrlLabel}</label>
                  <input
                    id="shortcutSiteUrl"
                    className="input"
                    placeholder="https://class-ball-hub.vercel.app"
                    value={settingsDraft.siteUrl}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        siteUrl: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="field" style={{ marginBottom: 14 }}>
                  <label>{t.publishPreviewLabel}</label>
                  <pre
                    className="code-box"
                    style={{
                      whiteSpace: "pre-wrap",
                      fontFamily: "inherit",
                      lineHeight: 1.6,
                    }}
                  >
                    {`${settingsDraft.lineMessageTemplate.replace(
                      "{deadline}",
                      settingsDraft.scheduleEnabled
                        ? formatScheduleDeadlines(settingsDraft)
                        : "登記截止"
                    )}\n\n👉 立即登記借球：\n${
                      settingsDraft.siteUrl ||
                      (typeof window !== "undefined"
                        ? window.location.origin
                        : "")
                    }`}
                  </pre>
                </div>

                <button type="submit" className="btn btn-primary">
                  <Check size={16} /> {t.savePublishBtn}
                </button>
              </form>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">{t.lineBotTitle}</h2>
                <span
                  className={`status-badge ${data.lineEnvConfigured ? "open" : "pending"}`}
                >
                  {data.lineEnvConfigured
                    ? lang === "en"
                      ? "Bot Token Configured"
                      : "Bot Token 已設定"
                    : lang === "en"
                      ? "LINE Env Not Set"
                      : "尚未設定 LINE 環境變數"}
                </span>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handlePushLineNow}
                  disabled={pushingLine}
                >
                  <Send size={16} />
                  {pushingLine
                    ? lang === "en"
                      ? "Sending..."
                      : "發送中..."
                    : lang === "en"
                      ? "Push to LINE Group Now"
                      : "立即發送到 LINE 群組"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={copyAnnouncementText}
                >
                  <Copy size={16} /> {t.copyAnnouncementBtn}
                </button>
              </div>

              <div className="banner info" style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 13 }}>
                  <strong>
                    {lang === "en"
                      ? "📌 LINE Bot Setup (One-time):"
                      : "📌 LINE Bot 串接步驟（只需設定一次）："}
                  </strong>
                  <ol style={{ paddingLeft: 18, marginTop: 6, lineHeight: 1.7 }}>
                    <li>
                      {lang === "en" ? (
                        <>
                          Create a Messaging API Channel in LINE Developers and set <code>LINE_CHANNEL_ACCESS_TOKEN</code> & <code>LINE_CHANNEL_SECRET</code> in your deployment environment variables.
                        </>
                      ) : (
                        <>
                          至 LINE Developers 建立一個 Messaging API Channel，取得 <code>Channel Access Token</code> 與 <code>Channel Secret</code>，填入部署環境變數 <code>LINE_CHANNEL_ACCESS_TOKEN</code>、<code>LINE_CHANNEL_SECRET</code>。
                        </>
                      )}
                    </li>
                    <li>
                      {lang === "en" ? "Set Webhook URL to:" : "在 LINE Developers 後台將 Webhook URL 設為："}
                      <div className="code-box" style={{ marginTop: 4 }}>
                        {webhookUrl}
                      </div>
                    </li>
                    <li>
                      {lang === "en"
                        ? "Invite the Bot to your LINE group (or type !bind) to auto-capture the Group ID."
                        : "將您的 LINE 官方帳號 Bot 邀請進「班級群組」（或在群組裡輸入 !綁定群組），系統會自動抓到群組 ID 並填入下方欄位！"}
                    </li>
                  </ol>
                </div>
              </div>

              <form onSubmit={handleSaveSettings}>
                <div className="field-grid">
                  <div className="field">
                    <label htmlFor="className">
                      {lang === "en" ? "Site / Class Title" : "網站 / 班級標題"}
                    </label>
                    <input
                      id="className"
                      className="input"
                      value={settingsDraft.className}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          className: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="lineGroupId">
                      {lang === "en" ? "Bound LINE Group ID" : "已綁定 LINE 群組 ID"}
                    </label>
                    <input
                      id="lineGroupId"
                      className="input"
                      placeholder="C..."
                      value={settingsDraft.lineGroupId}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          lineGroupId: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="lineNotifyDay">
                      {lang === "en" ? "Weekly Reminder Day" : "每週固定推播日"}
                    </label>
                    <select
                      id="lineNotifyDay"
                      className="select"
                      value={settingsDraft.lineNotifyDay}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          lineNotifyDay: Number(e.target.value),
                        })
                      }
                    >
                      {(lang === "en"
                        ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
                        : DAY_NAMES
                      ).map((d, i) => (
                        <option key={d} value={i}>
                          {lang === "en" ? d : `每${d}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="lineNotifyTime">
                      {lang === "en" ? "Weekly Reminder Time (Taipei)" : "每週推播時間（台灣時間）"}
                    </label>
                    <input
                      id="lineNotifyTime"
                      type="time"
                      className="input"
                      value={settingsDraft.lineNotifyTime}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          lineNotifyTime: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="divider" />

                <div className="field" style={{ marginBottom: 12 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={settingsDraft.scheduleEnabled}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          scheduleEnabled: e.target.checked,
                        })
                      }
                    />
                    {lang === "en"
                      ? "Enable weekly auto open / close registration window"
                      : "啟用每週自動開放 / 截止登記時段"}
                  </label>
                </div>

                {settingsDraft.scheduleEnabled && (() => {
                  const windows =
                    settingsDraft.scheduleWindows && settingsDraft.scheduleWindows.length > 0
                      ? settingsDraft.scheduleWindows
                      : [
                          {
                            id: "win_1",
                            openDay: settingsDraft.openDay,
                            openTime: settingsDraft.openTime,
                            closeDay: settingsDraft.closeDay,
                            closeTime: settingsDraft.closeTime,
                          },
                        ];
                  const dayLabels =
                    lang === "en"
                      ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
                      : DAY_NAMES;

                  const setWindows = (next: typeof windows) => {
                    setSettingsDraft({
                      ...settingsDraft,
                      scheduleWindows: next,
                      ...(next[0]
                        ? {
                            openDay: next[0].openDay,
                            openTime: next[0].openTime,
                            closeDay: next[0].closeDay,
                            closeTime: next[0].closeTime,
                          }
                        : {}),
                    });
                  };

                  return (
                    <div style={{ marginBottom: 14 }}>
                      <p className="helper-text" style={{ marginBottom: 10 }}>
                        {lang === "en"
                          ? "System automatically unlocks during any window below and locks once outside all windows (Taiwan time)."
                          : "系統會在以下任一時段內自動解鎖開放，時段結束即自動鎖定（以台灣時間為準）。"}
                      </p>
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {windows.map((win, idx) => (
                          <div
                            key={win.id || idx}
                            style={{
                              padding: 12,
                              borderRadius: "var(--radius-md)",
                              border: "1px solid var(--border)",
                              background: "var(--surface-muted)",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                marginBottom: 8,
                              }}
                            >
                              <strong style={{ fontSize: "0.85rem" }}>
                                {lang === "en"
                                  ? `Window #${idx + 1}`
                                  : `開放時段 #${idx + 1}`}
                              </strong>
                              {windows.length > 1 && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ color: "var(--danger)" }}
                                  onClick={() =>
                                    setWindows(windows.filter((_, i) => i !== idx))
                                  }
                                >
                                  <Trash2 size={14} />{" "}
                                  {lang === "en" ? "Delete" : "刪除"}
                                </button>
                              )}
                            </div>
                            <div className="field-grid">
                              <div className="field">
                                <label>
                                  {lang === "en"
                                    ? "Auto Unlock (Open)"
                                    : "自動解鎖（開放）"}
                                </label>
                                <div className="input-row">
                                  <select
                                    className="select"
                                    value={win.openDay}
                                    onChange={(e) => {
                                      const next = [...windows];
                                      next[idx] = {
                                        ...win,
                                        openDay: Number(e.target.value),
                                      };
                                      setWindows(next);
                                    }}
                                  >
                                    {dayLabels.map((d, i) => (
                                      <option key={d} value={i}>
                                        {d}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="time"
                                    className="input"
                                    value={win.openTime}
                                    onChange={(e) => {
                                      const next = [...windows];
                                      next[idx] = { ...win, openTime: e.target.value };
                                      setWindows(next);
                                    }}
                                  />
                                </div>
                              </div>
                              <div className="field">
                                <label>
                                  {lang === "en"
                                    ? "Auto Lock (Close)"
                                    : "自動鎖定（截止）"}
                                </label>
                                <div className="input-row">
                                  <select
                                    className="select"
                                    value={win.closeDay}
                                    onChange={(e) => {
                                      const next = [...windows];
                                      next[idx] = {
                                        ...win,
                                        closeDay: Number(e.target.value),
                                      };
                                      setWindows(next);
                                    }}
                                  >
                                    {dayLabels.map((d, i) => (
                                      <option key={d} value={i}>
                                        {d}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="time"
                                    className="input"
                                    value={win.closeTime}
                                    onChange={(e) => {
                                      const next = [...windows];
                                      next[idx] = { ...win, closeTime: e.target.value };
                                      setWindows(next);
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ marginTop: 10 }}
                        onClick={() =>
                          setWindows([
                            ...windows,
                            {
                              id: `win_${Date.now()}`,
                              openDay: 2,
                              openTime: "12:00",
                              closeDay: 3,
                              closeTime: "08:50",
                            },
                          ])
                        }
                      >
                        <Plus size={14} />{" "}
                        {lang === "en" ? "Add Open Window" : "新增開放時段"}
                      </button>
                    </div>
                  );
                })()}

                <div className="field" style={{ marginBottom: 14 }}>
                  <label htmlFor="lineMessageTemplate">
                    {t.publishTemplateLabel}
                  </label>
                  <textarea
                    id="lineMessageTemplate"
                    className="textarea"
                    rows={3}
                    value={settingsDraft.lineMessageTemplate}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        lineMessageTemplate: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="field" style={{ marginBottom: 14 }}>
                  <label htmlFor="announcement">
                    {lang === "en" ? "Portal Announcement Banner" : "網站首頁公告"}
                  </label>
                  <input
                    id="announcement"
                    className="input"
                    value={settingsDraft.announcement}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        announcement: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="field" style={{ marginBottom: 16 }}>
                  <label htmlFor="siteUrl">{t.publishUrlLabel}</label>
                  <input
                    id="siteUrl"
                    className="input"
                    placeholder="https://your-app.vercel.app"
                    value={settingsDraft.siteUrl}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        siteUrl: e.target.value,
                      })
                    }
                  />
                </div>

                <button type="submit" className="btn btn-primary">
                  {t.saveAllSettingsBtn}
                </button>
              </form>
            </section>
          </>
          );
        })()}

        {/* TAB 4: BALLS & ARCHIVES */}
        {tab === "balls" && (
          <>
            <section className="card">
              <div className="card-header">
                <h1 className="card-title">{t.ballManageTitle}</h1>
              </div>

              <form
                onSubmit={handleAddBall}
                style={{
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                  marginBottom: emojiPickerTarget === "new" ? 8 : 16,
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minWidth: 74, fontSize: 18, padding: "6px 10px" }}
                  onClick={() =>
                    setEmojiPickerTarget(
                      emojiPickerTarget === "new" ? null : "new"
                    )
                  }
                >
                  <span>{newBallEmoji}</span>
                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>▼</span>
                </button>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 140 }}
                  value={newBallName}
                  onChange={(e) => setNewBallName(e.target.value)}
                  placeholder={t.ballNamePlaceholder}
                  required
                />
                <input
                  className="input"
                  style={{ width: 72 }}
                  value={newBallUnit}
                  onChange={(e) => setNewBallUnit(e.target.value)}
                  placeholder={t.unitPlaceholder}
                />
                <input
                  type="number"
                  min={1}
                  max={20}
                  className="input"
                  style={{ width: 90 }}
                  value={newBallMax}
                  onChange={(e) => setNewBallMax(Number(e.target.value))}
                  title={t.limitLabel}
                />
                <button type="submit" className="btn btn-primary">
                  <Plus size={16} /> {t.addBallBtn}
                </button>
              </form>

              {emojiPickerTarget === "new" && (
                <div
                  style={{
                    background: "var(--surface-muted)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-md)",
                    padding: 10,
                    marginBottom: 16,
                  }}
                >
                  <div className="helper-text" style={{ marginBottom: 8 }}>
                    {lang === "en" ? "Click to select an icon:" : "點擊選擇球類圖示（滑鼠移上可看名稱）："}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {SPORTS_EMOJIS.map((item) => (
                      <button
                        key={item.emoji}
                        type="button"
                        className={`btn btn-sm ${
                          newBallEmoji === item.emoji ? "btn-primary" : "btn-secondary"
                        }`}
                        style={{ fontSize: 18, padding: "5px 9px" }}
                        title={translateBallName(item.label, lang)}
                        onClick={() => {
                          setNewBallEmoji(item.emoji);
                          setEmojiPickerTarget(null);
                        }}
                      >
                        {item.emoji}{" "}
                        <span style={{ fontSize: 11 }}>
                          {translateBallName(item.label, lang)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="reg-list">
                {data.ballTypes.map((b) => {
                  const isEditing = editingBallId === b.id;
                  return (
                    <div key={b.id} className="reg-row">
                      {isEditing ? (
                        <div style={{ width: "100%" }}>
                          <div
                            style={{
                              display: "flex",
                              gap: 8,
                              flexWrap: "wrap",
                              width: "100%",
                              alignItems: "center",
                            }}
                          >
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ minWidth: 68, fontSize: 18, padding: "6px 10px" }}
                              onClick={() =>
                                setEmojiPickerTarget(
                                  emojiPickerTarget === "edit" ? null : "edit"
                                )
                              }
                            >
                              <span>{ballDraft.emoji}</span>
                              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>▼</span>
                            </button>
                          <input
                            className="input"
                            style={{ flex: 1, minWidth: 120 }}
                            value={ballDraft.name}
                            onChange={(e) =>
                              setBallDraft({ ...ballDraft, name: e.target.value })
                            }
                            placeholder={t.ballNamePlaceholder}
                          />
                          <input
                            className="input"
                            style={{ width: 64 }}
                            value={ballDraft.unit}
                            onChange={(e) =>
                              setBallDraft({ ...ballDraft, unit: e.target.value })
                            }
                            placeholder={t.unitPlaceholder}
                          />
                          <label className="helper-text" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            {t.limitLabel}
                            <input
                              type="number"
                              min={1}
                              max={20}
                              className="input"
                              style={{ width: 66 }}
                              value={ballDraft.maxPerStudent}
                              onChange={(e) =>
                                setBallDraft({
                                  ...ballDraft,
                                  maxPerStudent: Number(e.target.value),
                                })
                              }
                            />
                          </label>
                          <label className="helper-text" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            {t.stockLabel}
                            <input
                              type="number"
                              min={1}
                              max={100}
                              className="input"
                              style={{ width: 70 }}
                              value={ballDraft.totalStock}
                              onChange={(e) =>
                                setBallDraft({
                                  ...ballDraft,
                                  totalStock: Number(e.target.value),
                                })
                              }
                            />
                          </label>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleSaveBallEdit(b.id)}
                          >
                            <Check size={14} /> {t.saveBtn}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setEditingBallId(null);
                              setEmojiPickerTarget(null);
                            }}
                          >
                            <X size={14} /> {t.cancelBtn}
                          </button>
                          </div>
                          {emojiPickerTarget === "edit" && (
                            <div
                              style={{
                                background: "var(--surface-muted)",
                                border: "1px solid var(--border)",
                                borderRadius: "var(--radius-md)",
                                padding: 10,
                                marginTop: 10,
                              }}
                            >
                              <div className="helper-text" style={{ marginBottom: 8 }}>
                                {lang === "en" ? "Click to select an icon:" : "點擊選擇球類圖示："}
                              </div>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                {SPORTS_EMOJIS.map((item) => (
                                  <button
                                    key={item.emoji}
                                    type="button"
                                    className={`btn btn-sm ${
                                      ballDraft.emoji === item.emoji
                                        ? "btn-primary"
                                        : "btn-secondary"
                                    }`}
                                    style={{ fontSize: 18, padding: "5px 9px" }}
                                    title={translateBallName(item.label, lang)}
                                    onClick={() => {
                                      setBallDraft({ ...ballDraft, emoji: item.emoji });
                                      setEmojiPickerTarget(null);
                                    }}
                                  >
                                    {item.emoji}{" "}
                                    <span style={{ fontSize: 11 }}>
                                      {translateBallName(item.label, lang)}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="reg-info">
                            <div className="reg-student">
                              <span>{b.emoji}</span>
                              <span>{translateBallName(b.name, lang)}</span>
                              {!b.active && (
                                <span className="status-badge closed">{t.disabledBadge}</span>
                              )}
                              <span className="helper-text">
                                ({t.unitLabel}: {translateUnit(b.unit, lang)} · {t.limitLabel} {b.maxPerStudent} · {t.stockLabel} {b.totalStock})
                              </span>
                            </div>
                          </div>
                          <div className="reg-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => startEditBall(b)}
                            >
                              <Pencil size={13} /> {t.editBtn}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleToggleBall(b)}
                            >
                              {b.active ? t.disableBtn : t.enableBtn}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleDeleteBall(b.id)}
                            >
                              <Trash2 size={15} color="var(--danger)" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">{t.passkeyTitle}</h2>
              </div>
              <p className="helper-text" style={{ marginBottom: 12 }}>
                {t.passkeyDesc}
              </p>

              {passkeyMsg && (
                <div className={`banner ${passkeyMsg.type}`} style={{ marginBottom: 12 }}>
                  {passkeyMsg.text}
                </div>
              )}

              {(data.passkeys || []).length > 0 && (
                <div className="banner info" style={{ marginBottom: 12 }}>
                  <span>
                    {lang === "en"
                      ? "Only one Passkey can be active at a time. Delete the existing Passkey below before binding a new one."
                      : "系統限制同時只能存在一組密碼金鑰。如需綁定新的密碼金鑰，請先刪除下方現有的一組。"}
                  </span>
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                  marginBottom: 14,
                }}
              >
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 180 }}
                  value={deviceNameInput}
                  onChange={(e) => setDeviceNameInput(e.target.value)}
                  placeholder={t.passkeyDevicePlaceholder}
                  disabled={(data.passkeys || []).length > 0}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleRegisterPasskey}
                  disabled={passkeyLoading || (data.passkeys || []).length > 0}
                >
                  <KeyRound size={16} />
                  {passkeyLoading ? "..." : t.bindPasskeyBtn}
                </button>
              </div>

              {(data.passkeys || []).length === 0 ? (
                <p className="helper-text">{t.noPasskeys}</p>
              ) : (
                <div className="reg-list">
                  {(data.passkeys || []).map((pk) => (
                    <div key={pk.id} className="reg-row">
                      <div className="reg-info">
                        <div className="reg-student">
                          <KeyRound size={15} color="var(--primary)" />
                          <span>{pk.deviceName}</span>
                        </div>
                        <div className="reg-note">
                          {new Date(pk.createdAt).toLocaleString("zh-TW", {
                            timeZone: "Asia/Taipei",
                          })}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: "var(--danger)" }}
                        onClick={() => handleDeletePasskey(pk.id)}
                      >
                        <Trash2 size={14} /> {t.removePasskeyBtn}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <History size={18} /> {t.archivesTitle}
                </h2>
              </div>
              {data.archives.length === 0 ? (
                <p className="helper-text">{t.noArchives}</p>
              ) : (
                <div className="reg-list">
                  {data.archives.map((arch) => {
                    const summaryText = Object.entries(arch.summary)
                      .filter(([, q]) => q > 0)
                      .map(([id, q]) => {
                        const b = ballMap.get(id);
                        return b
                          ? `${b.emoji}${translateBallName(b.name, lang)}×${q}`
                          : `${id}×${q}`;
                      })
                      .join(lang === "en" ? ", " : "、");
                    return (
                      <div key={arch.id} className="reg-row">
                        <div className="reg-info">
                          <div className="reg-student">
                            <span>
                              {new Date(arch.archivedAt).toLocaleString(
                                lang === "en" ? "en-US" : "zh-TW",
                                { timeZone: "Asia/Taipei" }
                              )}
                            </span>
                            <span className="status-badge returned">
                              {arch.totalRegistrations} {t.archivedCountSuffix}
                            </span>
                          </div>
                          <div className="reg-items-text">
                            {summaryText || t.noSpecifiedItems}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Confirm Borrow & Wash Reset Modal */}
      {showResetConfirm && (
        <div className="modal-backdrop">
          <div className="modal-box">
            <h3 className="modal-title">
              <RotateCcw size={20} color="var(--danger)" />
              {t.resetModalTitle}
            </h3>
            <p className="modal-desc">{t.resetModalDesc}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowResetConfirm(false)}
              >
                {t.resetModalCancel}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleBorrowAndReset}
              >
                {t.resetModalConfirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Today's Scheduled Event Auto Popup Modal */}
      {showTodayPopup && data.todayEvents.length > 0 && (
        <div className="modal-backdrop">
          <div className="modal-box">
            <h3 className="modal-title">
              <Sparkles size={20} color="var(--primary)" />
              {t.todayPopupTitle}
            </h3>
            <p className="modal-desc">
              {lang === "en"
                ? `Scheduled events for today (${data.todayDate}):`
                : `今天（${data.todayDate}）有您預先設定好的用球排程：`}
            </p>

            <div className="reg-list">
              {data.todayEvents.map((ev) => {
                const list = Object.entries(ev.items)
                  .filter(([, q]) => q > 0)
                  .map(([id, q]) => {
                    const b = ballMap.get(id);
                    return b
                      ? `${b.emoji} ${translateBallName(b.name, lang)} × ${q} ${translateUnit(b.unit, lang)}`
                      : `${id} × ${q}`;
                  })
                  .join("\n");
                return (
                  <div
                    key={ev.id}
                    className="reg-row"
                    style={{ background: "var(--primary-soft)", borderColor: "var(--primary-border)" }}
                  >
                    <div className="reg-info" style={{ width: "100%" }}>
                      <div className="reg-student">📌 {ev.title}</div>
                      <pre
                        style={{
                          fontFamily: "inherit",
                          fontSize: 14,
                          marginTop: 4,
                          whiteSpace: "pre-wrap",
                        }}
                      >
                        {list || t.noSpecifiedItems}
                      </pre>
                      {ev.note && (
                        <div className="reg-note">
                          {t.notePrefix}
                          {ev.note}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setShowTodayPopup(false);
                  setPopupDismissed(true);
                }}
              >
                {t.acknowledgeBtn}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  for (const ev of data.todayEvents) {
                    await handleToggleSchedule(ev);
                  }
                  setShowTodayPopup(false);
                  setPopupDismissed(true);
                  notify(
                    "success",
                    lang === "en"
                      ? "All today's scheduled events marked handled!"
                      : "已將今日排程標記為已處理！"
                  );
                }}
              >
                <Check size={16} /> {t.markAllHandledBtn}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Unacknowledged Error Log Alert Modal */}
      {showErrorPopup && (data.unacknowledgedErrors || []).length > 0 && (
        <div className="modal-backdrop">
          <div className="modal-box">
            <h3 className="modal-title">
              ⚠️{" "}
              {lang === "en"
                ? `System Error Detected (${data.unacknowledgedErrors.length})`
                : `系統偵測到 ${data.unacknowledgedErrors.length} 筆錯誤紀錄`}
            </h3>
            <p className="modal-desc">
              {lang === "en"
                ? "Errors occurred at the following times:"
                : "以下時間點曾發生系統或操作錯誤："}
            </p>
            <div
              className="code-box"
              style={{ marginBottom: 14, maxHeight: 160, overflowY: "auto" }}
            >
              {data.unacknowledgedErrors.map((err) => (
                <div key={err.id}>
                  •{" "}
                  {new Date(err.timestamp).toLocaleString(
                    lang === "en" ? "en-US" : "zh-TW",
                    { timeZone: "Asia/Taipei" }
                  )}
                </div>
              ))}
            </div>
            <div className="modal-actions" style={{ flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const fullLog = JSON.stringify(
                    data.unacknowledgedErrors,
                    null,
                    2
                  );
                  navigator.clipboard.writeText(fullLog);
                  notify(
                    "success",
                    lang === "en"
                      ? "Copied full error log to clipboard!"
                      : "已一鍵複製完整錯誤訊息！"
                  );
                }}
              >
                <Copy size={15} />{" "}
                {lang === "en" ? "Copy Error Log" : "一鍵複製錯誤訊息"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={async () => {
                  await fetch("/api/admin/errors/ack", { method: "POST" });
                  setShowErrorPopup(false);
                  setErrorDismissed(true);
                  await loadAdminData();
                }}
              >
                {lang === "en" ? "Acknowledge" : "我知道了（清除提醒）"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
