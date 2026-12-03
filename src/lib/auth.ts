import { cache } from "react";
import { redirect } from "next/navigation";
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
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const [{ data: profile }, { data: edition }] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, avatar_url, is_super_admin").eq("id", auth.user.id).single(),
    supabase.from("editions").select("id, name, year").eq("is_active", true).maybeSingle(),
  ]);
  if (!profile) redirect("/login");

  const { data: memberships } = edition
    ? await supabase
        .from("memberships")
        .select("id, role, committee:committees(id, slug, name, short_name, color)")
        .eq("profile_id", profile.id)
        .eq("edition_id", edition.id)
        .eq("status", "active")
    : { data: [] };

  return {
    profile,
    edition,
    memberships: (memberships ?? []) as unknown as Membership[],
  };
});
