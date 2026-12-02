export type AdminLang = "zh" | "en";

export const ADMIN_I18N = {
  zh: {
    // Login
    adminTitle: "康樂股長管理後台",
    passwordHint: "請輸入管理密碼（預設為 1234）",
    passwordPlaceholder: "輸入管理密碼",
    loginBtn: "登入後台",
    passkeyLoginBtn: "使用密碼金鑰登入（Face ID / 指紋）",
    passkeyNotBound: "尚未綁定密碼金鑰，請先用密碼登入後於後台綁定",
    backToStudent: "返回同學登記頁",
    verifying: "驗證管理員權限中...",

    // Topbar
    consoleTitle: "康樂股長控制台",
    openBadge: "● 登記開放中",
    closedBadge: "● 已暫停登記",
    frontendBtn: "前台",
    logoutBtn: "登出",
    langToggle: "EN",

    // Lock banner
    lockedBannerTitle: "系統目前已手動鎖定：",
    lockedBannerDesc: "同學前台目前無法新增、修改或取消借球登記。",
    unlockBtn: "解除鎖定（開放登記）",
    lockSystemBtn: "暫停借球（鎖系統）",
    unlockSystemBtn: "開放借球（解鎖）",

    // Tabs
    tabOverview: "本週借球總覽",
    tabSchedules: "預約排程",
    tabLine: "群組通知 / iPhone 捷徑",
    tabBalls: "球類、金鑰與歸檔",

    // Overview
    weeklyTotalTitle: "本週需借球總數",
    copyListBtn: "複製借球清單",
    resetBtn: "確認借球並洗掉紀錄",
    fixedSectionTitle: "固定每堂課必借設定（常駐保留）",
    saveFixedBtn: "儲存固定借球",
    fixedDesc:
      "設定每堂課固定要借的基本球數（例如：固定每堂課 4 顆籃球）。即使按「洗掉紀錄」清空同學名單，這裡的固定數量依然會保留，同學前台也會看到已被預約的數量！",
    studentRegTitle: "同學登記明細",
    markAllBorrowed: "全部標記已借出",
    markAllReturned: "全部標記已歸還",
    noRegs:
      "目前尚無同學登記借球。您可以到「群組通知 / iPhone 捷徑」複製或自動發送提醒到班級群組！",
    statusPending: "待借出",
    statusBorrowed: "已借出",
    statusReturned: "已歸還",
    banBtn: "Ban",

    // Blacklist
    blacklistTitle: "黑名單管理（禁止借球學號）",
    allowedRange: "本班允許學號：",
    banPlaceholder: "輸入要封鎖的學號（例如：150320）",
    addBanBtn: "加入黑名單",
    noBanned: "目前沒有被封鎖的學號。",
    unbanBtn: "解除",

    // Passkey management
    passkeyTitle: "🔑 密碼金鑰登入管理（Passkey / Face ID / 指紋）",
    passkeyDesc:
      "綁定後，下次打開康樂後台即可直接用 iPhone Face ID、Touch ID 或電腦指紋一鍵登入，免輸入密碼。",
    passkeyDevicePlaceholder: "裝置名稱（例如：我的 iPhone）",
    bindPasskeyBtn: "綁定此裝置密碼金鑰",
    noPasskeys: "尚未綁定任何密碼金鑰。",
    removePasskeyBtn: "移除",

    // Modals
    resetModalTitle: "確認借球並洗掉本週紀錄？",
    resetModalCancel: "取消",
    resetModalConfirm: "確認借球並清空重來",
    todayPopupTitle: "今日預約排程跳出提醒！",
    acknowledgeBtn: "我知道了",
    markAllHandledBtn: "全部標記為已處理",
  },
  en: {
    // Login
    adminTitle: "Sports Officer Admin",
    passwordHint: "Enter admin password (default: 1234)",
    passwordPlaceholder: "Enter password",
    loginBtn: "Sign In",
    passkeyLoginBtn: "Sign in with Passkey (Face ID / Touch ID)",
    passkeyNotBound: "No passkey bound yet. Sign in with password first to bind one.",
    backToStudent: "Back to Student Portal",
    verifying: "Verifying admin session...",

    // Topbar
    consoleTitle: "Admin Console",
    openBadge: "● Open",
    closedBadge: "● Locked",
    frontendBtn: "Portal",
    logoutBtn: "Logout",
    langToggle: "中文",

    // Lock banner
    lockedBannerTitle: "System is manually locked:",
    lockedBannerDesc:
      "Students cannot create, edit, or cancel requests right now.",
    unlockBtn: "Unlock (Open)",
    lockSystemBtn: "Lock System",
    unlockSystemBtn: "Unlock System",

    // Tabs
    tabOverview: "Weekly Overview",
    tabSchedules: "Schedules",
    tabLine: "Group Notify / Shortcuts",
    tabBalls: "Balls, Passkeys & Archive",

    // Overview
    weeklyTotalTitle: "Total Balls Needed This Week",
    copyListBtn: "Copy Borrow List",
    resetBtn: "Confirm Borrow & Reset",
    fixedSectionTitle: "Fixed Per-Class Equipment (Persistent)",
    saveFixedBtn: "Save Fixed Items",
    fixedDesc:
      "Set baseline equipment needed every class (e.g., 4 basketballs). These remain even after resetting student registrations, and students will see them as already reserved.",
    studentRegTitle: "Student Registrations",
    markAllBorrowed: "Mark All Borrowed",
    markAllReturned: "Mark All Returned",
    noRegs:
      "No student registrations yet. Share the link or trigger your iPhone Shortcut in the Group Notify tab!",
    statusPending: "Pending",
    statusBorrowed: "Borrowed",
    statusReturned: "Returned",
    banBtn: "Ban",

    // Blacklist
    blacklistTitle: "Blacklist (Banned Student IDs)",
    allowedRange: "Allowed ID Range:",
    banPlaceholder: "Enter student ID to ban (e.g. 150320)",
    addBanBtn: "Ban ID",
    noBanned: "No banned student IDs.",
    unbanBtn: "Unban",

    // Passkey management
    passkeyTitle: "🔑 Passkey Login (Face ID / Touch ID / Windows Hello)",
    passkeyDesc:
      "Bind a Passkey on your phone or computer so you can sign in instantly with biometrics instead of typing a password.",
    passkeyDevicePlaceholder: "Device name (e.g. My iPhone)",
    bindPasskeyBtn: "Bind Passkey on This Device",
    noPasskeys: "No passkeys bound yet.",
    removePasskeyBtn: "Remove",

    // Modals
    resetModalTitle: "Confirm Borrow & Clear Weekly Records?",
    resetModalCancel: "Cancel",
    resetModalConfirm: "Archive & Clear All",
    todayPopupTitle: "Today's Scheduled Event Reminder!",
    acknowledgeBtn: "Got it",
    markAllHandledBtn: "Mark All Handled",
  },
} as const;

