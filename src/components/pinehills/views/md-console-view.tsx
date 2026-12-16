"use client";

// ============================================================
// MD CONSOLE — the apex screen. Only the MD ever sees it.
// One place to: read system-wide telemetry, create every
// department account, grant per-module per-action permissions,
// open audited support sessions (impersonation) and export any
// register. Everything downstream of the MD starts here.
// ============================================================

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Crown, Users, GraduationCap, FileText, ScrollText, ShieldCheck, VenetianMask,
  Loader2, ArrowRight, Landmark, Database, Fingerprint,
} from "lucide-react";
import { api } from "@/lib/api";
import { usePineHills } from "@/lib/store";
import { PageHeader, StatCard, Skeleton } from "@/components/pinehills/kit/core";
import { UserManagementPanel } from "@/components/pinehills/kit/user-management";
import { EditRequestsPanel } from "@/components/pinehills/kit/edit-requests-panel";
import { DataSafetyPanel } from "@/components/pinehills/kit/data-safety-panel";
import { ExportMenu } from "@/components/pinehills/kit/export-menu";
import { ROLE_LABELS } from "@/lib/permissions";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";

interface SystemCounts {
  users: number;
  activeUsers: number;
  pendingInvites: number;
  students: number;
  staff: number;
  vouchers: number;
  pendingApprovals: number;
  challans: number;
  deposits: number;
  auditEntries: number;
  programs: number;
  accounts: number;
}

interface UserRow {
  id: string; name: string; email: string; role: string; department: string | null;
  status: string; isActive: boolean;
}

