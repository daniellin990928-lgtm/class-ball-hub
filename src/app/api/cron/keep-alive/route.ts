import { NextResponse } from "next/server";
import { readDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await readDb();
    return NextResponse.json({
      ok: true,
      pingedAt: new Date().toISOString(),
      ballTypesCount: db.ballTypes.length,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Ping failed" },
      { status: 500 }
    );
  }
}
