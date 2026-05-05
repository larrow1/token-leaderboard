#!/usr/bin/env node
// Token Leaderboard — local Claude Code log uploader
//
// Reads ~/.claude/projects/**/*.jsonl, extracts ONLY usage metadata from
// assistant messages, and POSTs to the leaderboard's /api/ingest endpoint.
// Never uploads prompts, responses, file paths, git branches, or any other
// Claude Code log content.
//
// Usage:
//   node upload.mjs                         # interactive (or use saved config)
//   node upload.mjs --token tlk_xxx --url https://app
//   node upload.mjs --token tlk_xxx --url https://app --yes   # skip confirm
//
// On success a config is written to ~/.config/token-leaderboard/config.json
// so subsequent runs can be invoked with no args.

import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout, exit, argv } from "node:process";

const CONFIG_DIR = join(homedir(), ".config", "token-leaderboard");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");
const CLAUDE_PROJECTS_DIR = join(homedir(), ".claude", "projects");
const BATCH_SIZE = 500;

function parseArgs(args) {
  const out = { token: null, url: null, yes: false, help: false };
  const positional = [];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--token" || a === "-t") out.token = args[++i];
    else if (a === "--url" || a === "-u") out.url = args[++i];
    else if (a === "--yes" || a === "-y") out.yes = true;
    else if (a === "--help" || a === "-h") out.help = true;
    else if (!a.startsWith("-")) positional.push(a);
  }
  if (!out.token && positional[0]) out.token = positional[0];
  if (!out.url && positional[1]) out.url = positional[1];
  return out;
}

function loadConfig() {
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
  } catch {
    return null;
  }
}

function saveConfig(cfg) {
  if (!existsSync(CONFIG_DIR)) mkdirSync(CONFIG_DIR, { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

async function prompt(question) {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const ans = await rl.question(question);
    return ans.trim();
  } finally {
    rl.close();
  }
}

function* walkJsonl(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      yield* walkJsonl(full);
    } else if (entry.endsWith(".jsonl")) {
      yield full;
    }
  }
}

function toNum(v) {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
}

function extractUsage(line) {
  let obj;
  try {
    obj = JSON.parse(line);
  } catch {
    return null;
  }
  if (obj.type !== "assistant") return null;
  const msg = obj.message;
  if (!msg || !msg.id || !msg.usage || typeof msg.model !== "string") {
    return null;
  }
  if (typeof obj.timestamp !== "string") return null;
  const u = msg.usage;
  return {
    messageUuid: msg.id,
    sessionId: typeof obj.sessionId === "string" ? obj.sessionId : null,
    timestamp: obj.timestamp,
    model: msg.model,
    serviceTier: typeof u.service_tier === "string" ? u.service_tier : "",
    inputTokens: toNum(u.input_tokens),
    cacheCreationInputTokens: toNum(u.cache_creation_input_tokens),
    cacheReadInputTokens: toNum(u.cache_read_input_tokens),
    outputTokens: toNum(u.output_tokens),
  };
}

async function resolveConfig(cliArgs) {
  let cfg = loadConfig();

  if (cliArgs.token || cliArgs.url) {
    cfg = {
      token: cliArgs.token ?? cfg?.token,
      url: (cliArgs.url ?? cfg?.url ?? "").replace(/\/+$/, ""),
    };
  }

  if (cfg?.url && cfg?.token) {
    saveConfig(cfg);
    return cfg;
  }

  console.log("First-time setup — config will be saved to:", CONFIG_PATH);
  const url =
    cfg?.url ??
    (await prompt("Leaderboard base URL (e.g. http://localhost:3000): "));
  const token =
    cfg?.token ?? (await prompt("Your ingestion token (tlk_...): "));
  if (!url || !token) {
    console.error("URL and token are required.");
    exit(1);
  }
  cfg = { url: url.replace(/\/+$/, ""), token };
  saveConfig(cfg);
  console.log("Saved.\n");
  return cfg;
}

function dedupeByUuid(messages) {
  const seen = new Map();
  for (const m of messages) {
    if (!seen.has(m.messageUuid)) seen.set(m.messageUuid, m);
  }
  return [...seen.values()];
}

async function uploadBatch(cfg, batch) {
  const res = await fetch(`${cfg.url}/api/ingest`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${cfg.token}`,
    },
    body: JSON.stringify({ messages: batch }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 500)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    return { received: batch.length, inserted: 0 };
  }
}

function printHelp() {
  console.log(`Token Leaderboard uploader

Usage:
  node upload.mjs [--token tlk_xxx] [--url https://app] [--yes]

Options:
  --token, -t   Your ingestion token (tlk_...)
  --url,   -u   Leaderboard base URL
  --yes,   -y   Skip the confirm-before-upload prompt
  --help,  -h   Show this help

If --token and --url are omitted, the saved config is used; if neither is
present, you'll be prompted interactively. The first successful run writes
~/.config/token-leaderboard/config.json so future runs can be just:

  node upload.mjs
`);
}

async function main() {
  const args = parseArgs(argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  console.log("Token Leaderboard — Claude Code log uploader\n");

  if (!existsSync(CLAUDE_PROJECTS_DIR)) {
    console.error(`No Claude Code logs found at ${CLAUDE_PROJECTS_DIR}.`);
    console.error("Make sure you've used Claude Code on this machine.");
    exit(1);
  }

  const cfg = await resolveConfig(args);

  console.log(`Scanning ${CLAUDE_PROJECTS_DIR} ...`);
  const all = [];
  let files = 0;
  for (const file of walkJsonl(CLAUDE_PROJECTS_DIR)) {
    files += 1;
    const lines = readFileSync(file, "utf8").split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      const u = extractUsage(line);
      if (u) all.push(u);
    }
  }

  const messages = dedupeByUuid(all);
  console.log(
    `Scanned ${files} files. ${all.length} assistant messages, ${messages.length} unique.`,
  );

  if (messages.length === 0) {
    console.log("Nothing to upload.");
    return;
  }

  console.log("\nWill upload to:", `${cfg.url}/api/ingest`);
  console.log(
    "Payload: messageUuid, sessionId, timestamp, model, service_tier, and token counts ONLY.",
  );
  console.log("No prompts, responses, paths, or git branches are sent.");
  if (!args.yes) {
    const ok = await prompt("Proceed? [Y/n] ");
    if (ok && ok.toLowerCase().startsWith("n")) {
      console.log("Aborted.");
      return;
    }
  }

  let totalReceived = 0;
  let totalInserted = 0;
  for (let i = 0; i < messages.length; i += BATCH_SIZE) {
    const batch = messages.slice(i, i + BATCH_SIZE);
    process.stdout.write(
      `  batch ${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(messages.length / BATCH_SIZE)} (${batch.length} msgs) ... `,
    );
    try {
      const result = await uploadBatch(cfg, batch);
      totalReceived += result.received ?? batch.length;
      totalInserted += result.inserted ?? 0;
      process.stdout.write(`+${result.inserted ?? 0} new\n`);
    } catch (err) {
      console.error("FAILED:", err.message);
      exit(1);
    }
  }

  console.log(
    `\nDone. ${totalReceived} sent, ${totalInserted} new (rest were duplicates).`,
  );
}

main().catch((err) => {
  console.error("Error:", err.message ?? err);
  exit(1);
});
