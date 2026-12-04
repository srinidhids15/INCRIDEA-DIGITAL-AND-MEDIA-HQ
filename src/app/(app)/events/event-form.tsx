"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { createEvent, updateEvent } from "@/lib/events/actions";
import { EVENT_STATUSES } from "@/lib/events/constants";

export type SessionDraft = {
  key: string;
  id?: string;
  title: string;
  date: string;
  from: string;
  to: string;
  venue: string;
};
export type EventDefaults = {
  name?: string;
  code?: string;
  status?: string;
  category_id?: string | null;
  venue?: string | null;
  venue_details?: string | null;
  coordinator_name?: string | null;
  coordinator_profile_id?: string | null;
  description?: string | null;
  requirements?: string | null;
  instructions?: string | null;
  links?: string;
  confirmation_required?: boolean;
  committees?: string[];
  sessions?: SessionDraft[];
};

let seq = 0;
const blank = (date = ""): SessionDraft => ({
  key: `s${++seq}`,
  title: "",
  date,
  from: "10:00",
  to: "12:00",
  venue: "",
});

export function EventForm({
  eventId,
  defaults,
  committees,
  categories,
  people,
}: {
  eventId?: string;
  defaults: EventDefaults;
  /** Committees the creator can pick (new events only). */
  committees: (Option & { locked?: boolean })[];
  categories: Option[];
  people: Option[];
}) {
  const router = useRouter();
  const [pending, run] = useAction();
  const [sessions, setSessions] = useState<SessionDraft[]>(defaults.sessions?.length ? defaults.sessions : [blank()]);
  const [code, setCode] = useState(defaults.code ?? "");
  const patch = (key: string, p: Partial<SessionDraft>) => setSessions((list) => list.map((s) => (s.key === key ? { ...s, ...p } : s)));

  const submit = (fd: FormData) => {
    fd.set("sessions", JSON.stringify(sessions.map((s) => ({ ...s, key: undefined }))));
    if (eventId)
      run(
        () => updateEvent(eventId, fd),
        "Event saved",
        () => router.push(`/events/${eventId}`),
      );
    else
      run(
        () => createEvent(fd),
        "Event created",
        (id) => router.push(`/events/${id}`),
      );
  };

  return (
    <form action={submit} className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 space-y-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
          <div className="space-y-1.5">
            <Label htmlFor="name">Event name</Label>
            <Input id="name" name="name" required minLength={3} maxLength={160} defaultValue={defaults.name} placeholder="Robo Wars" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="code">Code</Label>
            <Input
              id="code"
              name="code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))}
              maxLength={20}
              placeholder="ROBOWARS"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>
              Dates and times <span className="font-normal text-muted-foreground">(India time)</span>
            </Label>
            <Button type="button" variant="outline" size="sm" onClick={() => setSessions((l) => [...l, blank(l.at(-1)?.date ?? "")])} disabled={sessions.length >= 14}>
              <PlusIcon /> Add day or session
            </Button>
          </div>
          <ul className="space-y-2">
            {sessions.map((s, i) => (
              <li key={s.key}>
                <Card className="gap-2 p-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,7.5rem)_minmax(0,7.5rem)] gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs" htmlFor={`${s.key}-date`}>
                        Date
                      </Label>
                      <Input id={`${s.key}-date`} type="date" required value={s.date} onChange={(e) => patch(s.key, { date: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs" htmlFor={`${s.key}-from`}>
                        Start
                      </Label>
                      <Input id={`${s.key}-from`} type="time" required value={s.from} onChange={(e) => patch(s.key, { from: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs" htmlFor={`${s.key}-to`}>
                        End
                      </Label>
                      <Input id={`${s.key}-to`} type="time" required value={s.to} onChange={(e) => patch(s.key, { to: e.target.value })} />
                    </div>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
                    <Input
                      aria-label={`Session ${i + 1} name`}
                      placeholder={sessions.length > 1 ? `e.g. Day ${i + 1} / Finals` : "Session name (optional)"}
                      value={s.title}
                      onChange={(e) => patch(s.key, { title: e.target.value })}
                      maxLength={120}
                    />
                    <Input
                      aria-label={`Session ${i + 1} venue`}
                      placeholder="Venue if different"
                      value={s.venue}
                      onChange={(e) => patch(s.key, { venue: e.target.value })}
                      maxLength={160}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove session"
                      disabled={sessions.length === 1}
                      onClick={() => setSessions((l) => l.filter((x) => x.key !== s.key))}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">An end time earlier than the start means it runs past midnight.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="venue">Venue</Label>
            <Input id="venue" name="venue" maxLength={160} defaultValue={defaults.venue ?? ""} placeholder="Main Stage" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="venue_details">Venue details</Label>
            <Input
              id="venue_details"
              name="venue_details"
              maxLength={1000}
              defaultValue={defaults.venue_details ?? ""}
              placeholder="Entry from the north gate, green room behind stage"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" name="description" rows={3} maxLength={5000} defaultValue={defaults.description ?? ""} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="requirements">Event requirements</Label>
            <Textarea
              id="requirements"
              name="requirements"
              rows={3}
              maxLength={3000}
              defaultValue={defaults.requirements ?? ""}
              placeholder="What the event needs from HQ overall"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="instructions">Additional instructions</Label>
            <Textarea id="instructions" name="instructions" rows={3} maxLength={3000} defaultValue={defaults.instructions ?? ""} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="links">Reference documents</Label>
          <Textarea
            id="links"
            name="links"
            rows={2}
            defaultValue={defaults.links ?? ""}
            placeholder={"One per line, optionally with a label:\nRun sheet | https://drive.google.com/…"}
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Category</Label>
          <SimpleSelect name="category_id" defaultValue={defaults.category_id ?? ""} options={[{ value: "", label: "None" }, ...categories]} placeholder="None" />
        </div>
        <div className="space-y-1.5">
          <Label>Status</Label>
          {eventId ? (
            <p className="text-sm text-muted-foreground">Change it from the event page.</p>
          ) : (
            <SimpleSelect name="status" defaultValue={defaults.status ?? "planning"} options={EVENT_STATUSES.filter((s) => ["draft", "planning", "scheduled"].includes(s.value))} />
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="coordinator_name">Event coordinator</Label>
          <Input id="coordinator_name" name="coordinator_name" maxLength={120} defaultValue={defaults.coordinator_name ?? ""} placeholder="Name (club, faculty or student)" />
          <SimpleSelect
            name="coordinator_profile_id"
            defaultValue={defaults.coordinator_profile_id ?? ""}
            options={[{ value: "", label: "Not an HQ member" }, ...people]}
            placeholder="Not an HQ member"
          />
        </div>
        {!eventId && (
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Participating committees</legend>
            {committees.map((c) => (
              <label key={c.value} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="committees" value={c.value} defaultChecked={defaults.committees?.includes(c.value)} className="size-4 accent-foreground" />
                {c.label}
              </label>
            ))}
            <p className="text-xs text-muted-foreground">Each committee plans its own coverage. Others can join later from the event page.</p>
          </fieldset>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="confirmation_required" defaultChecked={defaults.confirmation_required ?? true} className="mt-0.5 size-4 accent-foreground" />
          <span>
            Members confirm their duties
            <span className="block text-xs text-muted-foreground">They see a Confirm button on My Event Assignments.</span>
          </span>
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {eventId ? "Save event" : "Create event"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}
