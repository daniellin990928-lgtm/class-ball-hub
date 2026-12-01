import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/db";
import { BallType } from "@/types";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const body = await req.json();
  const name = String(body.name || "").trim();
  const emoji = String(body.emoji || "⚽").trim();
  const unit = String(body.unit || "顆").trim();
  const maxPerStudent = Math.max(1, Math.min(20, Number(body.maxPerStudent) || 2));
  const totalStock = Math.max(1, Math.min(100, Number(body.totalStock) || 10));

  if (!name) {
    return NextResponse.json({ error: "請輸入球類名稱" }, { status: 400 });
  }

  const db = await readDb();
  const newBall: BallType = {
    id: `ball_${Date.now()}`,
    name,
    emoji,
    unit,
    maxPerStudent,
    totalStock,
    active: true,
    sortOrder: db.ballTypes.length + 1,
  };

  db.ballTypes.push(newBall);
  await writeDb(db);
  return NextResponse.json({ ok: true, ball: newBall });
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const body = await req.json();
  const id = String(body.id || "");
  const db = await readDb();

  db.ballTypes = db.ballTypes.map((b) => {
    if (b.id !== id) return b;
    return {
      ...b,
      name: body.name !== undefined ? String(body.name).trim() : b.name,
      emoji: body.emoji !== undefined ? String(body.emoji).trim() : b.emoji,
      unit: body.unit !== undefined ? String(body.unit).trim() : b.unit,
      maxPerStudent:
        body.maxPerStudent !== undefined
          ? Math.max(1, Number(body.maxPerStudent) || 1)
          : b.maxPerStudent,
      totalStock:
        body.totalStock !== undefined
          ? Math.max(1, Number(body.totalStock) || 1)
          : b.totalStock,
      active: body.active !== undefined ? Boolean(body.active) : b.active,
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
  db.ballTypes = db.ballTypes.filter((b) => b.id !== id);
  await writeDb(db);
  return NextResponse.json({ ok: true });
}
