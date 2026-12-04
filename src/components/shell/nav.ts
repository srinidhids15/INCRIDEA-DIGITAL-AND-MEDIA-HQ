import {
  Activity, ChartColumn, Radio, CalendarCheck, CalendarClock, CalendarRange, ClipboardList, LayoutGrid, Settings2, Gauge, SlidersHorizontal, CalendarDays, CheckSquare, FileBarChart, GitPullRequestArrow,
  FolderKanban, FolderOpen, Images, Share2, Home, Inbox, ListTodo, MailPlus, Palette, Settings, Sparkles, Users, UsersRound, type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Not built yet: shown greyed out so the structure is visible. Flip off as each phase lands. */
  soon?: boolean;
  /** Who sees it. Default: everyone. */
  minRole?: "coordinator" | "head" | "super_admin";
};

export const NAV: { label?: string; items: NavItem[] }[] = [
  {
    items: [
      { title: "Home", href: "/", icon: Home },
      { title: "My Work", href: "/my-work", icon: CheckSquare },
      { title: "Inbox", href: "/inbox", icon: Inbox },
    ],
  },
  {
    label: "Work",
    items: [
      { title: "Tasks", href: "/tasks", icon: ListTodo },
      { title: "Workload", href: "/tasks/workload", icon: Gauge, minRole: "coordinator" },
      { title: "Task Settings", href: "/admin/task-settings", icon: SlidersHorizontal, minRole: "head" },
      { title: "Requests", href: "/requests", icon: GitPullRequestArrow },
    ],
  },
  {
    label: "Projects",
    items: [
      { title: "Projects", href: "/projects", icon: FolderKanban },
      { title: "My Projects", href: "/projects/mine", icon: FolderOpen },
      { title: "Shared With Me", href: "/projects/shared", icon: Share2 },
      { title: "Asset Library", href: "/assets", icon: Images },
    ],
  },
  {
    label: "Events",
    items: [
      { title: "Now & Next", href: "/now", icon: Radio },
      { title: "Events", href: "/events", icon: CalendarDays },
      { title: "Event Calendar", href: "/events/calendar", icon: CalendarRange },
      { title: "Coverage Planner", href: "/coverage", icon: LayoutGrid, minRole: "coordinator" },
      { title: "Duty Schedule", href: "/duties", icon: ClipboardList },
      { title: "My Event Assignments", href: "/my-events", icon: CalendarCheck },
      { title: "Event Settings", href: "/admin/event-settings", icon: Settings2, minRole: "head" },
    ],
  },
  {
    label: "People",
    items: [
      { title: "Directory", href: "/people", icon: Users },
      { title: "Teams", href: "/teams", icon: UsersRound },
      { title: "Invitations", href: "/people/invites", icon: MailPlus, minRole: "coordinator" },
      { title: "Skills Library", href: "/admin/skills", icon: Sparkles, minRole: "head" },
      { title: "Availability", href: "/availability", icon: CalendarClock },
    ],
  },
  {
    label: "Resources",
    items: [
      { title: "Brand Kit", href: "/brand", icon: Palette },
      { title: "Analytics", href: "/analytics", icon: ChartColumn, minRole: "coordinator" },
      { title: "Reports", href: "/reports", icon: FileBarChart, minRole: "coordinator" },
      { title: "Activity", href: "/admin/audit", icon: Activity, minRole: "coordinator" },
      { title: "Admin", href: "/admin", icon: Settings, soon: true, minRole: "super_admin" },
    ],
  },
];
