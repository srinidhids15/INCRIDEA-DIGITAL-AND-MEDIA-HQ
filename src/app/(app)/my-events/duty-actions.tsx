"use client";

import { useState } from "react";
import { CheckIcon, MessageSquareWarningIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SimpleSelect } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { confirmDuty, requestDutyChange } from "@/lib/events/actions";
import { REQUEST_KINDS } from "@/lib/events/constants";

/** A member's own buttons on a duty: confirm it, or ask a head to change it. They never edit the schedule. */
export function MyDutyActions({ dutyId, canConfirm, canRequest }: { dutyId: string; canConfirm: boolean; canRequest: boolean }) {
  const [pending, run] = useAction();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("conflict");
  const [message, setMessage] = useState("");
  return (
    <div className="flex flex-wrap gap-2">
      {canConfirm && (
        <Button size="sm" disabled={pending} onClick={() => run(() => confirmDuty(dutyId), "Duty confirmed")}>
          <CheckIcon /> Confirm
        </Button>
      )}
      {canRequest && (
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setMessage(""); }}>
          <DialogTrigger render={<Button size="sm" variant="outline" disabled={pending} />}>
            <MessageSquareWarningIcon /> Request a change
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Request a change</DialogTitle>
              <DialogDescription>Your coordinators, head and team leader are notified. The duty stays as it is until they decide.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>What&rsquo;s wrong</Label>
                <SimpleSelect value={kind} onValueChange={setKind} options={[...REQUEST_KINDS]} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="req-msg">Details</Label>
                <Textarea id="req-msg" value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={1000} placeholder="e.g. I have a lab exam until 11 am that day" />
              </div>
            </div>
            <DialogFooter>
              <Button disabled={pending || message.trim().length < 3} onClick={() => run(() => requestDutyChange(dutyId, kind, message), "Request sent", () => setOpen(false))}>
                Send request
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
