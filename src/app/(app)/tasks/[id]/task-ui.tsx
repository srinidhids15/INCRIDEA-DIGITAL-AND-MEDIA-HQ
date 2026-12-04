"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckIcon, FileIcon, LinkIcon, PaperclipIcon, PencilIcon, PlusIcon, ReplyIcon, SendIcon, StarIcon, Trash2Icon, UploadIcon, XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { MultiSelect, type GroupedOption } from "@/components/people/multi-select";
import { SimpleSelect } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import {
  addComment, addDependency, addTaskFile, addTaskLink, assignMembers, deleteAttachment, deleteComment, deleteTask,
  removeDependency, reviewSubmission, setPrimary, setTaskStatus, submitWork, unassignMember,
} from "@/lib/tasks/actions";
import { MOVE_LABEL, statusLabel, type TaskStatus } from "@/lib/tasks/workflow";

const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
const MAX_MB = 10;

/** Upload to the private task-files bucket as the signed-in user (storage RLS: task participants only), then record it. */
async function uploadTaskFile(taskId: string, file: File) {
  if (!FILE_TYPES.includes(file.type)) throw new Error("Attach images or PDFs. Put video and large files on Drive and add a link.");
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`Files must be ${MAX_MB} MB or smaller. Use a Drive link for bigger files.`);
  const safe = file.name.replace(/[^\w.-]+/g, "-").slice(-80);
  const path = `${taskId}/${crypto.randomUUID()}-${safe}`;
  const { error } = await createClient().storage.from("task-files").upload(path, file, { contentType: file.type });
  if (error) throw new Error("Upload failed. Try again.");
  const res = await addTaskFile(taskId, path, file.name, file.type, file.size);
  if (!res.ok) throw new Error(res.error);
  return res.data!;
}

// ───────────── Status ─────────────

