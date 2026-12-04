"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PencilIcon, PlusIcon, UserMinusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { SimpleSelect } from "@/components/people/simple-select";
import { MultiSelect } from "@/components/people/multi-select";
import { useAction } from "@/components/people/use-action";
import { addTeamMembers, removeTeamMember, saveTeam, setTeamActive, setTeamLead } from "@/lib/people/actions";

export function TeamDialog({
  team,
  committees,
}: {
  team?: { id: string; name: string; description: string | null };
  committees?: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant={team ? "outline" : "default"} size={team ? "sm" : "default"} />}>
        {team ? <><PencilIcon /> Edit</> : <><PlusIcon /> New team</>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{team ? "Edit team" : "Create a team"}</DialogTitle>
          <DialogDescription>Teams are flexible groups inside a committee. Members can be in more than one.</DialogDescription>
        </DialogHeader>
        <form
          action={(fd) =>
            run(() => saveTeam(fd), team ? "Team updated" : "Team created", (d) => {
              setOpen(false);
              if (!team && d) router.push(`/teams/${d.id}`);
            })
          }
          className="space-y-4"
        >
          {team && <input type="hidden" name="id" value={team.id} />}
          {!team && committees && (
            <div className="space-y-1.5">
              <Label>Committee</Label>
              <SimpleSelect name="committee_id" defaultValue={committees.length === 1 ? committees[0].id : null} options={committees.map((c) => ({ value: c.id, label: c.name }))} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="team-name">Name</Label>
            <Input id="team-name" name="name" required maxLength={80} defaultValue={team?.name} placeholder="Reel Editing Team" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-desc">Description</Label>
            <Textarea id="team-desc" name="description" maxLength={300} rows={2} defaultValue={team?.description ?? ""} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>{team ? "Save" : "Create team"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TeamActiveToggle({ teamId, isActive }: { teamId: string; isActive: boolean }) {
  const [pending, run] = useAction();
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => setTeamActive(teamId, !isActive), isActive ? "Team deactivated" : "Team reactivated")}>
      {isActive ? "Deactivate" : "Reactivate"}
    </Button>
  );
}

export function LeadSelect({ teamId, leadId, options }: { teamId: string; leadId: string | null; options: { value: string; label: string }[] }) {
  const [pending, run] = useAction();
  return (
    <SimpleSelect
      size="sm"
      className="w-56"
      value={leadId ?? ""}
      onValueChange={(v) => run(() => setTeamLead(teamId, v || null), "Team leader updated")}
      options={[{ value: "", label: "No leader" }, ...options]}
      disabled={pending}
    />
  );
}

export function AddMembers({ teamId, options }: { teamId: string; options: { value: string; label: string; hint?: string }[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, run] = useAction();
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <div className="sm:w-72">
        <MultiSelect options={options} value={picked} onChange={setPicked} placeholder={options.length ? "Choose members to add…" : "Everyone is already in"} />
      </div>
      <Button variant="outline" disabled={pending || !picked.length} onClick={() => run(() => addTeamMembers(teamId, picked), `${picked.length} added`, () => setPicked([]))}>
        <PlusIcon /> Add
      </Button>
    </div>
  );
}

export function RemoveMember({ teamId, membershipId, name }: { teamId: string; membershipId: string; name: string }) {
  const [pending, run] = useAction();
  return (
    <Button variant="ghost" size="icon-sm" aria-label={`Remove ${name} from team`} disabled={pending} onClick={() => run(() => removeTeamMember(teamId, membershipId), `${name} removed`)}>
      <UserMinusIcon />
    </Button>
  );
}
