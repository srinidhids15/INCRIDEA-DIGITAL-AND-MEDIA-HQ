"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImageIcon, PencilIcon, PlusIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { addEventCommittee, deleteEvent, removeEventCommittee, saveResponsibilities, setEventCover, setEventStatus } from "@/lib/events/actions";
import { EVENT_STATUSES } from "@/lib/events/constants";

const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function EventActions({ eventId, status, canDelete, hasCover }: { eventId: string; status: string; canDelete: boolean; hasCover: boolean }) {
  const router = useRouter();
  const [pending, run] = useAction();
  const [reason, setReason] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const upload = async (f: File) => {
    if (!COVER_TYPES.includes(f.type)) return void toast.error("Use a JPG, PNG or WebP image.");
    if (f.size > 5 * 1024 * 1024) return void toast.error("Posters must be 5 MB or smaller.");
    const path = `${eventId}/${crypto.randomUUID()}.${f.type.split("/")[1]}`;
    const { error } = await createClient().storage.from("event-covers").upload(path, f, { contentType: f.type });
    if (error) return void toast.error("Upload failed. Try again.");
    run(() => setEventCover(eventId, path), "Poster updated");
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SimpleSelect
        className="w-36"
        size="sm"
        value={status}
        onValueChange={(v) => (v === "cancelled" ? setCancelOpen(true) : v !== status && run(() => setEventStatus(eventId, v), "Status updated"))}
        options={EVENT_STATUSES}
        disabled={pending}
      />
      <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/events/${eventId}/edit`} />}>
        <PencilIcon /> Edit
      </Button>
      <input ref={file} type="file" accept={COVER_TYPES.join(",")} hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <Button size="sm" variant="ghost" onClick={() => file.current?.click()} disabled={pending}>
        {hasCover ? <ImageIcon /> : <UploadIcon />} {hasCover ? "Change poster" : "Add poster"}
      </Button>
      <AlertDialog open={cancelOpen} onOpenChange={(o) => { setCancelOpen(o); setReason(""); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this event?</AlertDialogTitle>
            <AlertDialogDescription>All its duties are stood down and everyone on duty is notified. Tasks stay open for heads to close.</AlertDialogDescription>
          </AlertDialogHeader>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why (members see this)" maxLength={300} />
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction disabled={reason.trim().length < 3} onClick={() => run(() => setEventStatus(eventId, "cancelled", reason), "Event cancelled")}>Cancel event</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {canDelete && (
        <AlertDialog>
          <AlertDialogTrigger render={<Button size="sm" variant="ghost" className="text-destructive" disabled={pending} />}><Trash2Icon /> Delete</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
              <AlertDialogDescription>This can&rsquo;t be undone. Events with a coverage plan can only be cancelled.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction onClick={() => run(() => deleteEvent(eventId), "Event deleted", () => router.push("/events"))}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

/** Add one of your committees to the event (event managers may add any). */
export function JoinCommittee({ eventId, editionId, options }: { eventId: string; editionId: string; options: Option[] }) {
  const [pending, run] = useAction();
  const [value, setValue] = useState("");
  if (!options.length) return null;
  return (
    <div className="flex gap-2">
      <SimpleSelect size="sm" className="w-48" value={value} onValueChange={setValue} options={options} placeholder="Add a committee" />
      <Button size="sm" variant="outline" disabled={!value || pending} onClick={() => run(() => addEventCommittee(eventId, value, editionId), "Committee added", () => setValue(""))}>
        <PlusIcon /> Add
      </Button>
    </div>
  );
}

export function WithdrawCommittee({ eventId, committeeId, name }: { eventId: string; committeeId: string; name: string }) {
  const [pending, run] = useAction();
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button size="sm" variant="ghost" disabled={pending} />}>Withdraw</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Withdraw {name} from this event?</AlertDialogTitle>
          <AlertDialogDescription>Only possible while the committee has no requirements, duties, content or deliverables here.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep</AlertDialogCancel>
          <AlertDialogAction onClick={() => run(() => removeEventCommittee(eventId, committeeId), "Committee withdrawn")}>Withdraw</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function Responsibilities({ eventId, committeeId, value, canEdit }: { eventId: string; committeeId: string; value: string | null; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value ?? "");
  const [pending, run] = useAction();
  if (!editing)
    return (
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">{value || "No responsibilities written yet."}</p>
        {canEdit && (
          <Button size="icon-sm" variant="ghost" aria-label="Edit responsibilities" onClick={() => setEditing(true)}><PencilIcon /></Button>
        )}
      </div>
    );
  return (
    <div className="space-y-2">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000} placeholder="What this committee owns at the event" />
      <div className="flex gap-2">
        <Button size="sm" disabled={pending} onClick={() => run(() => saveResponsibilities(eventId, committeeId, text), "Saved", () => setEditing(false))}>Save</Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
      </div>
    </div>
  );
}
