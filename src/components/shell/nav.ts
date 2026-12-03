import {
  Activity, CalendarClock, CalendarDays, CheckSquare, FileBarChart, GitPullRequestArrow,
  Home, Inbox, ListTodo, Palette, Settings, Users, UsersRound, type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Not built yet: shown greyed out so the structure is visible. Flip off as each phase lands. */
  soon?: boolean;
  /** Who sees it. Default: everyone. */
  minRole?: "head" | "super_admin";
};

export const NAV: { label?: string; items: NavItem[] }[] = [
  {
    items: [
      { title: "Home", href: "/", icon: Home },
      { title: "My Work", href: "/my-work", icon: CheckSquare, soon: true },
      { title: "Inbox", href: "/inbox", icon: Inbox, soon: true },
    ],
  },
  {
    label: "Work",
    items: [
      { title: "Tasks", href: "/tasks", icon: ListTodo, soon: true },
      { title: "Requests", href: "/requests", icon: GitPullRequestArrow, soon: true },
      { title: "Events & Coverage", href: "/events", icon: CalendarDays, soon: true },
    ],
  },
  {
    label: "People",
    items: [
      { title: "Directory", href: "/people", icon: Users, soon: true },
      { title: "Teams", href: "/teams", icon: UsersRound, soon: true },
      { title: "Availability", href: "/availability", icon: CalendarClock, soon: true },
    ],
  },
  {
    label: "Resources",
    items: [
      { title: "Brand Kit", href: "/brand", icon: Palette, soon: true },
      { title: "Reports", href: "/reports", icon: FileBarChart, soon: true, minRole: "head" },
      { title: "Activity", href: "/admin/audit", icon: Activity, soon: true, minRole: "super_admin" },
      { title: "Admin", href: "/admin", icon: Settings, soon: true, minRole: "super_admin" },
    ],
  },
];
