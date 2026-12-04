"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MoreHorizontalIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/components/people/use-action";
import { PriorityBadge, TaskStatusBadge } from "@/components/tasks/task-badges";
import { setTaskStatus } from "@/lib/tasks/actions";
import { BOARD_COLUMNS, statusLabel, type TaskPriority, type TaskStatus } from "@/lib/tasks/workflow";
import { cn } from "@/lib/utils";

export type BoardCard = {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  due: string | null;
  overdue: boolean;
  committee: string;
  color: string;
  assignees: string[];
  /** Columns this user may move the card to (the database re-checks every move). */
  moves: TaskStatus[];
};

// Moves that need a form (deliverable or review) happen on the task page.
const FORM_ONLY: Partial<Record<TaskStatus, string>> = {
  submitted: "Submit work from the task page (it needs a link or file).",
  approved: "Approve from the task page, where the submission is.",
  revision_required: "Request a revision from the task page, with feedback.",
};

export function TaskBoard({ cards }: { cards: BoardCard[] }) {
  const [pending, run] = useAction();
  const router = useRouter();
  const [dragging, setDragging] = useState<BoardCard | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const [blocking, setBlocking] = useState<BoardCard | null>(null);
  const [reason, setReason] = useState("");

  const move = (card: BoardCard, to: TaskStatus) => {
    if (card.status === to) return;
    if (FORM_ONLY[to]) {
      toast.info(FORM_ONLY[to], { action: { label: "Open task", onClick: () => router.push(`/tasks/${card.id}`) } });
      return;
    }
    if (!card.moves.includes(to)) {
      toast.error(`You can't move this task from ${statusLabel(card.status)} to ${statusLabel(to)}.`);
      return;
    }
    if (to === "blocked") {
      setReason("");
      setBlocking(card);
      return;
    }
    run(() => setTaskStatus(card.id, to), `Moved to ${statusLabel(to)}`);
  };

  return (
    <>
      <div className="-mx-4 overflow-x-auto px-4 pb-2 md:-mx-6 md:px-6" aria-busy={pending}>
        <div className="flex min-w-max gap-3">
          {BOARD_COLUMNS.map((col) => {
            const list = cards.filter((c) => c.status === col);
            const canDrop = !!dragging && dragging.status !== col && (dragging.moves.includes(col) || !!FORM_ONLY[col]);
            return (
              <section
                key={col}
                aria-label={statusLabel(col)}
                onDragOver={(e) => {
                  if (!dragging) return;
                  e.preventDefault();
                  setOver(col);
                }}
                onDragLeave={() => setOver((o) => (o === col ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  if (dragging) move(dragging, col);
                  setDragging(null);
                }}
                className={cn(
                  "flex w-64 shrink-0 flex-col rounded-xl border bg-muted/30 transition-colors",
                  canDrop && "border-dashed border-foreground/30",
                  over === col && canDrop && "bg-muted",
                  dragging && !canDrop && dragging.status !== col && "opacity-60",
                )}
              >
                <header className="flex items-center justify-between px-3 py-2 text-xs font-medium">
                  <span>{statusLabel(col)}</span>
                  <span className="tabular-nums text-muted-foreground">{list.length}</span>
                </header>
                <div className="flex min-h-24 flex-col gap-2 px-2 pb-2">
                  {list.map((c) => (
                    <article
                      key={c.id}
                      draggable={c.moves.length > 0}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        setDragging(c);
                      }}
                      onDragEnd={() => {
                        setDragging(null);
                        setOver(null);
                      }}
                      className={cn("rounded-lg border bg-background p-2.5 text-sm shadow-xs", c.moves.length > 0 && "cursor-grab active:cursor-grabbing")}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <Link href={`/tasks/${c.id}`} className="line-clamp-2 font-medium hover:underline">
                          {c.title}
                        </Link>
                        {c.moves.length > 0 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" aria-label={`Move ${c.title}`} />}>
                              <MoreHorizontalIcon />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuLabel>Move to</DropdownMenuLabel>
                              {c.moves.map((m) => (
                                <DropdownMenuItem key={m} onClick={() => move(c, m)}>
                                  {statusLabel(m)}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
                          {c.committee}
                        </span>
                        <PriorityBadge priority={c.priority} />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-muted-foreground">
                          {c.assignees.length ? `${c.assignees[0]}${c.assignees.length > 1 ? ` +${c.assignees.length - 1}` : ""}` : "Unassigned"}
                        </span>
                        {c.due && <span className={cn("shrink-0", c.overdue ? "font-medium text-destructive" : "text-muted-foreground")}>{c.overdue ? "Overdue" : c.due.split(",")[0]}</span>}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      {cards.some((c) => c.status === "cancelled") && (
        <p className="text-xs text-muted-foreground">
          Cancelled tasks aren&rsquo;t on the board: <TaskStatusBadge status="cancelled" /> see the table view.
        </p>
      )}

      <Dialog open={!!blocking} onOpenChange={(o) => !o && setBlocking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>What&rsquo;s blocking it?</DialogTitle>
            <DialogDescription>The reviewer is notified with this reason.</DialogDescription>
          </DialogHeader>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Waiting for raw footage from the venue team" autoFocus />
          <DialogFooter>
            <Button
              disabled={!reason.trim() || pending}
              onClick={() => {
                const card = blocking!;
                run(() => setTaskStatus(card.id, "blocked", reason), "Marked blocked", () => setBlocking(null));
              }}
            >
              Mark blocked
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
