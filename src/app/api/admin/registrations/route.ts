import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/db";
import { RegistrationStatus } from "@/types";

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const body = await req.json();
  const status = body.status as RegistrationStatus;
  if (!["pending", "borrowed", "returned"].includes(status)) {
    return NextResponse.json({ error: "無效的狀態" }, { status: 400 });
  }

  const db = await readDb();
  const now = new Date().toISOString();

  if (body.applyAll) {
    db.registrations = db.registrations.map((r) => ({
      ...r,
      status,
      updatedAt: now,
    }));
  } else if (body.id) {
    db.registrations = db.registrations.map((r) =>
      r.id === body.id ? { ...r, status, updatedAt: now } : r
    );
  }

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
  db.registrations = db.registrations.filter((r) => r.id !== id);
  await writeDb(db);
  return NextResponse.json({ ok: true });
}
