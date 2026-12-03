import { getSession } from "@/lib/auth";

const ROLE_LABEL = {
  head: "Head",
  coordinator: "Coordinator",
  team_leader: "Team Leader",
  member: "Member",
} as const;

export const instant = false;

export default async function HomePage() {
  const { profile, edition, memberships } = await getSession();
  const firstName = (profile.full_name ?? profile.email).split(/[\s@]/)[0];

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Welcome, {firstName}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {edition ? `${edition.name} workspace` : "No edition is active yet. A super admin needs to create one."}
        </p>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-medium">Your committees</h2>
        {memberships.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {profile.is_super_admin ? "You're a super admin with no committee membership this edition." : "No memberships yet."}
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {memberships.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span aria-hidden className="size-2 rounded-full" style={{ background: m.committee.color }} />
                <span className="font-medium">{m.committee.name}</span>
                <span className="ml-auto text-muted-foreground">{ROLE_LABEL[m.role]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
