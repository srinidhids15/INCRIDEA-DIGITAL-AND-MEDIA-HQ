"use client";

import { useState } from "react";
import { PencilIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { SimpleSelect } from "@/components/people/simple-select";
import { MultiSelect } from "@/components/people/multi-select";
import { useAction } from "@/components/people/use-action";
import { reviewSuggestion, saveCategory, saveSkill, setCategoryActive, setSkillActive } from "@/lib/people/actions";

type Opt = { value: string; label: string };

export function CategoryDialog({ category }: { category?: { id: string; name: string; kind: string; sort_order: number } }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant={category ? "ghost" : "outline"} size={category ? "icon-sm" : "sm"} aria-label={category ? `Edit ${category.name}` : undefined} />}>
        {category ? <PencilIcon /> : <><PlusIcon /> Category</>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? "Edit category" : "New category"}</DialogTitle>
          <DialogDescription>Categories group skills in pickers and filters.</DialogDescription>
        </DialogHeader>
        <form action={(fd) => run(() => saveCategory(fd), "Category saved", () => setOpen(false))} className="space-y-4">
          {category && <input type="hidden" name="id" value={category.id} />}
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">Name</Label>
            <Input id="cat-name" name="name" required maxLength={60} defaultValue={category?.name} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <SimpleSelect
                name="kind"
                defaultValue={category?.kind ?? "skill"}
                disabled={!!category}
                options={[{ value: "skill", label: "Skills" }, { value: "software", label: "Software" }]}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-order">Order</Label>
              <Input id="cat-order" name="sort_order" type="number" defaultValue={category?.sort_order ?? 0} />
            </div>
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SkillDialog({
  skill,
  categories,
  committees,
}: {
  skill?: { id: string; name: string; aliases: string[]; category_id: string; committee_ids: string[] };
  categories: Opt[];
  committees: Opt[];
}) {
  const [open, setOpen] = useState(false);
  const [linked, setLinked] = useState(skill?.committee_ids ?? []);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant={skill ? "ghost" : "default"} size={skill ? "icon-sm" : "default"} aria-label={skill ? `Edit ${skill.name}` : undefined} />}>
        {skill ? <PencilIcon /> : <><PlusIcon /> Add skill or software</>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{skill ? `Edit ${skill.name}` : "Add skill or software"}</DialogTitle>
          <DialogDescription>Describe an ability or a tool, not a job title. Renaming keeps everyone’s levels.</DialogDescription>
        </DialogHeader>
        <form action={(fd) => run(() => saveSkill(fd), "Saved", () => setOpen(false))} className="space-y-4">
          {skill && <input type="hidden" name="id" value={skill.id} />}
          <div className="space-y-1.5">
            <Label htmlFor="sk-name">Name</Label>
            <Input id="sk-name" name="name" required maxLength={80} defaultValue={skill?.name} />
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <SimpleSelect name="category_id" defaultValue={skill?.category_id ?? null} options={categories} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sk-aliases">Search aliases</Label>
            <Input id="sk-aliases" name="aliases" defaultValue={skill?.aliases.join(", ")} placeholder="premiere, pr" />
            <p className="text-xs text-muted-foreground">Comma-separated words people might search for.</p>
          </div>
          <div className="space-y-1.5">
            <Label>Relevant committees</Label>
            <MultiSelect options={committees} value={linked} onChange={setLinked} name="committee_ids" placeholder="None" />
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ActiveButton({ id, isActive, kind }: { id: string; isActive: boolean; kind: "skill" | "category" }) {
  const [pending, run] = useAction();
  const fn = kind === "skill" ? setSkillActive : setCategoryActive;
  return (
    <Button variant="ghost" size="xs" disabled={pending} onClick={() => run(() => fn(id, !isActive), isActive ? "Deactivated" : "Activated")}>
      {isActive ? "Deactivate" : "Activate"}
    </Button>
  );
}

export function SuggestionReview({
  suggestion,
  categories,
}: {
  suggestion: { id: string; name: string; kind: string; committee_id: string | null };
  categories: (Opt & { kind: string })[];
}) {
  const [pending, run] = useAction();
  const [name, setName] = useState(suggestion.name);
  const [category, setCategory] = useState("");
  const submit = (decision: "approve" | "reject") => {
    const fd = new FormData();
    fd.set("id", suggestion.id);
    fd.set("decision", decision);
    fd.set("name", name);
    fd.set("category_id", category);
    if (suggestion.committee_id) fd.set("committee_id", suggestion.committee_id);
    run(() => reviewSuggestion(fd), decision === "approve" ? `${name} added to the library` : "Suggestion rejected");
  };
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Input value={name} onChange={(e) => setName(e.target.value)} className="h-7 sm:w-48" aria-label="Skill name" />
      <SimpleSelect
        size="sm"
        className="sm:w-48"
        value={category || null}
        onValueChange={setCategory}
        options={categories.filter((c) => c.kind === suggestion.kind)}
        placeholder="Category…"
      />
      <div className="flex gap-1">
        <Button size="sm" disabled={pending || !category} onClick={() => submit("approve")}>Approve</Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => submit("reject")}>Reject</Button>
      </div>
    </div>
  );
}
