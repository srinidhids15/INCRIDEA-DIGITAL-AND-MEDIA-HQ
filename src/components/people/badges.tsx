import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ROLE_LABEL, type Role, levelLabel } from "@/lib/people/constants";
import { cn } from "@/lib/utils";

export function RoleBadge({ role }: { role: Role }) {
  return <Badge variant={role === "member" ? "outline" : "secondary"}>{ROLE_LABEL[role]}</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  const tone: Record<string, string> = {
    active: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
    accepted: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
    pending: "border-amber-600/30 text-amber-700 dark:text-amber-400",
    inactive: "text-muted-foreground",
    expired: "text-muted-foreground",
    revoked: "border-destructive/30 text-destructive",
  };
  return (
    <Badge variant="outline" className={cn("capitalize", tone[status])}>
      {status}
    </Badge>
  );
}

export function CommitteeTag({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {name}
    </span>
  );
}

export function PersonAvatar({ name, url, className }: { name: string; url: string | null; className?: string }) {
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return (
    <Avatar className={className}>
      {url && <AvatarImage src={url} alt="" />}
      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
    </Avatar>
  );
}

/** Four-step level meter, e.g. ●●●○ Advanced. */
export function Level({ value, showLabel = true }: { value: number | null; showLabel?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={levelLabel(value)}>
      <span className="flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={cn("h-1.5 w-3 rounded-full", value && n <= value ? "bg-foreground" : "bg-muted-foreground/25")} />
        ))}
      </span>
      {showLabel && <span className="text-xs text-muted-foreground">{levelLabel(value)}</span>}
      {!showLabel && <span className="sr-only">{levelLabel(value)}</span>}
    </span>
  );
}

export function inviteState(i: { accepted_at: string | null; revoked_at: string | null; expires_at: string }) {
  if (i.accepted_at) return "accepted";
  if (i.revoked_at) return "revoked";
  if (new Date(i.expires_at) < new Date()) return "expired";
  return "pending";
}
