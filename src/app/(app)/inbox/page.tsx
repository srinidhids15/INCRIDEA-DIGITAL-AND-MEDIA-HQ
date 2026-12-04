import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/tasks/dates";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { MarkAllRead, MarkRead } from "./inbox-ui";

export const metadata: Metadata = { title: "Inbox" };
export const instant = false;

export default async function InboxPage() {
  const { profile } = await getSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, title, body, link, read_at, created_at, actor:profiles!notifications_actor_id_fkey(full_name, email)")
    .eq("profile_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const unread = data.filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Inbox</h1>
          <p className="text-sm text-muted-foreground">{unread ? `${unread} unread` : "All caught up"} · last 100 notifications</p>
        </div>
        {unread > 0 && <MarkAllRead />}
      </div>
      {data.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted-foreground">Nothing here yet. Assignments, reviews and mentions show up here.</Card>
      ) : (
        <ul className="divide-y rounded-xl border">
          {data.map((n) => {
            const actor = n.actor as unknown as { full_name: string | null; email: string } | null;
            return (
              <li key={n.id} className={cn("flex items-start gap-3 px-4 py-3", !n.read_at && "bg-muted/40")}>
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-sky-600")} aria-label={n.read_at ? undefined : "Unread"} />
                <div className="min-w-0 flex-1">
                  <MarkRead id={n.id} href={n.link ?? "/"} unread={!n.read_at}>
                    <span className="font-medium">{n.title}</span>
                    {n.body && <span className="text-muted-foreground"> · {n.body}</span>}
                  </MarkRead>
                  <p className="text-xs text-muted-foreground">
                    {actor ? `${actor.full_name ?? actor.email} · ` : ""}
                    {formatDateTime(n.created_at)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Deadline reminders arrive 24 hours before a deadline and once a task is overdue. <Link href="/my-work" className="underline">See your work</Link>.
      </p>
    </div>
  );
}
