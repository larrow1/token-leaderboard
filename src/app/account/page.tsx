import Link from "next/link";
import { eq, desc } from "drizzle-orm";
import { db } from "@/db/client";
import { ingestRuns, users } from "@/db/schema";
import { getSession } from "@/lib/session";

export default async function AccountPage() {
  const session = await getSession();
  if (!session) return null;

  const [user] = await db
    .select({
      ingestionTokenHash: users.ingestionTokenHash,
      ingestionTokenCreatedAt: users.ingestionTokenCreatedAt,
    })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);

  const recent = await db
    .select()
    .from(ingestRuns)
    .where(eq(ingestRuns.userId, session.userId))
    .orderBy(desc(ingestRuns.startedAt))
    .limit(10);

  const hasToken = Boolean(user?.ingestionTokenHash);

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Your account</h1>
      <p className="mt-2 text-sm text-zinc-500">{session.email}</p>

      <section className="mt-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Ingestion token
        </h2>
        <div className="mt-3 text-sm">
          {hasToken ? (
            <>
              <div>
                <span className="text-zinc-500">Created:</span>{" "}
                {user!.ingestionTokenCreatedAt?.toISOString() ?? "unknown"}
              </div>
              <p className="mt-2 text-zinc-500">
                Rotate or re-issue your token from the Connect page.
              </p>
            </>
          ) : (
            <p className="text-zinc-500">
              No ingestion token yet — visit the Connect page to generate one.
            </p>
          )}
          <Link
            href="/connect"
            className="mt-3 inline-block rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Manage token
          </Link>
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Recent uploads
        </h2>
        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">No uploads yet.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {recent.map((r) => (
              <li
                key={r.id}
                className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-3"
              >
                <span className="text-zinc-500">
                  {r.startedAt.toISOString()}
                </span>
                <span
                  className={
                    r.status === "ok"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : r.status === "running"
                        ? "text-zinc-500"
                        : "text-red-600 dark:text-red-400"
                  }
                >
                  {r.status}
                </span>
                <span className="text-zinc-500 tabular-nums">
                  rcvd {r.messagesReceived}
                </span>
                <span className="text-zinc-500 tabular-nums">
                  +{r.messagesInserted} new
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
