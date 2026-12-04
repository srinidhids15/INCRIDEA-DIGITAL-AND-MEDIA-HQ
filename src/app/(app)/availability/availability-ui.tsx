"use client";

import { useState } from "react";
import { CheckIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { addBlock, deleteBlock, deleteShift, publishShift, setDutyStatus, setSignup } from "@/lib/availability/actions";
import { DUTY_STATUSES, REASONS } from "@/lib/availability/availability";

/** One-tap live status for fest days. */
export function DutyStatusControl({ status, venue }: { status: string | null; venue: string | null }) {
  const [pending, run] = useAction();
  const [place, setPlace] = useState(venue ?? "");
  return (
    <div className="space-y-2">
      <ToggleGroup
        value={status ? [status] : []}
        onValueChange={(v) => v[0] && run(() => setDutyStatus(v[0]!, place), "Status updated")}
        variant="outline"
        disabled={pending}
        aria-label="Live duty status"
      >
        {DUTY_STATUSES.map((s) => <ToggleGroupItem key={s.value} value={s.value}>{s.label}</ToggleGroupItem>)}
      </ToggleGroup>
      <div className="flex gap-2">
        <Input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={120} placeholder="Where are you? (optional)" aria-label="Current venue" className="h-8" />
        <Button size="sm" variant="outline" disabled={pending || !status || place === (venue ?? "")} onClick={() => run(() => setDutyStatus(status!, place), "Venue updated")}>
          Save
        </Button>
      </div>
    </div>
  );
}

/** Add time off for yourself, or (managers) for someone you look after. */
export function AddBlockDialog({ people, today }: { people?: Option[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}><PlusIcon /> Add time off</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add time off</DialogTitle>
          <DialogDescription>Everyone is assumed available unless they add a block. India time; leave the times blank for whole days.</DialogDescription>
        </DialogHeader>
        <form action={(fd) => run(() => addBlock(fd), "Time off added", () => setOpen(false))} className="space-y-3">
          {people && people.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="b-who">Who</Label>
              <SimpleSelect id="b-who" name="profile_id" options={people} defaultValue={people[0]!.value} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="b-from">From</Label>
              <Input id="b-from" name="from_day" type="date" required defaultValue={today} />
              <Input name="from_time" type="time" aria-label="From time (optional)" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-to">To</Label>
              <Input id="b-to" name="to_day" type="date" defaultValue={today} />
              <Input name="to_time" type="time" aria-label="To time (optional)" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="b-reason">Reason</Label>
            <SimpleSelect id="b-reason" name="reason" options={[...REASONS]} defaultValue="exam" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="b-note">Note</Label>
            <Textarea id="b-note" name="note" rows={2} maxLength={200} placeholder="e.g. Internal assessment 2" />
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>Add</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteBlockButton({ id }: { id: string }) {
  const [pending, run] = useAction();
  return (
    <Button variant="ghost" size="icon-xs" aria-label="Remove time off" disabled={pending} onClick={() => run(() => deleteBlock(id), "Removed")}>
      <Trash2Icon />
    </Button>
  );
}

export function PublishShiftDialog({ committees, today }: { committees: Option[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}><PlusIcon /> Publish shift</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Publish a shift</DialogTitle>
          <DialogDescription>Members of the committee pick the shifts they prefer; you confirm who works them. India time.</DialogDescription>
        </DialogHeader>
        <form action={(fd) => run(() => publishShift(fd), "Shift published", () => setOpen(false))} className="space-y-3">
          {committees.length > 1 ? (
            <div className="space-y-1.5">
              <Label htmlFor="s-committee">Committee</Label>
              <SimpleSelect id="s-committee" name="committee_id" options={committees} defaultValue={committees[0]!.value} />
            </div>
          ) : (
            <input type="hidden" name="committee_id" value={committees[0]?.value ?? ""} />
          )}
          <div className="space-y-1.5">
            <Label htmlFor="s-label">Name</Label>
            <Input id="s-label" name="label" required maxLength={80} placeholder="Day 1 · Morning" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-3 space-y-1.5 sm:col-span-1">
              <Label htmlFor="s-day">Day</Label>
              <Input id="s-day" name="day" type="date" required defaultValue={today} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-from">From</Label>
              <Input id="s-from" name="from" type="time" required defaultValue="08:00" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-to">To</Label>
              <Input id="s-to" name="to" type="time" required defaultValue="14:00" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s-cap">Capacity</Label>
            <Input id="s-cap" name="capacity" type="number" min={1} max={200} placeholder="No limit" />
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>Publish</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteShiftButton({ id, label }: { id: string; label: string }) {
  const [pending, run] = useAction();
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button variant="ghost" size="icon-xs" aria-label={`Delete ${label}`} disabled={pending} />}>
        <Trash2Icon />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {label}?</AlertDialogTitle>
          <AlertDialogDescription>Everyone&rsquo;s preferences and confirmations for this shift are removed too.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => run(() => deleteShift(id), "Shift deleted", () => setOpen(false))}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** A member's own preference on a shift. */
export function PreferButton({ shiftId, membershipId, status }: { shiftId: string; membershipId: string; status: "preferred" | "confirmed" | null }) {
  const [pending, run] = useAction();
  if (status === "confirmed") return <span className="text-xs font-medium">You&rsquo;re confirmed</span>;
  return status === "preferred" ? (
    <Button size="xs" variant="outline" disabled={pending} onClick={() => run(() => setSignup(shiftId, membershipId, null), "Preference withdrawn")}>
      Withdraw
    </Button>
  ) : (
    <Button size="xs" variant="outline" disabled={pending} onClick={() => run(() => setSignup(shiftId, membershipId, "preferred"), "Preference saved")}>
      I prefer this
    </Button>
  );
}

/** Coordinator/head controls for one person on a shift. */
export function SignupControls({ shiftId, membershipId, status }: { shiftId: string; membershipId: string; status: "preferred" | "confirmed" }) {
  const [pending, run] = useAction();
  return (
    <span className="flex gap-0.5">
      {status === "preferred" ? (
        <Button size="icon-xs" variant="ghost" aria-label="Confirm" disabled={pending} onClick={() => run(() => setSignup(shiftId, membershipId, "confirmed"), "Confirmed")}>
          <CheckIcon />
        </Button>
      ) : (
        <Button size="xs" variant="ghost" disabled={pending} onClick={() => run(() => setSignup(shiftId, membershipId, "preferred"), "Moved back to preferred")}>
          Unconfirm
        </Button>
      )}
      <Button size="icon-xs" variant="ghost" aria-label="Remove from shift" disabled={pending} onClick={() => run(() => setSignup(shiftId, membershipId, null), "Removed")}>
        <XIcon />
      </Button>
    </span>
  );
}

/** Coordinator/head: put someone straight onto a shift. */
export function AddToShift({ shiftId, people }: { shiftId: string; people: Option[] }) {
  const [pending, run] = useAction();
  if (!people.length) return null;
  return (
    <SimpleSelect
      size="sm"
      value=""
      disabled={pending}
      placeholder="Add someone…"
      options={people}
      onValueChange={(v) => v && run(() => setSignup(shiftId, v, "confirmed"), "Added and confirmed")}
      className="w-44"
    />
  );
}
