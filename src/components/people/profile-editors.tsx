"use client";

import { useRef, useState } from "react";
import { ImagePlusIcon, LightbulbIcon, PencilIcon, PlusIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  addPortfolioImage, addPortfolioLink, deleteEquipment, deletePortfolioItem, removeMySkill, saveEquipment, saveMySkill,
  setAvatar, suggestSkill, updateProfile, type SkillInput,
} from "@/lib/people/actions";
import {
  ACADEMIC_YEARS, AVAILABILITY, EQUIPMENT_CATEGORIES, LEVELS, OWNERSHIP, PLATFORMS, WORK_PREFERENCES, labelOf, yearLabel,
} from "@/lib/people/constants";
import type { TaxonomySkill } from "@/lib/people/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { PersonAvatar } from "./badges";
import { MultiSelect } from "./multi-select";
import { SimpleSelect } from "./simple-select";
import { useAction } from "./use-action";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Uploads to `<bucket>/<uid>/<random>.<ext>` with the user's own session (storage RLS: own folder only). */
async function upload(bucket: "avatars" | "portfolio", userId: string, file: File, maxMb: number) {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("Use a JPG, PNG or WebP image.");
  if (file.size > maxMb * 1024 * 1024) throw new Error(`Images must be ${maxMb} MB or smaller.`);
  const path = `${userId}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
  const supabase = createClient();
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type });
  if (error) throw new Error("Upload failed. Try again.");
  return { path, url: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl };
}

// ───────────── Details ─────────────

export type DetailsValues = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  usn: string | null;
  department: string | null;
  year_of_study: number | null;
  section: string | null;
  bio: string | null;
  work_preferences: string[];
  phone: string | null;
  whatsapp: string | null;
};

export function DetailsForm({ values, submitLabel = "Save changes", onSaved }: { values: DetailsValues; submitLabel?: string; onSaved?: () => void }) {
  const [pending, run] = useAction();
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onAvatar = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await upload("avatars", values.id, file, 2);
      run(() => setAvatar(url), "Photo updated");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <form action={(fd) => run(() => updateProfile(fd), "Profile saved", onSaved)} className="space-y-6">
      <div className="flex items-center gap-4">
        <PersonAvatar name={values.full_name ?? values.email} url={values.avatar_url} className="size-16" />
        <div className="space-x-2">
          <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => onAvatar(e.target.files?.[0])} />
          <Button type="button" variant="outline" size="sm" disabled={uploading || pending} onClick={() => fileRef.current?.click()}>
            <UploadIcon /> {uploading ? "Uploading…" : values.avatar_url ? "Change photo" : "Upload photo"}
          </Button>
          {values.avatar_url && (
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => run(() => setAvatar(null), "Photo removed")}>
              Remove
            </Button>
          )}
          <p className="mt-1 text-xs text-muted-foreground">JPG, PNG or WebP, up to 2 MB.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="full_name">
          <Input id="full_name" name="full_name" defaultValue={values.full_name ?? ""} required maxLength={120} />
        </Field>
        <Field label="Email" hint="Your sign-in address. Ask a Super Admin to change it.">
          <Input value={values.email} disabled readOnly />
        </Field>
        <Field label="USN" htmlFor="usn">
          <Input id="usn" name="usn" defaultValue={values.usn ?? ""} maxLength={20} placeholder="4NM22CS001" />
        </Field>
        <Field label="Department" htmlFor="department">
          <Input id="department" name="department" defaultValue={values.department ?? ""} maxLength={80} placeholder="Computer Science" />
        </Field>
        <Field label="Academic year">
          <SimpleSelect
            name="year_of_study"
            defaultValue={values.year_of_study ? String(values.year_of_study) : null}
            options={ACADEMIC_YEARS.map((y) => ({ value: String(y), label: yearLabel(y) }))}
          />
        </Field>
        <Field label="Section" htmlFor="section">
          <Input id="section" name="section" defaultValue={values.section ?? ""} maxLength={10} placeholder="A" />
        </Field>
        <Field label="Phone" htmlFor="phone" hint="Visible only to you, your committee's coordinators and heads, and Super Admins.">
          <Input id="phone" name="phone" type="tel" defaultValue={values.phone ?? ""} maxLength={20} placeholder="+91 98xxxxxxxx" />
        </Field>
        <Field label="WhatsApp (if different)" htmlFor="whatsapp">
          <Input id="whatsapp" name="whatsapp" type="tel" defaultValue={values.whatsapp ?? ""} maxLength={20} />
        </Field>
      </div>

      <Field label="Short intro" htmlFor="bio" hint="Up to 500 characters. What you do and what you'd like to work on.">
        <Textarea id="bio" name="bio" defaultValue={values.bio ?? ""} maxLength={500} rows={3} />
      </Field>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Work preferences</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {WORK_PREFERENCES.map((w) => (
            <label key={w.value} className="flex items-center gap-2 text-sm">
              <Checkbox name="work_preferences" value={w.value} defaultChecked={values.work_preferences.includes(w.value)} />
              {w.label}
            </label>
          ))}
        </div>
      </fieldset>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}

// ───────────── Skills & software ─────────────

export type MySkill = SkillInput & { verified_at: string | null };

const LEVEL_OPTIONS = [...LEVELS.map((l) => ({ value: String(l.value), label: l.label })), { value: "0", label: "Want to learn" }];

function SkillRow({ skill, mine }: { skill: TaxonomySkill; mine: MySkill }) {
  const [pending, run] = useAction();
  const save = (patch: Partial<SkillInput>) => {
    const next = { ...mine, ...patch };
    if (next.proficiency === null) next.wants_to_learn = true;
    run(() => saveMySkill(next));
  };
  const flag = (key: "is_learning" | "available" | "is_preferred", label: string, disabled = false) => (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Checkbox checked={mine[key]} disabled={pending || disabled} onCheckedChange={(v) => save({ [key]: !!v })} />
      {label}
    </label>
  );
  return (
    <li className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{skill.name}</p>
        <p className="text-xs text-muted-foreground">
          {skill.category}
          {mine.verified_at && " · Verified"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SimpleSelect
          size="sm"
          className="w-36"
          value={String(mine.proficiency ?? 0)}
          onValueChange={(v) => save({ proficiency: Number(v) || null, wants_to_learn: v === "0" ? true : mine.wants_to_learn })}
          options={LEVEL_OPTIONS}
          disabled={pending}
        />
        {flag("is_learning", "Currently learning")}
        {flag("available", "Available for work", mine.proficiency === null)}
        {flag("is_preferred", "Preferred")}
        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${skill.name}`} disabled={pending} onClick={() => run(() => removeMySkill(skill.id))}>
          <Trash2Icon />
        </Button>
      </div>
    </li>
  );
}

