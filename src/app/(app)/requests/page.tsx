import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { access } from "@/lib/people/access";
import { getCommittees } from "@/lib/people/queries";
import { listRequests, requestOptions } from "@/lib/requests/queries";
import { OPEN_REQUEST, REQUEST_STATUSES } from "@/lib/requests/requests";
import { formatDue } from "@/lib/tasks/dates";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag } from "@/components/people/badges";
import { UrlFilters } from "@/components/events/url-filters";
import { RequestDialog } from "@/components/requests/request-dialog";
import { RequestStatusBadge } from "@/components/requests/request-badge";

export const metadata: Metadata = { title: "Support requests" };
export const instant = false;

export default async function RequestsPage({ searchParams }: PageProps<"/requests">) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const can = access(session);
  const committees = await getCommittees(session.edition.id);
  const [rows, options] = await Promise.all([listRequests(session.edition.id), requestOptions(session.edition.id, can, committees)]);
  const mine = new Set(session.memberships.map((m) => m.committee.id));
  const byId = new Map(committees.map((c) => [c.id, c]));

  const box = params.box ?? "open";
  const list = rows.filter(
    (r) =>
      (box === "open" ? OPEN_REQUEST.includes(r.status as never) || r.status === "draft"
        : box === "incoming" ? mine.has(r.to_committee_id)
        : box === "outgoing" ? mine.has(r.from_committee_id) : true) &&
      (!params.status || r.status === params.status) &&
      (!params.committee || r.from_committee_id === params.committee || r.to_committee_id === params.committee),
  );
  const tag = (id: string) => {
    const c = byId.get(id);
    return c ? <CommitteeTag name={c.short_name || c.name} color={c.color} /> : null;
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Support requests</h1>
          <p className="text-sm text-muted-foreground">Ask another committee for people or creative work, and track what they agree to.</p>
        </div>
        <RequestDialog options={options} />
      </div>
      <UrlFilters
        basePath="/requests"
        params={params}
        scope={{ key: "box", options: [{ value: "open", label: "Open" }, { value: "incoming", label: "Incoming" }, { value: "outgoing", label: "Outgoing" }, { value: "all", label: "All" }] }}
        selects={[
          { key: "status", placeholder: "Any status", options: [...REQUEST_STATUSES] },
          { key: "committee", placeholder: "Any committee", options: committees.map((c) => ({ value: c.id, label: c.name })) },
        ]}
      />
      {list.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted-foreground">No requests here.</Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Request</TableHead>
                <TableHead>From → To</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Needed</TableHead>
                <TableHead className="hidden sm:table-cell">Deadline</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="max-w-64">
                    <Link href={`/requests/${r.id}`} className="block truncate font-medium hover:underline">{r.title}</Link>
                    <span className="block truncate text-xs text-muted-foreground">{r.event?.name ?? r.project?.name ?? ""}</span>
                  </TableCell>
                  <TableCell><span className="flex flex-wrap items-center gap-1">{tag(r.from_committee_id)} → {tag(r.to_committee_id)}</span></TableCell>
                  <TableCell><RequestStatusBadge status={r.status} /></TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">{r.members_needed}</TableCell>
                  <TableCell className="hidden text-xs sm:table-cell">{r.due_at ? formatDue(r.due_at) : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
