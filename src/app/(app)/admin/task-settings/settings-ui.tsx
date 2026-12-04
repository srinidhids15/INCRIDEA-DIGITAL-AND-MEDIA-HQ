"use client";

import { useState } from "react";
import { PencilIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAction } from "@/components/people/use-action";
import { saveTaskCategory, saveWorkloadSettings, setTaskCategoryActive } from "@/lib/tasks/actions";
import type { WorkloadSettings } from "@/lib/tasks/workload";

export function CategoryDialog({ committeeId, category }: { committeeId: string; category?: { id: string; name: string; sort_order: number } }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={category ? <Button variant="ghost" size="icon-xs" aria-label={`Edit ${category.name}`} /> : <Button size="sm" variant="outline" />}>
        {category ? <PencilIcon /> : <><PlusIcon /> Add category</>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{category ? "Edit category" : "New task category"}</DialogTitle></DialogHeader>
        <form action={(fd) => run(() => saveTaskCategory(fd), category ? "Category updated" : "Category added", () => setOpen(false))} className="space-y-3">
          <input type="hidden" name="committee_id" value={committeeId} />
          {category && <input type="hidden" name="id" value={category.id} />}
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">Name</Label>
            <Input id="cat-name" name="name" required maxLength={60} defaultValue={category?.name} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cat-order">Order</Label>
            <Input id="cat-order" name="sort_order" type="number" min={0} max={999} defaultValue={category?.sort_order ?? 50} />
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CategoryActive({ id, active }: { id: string; active: boolean }) {
  const [pending, run] = useAction();
  return (
    <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => setTaskCategoryActive(id, !active), active ? "Deactivated" : "Reactivated")}>
      {active ? "Deactivate" : "Reactivate"}
    </Button>
  );
}

export function WorkloadForm({ committeeId, bands }: { committeeId: string; bands: WorkloadSettings }) {
  const [pending, run] = useAction();
  return (
    <form action={(fd) => run(() => saveWorkloadSettings(fd), "Workload bands saved")} className="h-fit space-y-3 rounded-xl border p-4">
      <p className="text-sm font-medium">Workload bands</p>
      <p className="text-xs text-muted-foreground">Open tasks at which someone counts as having a normal, high or overloaded workload. Fewer means available capacity.</p>
      <input type="hidden" name="committee_id" value={committeeId} />
      {([["normal_from", "Normal from"], ["high_from", "High from"], ["overloaded_from", "Overloaded from"]] as const).map(([k, label]) => (
        <div key={k} className="flex items-center justify-between gap-3">
          <Label htmlFor={`${committeeId}-${k}`} className="font-normal">{label}</Label>
          <Input id={`${committeeId}-${k}`} name={k} type="number" min={1} max={50} defaultValue={bands[k]} className="w-20" />
        </div>
      ))}
      <Button type="submit" size="sm" disabled={pending}>Save</Button>
    </form>
  );
}
