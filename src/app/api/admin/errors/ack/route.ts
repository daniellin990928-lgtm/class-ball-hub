import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/db";

export async function POST() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await readDb();
  db.errorLogs = (db.errorLogs || []).map((e) => ({
    ...e,
    acknowledged: true,
  }));
  await writeDb(db);
  return NextResponse.json({ ok: true });
}
