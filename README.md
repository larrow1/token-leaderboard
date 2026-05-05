# Token Leaderboard

A private leaderboard for comparing Claude Code token usage across an invited
group. Each member generates a personal ingestion token from the web app and
runs a one-line shell command on any machine where they use Claude Code. The
command reads `~/.claude/projects/**/*.jsonl`, extracts only the token-usage
fields from assistant messages, and POSTs them to the leaderboard.

**Prompts and responses never leave the user's machine.**

## Stack

- Next.js 16 (App Router, Turbopack) + React 19 + Tailwind v4
- Postgres on [Neon](https://neon.tech) via `@neondatabase/serverless`
- Drizzle ORM + drizzle-kit
- Session auth via signed JWT cookie (`jose`), email allowlist
- Per-user bearer tokens (SHA-256 hashed at rest) for ingestion

## Why local logs and not the Anthropic API

Anthropic's Admin API can read org-level usage but is **unavailable for
individual accounts** — every Pro/Max user. There is also no end-user OAuth
flow for third-party apps to read someone's usage. Reading Claude Code's local
JSONL logs works for everyone (Pro, Max, Console API) as long as they use
Claude Code. Trade-off: usage from `claude.ai` web/app or direct API calls
outside Claude Code is not captured.

## Setup (server)

```bash
cp .env.example .env.local
# fill in DATABASE_URL, ALLOWED_EMAILS, SESSION_SECRET
npm install
npm run db:push
npm run dev
```

Generate a 32-byte hex `SESSION_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Member flow

1. Sign in at `/login` with an email in `ALLOWED_EMAILS`.
2. Visit `/connect` and click **Generate token**. The plaintext token (`tlk_…`)
   is shown once.
3. Copy the personalized one-liner — the page renders one for macOS / Linux /
   WSL and another for Windows PowerShell, both with your URL and token
   already filled in.
4. Paste in a terminal on any machine where you use Claude Code. The command
   downloads `upload.mjs`, scans your local logs, and uploads. Subsequent runs
   can be a single `node /tmp/tl-upload.mjs` — config is cached at
   `~/.config/token-leaderboard/config.json`.

## What the CLI uploads

For each `type: "assistant"` line in the JSONL with a `message.usage` block,
the CLI sends only:

```
{ messageUuid, sessionId, timestamp, model, serviceTier,
  inputTokens, cacheCreationInputTokens, cacheReadInputTokens, outputTokens }
```

It does **not** read or send: prompts, responses, tool inputs/outputs, file
paths (`cwd`), git branches, project names, or any other field.

## Routes

| Path          | Purpose                                                          |
| ------------- | ---------------------------------------------------------------- |
| `/`           | Leaderboard with This Month / Last 30 days / All time toggle     |
| `/login`      | Allowlisted-email login                                          |
| `/connect`    | Generate / rotate ingestion token, render one-line commands      |
| `/account`    | Token state, recent upload history                               |
| `/api/ingest` | Bearer-auth POST endpoint consumed by `upload.mjs`               |
| `/upload.mjs` | The uploader script itself, served as a static asset             |

`src/proxy.ts` enforces session auth on every path except `/login`,
`/api/ingest`, and `/upload.mjs`.

## Schema

- `users` — one per logged-in email, plus a SHA-256 ingestion token hash
- `ingested_messages` — one row per unique `message.id` per user; the unique
  index `(user_id, message_uuid)` makes upload retries idempotent
- `ingest_runs` — audit log of each upload (received / inserted counts, errors)

## Deploying

Drop into Vercel (or anywhere that runs Next.js 16). Set the same env vars from
`.env.local`. Run `npm run db:push` once after deploy. The one-liner on the
Connect page automatically uses the deployed URL.

## Roadmap (not built)

- Per-model breakdown chart on the leaderboard
- USD cost estimation from posted token counts × model pricing table
- Optional `--watch` mode in the uploader to auto-upload on JSONL writes
- Browser-based directory picker (File System Access API) as a no-CLI fallback
