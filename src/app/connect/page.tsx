import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { getSession } from "@/lib/session";
import { TokenManager } from "./TokenManager";

export default async function ConnectPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [user] = await db
    .select({
      ingestionTokenHash: users.ingestionTokenHash,
      ingestionTokenCreatedAt: users.ingestionTokenCreatedAt,
    })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);

  const hasToken = Boolean(user?.ingestionTokenHash);

  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  const appUrl = `${proto}://${host}`;

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Connect Claude Code usage</h1>
      <p className="mt-2 text-sm text-zinc-500">
        This leaderboard reads <strong>only</strong> the token counts from your
        local Claude Code logs. Generate an ingestion token below, then run the
        uploader CLI on each machine where you use Claude Code.
      </p>

      <section className="mt-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Ingestion token
        </h2>
        <p className="mt-2 text-sm text-zinc-500">
          {hasToken
            ? `A token already exists (created ${user!.ingestionTokenCreatedAt?.toISOString().slice(0, 10) ?? "unknown"}). Rotating issues a new token and immediately invalidates the old one.`
            : "You don't have a token yet. Generate one to get started."}
        </p>
        <div className="mt-4">
          <TokenManager hasToken={hasToken} appUrl={appUrl} />
        </div>
      </section>

      <h2 className="mt-10 text-base font-semibold">Privacy</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-500">
        <li>
          The CLI extracts only{" "}
          <code>{`{messageUuid, sessionId, timestamp, model, usage}`}</code>{" "}
          from each assistant message in your local JSONL logs.
        </li>
        <li>
          Prompts, responses, file paths, git branches, and project names are{" "}
          <strong>never</strong> uploaded.
        </li>
        <li>
          The token is stored as a SHA-256 hash; the plaintext only exists
          briefly on the page above and on your machine.
        </li>
      </ul>
    </main>
  );
}
