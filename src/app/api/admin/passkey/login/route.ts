import { NextRequest, NextResponse } from "next/server";
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import type { AuthenticationResponseJSON, AuthenticatorTransport } from "@simplewebauthn/server";
import {
  ADMIN_COOKIE_NAME,
  CHALLENGE_COOKIE_NAME,
  createAdminToken,
  createChallengeToken,
  verifyChallengeToken,
} from "@/lib/auth";
import { readDb, writeDb } from "@/lib/db";

export const dynamic = "force-dynamic";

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
  const db = await readDb();
  const passkeys = db.passkeys || [];
  const siteLang = db.settings.siteLang || "zh";
  if (passkeys.length === 0) {
    return NextResponse.json({ hasPasskeys: false, siteLang });
  }

  const { rpID } = getRpInfo(req);
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "preferred",
    allowCredentials: passkeys.map((pk) => ({
      id: pk.id,
      transports: pk.transports as AuthenticatorTransport[] | undefined,
    })),
  });

  const res = NextResponse.json({ hasPasskeys: true, siteLang, options });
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
  const challengeToken = req.cookies.get(CHALLENGE_COOKIE_NAME)?.value;
  const expectedChallenge = verifyChallengeToken(challengeToken);
  if (!expectedChallenge) {
    return NextResponse.json(
      { error: "驗證逾時，請重試" },
      { status: 400 }
    );
  }

  const body = await req.json();
  const response = body.response as AuthenticationResponseJSON;
  const db = await readDb();
  const passkey = (db.passkeys || []).find((pk) => pk.id === response.id);

  if (!passkey) {
    return NextResponse.json(
      { error: "找不到對應的密碼金鑰" },
      { status: 401 }
    );
  }

  const { rpID, origin } = getRpInfo(req);

  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: passkey.id,
      publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64url")),
      counter: passkey.counter,
      transports: passkey.transports as AuthenticatorTransport[] | undefined,
    },
  });

  if (!verification.verified) {
    return NextResponse.json(
      { error: "密碼金鑰驗證失敗" },
      { status: 401 }
    );
  }

  passkey.counter = verification.authenticationInfo.newCounter;
  await writeDb(db);

  const token = createAdminToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(CHALLENGE_COOKIE_NAME);
  res.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
