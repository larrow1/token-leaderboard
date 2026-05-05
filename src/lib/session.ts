import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

const COOKIE_NAME = "tl_session";
const ALG = "HS256";
const ONE_WEEK = 60 * 60 * 24 * 7;
const MAGIC_AUDIENCE = "tl_magic";
const MAGIC_TTL = "15m";

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(s);
}

export type Session = { userId: string; email: string };

export async function setSession(session: Session): Promise<void> {
  const token = await new SignJWT(session)
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(`${ONE_WEEK}s`)
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_WEEK,
  });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: [ALG] });
    if (typeof payload.userId !== "string" || typeof payload.email !== "string") {
      return null;
    }
    return { userId: payload.userId, email: payload.email };
  } catch {
    return null;
  }
}

export async function signMagicLinkToken(email: string): Promise<{
  token: string;
  jti: string;
}> {
  const jti = randomUUID();
  const token = await new SignJWT({ email, jti })
    .setProtectedHeader({ alg: ALG })
    .setAudience(MAGIC_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(MAGIC_TTL)
    .setJti(jti)
    .sign(secret());
  return { token, jti };
}

export type MagicLinkClaims = { email: string; jti: string };

export async function verifyMagicLinkToken(
  token: string,
): Promise<MagicLinkClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), {
      algorithms: [ALG],
      audience: MAGIC_AUDIENCE,
    });
    if (typeof payload.email !== "string" || typeof payload.jti !== "string") {
      return null;
    }
    return { email: payload.email, jti: payload.jti };
  } catch {
    return null;
  }
}

export function isAllowedEmail(email: string): boolean {
  const list = (process.env.ALLOWED_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}
