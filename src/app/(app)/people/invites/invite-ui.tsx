"use client";

import { useState } from "react";
import { MailPlusIcon, MoreHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SimpleSelect } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { createInvite, resendInvite, revokeInvite } from "@/lib/people/actions";
import { ROLE_LABEL, type Role } from "@/lib/people/constants";

type Committee = { id: string; name: string; roles: Role[] };
type Team = { id: string; name: string; committee_id: string };

export function InviteDialog({ committees, teams, inviter }: { committees: Committee[]; teams: Team[]; inviter: string }) {
  const [open, setOpen] = useState(false);
  const [committee, setCommittee] = useState(committees.length === 1 ? committees[0].id : "");
  const [pending, run] = useAction();
  const roles = committees.find((c) => c.id === committee)?.roles ?? [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <MailPlusIcon /> Invite member
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a member</DialogTitle>
          <DialogDescription>They’ll get a sign-in link by email. Signing in accepts the invitation.</DialogDescription>
        </DialogHeader>
        <form action={(fd) => run(() => createInvite(fd), "Invitation sent", () => setOpen(false))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="inv-email">Email</Label>
              <Input id="inv-email" name="email" type="email" required autoComplete="off" placeholder="name@college.edu" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-name">Full name</Label>
              <Input id="inv-name" name="full_name" maxLength={120} placeholder="Optional" />
            </div>
            <div className="space-y-1.5">
              <Label>Committee</Label>
              <SimpleSelect name="committee_id" value={committee || null} onValueChange={setCommittee} options={committees.map((c) => ({ value: c.id, label: c.name }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <SimpleSelect
                key={committee}
                name="role"
                defaultValue={roles.includes("member") ? "member" : null}
                options={roles.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
                disabled={!committee}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Team (optional)</Label>
              <SimpleSelect
                key={`t-${committee}`}
                name="team_id"
                options={[{ value: "", label: "No team yet" }, ...teams.filter((t) => t.committee_id === committee).map((t) => ({ value: t.id, label: t.name }))]}
                defaultValue=""
                disabled={!committee}
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Invited by {inviter}. Invitations expire after 14 days.</p>
          <DialogFooter>
            <Button type="submit" disabled={pending || !committee}>
              {pending ? "Sending…" : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function InviteActions({ id, email, state }: { id: string; email: string; state: string }) {
  const [pending, run] = useAction();
  const [confirm, setConfirm] = useState(false);
  if (state === "accepted") return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${email}`} disabled={pending} />}>
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => run(() => resendInvite(id), `Invitation re-sent to ${email}`)}>
            {state === "pending" ? "Resend email" : "Reopen and resend"}
          </DropdownMenuItem>
          {state === "pending" && (
            <DropdownMenuItem variant="destructive" onClick={() => setConfirm(true)}>
              Revoke
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this invitation?</AlertDialogTitle>
            <AlertDialogDescription>
              {email} won’t be added to the committee if they sign in. You can reopen it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => run(() => revokeInvite(id), "Invitation revoked", () => setConfirm(false))}>
              Revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
