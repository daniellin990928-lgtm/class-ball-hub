# 🏀 班級康樂借球登記系統 (Class Ball Hub)

專為班級康樂股長設計的借球統計與 **LINE 班級群組自動推播**網站！同學只需輸入學號即可登記每週想借的球類，康樂股長一鍵統計總數、一鍵洗掉紀錄重來，還能預先排程考試／活動用球，並在每週固定時間自動推播連結到 LINE 群組。

## ✨ 核心功能

1. **同學登記前台 (`/`)**：
   - 輸入學號即可登記多種球類與數量（籃球、排球、羽球、桌球、足球、躲避球，皆可自訂）。
   - 支援以學號查詢、修改或取消自己的登記，避免重複登記。
   - 即時顯示全班目前已登記總數與今日排程公告。
2. **康樂股長後台 (`/admin`，預設密碼 `1234`)**：
   - **借球總覽 & 一鍵洗掉重來**：自動加總各球類數量、一鍵複製借球清單、標記已借出/已歸還；按下「**確認借球並洗掉紀錄**」後會自動歸檔並清空當週列表，方便下一輪重新登記。
   - **預約排程 / 考試用球**：可預先設定特定日期（如週五或某月某日考試）要借的球數，到了當天打開後台會**自動跳出提醒視窗**，並同步顯示於 LINE 提醒中。
   - **LINE 群組自動推播**：串接 LINE Messaging API 官方帳號，支援每週固定星期與時間自動推播 Flex Message 卡片到班級群組，並提供一鍵複製公告文案備案。

## 🚀 本地啟動

```bash
npm install
npm run dev
```

開啟 `http://localhost:3000`（前台）與 `http://localhost:3000/admin`（後台，預設密碼 `1234`）。

## 🤖 串接 LINE 官方帳號群組推播

1. 前往 [LINE Developers Console](https://developers.line.biz/) 建立一個 **Messaging API** Channel。
2. 取得 `Channel access token` 與 `Channel secret`，填入部署環境變數 `LINE_CHANNEL_ACCESS_TOKEN` 與 `LINE_CHANNEL_SECRET`。
3. 部署到 Vercel（內建 `vercel.json` 每小時檢查一次台灣時間是否到達您設定的每週推播時段）或任何 Node.js 主機。
4. 在 LINE Developers 後台開啟 **Use webhook**，並將 Webhook URL 設為：
   `https://你的網址/api/line/webhook`
5. 將您的 LINE 官方帳號 Bot 邀請進**班級群組**（或在群組裡輸入 `!綁定群組`），系統就會自動記住群組 ID！

## 🗄️ 資料儲存（本機 / Supabase 雙模式）

- **本機開發**：無須設定任何資料庫，會自動儲存於 `data/db.json`。
- **雲端部署（推薦 Vercel + Supabase）**：於 Supabase SQL Editor 執行 `supabase/schema.sql`，並設定 `NEXT_PUBLIC_SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY` 環境變數即可。
