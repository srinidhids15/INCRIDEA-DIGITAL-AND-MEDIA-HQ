import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { istDay, TZ } from "@/lib/tasks/dates";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/lib/tasks/workflow";

type CalTask = { id: string; title: string; due_at: string; status: TaskStatus; overdue: boolean; color: string };

/** Month grid of deadlines in India time. Weeks start on Monday. */
export function TaskCalendar({ month, monthHref, tasks }: { month?: string; monthHref: (m: string) => string; tasks: CalTask[] }) {
  const today = istDay(new Date());
  const [y, m] = (month && /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7)).split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const cells = Array.from({ length: Math.ceil((lead + daysInMonth) / 7) * 7 }, (_, i) => {
    const d = i - lead + 1;
    return d >= 1 && d <= daysInMonth ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;
  });
  const byDay = new Map<string, CalTask[]>();
  for (const t of tasks) {
    const d = istDay(t.due_at);
    byDay.set(d, [...(byDay.get(d) ?? []), t]);
  }
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">{first.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
        <div className="flex gap-1">
          <Button variant="outline" size="icon-sm" nativeButton={false} render={<Link href={monthHref(shift(-1))} aria-label="Previous month" />}><ChevronLeftIcon /></Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href={monthHref(today.slice(0, 7))} />}>Today</Button>
          <Button variant="outline" size="icon-sm" nativeButton={false} render={<Link href={monthHref(shift(1))} aria-label="Next month" />}><ChevronRightIcon /></Button>
        </div>
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-xl border text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="border-b bg-muted/40 px-2 py-1.5 font-medium text-muted-foreground">{d}</div>
        ))}
        {cells.map((day, i) => {
          const list = (day && byDay.get(day)) || [];
          return (
            <div key={i} className={cn("min-h-24 border-b border-l p-1.5 [&:nth-child(7n+1)]:border-l-0", !day && "bg-muted/20")}>
              {day && (
                <>
                  <div className={cn("mb-1 flex size-5 items-center justify-center rounded-full tabular-nums", day === today && "bg-foreground text-background")}>
                    {Number(day.slice(8))}
                  </div>
                  <ul className="space-y-1">
                    {list.slice(0, 4).map((t) => (
                      <li key={t.id}>
                        <Link
                          href={`/tasks/${t.id}`}
                          title={`${t.title} · ${time.format(new Date(t.due_at))}`}
                          className={cn(
                            "flex items-center gap-1 truncate rounded px-1 py-0.5 hover:bg-muted",
                            t.overdue && "text-destructive",
                            (t.status === "completed" || t.status === "cancelled") && "text-muted-foreground line-through",
                          )}
                        >
                          <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: t.color }} aria-hidden />
                          <span className="truncate">{t.title}</span>
                        </Link>
                      </li>
                    ))}
                    {list.length > 4 && <li className="px-1 text-muted-foreground">+{list.length - 4} more</li>}
                  </ul>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
