"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DetailsForm, type DetailsValues } from "@/components/people/profile-editors";
import { useAction } from "@/components/people/use-action";
import { finishOnboarding } from "@/lib/people/actions";

export function DetailsStep({ values }: { values: DetailsValues }) {
  const router = useRouter();
  return <DetailsForm values={values} submitLabel="Save and continue" onSaved={() => router.push("/onboarding?step=skills")} />;
}

export function FinishButton({ label = "Finish setup" }: { label?: string }) {
  const [pending, run] = useAction();
  const router = useRouter();
  return (
    <Button disabled={pending} onClick={() => run(finishOnboarding, "Welcome aboard!", () => router.replace("/"))}>
      {pending ? "Finishing…" : label}
    </Button>
  );
}
