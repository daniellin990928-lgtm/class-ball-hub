import { NextRequest, NextResponse } from "next/server";
import { appendErrorLog } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const source = String(body.source || "client").slice(0, 60);
    const message = String(body.message || "Unknown client error").slice(0, 1000);
    const stack = body.stack ? String(body.stack).slice(0, 2000) : undefined;

    await appendErrorLog(source, Object.assign(new Error(message), { stack }));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
