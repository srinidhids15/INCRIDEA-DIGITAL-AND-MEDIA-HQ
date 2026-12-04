"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { createClient } from "@/lib/supabase/client";
import { addVersion, createAsset, discardAsset, type AssetMeta } from "@/lib/assets/actions";
import { ASSET_FILE_TYPES, ASSET_MAX_MB, checkFile, safeName, VISIBILITIES } from "@/lib/assets/assets";

export type UploadOptions = { committees: Option[]; categories: Option[]; collections: Option[]; tasks: Option[] };
type Context = Pick<AssetMeta, "project_id" | "event_id" | "collection_id">;

/** Upload one or more files (≤50 MB each) or add a Drive/external link. One asset per file, sharing the details entered. */
export function UploadDialog({ options, context = {}, label = "Upload" }: { options: UploadOptions; context?: Context; label?: string }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"file" | "link">("file");
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!options.committees.length) return null;

  const submit = (fd: FormData) => start(async () => {
    const base: AssetMeta = {
      committee_id: String(fd.get("committee_id") ?? ""), name: String(fd.get("name") ?? ""), description: String(fd.get("description") ?? ""),
      category_id: String(fd.get("category_id") ?? ""), tags: String(fd.get("tags") ?? ""), visibility: String(fd.get("visibility") ?? ""),
      task_id: String(fd.get("task_id") ?? ""), ...context,
      collection_id: context.collection_id ?? String(fd.get("collection_id") ?? ""),
    };
    if (mode === "link") {
      const made = await createAsset(base);
      if (!made.ok) return void toast.error(made.error);
      const v = await addVersion(made.data!, { kind: "link", url: String(fd.get("url") ?? ""), file_name: base.name, note: "First upload" });
      if (!v.ok) { await discardAsset(made.data!); return void toast.error(v.error); }
      toast.success("Link added");
    } else {
      if (!files.length) return void toast.error("Choose at least one file.");
      const bad = files.map(checkFile).find(Boolean);
      if (bad) return void toast.error(bad);
      let ok = 0;
      for (const [i, f] of files.entries()) {
        setProgress(`Uploading ${i + 1} of ${files.length}…`);
        const name = files.length === 1 && base.name ? base.name : f.name.replace(/\.[^.]+$/, "");
        const made = await createAsset({ ...base, name });
        if (!made.ok) { toast.error(`${f.name}: ${made.error}`); continue; }
        const path = `${made.data}/v1-${crypto.randomUUID().slice(0, 8)}-${safeName(f.name)}`;
        const { error } = await createClient().storage.from("assets").upload(path, f, { contentType: f.type });
        if (error) { await discardAsset(made.data!); toast.error(`${f.name}: upload failed.`); continue; }
        // shortcut: if recording the version fails the file stays in storage unreferenced; Super Admin can clear it.
        const v = await addVersion(made.data!, { kind: "file", path, file_name: f.name, mime_type: f.type, size: f.size, note: "First upload" });
        if (!v.ok) { await discardAsset(made.data!); toast.error(`${f.name}: ${v.error}`); continue; }
        ok++;
      }
      setProgress("");
      if (!ok) return;
      toast.success(ok === 1 ? "Uploaded" : `${ok} files uploaded`);
    }
    setOpen(false);
    setFiles([]);
    router.refresh();
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setFiles([]); }}>
      <DialogTrigger render={<Button size="sm" />}><UploadIcon /> {label}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add to the asset library</DialogTitle>
          <DialogDescription>
            Files up to {ASSET_MAX_MB} MB each. Raw or long video stays on Drive: add the link instead.
          </DialogDescription>
        </DialogHeader>
        <form action={submit} className="space-y-3">
          <ToggleGroup value={[mode]} onValueChange={(v) => v[0] && setMode(v[0] as "file" | "link")} variant="outline" aria-label="Upload or link">
            <ToggleGroupItem value="file">Files</ToggleGroupItem>
            <ToggleGroupItem value="link">Drive / link</ToggleGroupItem>
          </ToggleGroup>
          {mode === "file" ? (
            <div className="space-y-1.5">
              <Label htmlFor="u-files">Files</Label>
              <Input id="u-files" type="file" multiple accept={ASSET_FILE_TYPES.join(",")} onChange={(e) => setFiles([...(e.target.files ?? [])])} />
              {files.length > 1 && <p className="text-xs text-muted-foreground">{files.length} files: each becomes its own asset named after the file.</p>}
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="u-url">Link</Label>
              <Input id="u-url" name="url" type="url" required placeholder="https://drive.google.com/…" />
            </div>
          )}
          {(mode === "link" || files.length <= 1) && (
            <div className="space-y-1.5">
              <Label htmlFor="u-name">Name</Label>
              <Input id="u-name" name="name" required={mode === "link"} maxLength={160} placeholder={mode === "file" ? "Defaults to the file name" : "Pro Show raw footage"} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="u-committee">Committee</Label>
              <SimpleSelect id="u-committee" name="committee_id" options={options.committees} defaultValue={options.committees[0]!.value} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-visibility">Who can see it</Label>
              <SimpleSelect id="u-visibility" name="visibility" options={[...VISIBILITIES]} defaultValue="committee" />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="u-category">Category</Label>
              <SimpleSelect id="u-category" name="category_id" options={[{ value: "", label: "None" }, ...options.categories]} defaultValue="" />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="u-tags">Tags</Label>
              <Input id="u-tags" name="tags" placeholder="stage, day 1, crowd" />
            </div>
            {options.tasks.length > 0 && (
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="u-task">Task (its review approves the asset)</Label>
                <SimpleSelect id="u-task" name="task_id" options={[{ value: "", label: "None" }, ...options.tasks]} defaultValue="" />
              </div>
            )}
            {!context.collection_id && options.collections.length > 0 && (
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="u-collection">Collection</Label>
                <SimpleSelect id="u-collection" name="collection_id" options={[{ value: "", label: "None" }, ...options.collections]} defaultValue="" />
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="u-desc">Description</Label>
            <Textarea id="u-desc" name="description" rows={2} maxLength={2000} />
          </div>
          <DialogFooter className="items-center">
            {progress && <span className="text-xs text-muted-foreground" aria-live="polite">{progress}</span>}
            <Button type="submit" disabled={pending}>{mode === "file" ? "Upload" : "Add link"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
