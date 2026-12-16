"use client";

/**
 * EDIT-REQUESTS PANEL — the MD's office queue for one-edit-per-record
 * unlock requests. Renders nothing unless the acting user is the MD or
 * an Institute Admin (checked against the session store, same pattern
 * as every other role-gated view).
 */

import { useCallback, useEffect, useState } from "react";
import { Check, ClipboardList, Loader2, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, HudPanel, Skeleton } from "@/components/pinehills/kit/core";
import { api } from "@/lib/api";
import { usePineHills } from "@/lib/store";
import { ROLE_LABELS, MODULE_LABELS } from "@/lib/permissions";
import { toast } from "@/hooks/use-toast";

interface EditRequestRow {
  id: string;
  module: string;
  recordId: string;
  recordLabel: string | null;
  userName: string;
  userEmail: string;
  userRole: string;
  reason: string;
  status: string;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string;
}

const DECIDER_ROLES = ["MD", "INSTITUTE_ADMIN"];

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function moduleLabel(module: string): string {
  return (MODULE_LABELS as Record<string, string>)[module] ?? module;
}

export function EditRequestsPanel() {
  const actingUser = usePineHills((s) => s.actingUser);
  const [rows, setRows] = useState<EditRequestRow[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [denyId, setDenyId] = useState<string | null>(null);

  const isDecider =
    !!actingUser &&
    (DECIDER_ROLES.includes(actingUser.role) || actingUser.role === "SUPER_ADMIN") &&
    !actingUser.impersonated;

  const load = useCallback(async () => {
    try {
      const data = await api<{ requests: EditRequestRow[] }>("/api/edit-requests");
      setRows(data.requests);
    } catch {
      setRows([]);
    }
  }, []);

  useEffect(() => {
    if (isDecider) void load();
  }, [isDecider, load]);

  if (!isDecider) return null;

  const pending = (rows ?? []).filter((r) => r.status === "PENDING");
  const decided = (rows ?? []).filter((r) => r.status !== "PENDING").slice(0, 5);

  const decide = async (row: EditRequestRow, decision: "APPROVED" | "DENIED") => {
    setBusyId(row.id);
    setDenyId(null);
    // Optimistic — pull it out of the pending queue immediately.
    setRows((prev) => prev?.filter((r) => r.id !== row.id) ?? prev);
    try {
      await api(`/api/edit-requests/${row.id}`, {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      });
      toast({
        title: decision === "APPROVED" ? "One-time edit granted" : "Request denied",
        description:
          decision === "APPROVED"
            ? `${row.userName} can now edit ${moduleLabel(row.module)} · ${row.recordLabel ?? row.recordId} once.`
            : `${row.userName}'s request was closed.`,
      });
    } catch (err) {
      toast({
        title: "Decision failed",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
      void load(); // authoritative refresh
    }
  };

  return (
    <HudPanel className="p-4 sm:p-5" data-testid="edit-requests-panel">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ClipboardList className="h-4 w-4 text-[var(--gold)]" />
          <div>
            <p className="hud-label">EDIT APPROVALS</p>
            <p className="text-xs text-muted-foreground">
              Accounts Head &amp; HR get one edit per record — second edits wait here for your
              decision.
            </p>
          </div>
        </div>
        {pending.length > 0 && (
          <Badge className="shrink-0 border-[rgba(240,165,0,0.4)] bg-[rgba(240,165,0,0.1)] font-mono text-[10px] text-[var(--gold)]">
            {pending.length} PENDING
          </Badge>
        )}
      </div>

      <div className="mt-4 space-y-3">
        {rows === null ? (
          <>
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </>
        ) : pending.length === 0 && decided.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No pending edit requests"
            message="When Accounts Head or HR asks for a second edit of a record, their explanation lands here."
          />
        ) : (
          <>
            {pending.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border border-white/10 bg-white/[0.03] p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{r.userName}</span>
                  <Badge
                    variant="outline"
                    className="h-5 border-white/15 px-2 font-mono text-[9px] uppercase tracking-wider text-muted-foreground"
                  >
                    {ROLE_LABELS[r.userRole] ?? r.userRole}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="h-5 border-white/15 px-2 font-mono text-[9px] uppercase tracking-wider text-muted-foreground"
                  >
                    {moduleLabel(r.module)}
                  </Badge>
                  <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                    {timeAgo(r.createdAt)}
                  </span>
                </div>
                <p className="mt-2 text-sm">
                  <span className="text-muted-foreground">Record: </span>
                  {r.recordLabel ?? r.recordId}
                </p>
                <p className="mt-1.5 rounded-md border border-white/5 bg-black/20 p-2.5 text-sm italic text-muted-foreground">
                  “{r.reason}”
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <Button
                    size="sm"
                    className="h-8 gap-1.5"
                    disabled={busyId === r.id}
                    onClick={() => void decide(r, "APPROVED")}
                  >
                    {busyId === r.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Approve — grant one edit
                  </Button>
                  {denyId === r.id ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      className="h-8 gap-1.5"
                      disabled={busyId === r.id}
                      onClick={() => void decide(r, "DENIED")}
                      onMouseLeave={() => setDenyId(null)}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Confirm deny
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5"
                      disabled={busyId === r.id}
                      onClick={() => setDenyId(r.id)}
                    >
                      <X className="h-3.5 w-3.5" />
                      Deny
                    </Button>
                  )}
                </div>
              </div>
            ))}

            {decided.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="hud-label pt-2 text-[9px] text-muted-foreground">RECENTLY DECIDED</p>
                {decided.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center gap-2 rounded-md border border-white/5 bg-white/[0.02] px-3 py-1.5 text-xs text-muted-foreground"
                  >
                    <span
                      className={`font-mono text-[9px] uppercase tracking-wider ${
                        r.status === "APPROVED" ? "text-emerald-500" : "text-rose-400"
                      }`}
                    >
                      {r.status}
                    </span>
                    <span className="font-medium text-foreground/80">{r.userName}</span>
                    <span>
                      {moduleLabel(r.module)} · {r.recordLabel ?? r.recordId}
                    </span>
                    {r.decidedBy && <span className="ml-auto">by {r.decidedBy}</span>}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </HudPanel>
  );
}
