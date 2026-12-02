import { cookies } from "next/headers";
import crypto from "crypto";

const COOKIE_NAME = "ball_admin_session";

function getSecret(): string {
  return process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || "class-ball-hub-secret-2026";
}

export function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "1234";
}

export function createAdminToken(): string {
  const payload = `admin:${Date.now()}`;
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const lastDot = token.lastIndexOf(".");
  if (lastDot === -1) return false;
  const payload = token.slice(0, lastDot);
  const sig = token.slice(lastDot + 1);
  const expected = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifyAdminToken(token);
}

export const ADMIN_COOKIE_NAME = COOKIE_NAME;
export const CHALLENGE_COOKIE_NAME = "ball_webauthn_challenge";

export function createChallengeToken(challenge: string): string {
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(challenge)
    .digest("hex");
  return `${challenge}.${sig}`;
}

export function verifyChallengeToken(token: string | undefined): string | null {
  if (!token) return null;
  const lastDot = token.lastIndexOf(".");
  if (lastDot === -1) return null;
  const challenge = token.slice(0, lastDot);
  const sig = token.slice(lastDot + 1);
  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(challenge)
    .digest("hex");
  try {
    if (crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return challenge;
    }
    return null;
  } catch {
    return null;
  }
}
