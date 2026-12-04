"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail,
} from "@/components/ui/sidebar";
import { NAV } from "./nav";
import { UserMenu } from "./user-menu";

type Committee = { slug: string; short_name: string; color: string };

export function AppSidebar({
  user,
  committees,
  isCoordinator,
  isHead,
  isSuperAdmin,
  inboxCount = 0,
}: {
  user: { name: string; email: string; avatarUrl: string | null };
  committees: Committee[];
  isCoordinator: boolean;
  isHead: boolean;
  isSuperAdmin: boolean;
  inboxCount?: number;
}) {
  const pathname = usePathname();
  const canSee = (minRole?: string) =>
    !minRole || isSuperAdmin || (minRole === "head" && isHead) || (minRole === "coordinator" && isCoordinator);
  // Highlight only the most specific matching item (/people/invites shouldn't also light up /people).
  const activeHref = NAV.flatMap((g) => g.items)
    .map((i) => i.href)
    .filter((h) => (h === "/" ? pathname === "/" : pathname === h || pathname.startsWith(`${h}/`)))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 pt-4 pb-2">
        <Link href="/" className="flex flex-col items-start gap-2 group-data-[collapsible=icon]:items-center">
          <Logo height={40} priority className="group-data-[collapsible=icon]:hidden" />
          <Logo height={14} className="hidden group-data-[collapsible=icon]:inline-flex dark:p-0.5" />
          <span className="text-xs font-medium text-muted-foreground group-data-[collapsible=icon]:hidden">
            Digital &amp; Media HQ
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        {NAV.map((group, i) => {
          const items = group.items.filter((item) => canSee(item.minRole));
          if (!items.length) return null;
          return (
            <SidebarGroup key={group.label ?? i}>
              {group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
              <SidebarMenu>
                {items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    {item.soon ? (
                      <SidebarMenuButton aria-disabled tooltip={`${item.title} (coming soon)`} className="cursor-default text-muted-foreground hover:bg-transparent hover:text-muted-foreground">
                        <item.icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    ) : (
                      <SidebarMenuButton
                        render={<Link href={item.href} />}
                        isActive={item.href === activeHref}
                        tooltip={item.title}
                      >
                        <item.icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    )}
                    {item.soon && <SidebarMenuBadge className="text-[10px] font-normal text-muted-foreground/70">Soon</SidebarMenuBadge>}
                    {item.href === "/inbox" && inboxCount > 0 && (
                      <SidebarMenuBadge className="tabular-nums" aria-label={`${inboxCount} unread`}>{inboxCount > 99 ? "99+" : inboxCount}</SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          );
        })}

        {committees.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>Committees</SidebarGroupLabel>
            <SidebarMenu>
              {committees.map((c) => (
                <SidebarMenuItem key={c.slug}>
                  <SidebarMenuButton
                    render={<Link href={`/committees/${c.slug}`} />}
                    isActive={pathname.startsWith(`/committees/${c.slug}`)}
                    tooltip={c.short_name}
                  >
                    <span aria-hidden className="mx-1 size-2 shrink-0 rounded-full" style={{ background: c.color }} />
                    <span>{c.short_name}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        <UserMenu user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
