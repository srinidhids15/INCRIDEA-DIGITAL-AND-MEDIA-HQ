import { createClient } from "@supabase/supabase-js";

/**
 * Emails a one-time sign-in link (template: supabase/templates/magic_link.html → /auth/confirm).
 * Uses a throwaway client so sending a link for someone else (an invite) never touches the
 * caller's own session cookies, and the link works on any device (token_hash, no PKCE verifier).
 */
export async function sendSignInLink(email: string) {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" },
  });
  const { error } = await client.auth.signInWithOtp({ email });
  return error;
}
