import { loginAction } from "@/app/actions/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string; email?: string }>;
}) {
  const { error, sent, email } = await searchParams;

  if (sent) {
    return (
      <main className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-6">
        <h1 className="mb-2 text-2xl font-semibold">Check your email</h1>
        <p className="text-sm text-zinc-500">
          If <strong>{email ?? "that email"}</strong> is on the invite list,
          we&apos;ve sent a sign-in link. It expires in 15 minutes.
        </p>
        <p className="mt-4 text-xs text-zinc-500">
          Didn&apos;t get it? Check spam, then{" "}
          <a className="underline" href="/login">
            try again
          </a>
          .
        </p>
      </main>
    );
  }

  const errorMessage =
    error === "invalid"
      ? "Enter a valid email address."
      : error === "expired"
        ? "That sign-in link has expired. Request a new one."
        : error === "used"
          ? "That sign-in link was already used. Request a new one."
          : error === "missing"
            ? "Missing token in the sign-in link."
            : error === "denied"
              ? "That email is not on the invite list."
              : error === "send_failed"
                ? "We couldn't send the email. Try again or ping the admin."
                : null;

  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-6">
      <h1 className="mb-2 text-2xl font-semibold">Token Leaderboard</h1>
      <p className="mb-6 text-sm text-zinc-500">
        Private league. Enter your invited email — we&apos;ll send a sign-in
        link.
      </p>
      <form action={loginAction} className="flex flex-col gap-3">
        <input
          name="email"
          type="email"
          required
          autoFocus
          placeholder="you@example.com"
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-base outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Send sign-in link
        </button>
        {errorMessage && (
          <p className="text-sm text-red-600 dark:text-red-400">
            {errorMessage}
          </p>
        )}
      </form>
    </main>
  );
}
