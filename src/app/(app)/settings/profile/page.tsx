import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getCommittees, getMyProfile, getTaxonomy } from "@/lib/people/queries";
import { completion } from "@/lib/people/completion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { DetailsForm, EquipmentEditor, PortfolioEditor, SkillsEditor } from "@/components/people/profile-editors";

export const metadata: Metadata = { title: "My profile" };
export const instant = false;

const TABS = ["details", "skills", "portfolio", "equipment"] as const;

export default async function ProfileSettingsPage({ searchParams }: PageProps<"/settings/profile">) {
  const { tab } = await searchParams;
  const session = await getSession();
  const [me, taxonomy, committees] = await Promise.all([getMyProfile(session.profile.id), getTaxonomy(), getCommittees(session.edition?.id)]);
  const kindOf = new Map(taxonomy.skills.map((s) => [s.id, s.kind]));
  const status = completion({
    ...me.details,
    skillCount: me.skills.filter((s) => kindOf.get(s.skill_id) === "skill").length,
    softwareCount: me.skills.filter((s) => kindOf.get(s.skill_id) === "software").length,
    portfolioCount: me.portfolio.length,
  });
  const current = TABS.includes(tab as (typeof TABS)[number]) ? (tab as string) : "details";

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">My profile</h1>
          <p className="text-sm text-muted-foreground">What your committee sees about you. Your role and committee are managed by your heads.</p>
        </div>
        <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/people/${session.profile.id}`} />}>
          View public profile
        </Button>
      </div>

      <div className="rounded-xl border p-4">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">Profile {status.percent}% complete</span>
          {status.missing.length > 0 && <span className="text-muted-foreground">{status.missing.length} left</span>}
        </div>
        <Progress value={status.percent} className="mt-2" aria-label="Profile completion" />
        {status.missing.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {status.missing.map((m) => (
              <li key={m.key}>
                <Link href={`/settings/profile?tab=${m.tab}`} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Tabs defaultValue={current} key={current}>
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="skills">Skills &amp; software</TabsTrigger>
          <TabsTrigger value="portfolio">Portfolio</TabsTrigger>
          <TabsTrigger value="equipment">Equipment</TabsTrigger>
        </TabsList>
        <TabsContent value="details" className="pt-4">
          <DetailsForm values={me.details} />
        </TabsContent>
        <TabsContent value="skills" className="pt-4">
          <SkillsEditor catalogue={taxonomy.skills} mine={me.skills} committees={committees} />
        </TabsContent>
        <TabsContent value="portfolio" className="pt-4">
          <PortfolioEditor userId={session.profile.id} items={me.portfolio} />
        </TabsContent>
        <TabsContent value="equipment" className="pt-4">
          <EquipmentEditor items={me.equipment} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