export function SkillsEditor({
  catalogue,
  mine,
  committees,
}: {
  catalogue: TaxonomySkill[];
  mine: MySkill[];
  committees: { id: string; name: string }[];
}) {
  const [pending, run] = useAction();
  const byId = new Map(catalogue.map((s) => [s.id, s]));
  const have = new Set(mine.map((m) => m.skill_id));

  const section = (kind: "skill" | "software", title: string, hint: string) => {
    const rows = mine.filter((m) => byId.get(m.skill_id)?.kind === kind);
    const options = catalogue
      .filter((s) => s.kind === kind && s.is_active && !have.has(s.id))
      .map((s) => ({ value: s.id, label: s.name, group: s.category, hint: s.aliases.join(" ") }));
    return (
      <section className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium">{title}</h3>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
          <div className="w-full sm:w-64">
            <MultiSelect
              options={options}
              value={[]}
              placeholder={`Add ${kind === "skill" ? "skills" : "software"}…`}
              onChange={(ids) =>
                ids[0] &&
                run(() => saveMySkill({ skill_id: ids[0], proficiency: 2, is_learning: false, wants_to_learn: false, available: true, is_preferred: false }), `${byId.get(ids[0])?.name} added`)
              }
              single
            />
          </div>
        </div>
        {rows.length ? (
          <ul className="divide-y rounded-lg border px-3" aria-busy={pending}>
            {rows
              .sort((a, b) => byId.get(a.skill_id)!.name.localeCompare(byId.get(b.skill_id)!.name))
              .map((m) => (
                <SkillRow key={m.skill_id} skill={byId.get(m.skill_id)!} mine={m} />
              ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Nothing added yet.</p>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-6">
      {section("skill", "Skills", "What you can do. Add as many as apply; they aren't job titles.")}
      {section("software", "Software", "Tools you use, with how well you know each.")}
      <SuggestSkillDialog committees={committees} />
    </div>
  );
}

function SuggestSkillDialog({ committees }: { committees: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="link" className="h-auto px-0 text-muted-foreground" />}>
        <LightbulbIcon /> Can’t find a skill or tool? Suggest one
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Suggest a skill</DialogTitle>
          <DialogDescription>A head reviews suggestions before they appear in the list.</DialogDescription>
        </DialogHeader>
        <form action={(fd) => run(() => suggestSkill(fd), "Suggestion sent for review", () => setOpen(false))} className="space-y-4">
          <Field label="Name" htmlFor="sg-name">
            <Input id="sg-name" name="name" required maxLength={80} placeholder="e.g. Stop-motion animation" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type">
              <SimpleSelect name="kind" defaultValue="skill" options={[{ value: "skill", label: "Skill" }, { value: "software", label: "Software" }]} />
            </Field>
            <Field label="Most relevant to">
              <SimpleSelect name="committee_id" options={committees.map((c) => ({ value: c.id, label: c.name }))} placeholder="Any committee" />
            </Field>
          </div>
          <Field label="Note (optional)" htmlFor="sg-note">
            <Textarea id="sg-note" name="note" maxLength={300} rows={2} />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={pending}>Send suggestion</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ───────────── Portfolio ─────────────

export type PortfolioItem = { id: string; kind: string; platform: string; url: string | null; title: string | null; imageUrl: string | null };

export function PortfolioEditor({ userId, items }: { userId: string; items: PortfolioItem[] }) {
  const [pending, run] = useAction();
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const links = items.filter((i) => i.kind === "link");
  const images = items.filter((i) => i.kind === "image");

  const onImage = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const { path } = await upload("portfolio", userId, file, 5);
      run(() => addPortfolioImage(path, file.name.replace(/\.[^.]+$/, "")), "Image added");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h3 className="text-sm font-medium">Links</h3>
        {links.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {links.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="w-24 shrink-0 text-muted-foreground">{labelOf(PLATFORMS, l.platform)}</span>
                <a href={l.url!} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate hover:underline">
                  {l.title || l.url}
                </a>
                <Button variant="ghost" size="icon-sm" aria-label="Remove link" disabled={pending} onClick={() => run(() => deletePortfolioItem(l.id), "Link removed")}>
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <form
          ref={formRef}
          action={(fd) => run(() => addPortfolioLink(fd), "Link added", () => formRef.current?.reset())}
          className="grid gap-2 sm:grid-cols-[10rem_1fr_12rem_auto]"
        >
          <SimpleSelect name="platform" defaultValue="instagram" options={PLATFORMS} />
          <Input name="url" type="url" required placeholder="https://" aria-label="Link" />
          <Input name="title" maxLength={120} placeholder="Label (optional)" aria-label="Label" />
          <Button type="submit" variant="outline" disabled={pending}>
            <PlusIcon /> Add link
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">Behance, Instagram, YouTube, Google Drive, LinkedIn, your website…</p>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium">Images ({images.length}/6)</h3>
          <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => onImage(e.target.files?.[0])} />
          <Button variant="outline" size="sm" disabled={uploading || pending || images.length >= 6} onClick={() => fileRef.current?.click()}>
            <ImagePlusIcon /> {uploading ? "Uploading…" : "Upload image"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">JPG, PNG or WebP, up to 5 MB each. Images are publicly reachable by URL: don’t upload anything private.</p>
        {images.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {images.map((i) => (
              <figure key={i.id} className="group relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- user uploads from Supabase storage */}
                <img src={i.imageUrl!} alt={i.title ?? "Portfolio image"} className="aspect-square w-full rounded-md border object-cover" />
                <Button
                  variant="secondary"
                  size="icon-sm"
                  aria-label="Remove image"
                  className="absolute top-1 right-1 opacity-90"
                  disabled={pending}
                  onClick={() => run(() => deletePortfolioItem(i.id), "Image removed")}
                >
                  <Trash2Icon />
                </Button>
              </figure>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ───────────── Equipment ─────────────

export type Equipment = { id: string; name: string; category: string; ownership: string; availability: string; notes: string | null };

function EquipmentDialog({ item, trigger, children }: { item?: Equipment; trigger: React.ReactElement; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item ? "Edit equipment" : "Add equipment"}</DialogTitle>
          <DialogDescription>Gear you own or regularly borrow. Listing it doesn’t commit it to any event.</DialogDescription>
        </DialogHeader>
        <form action={(fd) => run(() => saveEquipment(fd), item ? "Equipment updated" : "Equipment added", () => setOpen(false))} className="space-y-4">
          {item && <input type="hidden" name="id" value={item.id} />}
          <Field label="Name" htmlFor="eq-name">
            <Input id="eq-name" name="name" required maxLength={120} defaultValue={item?.name} placeholder="Sony A7 III" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Type">
              <SimpleSelect name="category" defaultValue={item?.category ?? null} options={EQUIPMENT_CATEGORIES} />
            </Field>
            <Field label="Ownership">
              <SimpleSelect name="ownership" defaultValue={item?.ownership ?? "owned"} options={OWNERSHIP} />
            </Field>
            <Field label="Availability">
              <SimpleSelect name="availability" defaultValue={item?.availability ?? "available"} options={AVAILABILITY} />
            </Field>
          </div>
          <Field label="Notes (optional)" htmlFor="eq-notes">
            <Textarea id="eq-notes" name="notes" maxLength={300} rows={2} defaultValue={item?.notes ?? ""} placeholder="Lenses, batteries, conditions for lending…" />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={pending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EquipmentEditor({ items }: { items: Equipment[] }) {
  const [pending, run] = useAction();
  return (
    <div className="space-y-3">
      {items.length ? (
        <ul className="divide-y rounded-lg border">
          {items.map((g) => (
            <li key={g.id} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{g.name}</p>
                <p className="text-xs text-muted-foreground">
                  {[labelOf(EQUIPMENT_CATEGORIES, g.category), labelOf(OWNERSHIP, g.ownership), labelOf(AVAILABILITY, g.availability)].join(" · ")}
                  {g.notes && ` · ${g.notes}`}
                </p>
              </div>
              <EquipmentDialog item={g} trigger={<Button variant="ghost" size="icon-sm" aria-label={`Edit ${g.name}`} />}>
                <PencilIcon />
              </EquipmentDialog>
              <Button variant="ghost" size="icon-sm" aria-label={`Remove ${g.name}`} disabled={pending} onClick={() => run(() => deleteEquipment(g.id), "Equipment removed")}>
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">No equipment listed. This is optional.</p>
      )}
      <EquipmentDialog trigger={<Button variant="outline" />}>
        <PlusIcon /> Add equipment
      </EquipmentDialog>
    </div>
  );
}
