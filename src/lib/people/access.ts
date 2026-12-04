import type { Membership } from "@/lib/auth";
import { roleRank, type Role } from "./constants";

/** What the signed-in user may do, derived from their active-edition memberships (RLS still enforces it). */
export function access(session: { profile: { is_super_admin: boolean }; memberships: Membership[] }) {
  const isSuper = session.profile.is_super_admin;
  const roleIn = (committeeId: string) => session.memberships.find((m) => m.committee.id === committeeId)?.role ?? null;
  const atLeast = (committeeId: string, role: Role) => {
    if (isSuper) return true;
    const r = roleIn(committeeId);
    return !!r && roleRank(r) >= roleRank(role);
  };
  const anyAtLeast = (role: Role) => isSuper || session.memberships.some((m) => roleRank(m.role) >= roleRank(role));
  /** Roles this user may hand out in a committee: super admin any; head below head; coordinator member only. */
  const grantable = (committeeId: string): Role[] => {
    if (isSuper) return ["head", "coordinator", "team_leader", "member"];
    const r = roleIn(committeeId);
    if (r === "head") return ["coordinator", "team_leader", "member"];
    if (r === "coordinator") return ["member"];
    return [];
  };
  return { isSuper, roleIn, atLeast, anyAtLeast, grantable, canManageSkills: anyAtLeast("head") };
}