export const STUDENT_I18N = {
  zh: {
    loading: "載入班級借球資料中...",
    scheduleLabel: "時段：",
    manualOpen: "康樂股長手動開放中",
    openBadge: "● 開放登記中",
    closedBadge: "● 已截止登記",
    adminBtn: "康樂後台",
    todayScheduleTitle: "今日特別排程",
    lockedMsg:
      "🔒 康樂股長目前已暫停借球登記（系統鎖定中），如需臨時借球請直接私訊康樂股長。",
    scheduleClosedMsg:
      "目前已超過本週登記時段，如需臨時補登記請直接私訊康樂股長。",
    step1Title: "1. 輸入學號登記 / 查詢",
    hasExistingBadge: "已有本週登記紀錄",
    studentIdLabel: "學號（限定",
    studentIdPlaceholder: "例如：",
    lookupBtn: "查詢",
    studentNameLabel: "姓名或暱稱（選填）",
    studentNamePlaceholder: "方便康樂股長辨識",
    summaryTitle: "📊 目前全班已被預約總覽",
    totalStudentsPrefix: "共",
    totalStudentsSuffix: "位同學已登記",
    includesFixed: "（已含每堂固定必借）",
    fixedShort: "固定",
    studentShort: "同學",
    step2Title: "2. 選擇要借的球類與數量",
    selectedTotal: "已選總數：",
    bookedBadge: "已被預約",
    maxPerStudent: "每人上限",
    currentlyBooked: "目前已被預約",
    noteLabel: "備註（選填，例如：要帶比賽用球、哪一節課要用）",
    notePlaceholder: "有特殊需求可寫在這裡",
    submittingBtn: "送出中...",
    updateBtn: "更新我的借球登記",
    submitBtn: "送出借球登記",
    cancelBtn: "取消登記",
  },
  en: {
    loading: "Loading class equipment...",
    scheduleLabel: "Window: ",
    manualOpen: "Manually opened by Officer",
    openBadge: "● Open",
    closedBadge: "● Closed",
    adminBtn: "Admin",
    todayScheduleTitle: "Today's Special Schedule",
    lockedMsg:
      "🔒 Borrowing is currently paused (system locked) by the Sports Officer.",
    scheduleClosedMsg:
      "Registration window is closed. Contact the Sports Officer for urgent requests.",
    step1Title: "1. Student ID & Lookup",
    hasExistingBadge: "Existing Record Found",
    studentIdLabel: "Student ID (Range",
    studentIdPlaceholder: "e.g. ",
    lookupBtn: "Lookup",
    studentNameLabel: "Name / Nickname (Optional)",
    studentNamePlaceholder: "Helps the officer identify you",
    summaryTitle: "📊 Class Reservations Overview",
    totalStudentsPrefix: "",
    totalStudentsSuffix: "students registered",
    includesFixed: " (includes fixed per-class items)",
    fixedShort: "Fixed",
    studentShort: "Students",
    step2Title: "2. Select Equipment & Quantity",
    selectedTotal: "Selected: ",
    bookedBadge: "Reserved",
    maxPerStudent: "Max",
    currentlyBooked: "Currently reserved",
    noteLabel: "Note (Optional, e.g. match ball, specific class period)",
    notePlaceholder: "Any special requests",
    submittingBtn: "Submitting...",
    updateBtn: "Update My Reservation",
    submitBtn: "Submit Reservation",
    cancelBtn: "Cancel Reservation",
  },
} as const;

