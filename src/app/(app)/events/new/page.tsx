import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { eventAccess, getEventConfig } from "@/lib/events/queries";
import { EventForm } from "../event-form";

export const metadata: Metadata = { title: "New event" };
export const instant = false;

export default async function NewEventPage() {
  const session = await getSession();
  if (!session.edition) redirect("/events");
  const [committees, teams, config, people] = await Promise.all([
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    getEventConfig(),
    getDirectory(session.edition.id),
  ]);
  const can = eventAccess(session, teams);
  if (!can.canCreate) redirect("/events");
  const mine = committees.filter((c) => can.managesCoverage(c.id)).map((c) => c.id);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">New event</h1>
        <p className="text-sm text-muted-foreground">Add every day or session; coverage is planned per committee on the event page.</p>
      </div>
      <EventForm
        defaults={{ committees: mine, confirmation_required: true }}
        committees={committees.map((c) => ({ value: c.id, label: c.name }))}
        categories={config.categories.filter((c) => c.is_active).map((c) => ({ value: c.id, label: c.name }))}
        people={people
          .filter((p) => p.memberships.some((m) => m.status === "active"))
          .map((p) => ({ value: p.id, label: p.full_name ?? p.email }))
          .sort((a, b) => a.label.localeCompare(b.label))}
      />
    </div>
  );
}
