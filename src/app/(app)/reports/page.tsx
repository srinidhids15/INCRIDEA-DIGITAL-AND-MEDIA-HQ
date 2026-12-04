import type { Metadata } from "next";
import { DownloadIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getTeams } from "@/lib/people/queries";
import { getEvents } from "@/lib/events/queries";
import { analyticsScope } from "@/lib/analytics/filters";
import { buildReport, REPORTS, type ReportType } from "@/lib/reports/reports";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UrlFilters } from "@/components/events/url-filters";
import { PrintButton } from "@/components/reports-print";

export const metadata: Metadata = { title: "Reports" };
export const instant = false;

const PREVIEW = 300;

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const session = await getSession();
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const s = analyticsScope(session, params);
  if (!s.authorised || !s.edition) return <p className="text-sm text-muted-foreground">Reports are for coordinators, heads and the Super Admin.</p>;
  const type = (REPORTS.find((r) => r.value === params.type)?.value ?? "directory") as ReportType;
  const [report, committees, teams, events] = await Promise.all([buildReport(type, s), getCommittees(s.edition), getTeams(s.edition), getEvents(s.edition)]);
  const query = new URLSearchParams(Object.entries({ ...params, type }).filter(([, v]) => v) as [string, string][]);
  const committeeName = s.committee ? committees.find((c) => c.id === s.committee)?.name : s.isSuper ? "All committees" : "Your committees";

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 print:hidden">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Reports</h1>
          <p className="text-sm text-muted-foreground">Exports use the same data and permissions as this page. Phone numbers are never exported.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" nativeButton={false} render={<a href={`/reports/export?${query}`} />}><DownloadIcon /> CSV</Button>
          <Button size="sm" variant="outline" nativeButton={false} render={<a href={`/reports/export?${query}&format=excel`} />}><DownloadIcon /> Excel CSV</Button>
          <PrintButton />
        </div>
      </div>
      <div className="print:hidden">
        <UrlFilters
          basePath="/reports"
          params={params}
          dates={{ from: "from", to: "to" }}
          keep={["type"]}
          selects={[
            { key: "type", placeholder: "Member directory", options: REPORTS.filter((r) => r.value !== "directory").map((r) => ({ value: r.value, label: r.label })) },
            { key: "committee", placeholder: "All my committees", options: committees.filter((c) => s.allowed(c.id)).map((c) => ({ value: c.id, label: c.name })) },
            { key: "team", placeholder: "All teams", options: teams.filter((t) => s.allowed(t.committee_id)).map((t) => ({ value: t.id, label: t.name })) },
            { key: "event", placeholder: "All events", options: events.map((e) => ({ value: e.id, label: e.name })) },
          ]}
        />
      </div>
      <div>
        <h2 className="text-base font-semibold">{report.title}</h2>
        <p className="text-xs text-muted-foreground">
          {committeeName}
          {params.from || params.to ? ` · ${params.from ?? "…"} to ${params.to ?? "…"}` : ""} · {report.rows.length} rows · generated{" "}
          {new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST
        </p>
      </div>
      <div className="overflow-x-auto rounded-xl border print:overflow-visible print:border-0">
        <Table className="text-xs">
          <TableHeader>
            <TableRow>{report.columns.map((c) => <TableHead key={c} className="h-8 whitespace-nowrap">{c}</TableHead>)}</TableRow>
          </TableHeader>
          <TableBody>
            {report.rows.slice(0, PREVIEW).map((r, i) => (
              <TableRow key={i}>{r.map((v, j) => <TableCell key={j} className="max-w-64 truncate py-1.5 print:whitespace-normal">{v ?? ""}</TableCell>)}</TableRow>
            ))}
            {report.rows.length === 0 && <TableRow><TableCell colSpan={report.columns.length} className="text-muted-foreground">No rows for these filters.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      {report.rows.length > PREVIEW && <p className="text-xs text-muted-foreground print:hidden">Showing the first {PREVIEW} rows. Exports include all {report.rows.length}.</p>}
    </div>
  );
}
