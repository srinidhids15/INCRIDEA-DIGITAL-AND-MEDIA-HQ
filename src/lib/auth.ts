import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Optional college-domain restriction, e.g. "nmamit.in". Empty = any email. */
export function emailAllowed(email: string | undefined) {
  const domain = process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase();
  if (!domain) return true;
  return !!email && email.toLowerCase().endsWith(`@${domain}`);
}

export type Membership = {
  id: string;
  role: "member" | "team_leader" | "coordinator" | "head";
  committee: { id: string; slug: string; name: string; short_name: string; color: string };
};

/** Signed-in user's profile + active-edition memberships. Redirects if not allowed in. */
export const getSession = cache(async () => {
  // Session data is per request; this also keeps Supabase's internal Date.now() out of prerendering.
  await connection();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const [profileRes, editionRes] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, avatar_url, is_super_admin, onboarded_at").eq("id", auth.user.id).maybeSingle(),
    supabase.from("editions").select("id, name, year").eq("is_active", true).maybeSingle(),
  ]);
  // A failed query must not look like "no access": surface it instead.
  if (profileRes.error) throw profileRes.error;
  if (editionRes.error) throw editionRes.error;
  const profile = profileRes.data;
  const edition = editionRes.data;
  if (!profile) redirect("/login");

  let memberships: unknown[] = [];
  if (edition) {
    const res = await supabase
      .from("memberships")
      .select("id, role, committee:committees(id, slug, name, short_name, color)")
      .eq("profile_id", profile.id)
      .eq("edition_id", edition.id)
      .eq("status", "active");
    if (res.error) throw res.error;
    memberships = res.data;
  }

  return {
    profile,
    edition,
    memberships: memberships as Membership[],
  };
});
