import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDirectory, getTeams } from "@/lib/people/queries";
import { eventAccess, getEventConfig, getEventDetail } from "@/lib/events/queries";
import { istDay } from "@/lib/events/schedule";
import { EventForm } from "../../event-form";

export const metadata: Metadata = { title: "Edit event" };
export const instant = false;

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });

export default async function EditEventPage({ params }: PageProps<"/events/[id]/edit">) {
  const { id } = await params;
  const session = await getSession();
  if (!session.edition) notFound();
  const [detail, teams, config, people] = await Promise.all([getEventDetail(id), getTeams(session.edition.id), getEventConfig(), getDirectory(session.edition.id)]);
  if (!detail) notFound();
  const { event } = detail;
  if (!eventAccess(session, teams).managesEvent(event)) redirect(`/events/${id}`);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Edit {event.name}</h1>
        <p className="text-sm text-muted-foreground">People on duty are notified when the time or venue changes.</p>
      </div>
      <EventForm
        eventId={event.id}
        defaults={{
          ...event,
          committees: undefined,
          links: event.reference_links.map((l) => (l.title ? `${l.title} | ${l.url}` : l.url)).join("\n"),
          sessions: event.sessions.map((s) => ({ key: s.id, id: s.id, title: s.title ?? "", date: istDay(s.starts_at), from: hhmm(s.starts_at), to: hhmm(s.ends_at), venue: s.venue ?? "" })),
        }}
        committees={[]}
        categories={config.categories.filter((c) => c.is_active || c.id === event.category_id).map((c) => ({ value: c.id, label: c.name }))}
        people={people.map((p) => ({ value: p.id, label: p.full_name ?? p.email })).sort((a, b) => a.label.localeCompare(b.label))}
      />
    </div>
  );
}
