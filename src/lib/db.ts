import fs from "fs/promises";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { BallType, DatabaseState, AppSettings } from "@/types";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "db.json");

export const DEFAULT_BALL_TYPES: BallType[] = [
  { id: "basketball", name: "籃球", emoji: "🏀", unit: "顆", maxPerStudent: 2, totalStock: 10, active: true, sortOrder: 1 },
  { id: "volleyball", name: "排球", emoji: "🏐", unit: "顆", maxPerStudent: 2, totalStock: 10, active: true, sortOrder: 2 },
  { id: "badminton", name: "羽球拍/球", emoji: "🏸", unit: "組", maxPerStudent: 2, totalStock: 12, active: true, sortOrder: 3 },
  { id: "tabletennis", name: "桌球拍/球", emoji: "🏓", unit: "組", maxPerStudent: 2, totalStock: 10, active: true, sortOrder: 4 },
  { id: "soccer", name: "足球", emoji: "⚽", unit: "顆", maxPerStudent: 2, totalStock: 6, active: true, sortOrder: 5 },
  { id: "dodgeball", name: "躲避球", emoji: "🔴", unit: "顆", maxPerStudent: 2, totalStock: 6, active: true, sortOrder: 6 },
];

export const DEFAULT_SETTINGS: AppSettings = {
  className: "班級康樂借球登記",
  isOpen: true,
  scheduleEnabled: false,
  openDay: 1, // Monday
  openTime: "12:00",
  closeDay: 3, // Wednesday
  closeTime: "18:00",
  lineNotifyDay: 1, // Monday
  lineNotifyTime: "12:00",
  lineGroupId: process.env.LINE_GROUP_ID || "",
  lineMessageTemplate:
    "📣 各位同學大家好！本週借球登記已經開放囉～\n請大家在 {deadline} 前點擊下方連結，輸入學號登記這週想借的球類，康樂股長會統一幫大家去借！",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "",
  lastNotifiedAt: null,
  announcement: "請同學於登記截止前填寫學號與需要的球類，重複送出可覆蓋修改。",
  fixedItems: {},
  fixedNote: "固定每堂課基本用球",
  allowedIdStart: "150314",
  allowedIdEnd: "150349",
  bannedStudentIds: [],
  siteLang: "zh",
  popupNotice: {
    enabled: false,
    title: "📢 康樂股長重要通知",
    message: "",
    mediaType: "none",
    mediaUrl: "",
    requireCompletion: false,
    requireVideoEnd: false,
    minReadSeconds: 5,
  },
};

function createInitialState(): DatabaseState {
  return {
    ballTypes: DEFAULT_BALL_TYPES,
    registrations: [],
    scheduledEvents: [],
    archives: [],
    passkeys: [],
    errorLogs: [],
    settings: DEFAULT_SETTINGS,
  };
}

let cachedSupabase: SupabaseClient | null = null;

function getSupabaseClient() {
  if (cachedSupabase) return cachedSupabase;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  cachedSupabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedSupabase;
}

export function getTaipeiNow(): {
  dateStr: string;
  dayOfWeek: number;
  hour: number;
  minute: number;
  timeStr: string;
} {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hourNum = parseInt(get("hour"), 10) % 24;
  const minuteNum = parseInt(get("minute"), 10);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    dateStr: `${year}-${month}-${day}`,
    dayOfWeek: weekdayMap[get("weekday")] ?? 0,
    hour: hourNum,
    minute: minuteNum,
    timeStr: `${String(hourNum).padStart(2, "0")}:${String(minuteNum).padStart(2, "0")}`,
  };
}

function isWithinWeeklyWindow(
  currentMins: number,
  openDay: number,
  openTime: string,
  closeDay: number,
  closeTime: string
): boolean {
  const [oH, oM] = openTime.split(":").map((n) => parseInt(n, 10) || 0);
  const [cH, cM] = closeTime.split(":").map((n) => parseInt(n, 10) || 0);

  const openMins = openDay * 1440 + oH * 60 + oM;
  const closeMins = closeDay * 1440 + cH * 60 + cM;

  if (openMins < closeMins) {
    return currentMins >= openMins && currentMins < closeMins;
  }
  if (openMins > closeMins) {
    // Wraps around week (e.g. Friday to Monday)
    return currentMins >= openMins || currentMins < closeMins;
  }
  return false;
}

export function isRegistrationCurrentlyOpen(settings: AppSettings): boolean {
  if (!settings.scheduleEnabled) {
    return Boolean(settings.isOpen);
  }

  if (settings.manualOverride === "open") return true;
  if (settings.manualOverride === "closed") return false;

  const { dayOfWeek, hour, minute } = getTaipeiNow();
  const currentMins = dayOfWeek * 1440 + hour * 60 + minute;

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

  return windows.some((w) =>
    isWithinWeeklyWindow(
      currentMins,
      w.openDay,
      w.openTime,
      w.closeDay,
      w.closeTime
    )
  );
}

export async function readDb(): Promise<DatabaseState> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("class_ball_store")
      .select("data")
      .eq("id", "main")
      .single();

    if (!error && data?.data) {
      const state = data.data as Partial<DatabaseState>;
      return {
        ballTypes: state.ballTypes ?? DEFAULT_BALL_TYPES,
        registrations: state.registrations ?? [],
        scheduledEvents: state.scheduledEvents ?? [],
        archives: state.archives ?? [],
        passkeys: state.passkeys ?? [],
        errorLogs: state.errorLogs ?? [],
        settings: { ...DEFAULT_SETTINGS, ...(state.settings ?? {}) },
      };
    }

    const initial = createInitialState();
    await supabase
      .from("class_ball_store")
      .upsert({ id: "main", data: initial, updated_at: new Date().toISOString() });
    return initial;
  }

  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return {
      ballTypes: parsed.ballTypes ?? DEFAULT_BALL_TYPES,
      registrations: parsed.registrations ?? [],
      scheduledEvents: parsed.scheduledEvents ?? [],
      archives: parsed.archives ?? [],
      passkeys: parsed.passkeys ?? [],
      errorLogs: parsed.errorLogs ?? [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    const initial = createInitialState();
    await writeDb(initial);
    return initial;
  }
}

export async function writeDb(state: DatabaseState): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase
      .from("class_ball_store")
      .upsert({ id: "main", data: state, updated_at: new Date().toISOString() });
    if (error) {
      throw new Error(`Supabase write failed: ${error.message}`);
    }
    return;
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(state, null, 2), "utf-8");
}

export async function appendErrorLog(
  source: string,
  err: unknown
): Promise<void> {
  try {
    const db = await readDb();
    const message =
      err instanceof Error ? err.message : String(err || "Unknown error");
    const stack = err instanceof Error ? err.stack : undefined;
    db.errorLogs = [
      {
        id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        source,
        message,
        stack,
        acknowledged: false,
      },
      ...(db.errorLogs || []),
    ].slice(0, 50);
    await writeDb(db);
  } catch {
    // Never throw from error logger
  }
}

export function computeSummary(registrations: DatabaseState["registrations"]): Record<string, number> {
  const summary: Record<string, number> = {};
  for (const reg of registrations) {
    for (const [ballId, qty] of Object.entries(reg.items)) {
      if (qty > 0) {
        summary[ballId] = (summary[ballId] || 0) + qty;
      }
    }
  }
  return summary;
}
