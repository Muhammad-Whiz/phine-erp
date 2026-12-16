"use client";

/**
 * EDIT-REQUEST DIALOG — the UX half of the one-edit-per-record rule.
 *
 * When an ACCOUNTS_HEAD / HR user's PATCH comes back 423 EDIT_LOCKED,
 * src/lib/api.ts emits the "phine:edit-locked" CustomEvent with the
 * { module, recordId, recordLabel } detail. This single globally-mounted
 * dialog listens for that event, lets the user write an explanation
 * (min 15 chars) and files the request to the MD's office.
 *
 * Mount ONCE (app shell): <EditRequestDialog />
 */

import { useCallback, useEffect, useState } from "react";
import { KeyRound, Loader2, Send } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, emitEditLocked } from "@/lib/api";
import { MODULE_LABELS } from "@/lib/permissions";
import { toast } from "@/hooks/use-toast";

interface EditLockedDetail {
  module?: string;
  recordId?: string;
  recordLabel?: string | null;
}

const MIN_CHARS = 15;

export function EditRequestDialog() {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<EditLockedDetail | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onEditLocked = useCallback((event: Event) => {
    const detail = (event as CustomEvent<EditLockedDetail>).detail ?? {};
    setTarget(detail);
    setReason("");
    setOpen(true);
  }, []);

  useEffect(() => {
    window.addEventListener("phine:edit-locked", onEditLocked);
    return () => window.removeEventListener("phine:edit-locked", onEditLocked);
  }, [onEditLocked]);

  const close = () => {
    setOpen(false);
    setTarget(null);
    setReason("");
  };

  const submit = async () => {
    if (!target?.module || !target.recordId) return;
    setSubmitting(true);
    try {
      await api("/api/edit-requests", {
        method: "POST",
        body: JSON.stringify({
          module: target.module,
          recordId: target.recordId,
          recordLabel: target.recordLabel ?? undefined,
          reason: reason.trim(),
        }),
      });
      toast({
        title: "Request sent to the MD's office",
        description: "You will be able to edit once the MD approves your explanation.",
      });
      close();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast({
          title: "Already requested",
          description:
            "A pending request for this record is already with the MD's office.",
        });
        close();
        return;
      }
      toast({
        title: "Could not send request",
        description: err instanceof Error ? err.message : "Try again in a moment.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const moduleLabel = target?.module
    ? (MODULE_LABELS as Record<string, string>)[target.module] ?? target.module
    : "";

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : close())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[var(--gold)]" />
            Second edit needs approval
          </DialogTitle>
          <DialogDescription>
            {moduleLabel ? (
              <>
                The record{target?.recordLabel ? <> “{target.recordLabel}”</> : null} in{" "}
                <span className="font-medium text-foreground">{moduleLabel}</span> has already
                been edited once. Explain why it needs a second edit — the MD will review your
                request and grant a one-time unlock.
              </>
            ) : (
              "One edit per record has been used. Explain why this record needs a second edit — the MD will review your request and grant a one-time unlock."
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. The admission fee was keyed against the wrong month and the challan must be corrected before Friday's reconciliation."
            rows={5}
            maxLength={1000}
            aria-label="Explanation for the MD"
          />
          <div className="flex justify-end">
            <span
              className={`font-mono text-[10px] ${
                reason.trim().length >= MIN_CHARS ? "text-emerald-500" : "text-muted-foreground"
              }`}
            >
              {reason.trim().length}/{MIN_CHARS} characters minimum
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={submitting || reason.trim().length < MIN_CHARS}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Send to MD&apos;s office
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Re-exported so any surface can raise the dialog programmatically.
export { emitEditLocked };
