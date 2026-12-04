"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FolderPlusIcon, PencilIcon, PlusIcon, Settings2Icon, Trash2Icon, UploadIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { createClient } from "@/lib/supabase/client";
import {
  addVersion, createCollection, deleteAsset, linkAsset, saveCategory, setAssetStatus, unlinkAsset, updateAsset,
} from "@/lib/assets/actions";
import { ASSET_FILE_TYPES, checkFile, CLEARANCES, safeName, VISIBILITIES } from "@/lib/assets/assets";

type Editable = { id: string; name: string; description: string | null; category_id: string | null; tags: string[]; visibility: string; task_id: string | null };

export function EditAssetDialog({ asset, categories, tasks }: { asset: Editable; categories: Option[]; tasks: Option[] }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}><PencilIcon /> Edit details</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit details</DialogTitle>
          <DialogDescription>Files are never replaced here: upload a new version instead.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          action={(fd) => run(() => updateAsset(asset.id, Object.fromEntries(["name", "description", "category_id", "tags", "visibility", "task_id"].map((k) => [k, String(fd.get(k) ?? "")]))), "Saved", () => setOpen(false))}
        >
          <div className="space-y-1.5">
            <Label htmlFor="e-name">Name</Label>
            <Input id="e-name" name="name" required maxLength={160} defaultValue={asset.name} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="e-category">Category</Label>
            <SimpleSelect id="e-category" name="category_id" options={[{ value: "", label: "None" }, ...categories]} defaultValue={asset.category_id ?? ""} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="e-tags">Tags</Label>
            <Input id="e-tags" name="tags" defaultValue={asset.tags.join(", ")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="e-visibility">Who can see it</Label>
            <SimpleSelect id="e-visibility" name="visibility" options={[...VISIBILITIES]} defaultValue={asset.visibility} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="e-task">Task (its review sets this asset&rsquo;s approval)</Label>
            <SimpleSelect id="e-task" name="task_id" options={[{ value: "", label: "None" }, ...tasks]} defaultValue={asset.task_id ?? ""} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="e-desc">Description</Label>
            <Textarea id="e-desc" name="description" rows={3} maxLength={2000} defaultValue={asset.description ?? ""} />
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Review moves the user may make, plus usage clearance for coordinators/heads. */
export function StatusControls({ assetId, moves, clearance, curator, approved }: {
  assetId: string; moves: string[]; clearance: string; curator: boolean; approved: boolean;
}) {
  const [pending, run] = useAction();
  const LABEL: Record<string, string> = { restore: "Restore", archived: "Archive", draft: "Back to draft", under_review: "Send for review", approved: "Approve", published: "Mark published" };
  const label = (m: string) => LABEL[m] ?? m;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {moves.map((m) => (
        <Button key={m} size="sm" variant={m === "archived" ? "ghost" : "outline"} disabled={pending}
          onClick={() => run(() => setAssetStatus(assetId, m), m === "archived" ? "Archived" : m === "restore" ? "Restored" : "Status updated")}>
          {label(m)}
        </Button>
      ))}
      {curator && (
        <SimpleSelect
          size="sm" className="w-full sm:w-64" value={clearance} disabled={pending} aria-label="Usage clearance"
          options={CLEARANCES.filter((c) => approved || c.value === "internal" || c.value === "restricted" || c.value === clearance)}
          onValueChange={(v) => v !== clearance && run(() => setAssetStatus(assetId, null, v), "Clearance updated")}
        />
      )}
    </div>
  );
}

