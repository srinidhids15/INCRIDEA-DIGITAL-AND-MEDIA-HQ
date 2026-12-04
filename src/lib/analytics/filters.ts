import { addDays, dayStartIso, validDay } from "@/lib/events/schedule";
import { access } from "@/lib/people/access";
import type { Membership } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id = (v: string | undefined) => (v && UUID.test(v) ? v : undefined);

/**
 * Filters shared by Analytics, Reports and exports. Dates are IST days (inclusive). Coordinators and heads
 * are scoped to the committees they run; Super Admin sees all. RLS still decides every row underneath.
 */
export function analyticsScope(
  session: { profile: { is_super_admin: boolean }; memberships: Membership[]; edition: { id: string } | null },
  params: Record<string, string | undefined>,
) {
  const can = access(session);
  const managed = session.memberships.filter((m) => can.atLeast(m.committee.id, "coordinator")).map((m) => m.committee.id);
  const allowed = (committeeId: string) => can.isSuper || managed.includes(committeeId);
  const from = params.from ? validDay(params.from, "") || undefined : undefined;
  const to = params.to ? validDay(params.to, "") || undefined : undefined;
  const committee = id(params.committee) && allowed(params.committee!) ? params.committee : undefined;
  return {
    authorised: can.isSuper || managed.length > 0,
    isSuper: can.isSuper,
    allowed,
    edition: id(params.edition) ?? session.edition?.id,
    committee,
    team: id(params.team),
    event: id(params.event),
    project: id(params.project),
    fromIso: from ? dayStartIso(from) : undefined,
    toIso: to ? dayStartIso(addDays(to, 1)) : undefined,
  };
}
export type AnalyticsScope = ReturnType<typeof analyticsScope>;
