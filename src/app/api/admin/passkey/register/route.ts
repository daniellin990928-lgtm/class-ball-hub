import { NextRequest, NextResponse } from "next/server";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import {
  CHALLENGE_COOKIE_NAME,
  createChallengeToken,
  isAdminAuthenticated,
  verifyChallengeToken,
} from "@/lib/auth";
import { readDb, writeDb } from "@/lib/db";

function getRpInfo(req: NextRequest) {
  const rawHost =
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    req.nextUrl.host;
  const host = rawHost.split(",")[0].trim();
  const rawProto =
    req.headers.get("x-forwarded-proto") ||
    (req.nextUrl.protocol === "https:" ? "https" : "http");
  const proto = rawProto.split(",")[0].trim();
  const rpID = host.split(":")[0];
  const origin = `${proto}://${host}`;
  return { rpID, origin };
}

export async function GET(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const db = await readDb();
  if ((db.passkeys || []).length > 0) {
    return NextResponse.json(
      { error: "目前已有一組密碼金鑰，請先刪除舊的金鑰後再建立新的 (Only one Passkey allowed; delete existing first)" },
      { status: 409 }
    );
  }
  const { rpID } = getRpInfo(req);

  const options = await generateRegistrationOptions({
    rpName: db.settings.className || "Class Ball Hub",
    rpID,
    userName: "康樂股長 (Admin)",
    attestationType: "none",
    excludeCredentials: (db.passkeys || []).map((pk) => ({
      id: pk.id,
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
  });

  const res = NextResponse.json(options);
  res.cookies.set(
    CHALLENGE_COOKIE_NAME,
    createChallengeToken(options.challenge),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 300,
    }
  );
  return res;
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const challengeToken = req.cookies.get(CHALLENGE_COOKIE_NAME)?.value;
  const expectedChallenge = verifyChallengeToken(challengeToken);
  if (!expectedChallenge) {
    return NextResponse.json(
      { error: "驗證逾時，請重新點擊綁定" },
      { status: 400 }
    );
  }

  const body = await req.json();
  const response = body.response as RegistrationResponseJSON;
  const deviceName = String(body.deviceName || "我的裝置").trim().slice(0, 40);
  const { rpID, origin } = getRpInfo(req);

  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
  });

  if (!verification.verified || !verification.registrationInfo) {
    return NextResponse.json(
      { error: "密碼金鑰驗證失敗" },
      { status: 400 }
    );
  }

  const { credential } = verification.registrationInfo;
  const db = await readDb();
  db.passkeys = db.passkeys || [];
  if (db.passkeys.length > 0) {
    return NextResponse.json(
      { error: "目前已有一組密碼金鑰，請先刪除舊的金鑰後再建立新的 (Only one Passkey allowed; delete existing first)" },
      { status: 409 }
    );
  }
  db.passkeys.push({
    id: credential.id,
    publicKey: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter,
    transports: credential.transports,
    deviceName,
    createdAt: new Date().toISOString(),
  });
  await writeDb(db);

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(CHALLENGE_COOKIE_NAME);
  return res;
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登入" }, { status: 401 });
  }

  const body = await req.json();
  const id = String(body.id || "");
  const db = await readDb();
  db.passkeys = (db.passkeys || []).filter((pk) => pk.id !== id);
  await writeDb(db);
  return NextResponse.json({ ok: true });
}