export function StatusActions({ taskId, moves, canEdit, canDelete }: { taskId: string; moves: TaskStatus[]; canEdit: boolean; canDelete: boolean }) {
  const [pending, run] = useAction();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const forward = moves.filter((m) => m !== "cancelled" && m !== "blocked");
  return (
    <div className="flex flex-wrap gap-2">
      {forward.map((m) => (
        <Button key={m} size="sm" disabled={pending} onClick={() => run(() => setTaskStatus(taskId, m), `Moved to ${statusLabel(m)}`)}>
          {MOVE_LABEL[m] ?? statusLabel(m)}
        </Button>
      ))}
      {moves.includes("blocked") && (
        <Dialog onOpenChange={() => setReason("")}>
          <DialogTrigger render={<Button size="sm" variant="outline" disabled={pending} />}>Mark blocked</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>What&rsquo;s blocking it?</DialogTitle>
              <DialogDescription>The reviewer is notified with this reason.</DialogDescription>
            </DialogHeader>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} autoFocus />
            <DialogFooter>
              <Button disabled={!reason.trim() || pending} onClick={() => run(() => setTaskStatus(taskId, "blocked", reason), "Marked blocked")}>Mark blocked</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {canEdit && (
        <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/tasks/${taskId}/edit`} />}>
          <PencilIcon /> Edit
        </Button>
      )}
      {moves.includes("cancelled") && (
        <AlertDialog onOpenChange={() => setReason("")}>
          <AlertDialogTrigger render={<Button size="sm" variant="ghost" disabled={pending} />}>Cancel task</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel this task?</AlertDialogTitle>
              <AlertDialogDescription>Assignees are notified. You can reopen it later; its history is kept.</AlertDialogDescription>
            </AlertDialogHeader>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" maxLength={300} />
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction onClick={() => run(() => setTaskStatus(taskId, "cancelled", reason), "Task cancelled")}>Cancel task</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {canDelete && (
        <AlertDialog>
          <AlertDialogTrigger render={<Button size="sm" variant="ghost" className="text-destructive" disabled={pending} />}>
            <Trash2Icon /> Delete
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this task permanently?</AlertDialogTitle>
              <AlertDialogDescription>
                Its comments, files, submissions and history are deleted too and can&rsquo;t be recovered. Cancelling keeps the record.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => run(() => deleteTask(taskId), "Task deleted", () => router.push("/tasks"))}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

// ───────────── Submit & review ─────────────

export function SubmitWork({ taskId, revision }: { taskId: string; revision: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = async (fd: FormData) => {
    setBusy(true);
    try {
      const ids: string[] = [];
      for (const f of files) ids.push(await uploadTaskFile(taskId, f));
      const links = String(fd.get("links") ?? "").split("\n");
      run(() => submitWork(taskId, String(fd.get("note") ?? ""), links, ids), revision ? "Revised version submitted" : "Submitted for review", () => {
        setOpen(false);
        setFiles([]);
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <SendIcon /> {revision ? "Submit revised version" : "Submit work"}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{revision ? "Submit the revised version" : "Submit your work"}</DialogTitle>
          <DialogDescription>Link the deliverable (Drive, YouTube, Figma…) or attach images/PDFs up to {MAX_MB} MB. Reviewers are notified.</DialogDescription>
        </DialogHeader>
        <form action={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="links">Links, one per line</Label>
            <Textarea id="links" name="links" rows={3} placeholder="https://drive.google.com/…" />
          </div>
          <div className="space-y-1.5">
            <Label>Files</Label>
            <input ref={fileRef} type="file" accept={FILE_TYPES.join(",")} multiple hidden onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])])} />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                <PaperclipIcon /> Attach
              </Button>
              {files.map((f, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs">
                  {f.name}
                  <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}><XIcon className="size-3" /></button>
                </span>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="note">Note for the reviewer</Label>
            <Textarea id="note" name="note" rows={2} maxLength={2000} placeholder={revision ? "What changed since the last version" : "Anything they should know"} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={busy || pending}>{busy ? "Uploading…" : "Submit"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReviewForm({ submissionId, version }: { submissionId: string; version: number }) {
  const [pending, run] = useAction();
  const [feedback, setFeedback] = useState("");
  return (
    <div className="space-y-2 rounded-lg border border-amber-600/30 bg-amber-50/40 p-3 dark:bg-amber-950/10">
      <Label htmlFor="feedback">Review version {version}</Label>
      <Textarea id="feedback" value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={3} maxLength={2000} placeholder="Feedback (required when asking for a revision)" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => run(() => reviewSubmission(submissionId, "approved", feedback), "Approved")}>
          <CheckIcon /> Approve
        </Button>
        <Button size="sm" variant="outline" disabled={pending || !feedback.trim()} onClick={() => run(() => reviewSubmission(submissionId, "revision_required", feedback), "Revision requested")}>
          Request revision
        </Button>
      </div>
    </div>
  );
}

// ───────────── Assignees ─────────────

export function Assignees({
  taskId,
  people,
  options,
  canManage,
}: {
  taskId: string;
  people: { membershipId: string; name: string; isPrimary: boolean; accepted: boolean; href: string }[];
  options: GroupedOption[];
  canManage: boolean;
}) {
  const [pending, run] = useAction();
  const [adding, setAdding] = useState<string[]>([]);
  const free = options.filter((o) => !people.some((p) => p.membershipId === o.value));
  return (
    <div className="space-y-2">
      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nobody yet. The task stays in the backlog until someone is assigned.</p>
      ) : (
        <ul className="space-y-1.5">
          {people.map((p) => (
            <li key={p.membershipId} className="flex items-center gap-2 text-sm">
              {canManage && !p.isPrimary ? (
                <Button variant="ghost" size="icon-xs" disabled={pending} onClick={() => run(() => setPrimary(taskId, p.membershipId), `${p.name} is now primary`)} aria-label={`Make ${p.name} primary`}>
                  <StarIcon className="text-muted-foreground" />
                </Button>
              ) : (
                <span className="inline-flex size-6 items-center justify-center" title={p.isPrimary ? "Primary owner" : undefined}>
                  {p.isPrimary && <StarIcon className="size-3.5 fill-amber-400 text-amber-500" aria-label="Primary owner" />}
                </span>
              )}
              <Link href={p.href} className="flex-1 truncate hover:underline">{p.name}</Link>
              <span className="text-xs text-muted-foreground">{p.accepted ? "accepted" : "not accepted"}</span>
              {canManage && (
                <Button variant="ghost" size="icon-xs" disabled={pending} onClick={() => run(() => unassignMember(taskId, p.membershipId), `${p.name} removed`)} aria-label={`Remove ${p.name}`}>
                  <XIcon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canManage && free.length > 0 && (
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <MultiSelect options={free} value={adding} onChange={setAdding} placeholder="Add or reassign…" className="h-7 text-sm" />
          </div>
          <Button size="sm" variant="outline" disabled={!adding.length || pending} onClick={() => run(() => assignMembers(taskId, adding), "Assigned", () => setAdding([]))}>
            Add
          </Button>
        </div>
      )}
    </div>
  );
}

// ───────────── Links & files ─────────────

export function AddReference({ taskId }: { taskId: string }) {
  const [pending, run] = useAction();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex gap-2">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button size="sm" variant="outline" />}><LinkIcon /> Add link</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a reference link</DialogTitle>
            <DialogDescription>Google Drive, YouTube, Figma, a brief… anything people need.</DialogDescription>
          </DialogHeader>
          <form action={(fd) => run(() => addTaskLink(taskId, String(fd.get("url")), String(fd.get("title") ?? "")), "Link added", () => setOpen(false))} className="space-y-3">
            <Input name="url" type="url" required placeholder="https://" />
            <Input name="title" placeholder="Label (optional)" maxLength={160} />
            <DialogFooter><Button type="submit" disabled={pending}>Add</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <input
        ref={fileRef}
        type="file"
        hidden
        accept={FILE_TYPES.join(",")}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          try {
            await uploadTaskFile(taskId, f);
            toast.success("File attached");
            router.refresh();
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button size="sm" variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
        <UploadIcon /> {busy ? "Uploading…" : "Attach file"}
      </Button>
    </div>
  );
}

export function RemoveAttachment({ id, label }: { id: string; label: string }) {
  const [pending, run] = useAction();
  return (
    <Button variant="ghost" size="icon-xs" disabled={pending} onClick={() => run(() => deleteAttachment(id), "Removed")} aria-label={`Remove ${label}`}>
      <Trash2Icon />
    </Button>
  );
}

export const AttachmentIcon = ({ kind }: { kind: string }) =>
  kind === "file" ? <FileIcon className="size-4 shrink-0 text-muted-foreground" /> : <LinkIcon className="size-4 shrink-0 text-muted-foreground" />;

// ───────────── Dependencies ─────────────

export function AddDependency({ taskId, options }: { taskId: string; options: { value: string; label: string }[] }) {
  const [pending, run] = useAction();
  const [pick, setPick] = useState("");
  if (!options.length) return null;
  return (
    <div className="flex gap-2">
      <SimpleSelect value={pick} onValueChange={setPick} options={options} placeholder="Blocked by…" size="sm" />
      <Button size="sm" variant="outline" disabled={!pick || pending} onClick={() => run(() => addDependency(taskId, pick), "Dependency added", () => setPick(""))}>
        <PlusIcon />
      </Button>
    </div>
  );
}

export function RemoveDependency({ taskId, dependsOn }: { taskId: string; dependsOn: string }) {
  const [pending, run] = useAction();
  return (
    <Button variant="ghost" size="icon-xs" disabled={pending} onClick={() => run(() => removeDependency(taskId, dependsOn), "Removed")} aria-label="Remove dependency">
      <XIcon />
    </Button>
  );
}

// ───────────── Comments ─────────────

export type CommentView = { id: string; parentId: string | null; author: string; authorId: string; body: string; when: string; mentions: string[] };

function CommentForm({ taskId, parentId, mentionOptions, onDone, compact }: {
  taskId: string;
  parentId: string | null;
  mentionOptions: GroupedOption[];
  onDone?: () => void;
  compact?: boolean;
}) {
  const [pending, run] = useAction();
  const [body, setBody] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  return (
    <div className="space-y-2">
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={compact ? 2 : 3}
        maxLength={4000}
        placeholder={parentId ? "Reply…" : "Add a comment, instruction or feedback…"}
        aria-label={parentId ? "Reply" : "Comment"}
      />
      <div className="flex flex-wrap items-center gap-2">
        <MultiSelect options={mentionOptions} value={mentions} onChange={setMentions} placeholder="@ Mention" className="h-7 w-auto text-sm" />
        <Button
          size="sm"
          disabled={!body.trim() || pending}
          onClick={() => run(() => addComment(taskId, body, parentId, mentions), parentId ? "Reply posted" : "Comment posted", () => { setBody(""); setMentions([]); onDone?.(); })}
        >
          {parentId ? "Reply" : "Comment"}
        </Button>
        {onDone && <Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button>}
      </div>
    </div>
  );
}

export function Comments({ taskId, comments, mentionOptions, canComment, me, canModerate }: {
  taskId: string;
  comments: CommentView[];
  mentionOptions: GroupedOption[];
  canComment: boolean;
  me: string;
  canModerate: boolean;
}) {
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [pending, run] = useAction();
  const top = comments.filter((c) => !c.parentId);
  const item = (c: CommentView, reply?: boolean) => (
    <div key={c.id} className={reply ? "border-l pl-3" : ""}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm"><span className="font-medium">{c.author}</span> <span className="text-xs text-muted-foreground">{c.when}</span></p>
        <span className="flex">
          {!reply && canComment && (
            <Button variant="ghost" size="icon-xs" onClick={() => setReplyTo(replyTo === c.id ? null : c.id)} aria-label="Reply"><ReplyIcon /></Button>
          )}
          {(c.authorId === me || canModerate) && (
            <Button variant="ghost" size="icon-xs" disabled={pending} onClick={() => run(() => deleteComment(c.id), "Comment deleted")} aria-label="Delete comment"><Trash2Icon /></Button>
          )}
        </span>
      </div>
      <p className="mt-0.5 text-sm whitespace-pre-wrap">{c.body}</p>
      {c.mentions.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Mentioned {c.mentions.join(", ")}</p>}
    </div>
  );
  return (
    <div className="space-y-4">
      {top.length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}
      {top.map((c) => (
        <div key={c.id} className="space-y-3">
          {item(c)}
          <div className="ml-3 space-y-3">
            {comments.filter((r) => r.parentId === c.id).map((r) => item(r, true))}
            {replyTo === c.id && <CommentForm taskId={taskId} parentId={c.id} mentionOptions={mentionOptions} onDone={() => setReplyTo(null)} compact />}
          </div>
        </div>
      ))}
      {canComment ? (
        <CommentForm taskId={taskId} parentId={null} mentionOptions={mentionOptions} />
      ) : (
        <p className="text-xs text-muted-foreground">Only people on this task and its managers can comment.</p>
      )}
    </div>
  );
}
