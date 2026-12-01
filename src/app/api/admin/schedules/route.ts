import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/db";
import { ScheduledEvent } from "@/types";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const body = await req.json();
  const title = String(body.title || "").trim();
  const targetDate = String(body.targetDate || "").trim();
  const note = String(body.note || "").trim();
  const autoNotify = body.autoNotify !== false;
  const rawItems = (body.items || {}) as Record<string, number>;

  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    return NextResponse.json(
      { error: "請填寫活動/考試名稱與正確日期 (YYYY-MM-DD)" },
      { status: 400 }
    );
  }

  const cleanItems: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawItems)) {
    const n = Math.floor(Number(v) || 0);
    if (n > 0) cleanItems[k] = n;
  }

  const db = await readDb();
  const newEvent: ScheduledEvent = {
    id: `sched_${Date.now()}`,
    title,
    targetDate,
    items: cleanItems,
    note,
    isCompleted: false,
    autoNotify,
    createdAt: new Date().toISOString(),
  };

  db.scheduledEvents.push(newEvent);
  db.scheduledEvents.sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  await writeDb(db);

  return NextResponse.json({ ok: true, event: newEvent });
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const body = await req.json();
  const id = String(body.id || "");
  const db = await readDb();

  db.scheduledEvents = db.scheduledEvents.map((ev) => {
    if (ev.id !== id) return ev;
    return {
      ...ev,
      isCompleted:
        body.isCompleted !== undefined ? Boolean(body.isCompleted) : ev.isCompleted,
      title: body.title !== undefined ? String(body.title).trim() : ev.title,
      targetDate:
        body.targetDate !== undefined ? String(body.targetDate).trim() : ev.targetDate,
      note: body.note !== undefined ? String(body.note).trim() : ev.note,
    };
  });

  await writeDb(db);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const body = await req.json();
  const id = String(body.id || "");
  const db = await readDb();
  db.scheduledEvents = db.scheduledEvents.filter((ev) => ev.id !== id);
  await writeDb(db);
  return NextResponse.json({ ok: true });
}
