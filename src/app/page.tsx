import Link from "next/link";
import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import { getSession } from "@/lib/session";
import { startOfMonthUtc } from "@/lib/dates";

type Row = {
  user_id: string;
  email: string;
  display_name: string | null;
  total_tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  message_count: number;
  active_days: number;
  earliest_ts: Date | null;
  last_ingested_at: Date | null;
};

type WindowKey = "month" | "30d" | "all";

const WINDOWS: { key: WindowKey; label: string }[] = [
  { key: "month", label: "This month" },
  { key: "30d", label: "Last 30 days" },
  { key: "all", label: "All time" },
];

function parseWindow(value: string | undefined): WindowKey {
  if (value === "30d" || value === "all" || value === "month") return value;
  return "month";
}

function windowStart(key: WindowKey): Date | null {
  if (key === "all") return null;
  if (key === "30d") {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 30);
    return d;
  }
  return startOfMonthUtc();
}

async function loadLeaderboard(filterStart: Date | null): Promise<Row[]> {
  const dateFilter: SQL = filterStart
    ? sql`AND m.timestamp >= ${filterStart.toISOString()}`
    : sql``;

  const result = await db.execute<Row>(sql`
    SELECT
      u.id AS user_id,
      u.email,
      u.display_name,
      COALESCE(SUM(m.input_tokens), 0)::bigint AS input_tokens,
      COALESCE(SUM(m.cache_creation_input_tokens), 0)::bigint AS cache_creation_tokens,
      COALESCE(SUM(m.cache_read_input_tokens), 0)::bigint AS cache_read_tokens,
      COALESCE(SUM(m.output_tokens), 0)::bigint AS output_tokens,
      COALESCE(SUM(
        m.input_tokens
        + m.cache_creation_input_tokens
        + m.cache_read_input_tokens
        + m.output_tokens
      ), 0)::bigint AS total_tokens,
      COUNT(m.id)::bigint AS message_count,
      COUNT(DISTINCT DATE(m.timestamp AT TIME ZONE 'UTC'))::int AS active_days,
      MIN(m.timestamp) AS earliest_ts,
      MAX(m.ingested_at) AS last_ingested_at
    FROM users u
    LEFT JOIN ingested_messages m
      ON m.user_id = u.id
      ${dateFilter}
    GROUP BY u.id, u.email, u.display_name
    ORDER BY total_tokens DESC NULLS LAST, u.email ASC
  `);
  return (result.rows ?? result) as unknown as Row[];
}

function formatTokens(n: number | string): string {
  const num = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(num) || num === 0) return "—";
  return new Intl.NumberFormat("en-US").format(num);
}

function subtitle(key: WindowKey, earliest: Date | null): string {
  if (key === "month") {
    return `${startOfMonthUtc().toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })} (UTC)`;
  }
  if (key === "30d") {
    return "Last 30 days";
  }
  if (earliest) {
    return `All time · since ${earliest.toISOString().slice(0, 10)}`;
  }
  return "All time";
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ window?: string }>;
}) {
  const session = await getSession();
  if (!session) return null;

  const sp = await searchParams;
  const windowKey = parseWindow(sp.window);
  const start = windowStart(windowKey);
  const rows = await loadLeaderboard(start);

  const earliest = rows
    .map((r) => r.earliest_ts)
    .filter((d): d is Date => d != null)
    .map((d) => new Date(d))
    .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Leaderboard</h1>
          <p className="text-sm text-zinc-500">
            {subtitle(windowKey, earliest)} · Claude Code usage
          </p>
        </div>
        <Link
          href="/account"
          className="text-sm text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          Your account
        </Link>
      </div>

      <nav
        aria-label="Time window"
        className="mb-4 inline-flex rounded-md border border-zinc-200 p-0.5 text-sm dark:border-zinc-800"
      >
        {WINDOWS.map((w) => {
          const active = w.key === windowKey;
          const href = w.key === "month" ? "/" : `/?window=${w.key}`;
          return (
            <Link
              key={w.key}
              href={href}
              className={
                active
                  ? "rounded-[5px] bg-zinc-900 px-3 py-1 font-medium text-white dark:bg-white dark:text-zinc-900"
                  : "rounded-[5px] px-3 py-1 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }
            >
              {w.label}
            </Link>
          );
        })}
      </nav>

      <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="w-12 px-3 py-2">#</th>
              <th className="px-3 py-2">Player</th>
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2 text-right">Output</th>
              <th className="px-3 py-2 text-right">Input</th>
              <th className="px-3 py-2 text-right">Cache read</th>
              <th className="px-3 py-2 text-right">Cache write</th>
              <th className="px-3 py-2 text-right">Days</th>
              <th className="px-3 py-2 text-right">Msgs</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const isMe = r.user_id === session.userId;
              return (
                <tr
                  key={r.user_id}
                  className={`border-t border-zinc-200 dark:border-zinc-800 ${
                    isMe ? "bg-yellow-50 dark:bg-yellow-950/30" : ""
                  }`}
                >
                  <td className="px-3 py-2 text-zinc-500">{i + 1}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium">
                      {r.display_name ?? r.email}
                      {isMe && (
                        <span className="ml-2 text-xs text-zinc-500">
                          (you)
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {r.last_ingested_at
                        ? `last upload ${new Date(r.last_ingested_at).toISOString().slice(0, 16).replace("T", " ")}`
                        : "no uploads yet"}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">
                    {formatTokens(r.total_tokens)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatTokens(r.output_tokens)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatTokens(r.input_tokens)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatTokens(r.cache_read_tokens)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatTokens(r.cache_creation_tokens)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {r.active_days || "—"}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatTokens(r.message_count)}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={9}
                  className="px-3 py-6 text-center text-zinc-500"
                >
                  No members yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
