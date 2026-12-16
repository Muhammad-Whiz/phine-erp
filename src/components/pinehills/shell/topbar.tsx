"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Bell, Menu, ShieldCheck, ChevronDown, LogOut, VenetianMask, Loader2, FileWarning, ClipboardCheck, HandCoins, GraduationCap, KeyRound } from "lucide-react";
import { usePineHills, type SessionUser, type ActingUser } from "@/lib/store";
import { api } from "@/lib/api";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { formatPKRCompact } from "@/components/pinehills/kit/core";
import { cn } from "@/lib/utils";
import { ROLE_LABELS, ROLE_ACCENTS } from "@/lib/permissions";

interface UserRow { id: string; name: string; email: string; role: string; department?: string | null; status: string; isActive: boolean }
interface AnomalyRow { id: string; type: string; severity: string; description: string; voucherNo: string | null; resolved: boolean }
interface UpcomingBill { id: string; title: string; amount: number; dueDate: string; vendor: string | null; status: string }
interface DepositRow { id: string; partyName: string; amount: number; refundedAmount: number; status: string; refundRequestedBy: string | null }
interface ReminderStats { defaulters: number; overdueChallans: number; totalOutstanding: number }

const ACCENT_VARS: Record<string, string> = {
  cyan: "0,229,255",
  violet: "139,92,246",
  amber: "255,176,32",
  emerald: "0,229,138",
  rose: "255,77,109",
  blue: "96,165,250",
};

