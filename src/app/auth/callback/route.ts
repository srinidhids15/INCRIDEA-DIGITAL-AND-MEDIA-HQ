import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { emailAllowed } from "@/lib/auth";

// OAuth and magic-link redirects land here with ?code=…
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const fail = (reason: string) => NextResponse.redirect(`${origin}/login?error=${reason}`);

  if (!code) return fail("missing_code");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return fail("auth_failed");

  // Google's `hd` hint is client-side only, so enforce the domain here.
  if (!emailAllowed(data.user.email)) {
    await supabase.auth.signOut();
    return fail("domain");
  }

  await supabase.rpc("accept_my_invites");
  return NextResponse.redirect(`${origin}/`);
}
