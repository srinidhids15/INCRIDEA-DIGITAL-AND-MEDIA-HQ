"use client";

import { useState } from "react";
import { PencilIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { saveCoverageRole, saveDeliverableType, saveEventCategory, setConfigActive } from "@/lib/events/actions";

type Kind = "category" | "role" | "type";
const SAVE = { category: saveEventCategory, role: saveCoverageRole, type: saveDeliverableType };
const NOUN = { category: "event category", role: "coverage role", type: "deliverable type" };
const TABLE = { category: "event_categories", role: "coverage_roles", type: "deliverable_types" } as const;

/** Add/edit one settings row. Roles also carry an area (e.g. Photography) and the skill used to suggest people. */
export function ConfigDialog({
  kind,
  committeeId,
  row,
  skills = [],
}: {
  kind: Kind;
  committeeId?: string;
  row?: { id: string; name: string; sort_order: number; area?: string; skill_id?: string | null };
  skills?: Option[];
}) {
  const [open, setOpen] = useState(false);
  const [skill, setSkill] = useState(row?.skill_id ?? "");
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={row ? <Button variant="ghost" size="icon-xs" aria-label={`Edit ${row.name}`} /> : <Button size="sm" variant="outline" />}>
        {row ? <PencilIcon /> : <><PlusIcon /> Add</>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{row ? `Edit ${NOUN[kind]}` : `New ${NOUN[kind]}`}</DialogTitle></DialogHeader>
        <form action={(fd) => run(() => SAVE[kind](fd), "Saved", () => setOpen(false))} className="space-y-3">
          {committeeId && <input type="hidden" name="committee_id" value={committeeId} />}
          {row && <input type="hidden" name="id" value={row.id} />}
          <div className="space-y-1.5">
            <Label htmlFor={`${kind}-name`}>Name</Label>
            <Input id={`${kind}-name`} name="name" required maxLength={80} defaultValue={row?.name} />
          </div>
          {kind === "role" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="role-area">Area</Label>
                <Input id="role-area" name="area" required maxLength={40} defaultValue={row?.area} placeholder="e.g. Photography" />
              </div>
              <div className="space-y-1.5">
                <Label>Skill used to suggest people</Label>
                <input type="hidden" name="skill_id" value={skill} />
                <SimpleSelect value={skill} onValueChange={setSkill} options={[{ value: "", label: "None" }, ...skills]} placeholder="None" />
              </div>
            </>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={`${kind}-order`}>Order</Label>
            <Input id={`${kind}-order`} name="sort_order" type="number" min={0} max={999} defaultValue={row?.sort_order ?? 50} />
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ConfigActive({ kind, id, active }: { kind: Kind; id: string; active: boolean }) {
  const [pending, run] = useAction();
  return (
    <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => setConfigActive(TABLE[kind], id, !active), active ? "Deactivated" : "Reactivated")}>
      {active ? "Deactivate" : "Reactivate"}
    </Button>
  );
}
