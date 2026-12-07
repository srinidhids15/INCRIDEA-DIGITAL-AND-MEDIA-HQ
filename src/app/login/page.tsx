import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/server";
import { signInWithEmail, signInWithGoogle } from "./actions";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  domain: "Use your college email address to sign in.",
  invalid_email: "Enter a valid email address.",
  not_invited: "This workspace is invite-only. Ask your committee head for an invite.",
  email_failed: "Couldn't send the sign-in link. Try again in a minute.",
  google_unavailable: "Google sign-in isn't set up yet. Use the email link instead.",
  auth_failed: "That sign-in link is invalid or expired. Request a new one.",
  missing_code: "That sign-in link is incomplete. Request a new one.",
};

export const instant = false;

/** Supabase happily redirects to a disabled provider (raw 400 page), so ask Auth which ones are on. */
async function googleEnabled() {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      cache: "no-store",
    });
    return res.ok && (await res.json()).external?.google === true;
  } catch {
    return false;
  }
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  await connection();
  const supabase = await createClient();
  // getUser (checked with the Auth server), not getClaims: a still-valid JWT for a deleted user
  // would otherwise bounce between here and the app forever.
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect("/");
  const showGoogle = await googleEnabled();

  const params = await searchParams;
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  const sent = params.sent === "1";

  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-10 flex flex-col items-center gap-6 text-center">
          <Logo height={96} priority />
          <div className="space-y-1">
            <h1 className="text-lg font-semibold tracking-tight">Digital &amp; Media HQ</h1>
            <p className="text-sm text-muted-foreground">Social Media · Media · Digital committees</p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        {sent ? (
          <div className="rounded-lg border px-4 py-5 text-center text-sm">
            <p className="font-medium">Check your inbox</p>
            <p className="mt-1 text-muted-foreground">We sent you a sign-in link. You can close this tab.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {showGoogle && (
              <>
                <form action={signInWithGoogle}>
                  <Button type="submit" className="h-10 w-full">
                    Continue with Google
                  </Button>
                </form>

                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  or
                  <span className="h-px flex-1 bg-border" />
                </div>
              </>
            )}

            <form action={signInWithEmail} className="space-y-2">
              <label htmlFor="email" className="sr-only">College email</label>
              <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@college.edu" className="h-10" />
              <Button type="submit" variant={showGoogle ? "outline" : "default"} className="h-10 w-full">
                Email me a sign-in link
              </Button>
            </form>
          </div>
        )}

        <p className="mt-8 text-center text-xs text-muted-foreground">
          Access is by invite from your committee head.
        </p>
      </div>
    </main>
  );
}
