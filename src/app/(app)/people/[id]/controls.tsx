"use client";

import { MoreHorizontalIcon, ShieldCheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAction } from "@/components/people/use-action";
import { setMembershipRole, setMembershipStatus, setSkillVerified } from "@/lib/people/actions";
import { ROLE_LABEL, type Role } from "@/lib/people/constants";

export function VerifyToggle({ profileId, skillId, verified }: { profileId: string; skillId: string; verified: boolean }) {
  const [pending, run] = useAction();
  return (
    <Button
      variant="ghost"
      size="xs"
      disabled={pending}
      onClick={() => run(() => setSkillVerified(profileId, skillId, !verified), verified ? "Verification removed" : "Skill verified")}
    >
      <ShieldCheckIcon /> {verified ? "Unverify" : "Verify"}
    </Button>
  );
}

/** Role change + activate/deactivate for one membership (shown only to people who can grant that role). */
export function MembershipControls({
  membershipId,
  role,
  status,
  grantable,
}: {
  membershipId: string;
  role: Role;
  status: string;
  grantable: Role[];
}) {
  const [pending, run] = useAction();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Manage membership" disabled={pending} />}>
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Role</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={role}
            onValueChange={(v) => v !== role && run(() => setMembershipRole(membershipId, v as Role), `Role changed to ${ROLE_LABEL[v as Role]}`)}
          >
            {grantable.map((r) => (
              <DropdownMenuRadioItem key={r} value={r}>
                {ROLE_LABEL[r]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {status === "active" ? (
          <DropdownMenuItem
            variant="destructive"
            onClick={() => run(() => setMembershipStatus(membershipId, "inactive"), "Membership deactivated")}
          >
            Deactivate membership
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={() => run(() => setMembershipStatus(membershipId, "active"), "Membership reactivated")}>
            Reactivate membership
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
