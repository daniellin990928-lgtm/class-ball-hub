import { NextRequest, NextResponse } from "next/server";
import { isRegistrationCurrentlyOpen, readDb, writeDb } from "@/lib/db";
import { Registration } from "@/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const studentId = String(body.studentId || "").trim().toUpperCase();
    const studentName = String(body.studentName || "").trim();
    const note = String(body.note || "").trim().slice(0, 120);
    const rawItems = (body.items || {}) as Record<string, number>;

    if (!studentId || studentId.length < 2 || studentId.length > 20) {
      return NextResponse.json(
        { error: "請輸入正確的學號（2～20 字元）" },
        { status: 400 }
      );
    }

    const db = await readDb();
    const isEn = db.settings.siteLang === "en";

    if (!isRegistrationCurrentlyOpen(db.settings)) {
      return NextResponse.json(
        {
          error: isEn
            ? "Registration is currently closed or locked by the Sports Officer."
            : "目前已超過登記時間或康樂股長已暫停登記",
        },
        { status: 403 }
      );
    }

    const startId = parseInt(db.settings.allowedIdStart || "150314", 10);
    const endId = parseInt(db.settings.allowedIdEnd || "150349", 10);
    const numericId = Number(studentId);
    if (
      !/^\d+$/.test(studentId) ||
      Number.isNaN(numericId) ||
      numericId < startId ||
      numericId > endId
    ) {
      return NextResponse.json(
        {
          error: isEn
            ? `Only student IDs between ${startId} and ${endId} are allowed.`
            : `僅限本班學號 ${startId} ～ ${endId} 登記借球！`,
        },
        { status: 400 }
      );
    }

    const banned = (db.settings.bannedStudentIds || []).map((id) =>
      id.trim().toUpperCase()
    );
    if (banned.includes(studentId)) {
      return NextResponse.json(
        {
          error: isEn
            ? `Student ID ${studentId} has been restricted from borrowing. Please contact the Sports Officer.`
            : `學號 ${studentId} 已被康樂股長暫停借球資格，如有疑問請洽康樂股長。`,
        },
        { status: 403 }
      );
    }

    const ballMap = new Map(db.ballTypes.filter((b) => b.active).map((b) => [b.id, b]));
    const cleanItems: Record<string, number> = {};
    let totalCount = 0;

    for (const [ballId, qty] of Object.entries(rawItems)) {
      const ball = ballMap.get(ballId);
      if (!ball) continue;
      const n = Math.floor(Number(qty) || 0);
      if (n > 0) {
        if (n > ball.maxPerStudent) {
          return NextResponse.json(
            {
              error: isEn
                ? `Max ${ball.maxPerStudent} per student for ${ball.name}.`
                : `「${ball.name}」每人最多只能登記 ${ball.maxPerStudent} ${ball.unit}`,
            },
            { status: 400 }
          );
        }
        cleanItems[ballId] = n;
        totalCount += n;
      }
    }

    if (totalCount === 0) {
      return NextResponse.json(
        {
          error: isEn
            ? "Please select at least one item and quantity."
            : "請至少選擇一項要借的球類與數量",
        },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const existingIdx = db.registrations.findIndex(
      (r) => r.studentId.toUpperCase() === studentId
    );

    let saved: Registration;
    let isUpdate = false;

    if (existingIdx >= 0) {
      isUpdate = true;
      saved = {
        ...db.registrations[existingIdx],
        studentId,
        studentName: studentName || db.registrations[existingIdx].studentName,
        items: cleanItems,
        note,
        updatedAt: now,
      };
      db.registrations[existingIdx] = saved;
    } else {
      saved = {
        id: `reg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        studentId,
        studentName,
        items: cleanItems,
        note,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      };
      db.registrations.unshift(saved);
    }

    await writeDb(db);

    return NextResponse.json({
      ok: true,
      isUpdate,
      registration: saved,
    });
  } catch (err) {
    console.error("POST /api/registrations error:", err);
    const { appendErrorLog } = await import("@/lib/db");
    await appendErrorLog("POST /api/registrations", err);
    return NextResponse.json({ error: "登記失敗，請稍後再試" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const studentId = String(body.studentId || "").trim().toUpperCase();
    if (!studentId) {
      return NextResponse.json({ error: "請提供學號" }, { status: 400 });
    }

    const db = await readDb();
    if (!isRegistrationCurrentlyOpen(db.settings)) {
      return NextResponse.json(
        { error: "目前已截止登記，無法自行取消，請聯絡康樂股長" },
        { status: 403 }
      );
    }

    const before = db.registrations.length;
    db.registrations = db.registrations.filter(
      (r) => r.studentId.toUpperCase() !== studentId
    );

    if (db.registrations.length === before) {
      return NextResponse.json({ error: "找不到此學號的登記紀錄" }, { status: 404 });
    }

    await writeDb(db);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/registrations error:", err);
    return NextResponse.json({ error: "取消失敗，請稍後再試" }, { status: 500 });
  }
}
