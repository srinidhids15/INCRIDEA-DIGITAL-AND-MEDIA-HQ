import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { CheckIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCommittees, getMyProfile, getTaxonomy, getTeams } from "@/lib/people/queries";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { SkillsEditor } from "@/components/people/profile-editors";
import { CommitteeTag, RoleBadge } from "@/components/people/badges";
import { cn } from "@/lib/utils";
import { DetailsStep, FinishButton } from "./steps";

export const metadata: Metadata = { title: "Set up your profile" };
export const instant = false;

const STEPS = [
  { key: "welcome", label: "Welcome" },
  { key: "details", label: "Your details" },
  { key: "skills", label: "Skills & software" },
] as const;

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const session = await getSession();
  if (!session.profile.is_super_admin && session.memberships.length === 0) redirect("/no-access");
  if (session.profile.onboarded_at) redirect("/");
  const { step: raw } = await searchParams;
  const step = STEPS.find((s) => s.key === raw)?.key ?? "welcome";
  const index = STEPS.findIndex((s) => s.key === step);

  const editionId = session.edition?.id;
  const [me, taxonomy, committees, teams] = await Promise.all([
    getMyProfile(session.profile.id),
    getTaxonomy(),
    getCommittees(editionId),
    getTeams(editionId),
  ]);
  const supabase = await createClient();
  const { data: myTeams } = await supabase
    .from("team_members")
    .select("team_id")
    .in("membership_id", session.memberships.map((m) => m.id));
  const teamNames = (myTeams ?? []).map((t) => teams.find((x) => x.id === t.team_id)?.name).filter(Boolean);

  return (
    <div className="min-h-svh bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Logo height={24} />
          <span className="text-xs text-muted-foreground">{session.edition?.name}</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <ol className="flex gap-2 text-sm" aria-label="Setup progress">
          {STEPS.map((s, i) => (
            <li key={s.key} className="flex flex-1 flex-col gap-1.5" aria-current={s.key === step ? "step" : undefined}>
              <span className={cn("h-1 rounded-full", i <= index ? "bg-foreground" : "bg-border")} />
              <span className={cn("flex items-center gap-1", i === index ? "font-medium" : "text-muted-foreground")}>
                {i < index && <CheckIcon className="size-3.5" />}
                {s.label}
              </span>
            </li>
          ))}
        </ol>

        <section className="rounded-xl border bg-background p-5 sm:p-6">
          {step === "welcome" && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Welcome{me.details.full_name ? `, ${me.details.full_name.split(" ")[0]}` : ""}!</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your invitation has been accepted. Take two minutes to set up your profile so your heads know what you’re great at.
                </p>
              </div>
              <ul className="space-y-2">
                {session.memberships.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <CommitteeTag name={m.committee.name} color={m.committee.color} />
                    <RoleBadge role={m.role} />
                  </li>
                ))}
              </ul>
              {teamNames.length > 0 && <p className="text-sm text-muted-foreground">Team: {teamNames.join(", ")}</p>}
              <Button nativeButton={false} render={<Link href="/onboarding?step=details" />}>
                Get started
              </Button>
            </div>
          )}

          {step === "details" && (
            <div className="space-y-5">
              <div>
                <h1 className="text-lg font-semibold">Your details</h1>
                <p className="text-sm text-muted-foreground">Your name is required; everything else helps people find and reach you.</p>
              </div>
              <DetailsStep values={me.details} />
            </div>
          )}

          {step === "skills" && (
            <div className="space-y-5">
              <div>
                <h1 className="text-lg font-semibold">Skills &amp; software</h1>
                <p className="text-sm text-muted-foreground">
                  Add what you can do and the tools you use. You can add a portfolio and equipment later from your profile.
                </p>
              </div>
              <SkillsEditor catalogue={taxonomy.skills} mine={me.skills} committees={committees} />
              <div className="flex items-center justify-between border-t pt-4">
                <Button variant="ghost" nativeButton={false} render={<Link href="/onboarding?step=details" />}>
                  Back
                </Button>
                <FinishButton label={me.skills.length ? "Finish setup" : "Skip for now"} />
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
