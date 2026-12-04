export type WorkloadSettings = { normal_from: number; high_from: number; overloaded_from: number };
export type WorkloadLevel = "available" | "normal" | "high" | "overloaded";

export const DEFAULT_WORKLOAD: WorkloadSettings = { normal_from: 2, high_from: 4, overloaded_from: 6 };

export const WORKLOAD_LABEL: Record<WorkloadLevel, string> = {
  available: "Available capacity",
  normal: "Normal workload",
  high: "High workload",
  overloaded: "Overloaded",
};

/** An indicator from open-task count, not a productivity score. Bands are set per committee by its head. */
export function workloadLevel(active: number, s: WorkloadSettings = DEFAULT_WORKLOAD): WorkloadLevel {
  if (active >= s.overloaded_from) return "overloaded";
  if (active >= s.high_from) return "high";
  if (active >= s.normal_from) return "normal";
  return "available";
}