export function NewVersionDialog({ assetId, taskId, submissions }: { assetId: string; taskId: string | null; submissions: Option[] }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"file" | "link">("file");
  const [file, setFile] = useState<File | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const submit = (fd: FormData) => start(async () => {
    const common = { note: String(fd.get("note") ?? ""), task_id: taskId ?? undefined, submission_id: String(fd.get("submission_id") ?? "") || undefined };
    let res;
    if (mode === "file") {
      if (!file) return void toast.error("Choose a file.");
      const bad = checkFile(file);
      if (bad) return void toast.error(bad);
      const path = `${assetId}/${crypto.randomUUID().slice(0, 8)}-${safeName(file.name)}`;
      const { error } = await createClient().storage.from("assets").upload(path, file, { contentType: file.type });
      if (error) return void toast.error("Upload failed. Try again.");
      res = await addVersion(assetId, { kind: "file", path, file_name: file.name, mime_type: file.type, size: file.size, ...common });
    } else {
      res = await addVersion(assetId, { kind: "link", url: String(fd.get("url") ?? ""), ...common });
    }
    if (!res.ok) return void toast.error(res.error);
    toast.success("New version added");
    setOpen(false);
    setFile(null);
    router.refresh();
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}><UploadIcon /> New version</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload a new version</DialogTitle>
          <DialogDescription>Earlier versions stay available. {taskId ? "Approval follows the linked task." : "A new version needs approving again."}</DialogDescription>
        </DialogHeader>
        <form action={submit} className="space-y-3">
          <ToggleGroup value={[mode]} onValueChange={(v) => v[0] && setMode(v[0] as "file" | "link")} variant="outline" aria-label="File or link">
            <ToggleGroupItem value="file">File</ToggleGroupItem>
            <ToggleGroupItem value="link">Drive / link</ToggleGroupItem>
          </ToggleGroup>
          {mode === "file" ? (
            <Input type="file" accept={ASSET_FILE_TYPES.join(",")} onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label="File" />
          ) : (
            <Input name="url" type="url" required placeholder="https://drive.google.com/…" aria-label="Link" />
          )}
          <div className="space-y-1.5">
            <Label htmlFor="v-note">What changed</Label>
            <Textarea id="v-note" name="note" rows={2} maxLength={500} placeholder="e.g. Colour-corrected, new logo lockup" />
          </div>
          {submissions.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="v-sub">Approval reference (task submission)</Label>
              <SimpleSelect id="v-sub" name="submission_id" options={[{ value: "", label: "None" }, ...submissions]} defaultValue="" />
            </div>
          )}
          <DialogFooter><Button type="submit" disabled={pending}>Add version</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Kind = "project" | "event" | "collection";
export function AddLink({ assetId, targets }: { assetId: string; targets: Record<Kind, Option[]> }) {
  const [pending, run] = useAction();
  const [kind, setKind] = useState<Kind>("project");
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <SimpleSelect size="sm" value={kind} onValueChange={(v) => setKind(v as Kind)} className="w-full sm:w-32" aria-label="Link to"
        options={[{ value: "project", label: "Project" }, { value: "event", label: "Event" }, { value: "collection", label: "Collection" }]} />
      <SimpleSelect key={kind} size="sm" value="" disabled={pending} placeholder="Add to…" options={targets[kind]} className="w-full sm:w-56"
        onValueChange={(v) => v && run(() => linkAsset(assetId, kind, v), "Linked")} />
    </div>
  );
}

export function UnlinkButton({ linkId, label }: { linkId: string; label: string }) {
  const [pending, run] = useAction();
  return (
    <Button size="icon-xs" variant="ghost" aria-label={`Remove from ${label}`} disabled={pending} onClick={() => run(() => unlinkAsset(linkId), "Removed")}>
      <XIcon />
    </Button>
  );
}

export function DeleteAssetButton({ assetId, name }: { assetId: string; name: string }) {
  const [pending, run] = useAction();
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  return (
    <AlertDialog onOpenChange={() => setConfirm("")}>
      <AlertDialogTrigger render={<Button size="sm" variant="ghost" className="text-destructive" disabled={pending} />}><Trash2Icon /> Delete permanently</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {name} permanently?</AlertDialogTitle>
          <AlertDialogDescription>Every version and stored file is removed. This can&rsquo;t be undone. Type the asset&rsquo;s name to confirm.</AlertDialogDescription>
        </AlertDialogHeader>
        <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Asset name" />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={confirm !== name} onClick={() => run(() => deleteAsset(assetId), "Deleted", () => router.push("/assets"))}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function CollectionDialog() {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}><FolderPlusIcon /> New collection</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New collection</DialogTitle>
          <DialogDescription>Group assets across committees (e.g. Main Stage, Official Branding). Assets aren&rsquo;t copied.</DialogDescription>
        </DialogHeader>
        <form action={(fd) => run(() => createCollection(String(fd.get("name")), String(fd.get("description") ?? "")), "Collection created", () => setOpen(false))} className="space-y-3">
          <Input name="name" required maxLength={80} placeholder="Name" aria-label="Name" />
          <Textarea name="description" rows={2} maxLength={500} placeholder="What belongs here (optional)" aria-label="Description" />
          <DialogFooter><Button type="submit" disabled={pending}>Create</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Category = { id: string; group_name: string; name: string; is_active: boolean };
/** Heads and Super Admin manage the category list; categories are data, not hardcoded. */
export function CategoriesDialog({ categories }: { categories: Category[] }) {
  const [pending, run] = useAction();
  const [group, setGroup] = useState("");
  const [name, setName] = useState("");
  const groups = [...new Set(categories.map((c) => c.group_name))];
  return (
    <Dialog>
      <DialogTrigger render={<Button size="sm" variant="outline" />}><Settings2Icon /> Categories</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Asset categories</DialogTitle>
          <DialogDescription>Turn off a category to hide it from uploads; existing assets keep it.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g} className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{g}</p>
              {categories.filter((c) => c.group_name === g).map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={c.is_active} disabled={pending} onCheckedChange={(v) => run(() => saveCategory(c.id, c.group_name, c.name, !!v), v ? "Category on" : "Category off")} />
                  {c.name}
                </label>
              ))}
            </div>
          ))}
          <form className="flex flex-col gap-2 border-t pt-3 sm:flex-row" action={() => run(() => saveCategory(null, group, name), "Category added", () => setName(""))}>
            <Input value={group} onChange={(e) => setGroup(e.target.value)} list="cat-groups" placeholder="Group" aria-label="Group" maxLength={40} required />
            <datalist id="cat-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Category" aria-label="Category" maxLength={60} required />
            <Button type="submit" size="sm" disabled={pending}><PlusIcon /> Add</Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
