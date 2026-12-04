"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { CheckIcon, ImageIcon, PinIcon, PinOffIcon, Trash2Icon, UploadIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { createClient } from "@/lib/supabase/client";
import { safeName } from "@/lib/assets/assets";
import {
  addComment, addMember, deletePost, inviteCommittee, linkWork, pinPost, postUpdate, setCommittee, setMember, setProjectCover,
} from "@/lib/projects/actions";
import { PROJECT_ROLES } from "@/lib/projects/projects";

const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function CoverButton({ projectId, hasCover }: { projectId: string; hasCover: boolean }) {
  const [pending, run] = useAction();
  const file = useRef<HTMLInputElement>(null);
  const upload = async (f: File) => {
    if (!COVER_TYPES.includes(f.type)) return void toast.error("Use a JPG, PNG or WebP image.");
    if (f.size > 5 * 1024 * 1024) return void toast.error("Cover images must be 5 MB or smaller.");
    const path = `projects/${projectId}/${crypto.randomUUID().slice(0, 8)}-${safeName(f.name)}`;
    const { error } = await createClient().storage.from("assets").upload(path, f, { contentType: f.type });
    if (error) return void toast.error("Upload failed. Try again.");
    run(() => setProjectCover(projectId, path), "Cover updated");
  };
  return (
    <>
      <input ref={file} type="file" accept={COVER_TYPES.join(",")} hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <Button size="sm" variant="ghost" onClick={() => file.current?.click()} disabled={pending}>
        {hasCover ? <ImageIcon /> : <UploadIcon />} {hasCover ? "Change cover" : "Add cover"}
      </Button>
    </>
  );
}

