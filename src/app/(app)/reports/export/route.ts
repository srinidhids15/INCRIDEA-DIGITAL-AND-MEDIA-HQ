import { getSession } from "@/lib/auth";
import { analyticsScope } from "@/lib/analytics/filters";
import { buildReport, REPORTS, type ReportType } from "@/lib/reports/reports";
import { toCsv } from "@/lib/reports/csv";

/** CSV export of a report: same session, same scope and same RLS-bound queries as the Reports page. */
export async function GET(request: Request) {
  const session = await getSession();
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const s = analyticsScope(session, params);
  if (!s.authorised || !s.edition) return new Response("Reports are for coordinators, heads and the Super Admin.", { status: 403 });
  const type = REPORTS.find((r) => r.value === params.type)?.value as ReportType | undefined;
  if (!type) return new Response("Unknown report.", { status: 400 });
  const report = await buildReport(type, s);
  const excel = params.format === "excel";
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return new Response(toCsv(report.columns, report.rows, excel), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="incridea-${type}-${day}${excel ? "-excel" : ""}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
