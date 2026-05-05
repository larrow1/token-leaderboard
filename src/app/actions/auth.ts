"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  clearSession,
  isAllowedEmail,
  signMagicLinkToken,
} from "@/lib/session";
import { sendMagicLink } from "@/lib/email";

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function resolveAppUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function loginAction(formData: FormData): Promise<void> {
  const raw = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!raw || !isEmail(raw)) redirect("/login?error=invalid");

  // Always pretend success to avoid leaking which emails are allowlisted.
  if (!isAllowedEmail(raw)) {
    redirect(`/login?sent=1&email=${encodeURIComponent(raw)}`);
  }

  const { token } = await signMagicLinkToken(raw);
  const appUrl = await resolveAppUrl();
  const link = `${appUrl}/api/auth/verify?token=${encodeURIComponent(token)}`;

  try {
    await sendMagicLink({ to: raw, link });
  } catch (err) {
    console.error("[loginAction] email send failed:", err);
    redirect("/login?error=send_failed");
  }

  redirect(`/login?sent=1&email=${encodeURIComponent(raw)}`);
}

export async function logoutAction(): Promise<void> {
  await clearSession();
  redirect("/login");
}