/** A select that runs an action with the picked value and resets. */
export function PickAndRun({ options, placeholder, action, success, className }: {
  options: Option[]; placeholder: string; className?: string; success: string;
  action: (value: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const [pending, run] = useAction();
  if (!options.length) return null;
  return (
    <SimpleSelect
      size="sm" value="" disabled={pending} placeholder={placeholder} options={options} className={className ?? "w-full sm:w-64"}
      onValueChange={(v) => v && run(() => action(v), success)}
    />
  );
}

export function InviteCommittee({ projectId, options }: { projectId: string; options: Option[] }) {
  return <PickAndRun options={options} placeholder="Invite a committee…" success="Invitation sent" action={(v) => inviteCommittee(projectId, v)} />;
}

export function CommitteeButtons({ projectId, committeeId, name, canAccept, canRemove }: {
  projectId: string; committeeId: string; name: string; canAccept: boolean; canRemove: boolean;
}) {
  const [pending, run] = useAction();
  return (
    <span className="flex gap-1">
      {canAccept && (
        <Button size="xs" variant="outline" disabled={pending} onClick={() => run(() => setCommittee(projectId, committeeId, true), `${name} joined`)}>
          <CheckIcon /> Accept
        </Button>
      )}
      {canRemove && (
        <Confirm title={`Remove ${name} from this project?`} body="Its members leave the project. Linked tasks and assets stay where they are." onConfirm={() => run(() => setCommittee(projectId, committeeId, false), "Committee removed")}>
          <Button size="icon-xs" variant="ghost" aria-label={`Remove ${name}`} disabled={pending}><XIcon /></Button>
        </Confirm>
      )}
    </span>
  );
}

export function AddMember({ projectId, people, roles }: { projectId: string; people: Option[]; roles: Option[] }) {
  const [pending, run] = useAction();
  const [who, setWho] = useState("");
  const [role, setRole] = useState("contributor");
  if (!people.length) return null;
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <SimpleSelect size="sm" value={who} onValueChange={setWho} options={people} placeholder="Add someone…" className="w-full sm:w-56" />
      <SimpleSelect size="sm" value={role} onValueChange={setRole} options={roles} className="w-full sm:w-36" />
      <Button size="sm" variant="outline" disabled={pending || !who} onClick={() => run(() => addMember(projectId, who, role), "Member added", () => setWho(""))}>Add</Button>
    </div>
  );
}

export function MemberControls({ projectId, membershipId, role, canChangeRole, canRemove, isMe }: {
  projectId: string; membershipId: string; role: string; canChangeRole: boolean; canRemove: boolean; isMe: boolean;
}) {
  const [pending, run] = useAction();
  return (
    <span className="flex items-center gap-1">
      {canChangeRole && (
        <SimpleSelect size="sm" value={role} options={[...PROJECT_ROLES]} disabled={pending} className="w-32"
          onValueChange={(v) => v !== role && run(() => setMember(projectId, membershipId, v), "Role updated")} />
      )}
      {canRemove && (
        <Confirm title={isMe ? "Leave this project?" : "Remove from project?"} body="They keep their committee access; only project membership ends." onConfirm={() => run(() => setMember(projectId, membershipId, null), isMe ? "You left the project" : "Removed")}>
          <Button size="icon-xs" variant="ghost" aria-label={isMe ? "Leave project" : "Remove member"} disabled={pending}><XIcon /></Button>
        </Confirm>
      )}
    </span>
  );
}

export function LinkWork({ projectId, kind, options }: { projectId: string; kind: "task" | "event"; options: Option[] }) {
  return <PickAndRun options={options} placeholder={kind === "task" ? "Link a task…" : "Link an event…"} success="Linked" action={(v) => linkWork(projectId, kind, v, true)} />;
}

export function UnlinkWork({ projectId, kind, id, label }: { projectId: string; kind: "task" | "event"; id: string; label: string }) {
  const [pending, run] = useAction();
  return (
    <Button size="icon-xs" variant="ghost" aria-label={`Unlink ${label}`} disabled={pending} onClick={() => run(() => linkWork(projectId, kind, id, false), "Unlinked")}>
      <XIcon />
    </Button>
  );
}

export function PostForm({ projectId, canAnnounce, people }: { projectId: string; canAnnounce: boolean; people: string[] }) {
  const [pending, run] = useAction();
  const [key, setKey] = useState(0);
  return (
    <form key={key} action={(fd) => run(() => postUpdate(projectId, fd), "Posted", () => setKey((k) => k + 1))} className="space-y-2 rounded-xl border p-3">
      <Label htmlFor="post-body" className="sr-only">Update</Label>
      <Textarea id="post-body" name="body" rows={3} required maxLength={5000} placeholder="Share progress, a decision or a blocker. Mention with @Full Name." />
      <Input name="links" placeholder="Reference links (optional, space-separated)" aria-label="Reference links" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {people.length ? <>Members: {people.slice(0, 6).join(", ")}{people.length > 6 ? "…" : ""}</> : null}
        </p>
        <div className="flex gap-2">
          {canAnnounce && <SimpleSelect size="sm" name="kind" options={[{ value: "update", label: "Update" }, { value: "announcement", label: "Announcement" }]} defaultValue="update" className="w-36" />}
          <Button size="sm" type="submit" disabled={pending}>Post</Button>
        </div>
      </div>
    </form>
  );
}

export function PostActions({ postId, pinned, canPin, canDelete }: { postId: string; pinned: boolean; canPin: boolean; canDelete: boolean }) {
  const [pending, run] = useAction();
  return (
    <span className="flex gap-0.5">
      {canPin && (
        <Button size="icon-xs" variant="ghost" aria-label={pinned ? "Unpin" : "Pin"} disabled={pending} onClick={() => run(() => pinPost(postId, !pinned), pinned ? "Unpinned" : "Pinned")}>
          {pinned ? <PinOffIcon /> : <PinIcon />}
        </Button>
      )}
      {canDelete && (
        <Confirm title="Delete this update?" body="Its comments are deleted too." onConfirm={() => run(() => deletePost("post", postId), "Deleted")}>
          <Button size="icon-xs" variant="ghost" aria-label="Delete update" disabled={pending}><Trash2Icon /></Button>
        </Confirm>
      )}
    </span>
  );
}

export function DeleteComment({ id }: { id: string }) {
  const [pending, run] = useAction();
  return (
    <Button size="icon-xs" variant="ghost" aria-label="Delete comment" disabled={pending} onClick={() => run(() => deletePost("comment", id), "Deleted")}>
      <Trash2Icon />
    </Button>
  );
}

export function CommentForm({ projectId, postId }: { projectId: string; postId: string }) {
  const [pending, run] = useAction();
  const [text, setText] = useState("");
  return (
    <form className="flex gap-2" action={() => run(() => addComment(projectId, postId, text), undefined, () => setText(""))}>
      <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Comment…" aria-label="Comment" className="h-8" />
      <Button size="sm" variant="outline" type="submit" disabled={pending || !text.trim()}>Reply</Button>
    </form>
  );
}

function Confirm({ title, body, onConfirm, children }: { title: string; body: string; onConfirm: () => void; children: React.ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={children} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => { onConfirm(); setOpen(false); }}>Confirm</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
