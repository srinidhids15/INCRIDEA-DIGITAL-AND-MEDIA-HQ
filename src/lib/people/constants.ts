import type { Database } from "@/lib/database.types";

export type Role = Database["public"]["Enums"]["member_role"];
export type SkillKind = Database["public"]["Enums"]["skill_kind"];

export const ROLE_LABEL: Record<Role, string> = {
  head: "Head",
  coordinator: "Coordinator",
  team_leader: "Team Leader",
  member: "Member",
};
export const ROLE_ORDER: Role[] = ["head", "coordinator", "team_leader", "member"];
export const roleRank = (r: Role) => ROLE_ORDER.length - ROLE_ORDER.indexOf(r); // member 1 … head 4

export const LEVELS = [
  { value: 1, label: "Beginner" },
  { value: 2, label: "Intermediate" },
  { value: 3, label: "Advanced" },
  { value: 4, label: "Expert" },
] as const;
export const levelLabel = (n: number | null) => LEVELS.find((l) => l.value === n)?.label ?? "Wants to learn";

export const EQUIPMENT_CATEGORIES = [
  { value: "dslr", label: "DSLR camera" },
  { value: "mirrorless", label: "Mirrorless camera" },
  { value: "video_camera", label: "Video camera" },
  { value: "lens", label: "Lens" },
  { value: "gimbal", label: "Gimbal" },
  { value: "tripod", label: "Tripod" },
  { value: "microphone", label: "Microphone" },
  { value: "lighting", label: "Lighting" },
  { value: "drone", label: "Drone" },
  { value: "laptop", label: "Editing laptop" },
  { value: "other", label: "Other" },
] as const;

export const AVAILABILITY = [
  { value: "available", label: "Available" },
  { value: "limited", label: "Limited" },
  { value: "unavailable", label: "Not available" },
] as const;

export const OWNERSHIP = [
  { value: "owned", label: "Owned" },
  { value: "borrowed", label: "Borrowed" },
] as const;

export const PLATFORMS = [
  { value: "website", label: "Website" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "instagram", label: "Instagram" },
  { value: "behance", label: "Behance" },
  { value: "dribbble", label: "Dribbble" },
  { value: "youtube", label: "YouTube" },
  { value: "drive", label: "Google Drive" },
  { value: "github", label: "GitHub" },
  { value: "other", label: "Other" },
] as const;

export const WORK_PREFERENCES = [
  { value: "on_ground", label: "On-ground event coverage" },
  { value: "remote_editing", label: "Remote editing / design" },
  { value: "quick_turnaround", label: "Quick-turnaround work" },
  { value: "long_form", label: "Long-form projects" },
  { value: "night_shifts", label: "Late-night work" },
  { value: "mentoring", label: "Mentoring juniors" },
] as const;

export const labelOf = (list: readonly { value: string; label: string }[], v: string | null | undefined) =>
  list.find((x) => x.value === v)?.label ?? v ?? "";

export const ACADEMIC_YEARS = [1, 2, 3, 4, 5] as const;
export const yearLabel = (y: number | null) => (y ? `${["1st", "2nd", "3rd", "4th", "5th"][y - 1]} year` : "");
