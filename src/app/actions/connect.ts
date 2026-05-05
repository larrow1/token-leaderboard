"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { getSession } from "@/lib/session";
import { generateIngestionToken } from "@/lib/tokens";

export type GenerateState =
  | null
  | { ok: true; token: string }
  | { ok: false; error: string };

export async function generateTokenAction(
  _prev: GenerateState,
  _formData: FormData,
): Promise<GenerateState> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Not signed in." };

  const { plain, hash } = generateIngestionToken();
  await db
    .update(users)
    .set({ ingestionTokenHash: hash, ingestionTokenCreatedAt: new Date() })
    .where(eq(users.id, session.userId));

  return { ok: true, token: plain };
}
