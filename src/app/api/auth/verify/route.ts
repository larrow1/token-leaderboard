import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { magicLinkRedemptions, users } from "@/db/schema";
import {
  isAllowedEmail,
  setSession,
  verifyMagicLinkToken,
} from "@/lib/session";

function loginRedirect(req: NextRequest, error: string) {
  return NextResponse.redirect(new URL(`/login?error=${error}`, req.url));
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  if (!token) return loginRedirect(req, "missing");

  const claims = await verifyMagicLinkToken(token);
  if (!claims) return loginRedirect(req, "expired");
  if (!isAllowedEmail(claims.email)) return loginRedirect(req, "denied");

  const inserted = await db
    .insert(magicLinkRedemptions)
    .values({ jti: claims.jti, email: claims.email })
    .onConflictDoNothing({ target: magicLinkRedemptions.jti })
    .returning({ jti: magicLinkRedemptions.jti });

  if (inserted.length === 0) return loginRedirect(req, "used");

  let [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, claims.email))
    .limit(1);
  if (!user) {
    [user] = await db.insert(users).values({ email: claims.email }).returning();
  }

  await setSession({ userId: user.id, email: user.email });
  return NextResponse.redirect(new URL("/", req.url));
}
