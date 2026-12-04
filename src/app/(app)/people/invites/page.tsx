import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCommittees, getTeams } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { CommitteeTag, RoleBadge, StatusBadge, inviteState } from "@/components/people/badges";
import { cn } from "@/lib/utils";
import { InviteActions, InviteDialog } from "./invite-ui";

export const metadata: Metadata = { title: "Invitations" };
export const instant = false;

const STATES = ["pending", "accepted", "expired", "revoked", "all"] as const;
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—");

export default async function InvitesPage({ searchParams }: PageProps<"/people/invites">) {
  const session = await getSession();
  const can = access(session);
  if (!can.anyAtLeast("coordinator") || !session.edition) {
    return <p className="text-sm text-muted-foreground">Only coordinators, heads and Super Admins manage invitations.</p>;
  }
  const { state: rawState } = await searchParams;
  const state = STATES.includes(rawState as (typeof STATES)[number]) ? (rawState as string) : "pending";

  const supabase = await createClient();
  const [invitesRes, committees, teams] = await Promise.all([
    supabase
      .from("invites")
      .select("id, email, full_name, committee_id, role, team_id, expires_at, accepted_at, revoked_at, created_at, last_sent_at, send_count, inviter:profiles!invites_invited_by_fkey(full_name, email)")
      .eq("edition_id", session.edition.id)
      .order("created_at", { ascending: false }),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
  ]);
  if (invitesRes.error) throw invitesRes.error;
  const all = invitesRes.data.map((i) => ({ ...i, state: inviteState(i) }));
  const counts = Object.fromEntries(STATES.map((s) => [s, s === "all" ? all.length : all.filter((i) => i.state === s).length]));
  const rows = state === "all" ? all : all.filter((i) => i.state === state);
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const invitable = committees.map((c) => ({ id: c.id, name: c.name, roles: can.grantable(c.id) })).filter((c) => c.roles.length);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Invitations</h1>
          <p className="text-sm text-muted-foreground">There’s no public sign-up: people join {session.edition.name} only through an invitation.</p>
        </div>
        <InviteDialog
          committees={invitable}
          teams={teams.filter((t) => t.is_active).map((t) => ({ id: t.id, name: t.name, committee_id: t.committee_id }))}
          inviter={session.profile.full_name ?? session.profile.email}
        />
      </div>

      <nav className="flex flex-wrap gap-1 border-b" aria-label="Filter by state">
        {STATES.map((s) => (
          <Link
            key={s}
            href={`/people/invites?state=${s}`}
            aria-current={s === state ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm capitalize",
              s === state ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {s} <span className="text-muted-foreground">{counts[s]}</span>
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted-foreground">No {state === "all" ? "" : state} invitations.</Card>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead>Committee &amp; role</TableHead>
                <TableHead className="hidden md:table-cell">Team</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="hidden lg:table-cell">Invited by</TableHead>
                <TableHead className="hidden sm:table-cell">Sent</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((i) => {
                const c = committeeById.get(i.committee_id);
                const inviter = i.inviter as unknown as { full_name: string | null; email: string } | null;
                return (
                  <TableRow key={i.id}>
                    <TableCell>
                      <p className="font-medium">{i.full_name ?? i.email}</p>
                      {i.full_name && <p className="text-xs text-muted-foreground">{i.email}</p>}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        {c && <CommitteeTag name={c.short_name} color={c.color} />}
                        <RoleBadge role={i.role} />
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{(i.team_id && teamById.get(i.team_id)?.name) || "—"}</TableCell>
                    <TableCell>
                      <StatusBadge status={i.state} />
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {i.state === "accepted" ? fmt(i.accepted_at) : i.state === "pending" ? `until ${fmt(i.expires_at)}` : i.state === "revoked" ? fmt(i.revoked_at) : fmt(i.expires_at)}
                      </p>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">{inviter?.full_name ?? inviter?.email ?? "—"}</TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                      {fmt(i.last_sent_at ?? i.created_at)}
                      {i.send_count > 1 && <span className="text-xs"> · {i.send_count}×</span>}
                    </TableCell>
                    <TableCell>
                      {can.grantable(i.committee_id).includes(i.role) && <InviteActions id={i.id} email={i.email} state={i.state} />}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
