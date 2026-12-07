"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { emailAllowed } from "@/lib/auth";
import { sendSignInLink } from "@/lib/mailer";

async function callbackUrl() {
  const h = await headers();
  return `${h.get("origin") ?? `http://${h.get("host")}`}/auth/callback`;
}

export async function signInWithGoogle() {
  const supabase = await createClient();
  const domain = process.env.ALLOWED_EMAIL_DOMAIN?.trim();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: await callbackUrl(),
      queryParams: domain ? { hd: domain, prompt: "select_account" } : { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/login?error=google_unavailable");
  redirect(data.url);
}

export async function signInWithEmail(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/login?error=invalid_email");
  if (!emailAllowed(email)) redirect("/login?error=domain");

  const error = await sendSignInLink(email);
  // 403 = refused by the invite-only before_user_created hook (supabase/migrations/20261212000000_signup_gate.sql).
  if (error) redirect(`/login?error=${error.status === 403 ? "not_invited" : "email_failed"}`);
  redirect("/login?sent=1");
}
