import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { computeSummary, readDb, writeDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const note = String(body.note || "康樂股長確認借球並重置").trim();

  const db = await readDb();

  if (db.registrations.length > 0) {
    const archive = {
      id: `arch_${Date.now()}`,
      archivedAt: new Date().toISOString(),
      totalRegistrations: db.registrations.length,
      summary: computeSummary(db.registrations),
      registrations: db.registrations,
      note,
    };
    db.archives = [archive, ...db.archives].slice(0, 30);
  }

  // Wash / clear all current registrations for the next round
  db.registrations = [];
  await writeDb(db);

  return NextResponse.json({ ok: true, cleared: true });
}
