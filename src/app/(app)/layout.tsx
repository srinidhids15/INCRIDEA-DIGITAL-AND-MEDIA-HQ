import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getUnreadCount } from "@/lib/tasks/queries";

// Every screen depends on the signed-in user, so there is no static shell to prerender.
export const instant = false;

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { profile, edition, memberships } = await getSession();
  if (!profile.is_super_admin && memberships.length === 0) redirect("/no-access");
  // New members finish a short profile setup first (invite acceptance → profile → skills).
  if (!profile.onboarded_at && memberships.length > 0) redirect("/onboarding");

  const supabase = await createClient();
  const [{ data: committees }, inboxCount] = await Promise.all([
    edition
      ? supabase.from("edition_committees").select("committee:committees(slug, short_name, color)").eq("edition_id", edition.id)
      : Promise.resolve({ data: [] }),
    getUnreadCount(profile.id),
  ]);

  return (
    <SidebarProvider>
      <AppSidebar
        user={{ name: profile.full_name ?? profile.email, email: profile.email, avatarUrl: profile.avatar_url }}
        committees={(committees ?? []).map((r) => r.committee as unknown as { slug: string; short_name: string; color: string })}
        isCoordinator={memberships.some((m) => m.role === "head" || m.role === "coordinator")}
        isHead={memberships.some((m) => m.role === "head")}
        isSuperAdmin={profile.is_super_admin}
        inboxCount={inboxCount}
      />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-12 print:hidden items-center gap-2 border-b bg-background/95 px-3 backdrop-blur">
          <SidebarTrigger />
          <Separator orientation="vertical" className="mx-1 h-4" />
          <span className="text-sm text-muted-foreground">{edition?.name ?? "No active edition"}</span>
        </header>
        <div className="min-w-0 flex-1 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
