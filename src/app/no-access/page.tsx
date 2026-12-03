import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = { title: "No access" };

export const instant = false;

export default async function NoAccessPage() {
  const { profile, memberships } = await getSession();
  if (profile.is_super_admin || memberships.length > 0) redirect("/");

  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4 text-center">
      <Logo height={64} />
      <h1 className="mt-8 text-lg font-semibold">You&apos;re not on a committee yet</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        Signed in as <span className="font-medium text-foreground">{profile.email}</span>. Ask your committee head to
        invite this email address, then sign in again.
      </p>
      <form action={signOut} className="mt-6">
        <Button type="submit" variant="outline">Sign out</Button>
      </form>
    </main>
  );
}
