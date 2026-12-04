"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isStale } from "@/lib/events/now";
import { cn } from "@/lib/utils";

const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", second: "2-digit" });

/**
 * Re-renders the server page every `seconds` while the tab is visible (no realtime infrastructure), and
 * straight away when the tab comes back or the network returns. `renderedAt` comes from the server render,
 * so if refreshes stop landing the label turns into a stale warning instead of pretending to be live.
 */
export function AutoRefresh({ renderedAt, seconds = 60 }: { renderedAt: string; seconds?: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [clock, setClock] = useState(() => Date.now());
  const refresh = () => start(() => router.refresh());

  useEffect(() => {
    const tick = setInterval(() => {
      setClock(Date.now());
      if (document.visibilityState === "visible" && navigator.onLine) start(() => router.refresh());
    }, seconds * 1000);
    const wake = () => {
      setClock(Date.now());
      if (document.visibilityState === "visible") start(() => router.refresh());
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [router, seconds]);

  const at = Date.parse(renderedAt);
  const stale = isStale(at, clock);
  return (
    <div className={cn("flex items-center gap-2 text-xs", stale ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")} role="status">
      <span className={cn("size-2 rounded-full", stale ? "bg-amber-500" : "bg-emerald-500", pending && "animate-pulse")} aria-hidden />
      {stale ? `Not live: last updated ${fmt.format(at)}` : `Live · updated ${fmt.format(at)}`}
      <Button variant="ghost" size="icon-sm" onClick={refresh} disabled={pending} aria-label="Refresh now" title="Refresh now">
        <RefreshCwIcon className={cn(pending && "animate-spin")} />
      </Button>
    </div>
  );
}
