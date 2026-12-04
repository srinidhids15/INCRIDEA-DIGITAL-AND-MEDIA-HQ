"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArchiveIcon, PencilIcon, PlusIcon, SendIcon, Trash2Icon, UndoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SimpleSelect } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { createClient } from "@/lib/supabase/client";
import { createBrandResource, deleteBrandResource, setBrandFile, setBrandStatus, updateBrandResource } from "@/lib/brand/actions";
import { BRAND_KINDS, BRAND_MAX_MB, brandFileType } from "@/lib/brand/brand";
import { safeName } from "@/lib/assets/assets";

type Resource = { id: string; kind: string; title: string; body: string | null; value: string | null; url: string | null; status: string; sort_order: number };

/** Add or edit a resource; an optional file is uploaded to the private `brand` bucket under the resource id. */
export function BrandDialog({ resource }: { resource?: Resource }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(resource?.kind ?? "guideline");
  const [file, setFile] = useState<File | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const submit = (fd: FormData) =>
    start(async () => {
      const type = file ? brandFileType(file) : null;
      if (file && !type) return void toast.error("Upload PNG, JPG, WebP, SVG, PDF, ZIP or font files.");
      if (file && file.size > BRAND_MAX_MB * 1024 * 1024) return void toast.error(`Files must be ${BRAND_MAX_MB} MB or smaller.`);
      const saved = resource ? await updateBrandResource(resource.id, resource.kind, fd) : await createBrandResource(fd);
      if (!saved.ok) return void toast.error(saved.error);
      const id = resource?.id ?? (saved.data as string);
      if (file && type) {
        const path = `${id}/${Date.now()}-${safeName(file.name)}`;
        const up = await createClient().storage.from("brand").upload(path, file, { contentType: type });
        if (up.error) return void toast.error("Saved, but the file upload failed.");
        const rec = await setBrandFile(id, path, file.name, type);
        if (!rec.ok) return void toast.error(rec.error);
      }
      toast.success(resource ? "Saved" : "Added");
      setOpen(false);
      setFile(null);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size={resource ? "icon-sm" : "sm"} variant={resource ? "ghost" : "default"} aria-label={resource ? `Edit ${resource.title}` : undefined} />}>
        {resource ? <PencilIcon /> : <><PlusIcon /> Add resource</>}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{resource ? "Edit brand resource" : "Add an official brand resource"}</DialogTitle>
          <DialogDescription>Only add verified, official material. Drafts are visible to brand managers only until published.</DialogDescription>
        </DialogHeader>
        <form action={submit} className="space-y-3">
          {!resource && (
            <div className="space-y-1.5">
              <Label htmlFor="b-kind">Kind</Label>
              <SimpleSelect id="b-kind" name="kind" options={BRAND_KINDS} value={kind} onValueChange={setKind} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="b-title">Title</Label>
            <Input id="b-title" name="title" required maxLength={120} defaultValue={resource?.title} />
          </div>
          {(kind === "colour" || kind === "font" || kind === "typography") && (
            <div className="space-y-1.5">
              <Label htmlFor="b-value">{kind === "colour" ? "Hex code" : "Font family"}</Label>
              <Input id="b-value" name="value" required={kind === "colour"} maxLength={200} defaultValue={resource?.value ?? ""} placeholder={kind === "colour" ? "#000000" : ""} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="b-body">{kind === "guideline" || kind === "typography" ? "Guideline text" : "Notes / usage"}</Label>
            <Textarea id="b-body" name="body" rows={4} maxLength={5000} defaultValue={resource?.body ?? ""} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="b-url">Link (Drive, Canva, Figma…)</Label>
            <Input id="b-url" name="url" type="url" maxLength={1000} defaultValue={resource?.url ?? ""} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="b-file">{resource ? "Replace file (new version)" : "File"} · ≤{BRAND_MAX_MB} MB</Label>
            <Input id="b-file" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="b-status">Status</Label>
              <SimpleSelect id="b-status" name="status" options={[{ value: "draft", label: "Draft" }, { value: "published", label: "Published" }]} defaultValue={resource?.status === "published" ? "published" : "draft"} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-order">Order</Label>
              <Input id="b-order" name="sort_order" type="number" defaultValue={resource?.sort_order ?? 0} />
            </div>
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BrandStatusButtons({ id, status, canDelete }: { id: string; status: string; canDelete: boolean }) {
  const [pending, run] = useAction();
  return (
    <span className="flex items-center">
      {status === "draft" && <Button size="icon-sm" variant="ghost" disabled={pending} title="Publish" aria-label="Publish" onClick={() => run(() => setBrandStatus(id, "published"), "Published")}><SendIcon /></Button>}
      {status !== "archived" && <Button size="icon-sm" variant="ghost" disabled={pending} title="Archive" aria-label="Archive" onClick={() => run(() => setBrandStatus(id, "archived"), "Archived")}><ArchiveIcon /></Button>}
      {status === "archived" && <Button size="icon-sm" variant="ghost" disabled={pending} title="Restore as draft" aria-label="Restore as draft" onClick={() => run(() => setBrandStatus(id, "draft"), "Restored as draft")}><UndoIcon /></Button>}
      {status === "archived" && canDelete && <Button size="icon-sm" variant="ghost" disabled={pending} title="Delete permanently" aria-label="Delete permanently" onClick={() => confirm("Delete this resource and its files permanently?") && run(() => deleteBrandResource(id), "Deleted")}><Trash2Icon /></Button>}
    </span>
  );
}