export function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const { actingUser, sessionUser, setActingUser, setSessionUser, setCommandOpen, setView } = usePineHills();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [anomalies, setAnomalies] = useState<AnomalyRow[]>([]);
  const [upcomingBills, setUpcomingBills] = useState<UpcomingBill[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [refundPending, setRefundPending] = useState<DepositRow[]>([]);
  const [defaulterStats, setDefaulterStats] = useState<ReminderStats | null>(null);
  const [impBusy, setImpBusy] = useState(false);

  const isMd = sessionUser?.role === "MD" || actingUser?.role === "MD";
  const impersonating = !!actingUser?.impersonated;

  const load = useCallback(async () => {
    try {
      const [a, d, rem] = await Promise.all([
        api<{ anomalies: AnomalyRow[] }>("/api/anomalies"),
        api<{ upcomingBills: UpcomingBill[]; pendingApprovals: number }>("/api/dashboard"),
        api<{ stats: ReminderStats }>("/api/fees/reminders"),
      ]);
      setAnomalies(a.anomalies);
      setUpcomingBills(d.upcomingBills ?? []);
      setPendingApprovals(d.pendingApprovals ?? 0);
      setDefaulterStats(rem.stats ?? null);
    } catch {
      /* endpoints warming up */
    }
    try {
      const dep = await api<{ deposits: DepositRow[] }>("/api/deposits");
      setRefundPending((dep.deposits ?? []).filter((x) => x.status === "REFUND_PENDING"));
    } catch {
      /* gated — fine */
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(load, 0);
    const t = setInterval(load, 30000);
    return () => {
      clearTimeout(initial);
      clearInterval(t);
    };
  }, [load]);

  // The MD's support-session roster — loaded only when the menu opens.
  const loadImpersonationTargets = useCallback(async () => {
    if (!isMd) return;
    try {
      const u = await api<{ users: UserRow[] }>("/api/users");
      setUsers(u.users.filter((x) => x.isActive && x.role !== "MD" && x.id !== actingUser?.id));
    } catch {
      setUsers([]);
    }
  }, [isMd, actingUser?.id]);

  const startImpersonation = async (userId: string) => {
    setImpBusy(true);
    try {
      await api("/api/auth/impersonate", { method: "POST", body: JSON.stringify({ userId }) });
      const session = await api<{ acting: ActingUser | null }>("/api/auth/session");
      if (session.acting) setActingUser(session.acting);
      setView("dashboard");
    } finally {
      setImpBusy(false);
    }
  };

  const stopImpersonation = async () => {
    setImpBusy(true);
    try {
      await api("/api/auth/impersonate", { method: "POST", body: JSON.stringify({}) });
      const session = await api<{ acting: ActingUser | null; sessionUser: SessionUser | null }>("/api/auth/session");
      if (session.acting) setActingUser(session.acting);
      if (session.sessionUser) setSessionUser(session.sessionUser);
      setView("dashboard");
    } finally {
      setImpBusy(false);
    }
  };

  const signOut = async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.assign("/");
  };

  const unresolved = anomalies.filter((a) => !a.resolved);
  const totalAlerts =
    unresolved.length + pendingApprovals + refundPending.length + (defaulterStats?.defaulters ?? 0);

  const accent = ACCENT_VARS[ROLE_ACCENTS[actingUser?.role ?? ""] ?? "240,165,0"] ?? "240,165,0";
  const initials = actingUser ? actingUser.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase() : "…";

  return (
    <>
      {/* MD support-session banner — unmissable, audited */}
      {impersonating && actingUser && (
        <div className="sticky top-0 z-40 flex h-9 items-center justify-center gap-2 bg-[rgba(255,77,109,0.92)] px-4 text-[12px] font-semibold text-white backdrop-blur no-print" role="status">
          <VenetianMask className="h-3.5 w-3.5" />
          <span className="truncate">
            SUPPORT SESSION — acting as <strong>{actingUser.name}</strong> ({ROLE_LABELS[actingUser.role] ?? actingUser.role}) · opened by {actingUser.impersonatedBy ?? "MD"} · every action is audited
          </span>
          <button
            onClick={stopImpersonation}
            disabled={impBusy}
            className="ml-2 flex h-6 items-center gap-1.5 rounded-md bg-black/25 px-2.5 text-[11px] font-bold transition-colors hover:bg-black/40"
          >
            {impBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <XIcon />}
            End session
          </button>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-background/80 px-3 backdrop-blur-xl sm:gap-3 sm:px-5 no-print">
        <button
          onClick={onOpenMobileNav}
          className="grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:text-foreground md:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-4.5 w-4.5" />
        </button>

        <span className="relative hidden h-8 w-8 overflow-hidden rounded-lg p-0.5 ring-1 ring-[rgba(240,165,0,0.25)] md:block lg:hidden">
          <img src="/brand/pinehills-logo.png" alt="PHINE-ERP mark" className="h-full w-full object-contain" />
        </span>

        {/* Global search trigger */}
        <button
          onClick={() => setCommandOpen(true)}
          className="group flex h-9 flex-1 max-w-md items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-3 text-left text-[13px] text-muted-foreground transition-all hover:border-[rgba(240,165,0,0.4)] hover:bg-muted"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 truncate">Search or ask anything…</span>
          <kbd className="hidden items-center gap-0.5 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:flex">
            ⌘K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-2">
          {/* Account menu — session identity, impersonation for the MD */}
          <DropdownMenu onOpenChange={(open) => open && loadImpersonationTargets()}>
            <DropdownMenuTrigger asChild>
              <button
                className="flex h-9 items-center gap-2 rounded-lg border px-2.5 text-left transition-colors hover:brightness-110 sm:px-3"
                style={{
                  borderColor: `rgba(${accent},0.35)`,
                  background: `rgba(${accent},0.06)`,
                }}
              >
                <span
                  className="grid h-6 w-6 place-items-center rounded-md font-mono text-[10px] font-bold"
                  style={{ background: `rgba(${accent},0.16)`, color: `rgb(${accent})` }}
                >
                  {initials}
                </span>
                <span className="hidden leading-tight sm:block">
                  <span className="block max-w-[140px] truncate text-xs font-semibold">
                    {actingUser ? actingUser.name : "Loading…"}
                  </span>
                  <span className="hud-label block">
                    {actingUser ? (ROLE_LABELS[actingUser.role] ?? actingUser.role) : "—"}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuLabel className="flex items-center justify-between">
                <span className="text-xs">Signed in as {sessionUser?.email ?? actingUser?.email}</span>
                {sessionUser?.totpEnabled && (
                  <Badge variant="outline" className="gap-1 border-[rgba(0,229,138,0.4)] font-mono text-[9px] text-[var(--signal-emerald)]">
                    <KeyRound className="h-2.5 w-2.5" /> 2FA
                  </Badge>
                )}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />

              {isMd && !impersonating && (
                <>
                  <DropdownMenuLabel className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <VenetianMask className="h-3 w-3" /> Support session (MD only)
                  </DropdownMenuLabel>
                  <div className="hud-scroll max-h-64 overflow-y-auto">
                    {users.length === 0 && (
                      <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                        No other accounts yet — create department accounts from User Management.
                      </p>
                    )}
                    {users.map((u) => (
                      <DropdownMenuItem
                        key={u.id}
                        disabled={impBusy || u.status !== "ACTIVE"}
                        onClick={() => startImpersonation(u.id)}
                        className="flex cursor-pointer items-center gap-2.5 py-2"
                      >
                        <span className="grid h-6 w-6 place-items-center rounded-md bg-muted font-mono text-[9px] font-bold">
                          {u.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-medium">{u.name}</span>
                          <span className="hud-label block truncate">{ROLE_LABELS[u.role] ?? u.role} · {u.status === "ACTIVE" ? "active" : "pending"}</span>
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </div>
                  <DropdownMenuSeparator />
                </>
              )}

              <DropdownMenuItem onClick={signOut} className="cursor-pointer text-[var(--signal-red)] focus:text-[var(--signal-red)]">
                <LogOut className="h-4 w-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Alerts */}
          <Popover>
            <PopoverTrigger asChild>
              <button
                className="relative grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-[rgba(240,165,0,0.4)] hover:text-foreground"
                aria-label={`Notifications${totalAlerts ? ` (${totalAlerts} open alerts)` : ""}`}
              >
                <Bell className="h-4 w-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--signal-red)] px-1 font-mono text-[9px] font-bold text-white">
                    {totalAlerts}
                  </span>
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0">
              <div className="border-b border-border px-3.5 py-2.5">
                <p className="text-xs font-semibold">Command alerts</p>
                <p className="hud-label mt-0.5">ANOMALIES · APPROVALS · DUE DATES</p>
              </div>
              <div className="hud-scroll max-h-80 overflow-y-auto">
                {pendingApprovals > 0 && (
                  <button
                    onClick={() => setView("vouchers")}
                    className="hud-alert-row flex w-full items-center gap-2.5 border-b border-border/60 px-3.5 py-2.5 text-left hover:bg-muted/40"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-[rgba(255,176,32,0.4)] bg-[rgba(255,176,32,0.1)]">
                      <ClipboardCheck className="h-3.5 w-3.5 text-[var(--signal-amber)]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11.5px] font-medium">
                        {pendingApprovals} voucher{pendingApprovals > 1 ? "s" : ""} awaiting approval
                      </span>
                      <span className="hud-label block">MAKER-CHECKER QUEUE</span>
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--signal-amber)] tnum">{pendingApprovals}</span>
                  </button>
                )}
                {refundPending.length > 0 && (
                  <button
                    onClick={() => setView("deposits")}
                    className="hud-alert-row flex w-full items-center gap-2.5 border-b border-border/60 px-3.5 py-2.5 text-left hover:bg-muted/40"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-[rgba(0,229,138,0.4)] bg-[rgba(0,229,138,0.1)]">
                      <HandCoins className="h-3.5 w-3.5 text-[var(--signal-emerald)]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11.5px] font-medium">
                        {refundPending.length} refund{refundPending.length > 1 ? "s" : ""} awaiting approval
                      </span>
                      <span className="hud-label block">
                        {refundPending[0].partyName}
                        {refundPending.length > 1 ? ` +${refundPending.length - 1} more` : ""} · MAKER-CHECKER GATED
                      </span>
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--signal-emerald)] tnum">
                      {formatPKRCompact(refundPending.reduce((s, d) => s + (d.amount - d.refundedAmount), 0))}
                    </span>
                  </button>
                )}
                {defaulterStats && defaulterStats.defaulters > 0 && (
                  <button
                    onClick={() => setView("fees")}
                    className="hud-alert-row flex w-full items-center gap-2.5 border-b border-border/60 px-3.5 py-2.5 text-left hover:bg-muted/40"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-[rgba(255,176,32,0.4)] bg-[rgba(255,176,32,0.1)]">
                      <GraduationCap className="h-3.5 w-3.5 text-[var(--signal-amber)]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11.5px] font-medium">
                        {defaulterStats.defaulters} fee defaulter{defaulterStats.defaulters > 1 ? "s" : ""} past grace
                      </span>
                      <span className="hud-label block">REMINDER DESK · SWEEP READY</span>
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--signal-amber)] tnum">
                      {formatPKRCompact(defaulterStats.totalOutstanding)}
                    </span>
                  </button>
                )}
                {upcomingBills.length > 0 && (
                  <div className="border-b border-border/60">
                    <p className="hud-label px-3.5 pb-1 pt-2.5">BILLS TRACKED ({upcomingBills.length})</p>
                    {upcomingBills.slice(0, 3).map((b) => {
                      const overdue = new Date(b.dueDate) < new Date();
                      return (
                        <button
                          key={b.id}
                          onClick={() => setView("expenses")}
                          className="hud-alert-row flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-muted/40"
                        >
                          <span className={cn(
                            "grid h-7 w-7 shrink-0 place-items-center rounded-md border",
                            overdue
                              ? "border-[rgba(255,59,59,0.4)] bg-[rgba(255,59,59,0.1)]"
                              : "border-border bg-muted/40"
                          )}>
                            <FileWarning className={cn("h-3.5 w-3.5", overdue ? "text-[var(--signal-red)]" : "text-muted-foreground")} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11.5px] font-medium">{b.title}</span>
                            <span className="hud-label block">
                              due {new Date(b.dueDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                              {overdue ? " · OVERDUE" : ""}
                            </span>
                          </span>
                          <span className="font-mono text-[10px] tnum">{formatPKRCompact(b.amount)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="hud-label px-3.5 pb-1 pt-2.5">AI ANOMALY WATCH</p>
                {anomalies.length === 0 ? (
                  <p className="px-3.5 pb-5 pt-2 text-center text-xs text-muted-foreground">
                    No anomalies detected. The ledger is clean.
                  </p>
                ) : (
                  anomalies.slice(0, 6).map((a) => (
                    <div key={a.id} className={cn("border-b border-border/60 px-3.5 py-2.5 last:border-0", a.resolved && "opacity-45")}>
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="outline"
                          className={cn(
                            "font-mono text-[9px]",
                            a.severity === "CRITICAL" && "border-[rgba(255,59,59,0.4)] text-[var(--signal-red)]",
                            a.severity === "HIGH" && "border-[rgba(255,107,107,0.4)] text-[#ff6b6b]",
                            a.severity === "MEDIUM" && "border-[rgba(255,176,32,0.4)] text-[var(--signal-amber)]"
                          )}
                        >
                          {a.severity}
                        </Badge>
                        <span className="font-mono text-[9px] text-muted-foreground">{a.type.replace(/_/g, " ")}</span>
                      </div>
                      <p className="mt-1.5 text-[11.5px] leading-relaxed text-foreground/85">{a.description}</p>
                    </div>
                  ))
                )}
              </div>
            </PopoverContent>
          </Popover>

          {/* Audit-proof badge */}
          <div className="hidden h-9 items-center gap-2 rounded-lg border border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.06)] px-3 xl:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--signal-emerald)]" />
            <span className="font-mono text-[10px] tracking-wider text-[var(--signal-emerald)]">LEDGER SEALED</span>
          </div>
        </div>
      </header>
    </>
  );
}

function XIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
      <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
