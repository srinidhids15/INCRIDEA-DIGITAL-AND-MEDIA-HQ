"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PaperclipIcon, Trash2Icon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { createClient } from "@/lib/supabase/client";
import { commentOnRequest, deleteRequest, linkRequestTask, setRequestStatus, staffRequest } from "@/lib/requests/actions";
import { MOVE_LABEL, needsNote, type RequestStatus } from "@/lib/requests/requests";
import { safeName } from "@/lib/assets/assets";

/** One button per allowed move; decisions open a dialog for the note and an optional alternative deadline. */
export function StatusMoves({ id, moves, handler }: { id: string; moves: RequestStatus[]; handler: boolean }) {
  const [pending, run] = useAction();
  const [open, setOpen] = useState<RequestStatus | null>(null);
  const router = useRouter();
  const decision = (s: RequestStatus) => handler && ["under_review", "accepted", "partially_accepted", "rejected"].includes(s);
  return (
    <div className="flex flex-wrap gap-2">
      {moves.map((s) =>
        decision(s) || s === "cancelled" ? (
          <Dialog key={s} open={open === s} onOpenChange={(o) => setOpen(o ? s : null)}>
            <DialogTrigger render={<Button size="sm" variant={s === "rejected" || s === "cancelled" ? "outline" : "default"} />}>{MOVE_LABEL[s]}</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{MOVE_LABEL[s]}</DialogTitle>
                <DialogDescription>
                  {s === "rejected" ? "Tell the requesting committee why." : s === "partially_accepted" ? "Say what you can cover." : "Add a note if it helps."}
                </DialogDescription>
              </DialogHeader>
              <form
                action={(fd) => run(() => setRequestStatus(id, s, String(fd.get("note") ?? ""), String(fd.get("due") ?? "")), "Request updated", () => { setOpen(null); router.refresh(); })}
                className="space-y-3"
              >
                <Textarea name="note" rows={3} maxLength={1000} required={needsNote(s)} aria-label="Note" />
                {decision(s) && s !== "rejected" && (
                  <div className="space-y-1.5">
                    <Label htmlFor={`due-${s}`}>Suggest another deadline (IST, optional)</Label>
                    <Input id={`due-${s}`} name="due" type="datetime-local" />
                  </div>
                )}
                <DialogFooter><Button type="submit" disabled={pending}>{MOVE_LABEL[s]}</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : (
          <Button key={s} size="sm" disabled={pending} onClick={() => run(() => setRequestStatus(id, s, "", ""), "Request updated")}>{MOVE_LABEL[s]}</Button>
        ),
      )}
    </div>
  );
}

/** A list of linked people or tasks, with add/remove for the receiving committee's managers. */
export function LinkedList({
  id, kind, items, candidates, editable, empty,
}: {
  id: string;
  kind: "member" | "task";
  items: { value: string; label: string; href?: string; meta?: string }[];
  candidates: Option[];
  editable: boolean;
  empty: string;
}) {
  const [pending, run] = useAction();
  const [pick, setPick] = useState("");
  const act = (v: string, add: boolean) => run(() => (kind === "member" ? staffRequest(id, v, add) : linkRequestTask(id, v, add)), add ? "Added" : "Removed");
  const left = candidates.filter((c) => !items.some((i) => i.value === c.value));
  return (
    <div className="space-y-2">
      {items.length ? (
        <ul className="divide-y text-sm">
          {items.map((i) => (
            <li key={i.value} className="flex items-center justify-between gap-2 py-1.5">
              {i.href ? <a href={i.href} className="min-w-0 truncate hover:underline">{i.label}</a> : <span className="min-w-0 truncate">{i.label}</span>}
              <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                {i.meta}
                {editable && (
                  <Button variant="ghost" size="icon-xs" disabled={pending} onClick={() => act(i.value, false)} aria-label={`Remove ${i.label}`}><XIcon /></Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
      {editable && left.length > 0 && (
        <div className="flex gap-2">
          <SimpleSelect options={left} value={pick} onValueChange={setPick} placeholder={kind === "member" ? "Add a member…" : "Link an existing task…"} className="flex-1" size="sm" />
          <Button size="sm" variant="outline" disabled={!pick || pending} onClick={() => { act(pick, true); setPick(""); }}>Add</Button>
        </div>
      )}
    </div>
  );
}

export function CommentBox({ id }: { id: string }) {
  const [pending, run] = useAction();
  const [body, setBody] = useState("");
  return (
    <form action={() => run(() => commentOnRequest(id, body), "Comment added", () => setBody(""))} className="space-y-2">
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} maxLength={2000} placeholder="Add a comment…" aria-label="Comment" />
      <Button type="submit" size="sm" disabled={pending || !body.trim()}>Comment</Button>
    </form>
  );
}

const MAX_MB = 10;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", "application/zip", "text/plain"];

/** Files go straight to the private `requests` bucket (RLS: either side's managers / the requester). */
export function Attachments({ id, files, canUpload, canDelete }: { id: string; files: { path: string; name: string; url: string }[]; canUpload: boolean; canDelete: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const upload = (f: File | undefined) => {
    if (!f) return;
    if (!TYPES.includes(f.type)) return void toast.error("Attach images, PDFs, ZIP or text files. Add anything else as a link.");
    if (f.size > MAX_MB * 1024 * 1024) return void toast.error(`Files must be ${MAX_MB} MB or smaller.`);
    start(async () => {
      const { error } = await createClient().storage.from("requests").upload(`${id}/${Date.now()}-${safeName(f.name)}`, f, { contentType: f.type });
      if (error) return void toast.error("Upload failed. You may not have permission.");
      toast.success("File attached");
      router.refresh();
    });
  };
  const remove = (path: string) =>
    start(async () => {
      const { data, error } = await createClient().storage.from("requests").remove([path]);
      if (error || !data?.length) return void toast.error("Couldn't remove the file.");
      router.refresh();
    });
  return (
    <div className="space-y-2">
      {files.length ? (
        <ul className="space-y-1 text-sm">
          {files.map((f) => (
            <li key={f.path} className="flex items-center justify-between gap-2">
              <a href={f.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1.5 hover:underline"><PaperclipIcon className="size-3.5 shrink-0" /><span className="truncate">{f.name}</span></a>
              {canDelete && <Button variant="ghost" size="icon-xs" disabled={pending} onClick={() => remove(f.path)} aria-label={`Remove ${f.name}`}><XIcon /></Button>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No files attached.</p>
      )}
      {canUpload && (
        <Label className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <PaperclipIcon className="size-4" /> {pending ? "Uploading…" : `Attach a file (≤${MAX_MB} MB)`}
          <input type="file" className="sr-only" accept={TYPES.join(",")} disabled={pending} onChange={(e) => upload(e.target.files?.[0])} />
        </Label>
      )}
    </div>
  );
}

export function DeleteDraft({ id }: { id: string }) {
  const [pending, run] = useAction();
  const router = useRouter();
  return (
    <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => deleteRequest(id), "Draft deleted", () => router.push("/requests"))}>
      <Trash2Icon /> Delete draft
    </Button>
  );
}
