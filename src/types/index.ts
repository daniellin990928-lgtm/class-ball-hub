export interface BallType {
  id: string;
  name: string;
  emoji: string;
  unit: string;
  maxPerStudent: number;
  totalStock: number;
  active: boolean;
  sortOrder: number;
}

export type RegistrationStatus = "pending" | "borrowed" | "returned";

export interface Registration {
  id: string;
  studentId: string;
  studentName: string;
  items: Record<string, number>; // ballId -> quantity
  note: string;
  status: RegistrationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledEvent {
  id: string;
  title: string;
  targetDate: string; // YYYY-MM-DD in Asia/Taipei
  items: Record<string, number>; // ballId -> quantity
  note: string;
  isCompleted: boolean;
  autoNotify: boolean;
  createdAt: string;
}

export interface BorrowArchive {
  id: string;
  archivedAt: string;
  totalRegistrations: number;
  summary: Record<string, number>;
  registrations: Registration[];
  note: string;
}

export interface PopupMediaItem {
  id: string;
  type: "image" | "video";
  url: string;
}

export interface PopupNoticeConfig {
  enabled: boolean;
  title: string;
  message: string;
  mediaType: "none" | "image" | "video";
  mediaUrl: string;
  mediaItems?: PopupMediaItem[];
  requireCompletion: boolean;
  requireVideoEnd: boolean;
  minReadSeconds: number;
}

export interface ScheduleWindow {
  id: string;
  openDay: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  openTime: string; // HH:mm
  closeDay: number;
  closeTime: string; // HH:mm
}

export interface AppSettings {
  className: string;
  isOpen: boolean;
  scheduleEnabled: boolean;
  openDay: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  openTime: string; // HH:mm
  closeDay: number;
  closeTime: string; // HH:mm
  scheduleWindows?: ScheduleWindow[];
  manualOverride?: "auto" | "open" | "closed";
  lineNotifyDay: number; // 0-6
  lineNotifyTime: string; // HH:mm
  lineGroupId: string;
  lineMessageTemplate: string;
  siteUrl: string;
  lastNotifiedAt: string | null;
  announcement: string;
  fixedItems: Record<string, number>;
  fixedNote: string;
  allowedIdStart: string;
  allowedIdEnd: string;
  bannedStudentIds: string[];
  siteLang: "zh" | "en";
  popupNotice?: PopupNoticeConfig;
}

export interface PasskeyCredential {
  id: string;
  publicKey: string; // base64url
  counter: number;
  transports?: string[];
  deviceName: string;
  createdAt: string;
}

export interface ErrorLogEntry {
  id: string;
  timestamp: string;
  source: string;
  message: string;
  stack?: string;
  acknowledged: boolean;
}

export interface DatabaseState {
  ballTypes: BallType[];
  registrations: Registration[];
  scheduledEvents: ScheduledEvent[];
  archives: BorrowArchive[];
  passkeys: PasskeyCredential[];
  errorLogs: ErrorLogEntry[];
  settings: AppSettings;
}
