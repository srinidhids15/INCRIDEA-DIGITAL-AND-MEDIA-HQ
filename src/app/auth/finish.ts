import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import type { createClient } from "@/lib/supabase/server";
import { emailAllowed } from "@/lib/auth";

/** Shared tail of every sign-in route: domain check, accept invites, go home. */
export async function finishSignIn(supabase: Awaited<ReturnType<typeof createClient>>, user: User | null, origin: string) {
  const fail = (reason: string) => NextResponse.redirect(`${origin}/login?error=${reason}`);
  if (!user) return fail("auth_failed");
  // Google's `hd` hint is client-side only, so enforce the domain here.
  if (!emailAllowed(user.email)) {
    await supabase.auth.signOut();
    return fail("domain");
  }
  await supabase.rpc("accept_my_invites");
  return NextResponse.redirect(`${origin}/`);
}
