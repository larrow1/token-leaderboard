import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { ingestRuns, ingestedMessages, users } from "@/db/schema";
import { hashToken } from "@/lib/tokens";

const messageSchema = z.object({
  messageUuid: z.string().min(1).max(128),
  sessionId: z.string().max(128).nullable().optional(),
  timestamp: z.string().min(1),
  model: z.string().max(128).default(""),
  serviceTier: z.string().max(64).default(""),
  inputTokens: z.number().int().nonnegative().default(0),
  cacheCreationInputTokens: z.number().int().nonnegative().default(0),
  cacheReadInputTokens: z.number().int().nonnegative().default(0),
  outputTokens: z.number().int().nonnegative().default(0),
});

const bodySchema = z.object({
  messages: z.array(messageSchema).max(2000),
});

function unauthorized() {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

async function authenticate(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const tokenHash = hashToken(m[1].trim());
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.ingestionTokenHash, tokenHash))
    .limit(1);
  return user ?? null;
}

export async function POST(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) return unauthorized();

  let parsed;
  try {
    const json = await req.json();
    parsed = bodySchema.parse(json);
  } catch (err) {
    return NextResponse.json(
      {
        error: "bad_request",
        detail: err instanceof Error ? err.message : "invalid body",
      },
      { status: 400 },
    );
  }

  const [run] = await db
    .insert(ingestRuns)
    .values({
      userId: user.id,
      status: "running",
      messagesReceived: parsed.messages.length,
    })
    .returning();

  let inserted = 0;
  try {
    for (const msg of parsed.messages) {
      const ts = new Date(msg.timestamp);
      if (Number.isNaN(ts.getTime())) continue;
      const result = await db
        .insert(ingestedMessages)
        .values({
          userId: user.id,
          messageUuid: msg.messageUuid,
          sessionId: msg.sessionId ?? null,
          timestamp: ts,
          model: msg.model,
          serviceTier: msg.serviceTier,
          inputTokens: msg.inputTokens,
          cacheCreationInputTokens: msg.cacheCreationInputTokens,
          cacheReadInputTokens: msg.cacheReadInputTokens,
          outputTokens: msg.outputTokens,
        })
        .onConflictDoNothing({
          target: [ingestedMessages.userId, ingestedMessages.messageUuid],
        })
        .returning({ id: ingestedMessages.id });
      if (result.length > 0) inserted += 1;
    }

    await db
      .update(ingestRuns)
      .set({
        endedAt: new Date(),
        status: "ok",
        messagesInserted: inserted,
      })
      .where(eq(ingestRuns.id, run.id));

    return NextResponse.json({
      ok: true,
      received: parsed.messages.length,
      inserted,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(ingestRuns)
      .set({ endedAt: new Date(), status: "error", error: message })
      .where(eq(ingestRuns.id, run.id));
    return NextResponse.json(
      { error: "ingest_failed", detail: message },
      { status: 500 },
    );
  }
}