export function MdConsoleView() {
  const actingUser = usePineHills((s) => s.actingUser);
  const setActingUser = usePineHills((s) => s.setActingUser);
  const setView = usePineHills((s) => s.setView);
  const [counts, setCounts] = useState<SystemCounts | null>(null);
  const [chainValid, setChainValid] = useState<boolean | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [impBusy, setImpBusy] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const [dash, audit, roster, seed] = await Promise.all([
        api<{
          pendingApprovals: number;
          studentsCount: number;
          staffCount: number;
          voucherCount: number;
          depositsHeld: number;
        }>("/api/dashboard").catch(() => null),
        api<{ logs: unknown[]; chainValid: boolean; chainLength: number }>("/api/audit?limit=1").catch(() => null),
        api<{ users: UserRow[] }>("/api/users"),
        api<{ counts: { accounts: number; programs: number; users: number } }>("/api/seed").catch(() => null),
      ]);
      setUsers(roster.users);
      setChainValid(audit?.chainValid ?? null);
      setCounts({
        users: roster.users.length,
        activeUsers: roster.users.filter((u) => u.status === "ACTIVE").length,
        pendingInvites: roster.users.filter((u) => u.status === "PENDING_INVITE").length,
        students: dash?.studentsCount ?? 0,
        staff: dash?.staffCount ?? 0,
        vouchers: dash?.voucherCount ?? 0,
        pendingApprovals: dash?.pendingApprovals ?? 0,
        challans: 0,
        deposits: dash?.depositsHeld ?? 0,
        auditEntries: audit?.chainLength ?? 0,
        programs: seed?.counts.programs ?? 0,
        accounts: seed?.counts.accounts ?? 0,
      });
    } catch {
      toast({ title: "Console", description: "Some telemetry could not be loaded.", variant: "destructive" });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const impersonate = async (u: UserRow) => {
    setImpBusy(u.id);
    try {
      await api("/api/auth/impersonate", { method: "POST", body: JSON.stringify({ userId: u.id }) });
      const session = await api<{ acting: import("@/lib/store").ActingUser | null }>("/api/auth/session");
      if (session.acting) {
        setActingUser(session.acting);
        setView("dashboard");
        toast({ title: "Support session opened", description: `Acting as ${u.name} — every action is audited.` });
      }
    } catch (e) {
      toast({ title: "Could not open session", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    } finally {
      setImpBusy(null);
    }
  };

  if (actingUser?.role !== "MD" || actingUser?.impersonated) {
    return (
      <div className="hud-panel hud-panel-glow mx-auto mt-10 max-w-md p-8 text-center">
        <Crown className="mx-auto h-8 w-8 text-[var(--gold)]" />
        <p className="hud-label mt-3">RESTRICTED</p>
        <h2 className="mt-1 text-xl font-bold tracking-tight">The MD Console is the MD's alone</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This screen only opens for the Managing Director's own session — never for a support session.
        </p>
      </div>
    );
  }

  const others = users.filter((u) => u.role !== "MD");

  return (
    <div className="space-y-6">
      <PageHeader
        title="MD Console"
        subtitle="The one above all — accounts, access, audit and exports, governed from a single seat."
        kicker="MD · ABOVE ALL"
        actions={
          <div className="flex items-center gap-2">
            <Badge className="md-badge border-[rgba(240,165,0,0.4)] bg-[rgba(240,165,0,0.1)] font-mono text-[10px] text-[var(--gold)]">
              ONE ABOVE ALL
            </Badge>
          </div>
        }
      />

      {/* One-edit-per-record approval queue — top of the console. */}
      <EditRequestsPanel />

      {/* Snapshot vault — nightly images of every table, downloadable. */}
      <div className="mt-4">
        <DataSafetyPanel />
      </div>

      {/* System telemetry */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {!counts ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28" />)
        ) : (
          <>
            <StatCard label="Accounts" value={counts.users} sub={`${counts.activeUsers} active · ${counts.pendingInvites} pending`} icon={<Users className="h-4 w-4" />} delay={0} />
            <StatCard label="Students" value={counts.students} icon={<GraduationCap className="h-4 w-4" />} delay={1} />
            <StatCard label="Vouchers" value={counts.vouchers} sub={counts.pendingApprovals ? `${counts.pendingApprovals} awaiting approval` : "all cleared"} tone={counts.pendingApprovals ? "amber" : "default"} icon={<FileText className="h-4 w-4" />} delay={2} />
            <StatCard label="Audit entries" value={counts.auditEntries} icon={<ScrollText className="h-4 w-4" />} delay={3} />
            <StatCard label="COA accounts" value={counts.accounts} icon={<Landmark className="h-4 w-4" />} delay={4} />
            <StatCard
              label="Ledger integrity"
              value={chainValid === null ? 0 : chainValid ? 1 : 0}
              sub={chainValid === null ? "checking…" : chainValid ? "hash chain sealed ✓" : "CHAIN BROKEN — investigate"}
              tone={chainValid === false ? "red" : "emerald"}
              icon={<ShieldCheck className="h-4 w-4" />}
              delay={5}
            />
          </>
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        {/* Account creation + permission matrix — the full User Management panel */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold tracking-tight">Accounts & access</h3>
              <p className="hud-label mt-0.5">CREATE EVERY DEPARTMENT ACCOUNT · GRANT ANY PERMISSION</p>
            </div>
            {counts && counts.pendingInvites > 0 && (
              <Badge variant="outline" className="border-[rgba(255,176,32,0.4)] font-mono text-[10px] text-[var(--signal-amber)]">
                {counts.pendingInvites} PENDING INVITE{counts.pendingInvites > 1 ? "S" : ""}
              </Badge>
            )}
          </div>
          <UserManagementPanel onRosterChange={() => setReloadKey((k) => k + 1)} />
        </div>

        {/* Support sessions + export center */}
        <div className="space-y-5">
          <div>
            <h3 className="text-sm font-bold tracking-tight">Support sessions</h3>
            <p className="hud-label mt-0.5">OPEN AN AUDITED SESSION AS ANY ACCOUNT</p>
            <div className="hud-panel mt-3 max-h-72 overflow-y-auto hud-scroll">
              {others.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <VenetianMask className="h-6 w-6 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    No department accounts yet. Create the first one from the Accounts &amp; access panel.
                  </p>
                </div>
              ) : (
                others.map((u, i) => (
                  <motion.div
                    key={u.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="flex items-center gap-3 border-b border-border/60 px-3.5 py-2.5 last:border-0"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted font-mono text-[10px] font-bold">
                      {u.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{u.name}</p>
                      <p className="hud-label truncate">
                        {ROLE_LABELS[u.role] ?? u.role} · {u.status === "ACTIVE" ? "active" : u.status === "PENDING_INVITE" ? "invite pending" : "disabled"}
                      </p>
                    </div>
                    <button
                      onClick={() => impersonate(u)}
                      disabled={impBusy === u.id || u.status !== "ACTIVE"}
                      className="flex h-7 items-center gap-1.5 rounded-md border border-border px-2.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:border-[rgba(240,165,0,0.4)] hover:text-[var(--gold)] disabled:opacity-50"
                    >
                      {impBusy === u.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <VenetianMask className="h-3 w-3" />}
                      Act as
                    </button>
                  </motion.div>
                ))
              )}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold tracking-tight">Export center</h3>
            <p className="hud-label mt-0.5">ANY REGISTER · XLSX / PDF / TXT · LOGO ON EVERY PAGE</p>
            <div className="hud-panel mt-3 grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
              {[
                ["students", "Students"], ["staff", "Staff"], ["vouchers", "Vouchers"],
                ["challans", "Fee Challans"], ["deposits", "Deposits"], ["bills", "Bills"],
                ["payroll", "Payroll"], ["assets", "Assets"], ["accounts", "COA"],
                ["audit", "Audit trail"], ["users", "Accounts"], ["anomalies", "Anomalies"],
              ].map(([type, label]) => (
                <div key={type} className="flex items-center justify-between gap-1.5 rounded-lg border border-border/70 bg-muted/20 px-2.5 py-2">
                  <span className="min-w-0 truncate text-[11.5px] font-medium">{label}</span>
                  <ExportMenu type={type} label={label} />
                </div>
              ))}
            </div>
          </div>

          <div className="hud-panel relative overflow-hidden p-4">
            <Fingerprint className="absolute -right-3 -top-3 h-16 w-16 text-muted-foreground/5" />
            <p className="hud-label">GOVERNANCE NOTES</p>
            <ul className="mt-2 space-y-1.5 text-[12px] leading-relaxed text-muted-foreground">
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--signal-emerald)]" />Exactly one MD exists. It cannot be created, demoted or impersonated — only you hold it.</li>
              <li className="flex gap-2"><Database className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--signal-amber)]" />Even you cannot approve a voucher you prepared — maker-checker binds every identity.</li>
              <li className="flex gap-2"><Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />Accounts are never deleted — deactivate instead. Every grant and change is in the audit trail.</li>
            </ul>
            <button
              onClick={() => setView("audit")}
              className="mt-3 flex items-center gap-1.5 text-[12px] font-semibold text-[var(--gold)] transition-colors hover:brightness-110"
            >
              Open the audit trail <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
