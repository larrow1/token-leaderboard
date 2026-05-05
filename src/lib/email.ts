import { Resend } from "resend";

type SendArgs = { to: string; link: string };
type SendResult = { ok: true; transport: "resend" | "console" };

export async function sendMagicLink({
  to,
  link,
}: SendArgs): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "onboarding@resend.dev";

  if (!apiKey) {
    // Dev fallback: print the link so you can copy it from the server console.
    console.log("\n[email] RESEND_API_KEY not set — magic link is below:");
    console.log(`  to:   ${to}`);
    console.log(`  link: ${link}\n`);
    return { ok: true, transport: "console" };
  }

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to,
    subject: "Your Token Leaderboard sign-in link",
    text: `Click to sign in to Token Leaderboard:\n\n${link}\n\nThis link expires in 15 minutes. If you didn't request it, ignore this email.`,
    html: `
      <p style="font:14px system-ui">Click to sign in to <strong>Token Leaderboard</strong>:</p>
      <p style="font:14px system-ui">
        <a href="${link}" style="display:inline-block;background:#18181b;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Sign in</a>
      </p>
      <p style="font:12px system-ui;color:#71717a">Or copy &amp; paste:<br><span style="word-break:break-all">${link}</span></p>
      <p style="font:12px system-ui;color:#71717a">This link expires in 15 minutes. If you didn't request it, ignore this email.</p>
    `,
  });

  if (error) {
    throw new Error(`resend: ${error.message ?? JSON.stringify(error)}`);
  }
  return { ok: true, transport: "resend" };
}
