"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/people/result";

/** Runs a server action in a transition, toasts the outcome, refreshes server data. */
export function useAction() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = <T,>(action: () => Promise<ActionResult<T>>, success?: string, onOk?: (data?: T) => void) =>
    start(async () => {
      const res = await action();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (success) toast.success(success);
      onOk?.(res.data);
      router.refresh();
    });
  return [pending, run] as const;
}
