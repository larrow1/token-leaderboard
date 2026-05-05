"use client";

import { useActionState, useState } from "react";
import { generateTokenAction, type GenerateState } from "@/app/actions/connect";

export function TokenManager({
  hasToken,
  appUrl,
}: {
  hasToken: boolean;
  appUrl: string;
}) {
  const [state, formAction, isPending] = useActionState<GenerateState, FormData>(
    generateTokenAction,
    null,
  );
  const [copied, setCopied] = useState(false);

  const buttonLabel = hasToken
    ? state?.ok
      ? "Rotate again"
      : "Rotate token"
    : "Generate token";

  return (
    <div className="flex flex-col gap-4">
      <form action={formAction}>
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          {isPending ? "Working…" : buttonLabel}
        </button>
      </form>

      {state?.ok && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950">
          <div className="text-sm font-medium text-emerald-900 dark:text-emerald-100">
            Your ingestion token (shown once)
          </div>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 break-all rounded bg-white px-2 py-1.5 font-mono text-xs dark:bg-zinc-950">
              {state.token}
            </code>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(state.token);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                } catch {
                  /* ignore */
                }
              }}
              className="rounded-md border border-emerald-300 bg-white px-2 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-zinc-900 dark:text-emerald-100"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="mt-3 text-xs text-emerald-900 dark:text-emerald-200">
            Save it now. We only store a hash, so you can&apos;t see it again.
            If you lose it, hit Rotate to mint a new one.
          </p>
        </div>
      )}

      {state?.ok === false && (
        <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>
      )}

      <Instructions appUrl={appUrl} token={state?.ok ? state.token : null} />
    </div>
  );
}

function CommandBlock({ label, command }: { label: string; command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
          {label}
        </span>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(command);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              /* ignore */
            }
          }}
          className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto rounded bg-zinc-50 p-3 text-xs leading-relaxed dark:bg-zinc-900">
        <code>{command}</code>
      </pre>
    </div>
  );
}

function Instructions({
  appUrl,
  token,
}: {
  appUrl: string;
  token: string | null;
}) {
  const tokenPart = token ?? "<paste-your-token>";

  const macLinux = `curl -fsSL ${appUrl}/upload.mjs -o /tmp/tl-upload.mjs && node /tmp/tl-upload.mjs --token ${tokenPart} --url ${appUrl} --yes`;

  const windows = `iwr ${appUrl}/upload.mjs -OutFile $env:TEMP\\tl-upload.mjs; node $env:TEMP\\tl-upload.mjs --token ${tokenPart} --url ${appUrl} --yes`;

  return (
    <section className="mt-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <h3 className="text-sm font-semibold">One-line install &amp; upload</h3>
      <p className="mt-1 text-sm text-zinc-500">
        Paste this in a terminal on any machine where you use Claude Code. It
        downloads the uploader, scans <code>~/.claude/projects/</code>, sends
        only token-usage fields, and exits. Requires Node 20+.
      </p>

      {!token && (
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
          {"Generate a token first — the command will pre-fill it."}
        </p>
      )}

      <CommandBlock label="macOS · Linux · WSL" command={macLinux} />
      <CommandBlock label="Windows PowerShell" command={windows} />

      <p className="mt-3 text-xs text-zinc-500">
        Subsequent uploads can be just{" "}
        <code className="text-zinc-700 dark:text-zinc-300">
          node /tmp/tl-upload.mjs
        </code>{" "}
        (Mac/Linux) or{" "}
        <code className="text-zinc-700 dark:text-zinc-300">
          node $env:TEMP\tl-upload.mjs
        </code>{" "}
        (Windows) — the token + URL are saved to{" "}
        <code>~/.config/token-leaderboard/config.json</code> after the first
        run.
      </p>
      <p className="mt-2 text-xs text-zinc-500">
        Heads up: the one-liner puts your token in shell history. If that
        bothers you, rotate the token after upload.
      </p>
    </section>
  );
}
