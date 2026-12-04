"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/people/use-action";
import { markNotificationsRead } from "@/lib/tasks/actions";

export function MarkAllRead() {
  const [pending, run] = useAction();
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => markNotificationsRead(), "Marked all as read")}>
      Mark all read
    </Button>
  );
}

/** Opening a notification marks it read. */
export function MarkRead({ id, href, unread, children }: { id: string; href: string; unread: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} onClick={() => unread && void markNotificationsRead(id)} className="block text-sm hover:underline">
      {children}
    </Link>
  );
}
