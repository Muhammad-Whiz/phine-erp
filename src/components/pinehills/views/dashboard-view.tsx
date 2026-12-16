"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  TrendingUp, TrendingDown, Wallet, GraduationCap, Users, AlertTriangle,
  FileWarning, Landmark, ArrowUpRight, ShieldCheck, Sparkles, Loader2, Target,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { PageHeader, StatCard, HudPanel, StatusBadge, Skeleton, TableSkeleton, AnimatedNumber, formatPKR, formatPKRCompact } from "@/components/pinehills/kit/core";
import { usePineHills } from "@/lib/store";
import { canAction, ROLE_LABELS, ROLE_ACCENTS } from "@/lib/permissions";
import { cn } from "@/lib/utils";

interface DashboardData {
  cashPosition: number;
  income: number;
  expense: number;
  net: number;
  incomeByHead: { name: string; amount: number }[];
  expenseByHead: { name: string; amount: number }[];
  trendSeries: { month: string; income: number; expense: number }[];
  collectionHeatmap: { date: string; amount: number; count: number }[];
  pendingApprovals: number;
  pendingByType: { type: string; count: number }[];
  studentsCount: number;
  staffCount: number;
  fee: { billed: number; collected: number; outstanding: number; overdueCount: number };
  payables: number;
  overdueBillsCount: number;
  upcomingBills: { id: string; title: string; amount: number; dueDate: string; vendor: string | null; status: string }[];
  depositsHeld: number;
  lastPayroll: { month: number; year: number; net: number; status: string } | null;
  anomalies: { id: string; type: string; severity: string; description: string; createdAt: string; voucherNo: string | null }[];
  openAnomalies: number;
  recentAudit: { id: string; userName: string; action: string; summary: string | null; timestamp: string }[];
  voucherCount: number;
}

/* ---------------- Collection heatmap — 12 weeks × 7 days ---------------- */

const HEAT_TONES = [
  "bg-white/[0.04]",
  "bg-[rgba(240,165,0,0.18)]",
  "bg-[rgba(240,165,0,0.38)]",
  "bg-[rgba(240,165,0,0.62)]",
  "bg-[rgba(240,165,0,0.9)]",
];

type HeatCell = { date: string; amount: number; count: number };

function CollectionHeatmap({ cells }: { cells: HeatCell[] }) {
  if (!cells.length) return null;
  const max = Math.max(...cells.map((c) => c.amount), 1);
  // Pad the leading cells so the grid starts on Monday
  const firstDow = (new Date(cells[0].date + "T00:00:00").getDay() + 6) % 7; // 0=Mon
  const padded: HeatCell[] = [
    ...Array.from({ length: firstDow }, () => ({ date: "", amount: 0, count: 0 })),
    ...cells,
  ];
  const weeks: HeatCell[][] = [];
  for (let i = 0; i < padded.length; i += 7) weeks.push(padded.slice(i, i + 7));
  const dayLabels = ["M", "", "W", "", "F", "", "S"];

  return (
    <div className="flex gap-2">
      <div className="flex flex-col justify-between py-[1px] font-mono text-[8px] text-muted-foreground">
        {dayLabels.map((d, i) => (
          <span key={i} className="h-[13px] leading-[13px]">{d}</span>
        ))}
      </div>
      <div className="flex flex-1 gap-[3px] overflow-x-auto pb-1">
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-[3px]">
            {week.map((cell, di) => {
              if (!cell.date) return <span key={di} className="h-[13px] w-[13px]" />;
              const level = cell.amount === 0 ? 0 : Math.min(4, Math.ceil((cell.amount / max) * 4));
              return (
                <span
                  key={di}
                  title={cell.amount > 0 ? `${cell.date} — ${formatPKR(cell.amount)} (${cell.count} receipt${cell.count > 1 ? "s" : ""})` : cell.date}
                  className={cn("h-[13px] w-[13px] rounded-[3px] transition-transform hover:scale-125", HEAT_TONES[level])}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-col items-center gap-1">
        <span className="hud-label" style={{ fontSize: 8 }}>MORE</span>
        <div className="flex flex-col gap-[3px]">
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className={cn("h-[13px] w-[13px] rounded-[3px]", HEAT_TONES[l])} />
          ))}
        </div>
      </div>
    </div>
  );
}

const PIE_COLORS = ["#f0a500", "#00e5ff", "#00e58a", "#ff6b6b", "#b98aff", "#ffb020", "#5eead4", "#f472b6"];

/* ---------------- Budget consumption — current month ---------------- */

interface BudgetTotals { budget: number; actual: number; budgetedHeads: number; heads: number }
interface BudgetDashItem { code: string; name: string; budget: number | null; actual: number; utilization: number | null }

function BudgetConsumptionPanel() {
  const setView = usePineHills((s) => s.setView);
  const [totals, setTotals] = useState<BudgetTotals | null>(null);
  const [topItems, setTopItems] = useState<BudgetDashItem[]>([]);

  useEffect(() => {
    let alive = true;
    const n = new Date();
    fetch(`/api/budgets?year=${n.getFullYear()}&month=${n.getMonth() + 1}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("budgets unavailable"))))
      .then((d: { items: BudgetDashItem[]; totals: BudgetTotals }) => {
        if (!alive) return;
        setTotals(d.totals);
        setTopItems(d.items.filter((i) => i.budget !== null || i.actual > 0).slice(0, 3));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!totals || totals.budgetedHeads === 0) {
    return (
      <HudPanel className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg border border-[rgba(240,165,0,0.25)] bg-[rgba(240,165,0,0.06)] text-[var(--gold)]">
            <Target className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold">Budget control is one click away</p>
            <p className="text-xs text-muted-foreground">Set a monthly plan per expense head and this panel tracks the burn against approved spend.</p>
          </div>
        </div>
        <button
          onClick={() => setView("reports")}
          className="h-9 rounded-lg border border-[rgba(240,165,0,0.35)] bg-[rgba(240,165,0,0.08)] px-3.5 text-xs font-semibold text-[var(--gold)] transition-colors hover:bg-[rgba(240,165,0,0.14)]"
        >
          Set budgets →
        </button>
      </HudPanel>
    );
  }

  const utilization = totals.budget > 0 ? (totals.actual / totals.budget) * 100 : 0;
  const barTone = utilization > 100 ? "[&>div]:bg-[var(--signal-red)]" : utilization > 85 ? "[&>div]:bg-[var(--signal-amber)]" : "[&>div]:bg-[var(--signal-emerald)]";
  const textTone = utilization > 100 ? "text-[var(--signal-red)]" : utilization > 85 ? "text-[var(--signal-amber)]" : "text-[var(--signal-emerald)]";
  const monthLabel = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <HudPanel className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Budget Consumption — {monthLabel}</p>
          <p className="hud-label mt-0.5">PLAN VS APPROVED SPEND</p>
        </div>
        <button onClick={() => setView("reports")} className="text-[11px] font-medium text-[var(--gold)] hover:underline">
          Budgets →
        </button>
      </div>
      <div className="flex items-center gap-3">
        <Progress value={Math.min(utilization, 100)} className={cn("h-2 flex-1 bg-white/8", barTone)} />
        <span className={cn("font-mono text-sm font-semibold tnum", textTone)}>{utilization.toFixed(1)}%</span>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-3">
        <div>
          <p className="hud-label">BUDGET</p>
          <p className="mt-0.5 font-mono text-sm font-semibold tnum">{formatPKR(totals.budget)}</p>
        </div>
        <div>
          <p className="hud-label">SPENT</p>
          <p className="mt-0.5 font-mono text-sm font-semibold tnum">{formatPKR(totals.actual)}</p>
        </div>
        <div>
          <p className="hud-label">REMAINING</p>
          <p className={cn("mt-0.5 font-mono text-sm font-semibold tnum", totals.budget - totals.actual < 0 && "text-[var(--signal-red)]")}>
            {formatPKR(totals.budget - totals.actual)}
          </p>
        </div>
      </div>
      {topItems.length > 0 && (
        <div className="mt-3 space-y-1 border-t border-border pt-2.5">
          {topItems.map((i) => (
            <div key={i.code} className="flex items-center gap-2 text-[11px]">
              <span className="font-mono text-[10px] text-[var(--gold)]">{i.code}</span>
              <span className="flex-1 truncate text-muted-foreground">{i.name}</span>
              <span className="font-mono tnum">{formatPKRCompact(i.actual)}{i.budget ? ` / ${formatPKRCompact(i.budget)}` : ""}</span>
            </div>
          ))}
        </div>
      )}
    </HudPanel>
  );
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-2xl">
      <p className="hud-label mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="font-mono text-xs tnum" style={{ color: p.color }}>
          {p.name}: {formatPKR(p.value ?? 0)}
        </p>
      ))}
    </div>
  );
}

export function DashboardView() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const setView = usePineHills((s) => s.setView);
  const actingUser = usePineHills((s) => s.actingUser);
  const role = actingUser?.role ?? "";
  const perms = actingUser?.permissions ?? null;
  const canCreateVouchers = canAction(role, perms, "vouchers", "CREATE");
  const canSeeReports = canAction(role, perms, "reports", "VIEW");

  const load = useCallback(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  const runAiBrief = useCallback(async () => {
    setAiBusy(true);
    try {
      const res = await fetch("/api/ai/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "Give a brief financial health summary: cash position, income vs expense, fee collection status, and any concerns." }),
      });
      const d = await res.json();
      setAiBrief(d.answer ?? null);
    } catch {
      setAiBrief(null);
    } finally {
      setAiBusy(false);
    }
  }, []);

  if (loading) {
    return (
      <div>
        <PageHeader title="Command Dashboard" kicker="TELEMETRY" subtitle="Live financial position of Pine Hills INAHS — every figure traceable to its source vouchers." />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 lg:col-span-2" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (!data) return <div className="p-6 text-sm text-muted-foreground">Failed to load dashboard.</div>;

  const collectionRate = data.fee.billed > 0 ? Math.round((data.fee.collected / data.fee.billed) * 100) : 0;

  // Role-driven accent — subtle, professional. Each role feels its seat
  // without breaking the shared design language.
  const ACCENT_RGB: Record<string, string> = {
    cyan: "0,229,255", violet: "139,92,246", amber: "255,176,32",
    emerald: "0,229,138", rose: "255,77,109", blue: "96,165,250",
  };
  const accent = ACCENT_RGB[ROLE_ACCENTS[role] ?? "cyan"] ?? "0,229,255";
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Late watch" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const ROLE_MISSION: Record<string, string> = {
    MD: "Institute-wide command — every figure, every account, every audit entry answers to you.",
    INSTITUTE_ADMIN: "Campus operations at full view — approvals, academics and finance in one pane.",
    PRINCIPAL: "Academic oversight — every register open to you, downloadable, sealed read-only.",
    ACCOUNTS_HEAD: "The books are yours — voucher queue, reconciliation and compliance at a glance.",
    APPROVER: "Sign-off station — items awaiting your approval lead the board.",
    ACCOUNTANT: "Your drafts and the ledger — everything you post moves through maker-checker.",
    HR: "People and payroll — headcount, runs and deposit liabilities in one place.",
    AUDITOR: "Read-only oversight — the chain is sealed and every register is open to you.",
    TEACHER: "Your classes and students — attendance and marks lead your board.",
    RECEPTIONIST: "Admissions desk — new students and today's fee receipts up front.",
    STUDENT: "Your fees, results and attendance — everything about your record.",
    PARENT: "Your child's fees, dues and results — clear and current.",
  };

  return (
    <div>
      <PageHeader
        kicker={`TELEMETRY · LIVE · ${ROLE_LABELS[role] ?? role}`}
        title="Command Dashboard"
        subtitle="Every figure below is aggregated from approved vouchers in the hash-chained ledger. Click any metric to drill into its module."
        actions={
          <>
            {canSeeReports && (
              <button
                onClick={runAiBrief}
                disabled={aiBusy}
                className="flex h-9 items-center gap-2 rounded-lg border border-[rgba(240,165,0,0.35)] bg-[rgba(240,165,0,0.08)] px-3.5 text-xs font-semibold text-[var(--gold)] transition-all hover:bg-[rgba(240,165,0,0.14)] disabled:opacity-60"
              >
                {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                AI Financial Brief
              </button>
            )}
            {canCreateVouchers && (
              <button
                onClick={() => setView("vouchers")}
                className="flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                New Voucher <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        }
      />

      {/* Role hero — accent tint per seat, quiet and precise */}
      {actingUser && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="hud-panel relative mb-4 overflow-hidden p-0"
          style={{ borderColor: `rgba(${accent},0.28)` }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: `radial-gradient(600px 140px at 8% 0%, rgba(${accent},0.10), transparent 70%)` }}
          />
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px]" style={{ background: `linear-gradient(90deg, rgba(${accent},0.7), transparent 60%)` }} />
          <div className="relative flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="hud-label" style={{ color: `rgb(${accent})` }}>
                {greeting.toUpperCase()} · {ROLE_LABELS[role] ?? role}{actingUser.impersonated ? " · SUPPORT SESSION" : ""}
              </p>
              <p className="mt-1 truncate text-[15px] font-bold tracking-tight">
                {actingUser.name}
              </p>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                {ROLE_MISSION[role] ?? "Your command view."}
              </p>
            </div>
            <div className="flex items-center gap-4 pr-1">
              {data.pendingApprovals > 0 && canAction(role, perms, "vouchers", "APPROVE") && (
                <button onClick={() => setView("vouchers")} className="text-right transition-transform hover:scale-[1.03]">
                  <p className="font-mono text-xl font-bold tnum text-[var(--signal-amber)]">{data.pendingApprovals}</p>
                  <p className="hud-label">AWAITING YOUR SIGN-OFF</p>
                </button>
              )}
              {data.openAnomalies > 0 && (
                <button onClick={() => setView("audit")} className="text-right transition-transform hover:scale-[1.03]">
                  <p className="font-mono text-xl font-bold tnum text-[var(--signal-red)]">{data.openAnomalies}</p>
                  <p className="hud-label">OPEN ANOMALIES</p>
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {aiBrief && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <HudPanel glow className="mb-4 p-4">
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" />
              <div>
                <p className="hud-label mb-1">AI FINANCIAL BRIEF · GENERATED FROM APPROVED LEDGER</p>
                <p className="text-[13px] leading-relaxed text-foreground/90">{aiBrief}</p>
              </div>
            </div>
          </HudPanel>
        </motion.div>
      )}

      {/* Getting started — fresh-install guide (only when the registry is empty) */}
      {data.voucherCount === 0 && data.studentsCount === 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.05 }}>
          <HudPanel glow className="mb-4 overflow-hidden p-0">
            <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-5">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl shadow-[0_0_24px_rgba(240,165,0,0.3)] ring-1 ring-[rgba(240,165,0,0.3)]">
                <img src="/brand/pinehills-logo.png" alt="PHINE-ERP mark" className="h-full w-full object-contain p-1" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold tracking-tight">Welcome to PHINE<span className="text-[var(--gold)]">-</span>ERP</p>
                  <span className="rounded border border-[rgba(240,165,0,0.35)] bg-[rgba(240,165,0,0.08)] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[var(--gold)]">Fresh Install</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  The ledger is sealed and empty — every figure that appears from here on comes from real, approved entries. Set the institute up in four steps:
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { n: "1", t: "Configure programs", d: "Fees + syllabus per program", view: "students" as const, label: "Students → Programs" },
                    { n: "2", t: "Enroll students", d: "Profiles inherit fee + syllabus", view: "students" as const, label: "Enroll Student" },
                    { n: "3", t: "Create dept accounts", d: "Grant READ/WRITE per module", view: "settings" as const, label: "Settings → User Management" },
                    { n: "4", t: "Open the ledger", d: "Vouchers, challans, payroll", view: "vouchers" as const, label: "Vouchers" },
                  ].map((step) => (
                    <button
                      key={step.n}
                      onClick={() => setView(step.view)}
                      className="group rounded-lg border border-border/70 bg-white/[0.02] px-3 py-2.5 text-left transition-all hover:border-[rgba(240,165,0,0.4)] hover:bg-[rgba(240,165,0,0.05)]"
                    >
                      <p className="flex items-center gap-2 text-[11.5px] font-semibold">
                        <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[rgba(240,165,0,0.15)] font-mono text-[9px] text-[var(--gold)]">{step.n}</span>
                        {step.t}
                      </p>
                      <p className="mt-1 text-[10.5px] leading-snug text-muted-foreground">{step.d}</p>
                      <p className="mt-1 font-mono text-[9px] uppercase tracking-wider text-[var(--gold)] opacity-0 transition-opacity group-hover:opacity-100">{step.label} →</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </HudPanel>
        </motion.div>
      )}

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Cash Position" value={data.cashPosition} money compact tone="gold" icon={<Wallet className="h-4 w-4" />} sub="Cash in hand + bank accounts" delay={0} onClick={() => setView("accounts")} />
        <StatCard label="Total Income" value={data.income} money compact tone="emerald" icon={<TrendingUp className="h-4 w-4" />} sub={`${data.voucherCount} approved vouchers`} delay={0.05} onClick={() => setView("reports")} />
        <StatCard label="Total Expense" value={data.expense} money compact tone="red" icon={<TrendingDown className="h-4 w-4" />} sub="Approved expenditures" delay={0.1} onClick={() => setView("reports")} />
        <StatCard label="Net Surplus / (Deficit)" value={data.net} money compact tone={data.net >= 0 ? "emerald" : "red"} icon={<Landmark className="h-4 w-4" />} sub="Income − expense" delay={0.15} onClick={() => setView("reports")} />
        <StatCard label="Fee Outstanding" value={data.fee.outstanding} money compact tone="amber" icon={<GraduationCap className="h-4 w-4" />} sub={`${data.fee.overdueCount} overdue challans · ${collectionRate}% collected`} delay={0.2} onClick={() => setView("fees")} />
        <StatCard label="Payables Due" value={data.payables} money compact tone={data.overdueBillsCount > 0 ? "red" : "cyan"} icon={<FileWarning className="h-4 w-4" />} sub={`${data.overdueBillsCount} overdue bills`} delay={0.25} onClick={() => setView("expenses")} />
        <StatCard label="Deposits Held (Liability)" value={data.depositsHeld} money compact tone="cyan" icon={<ShieldCheck className="h-4 w-4" />} sub="Student + staff security" delay={0.3} onClick={() => setView("deposits")} />
        <StatCard label="Pending Approvals" value={data.pendingApprovals} tone={data.pendingApprovals > 0 ? "amber" : "default"} icon={<AlertTriangle className="h-4 w-4" />} sub={data.pendingApprovals > 0 ? data.pendingByType.map((p) => `${p.count} ${p.type.replace("_", " ").toLowerCase()}`).join(" · ") + " awaiting check-off" : "Ledger clear — nothing awaiting check-off"} delay={0.35} onClick={() => setView("vouchers")} />
      </div>

      {/* Charts row */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <HudPanel className="p-4 lg:col-span-2 sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Income vs Expense — 6 Month Trend</p>
              <p className="hud-label mt-0.5">APPROVED VOUCHERS ONLY</p>
            </div>
            <div className="flex items-center gap-4 text-[10px] font-mono">
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-4 rounded-full bg-[var(--gold)]" />INCOME</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-4 rounded-full bg-[#ff6b6b]" />EXPENSE</span>
            </div>
          </div>
          <div className="h-56">
            {data.trendSeries.every((t) => t.income === 0 && t.expense === 0) ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <TrendingUp className="mb-2 h-8 w-8 text-muted-foreground/40" />
                <p className="text-xs font-medium">No approved activity in the last 6 months</p>
                <p className="mt-1 max-w-xs text-[11px] text-muted-foreground">Post vouchers or collect fees and this telemetry will draw itself in real time.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.trendSeries} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gInc" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f0a500" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#f0a500" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ff6b6b" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#ff6b6b" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: "#8b909a", fontSize: 10, fontFamily: "var(--font-jetbrains)" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#8b909a", fontSize: 10, fontFamily: "var(--font-jetbrains)" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => formatPKRCompact(v).replace("Rs ", "")} width={54} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="income" name="Income" stroke="#f0a500" strokeWidth={2} fill="url(#gInc)" animationDuration={900} />
                  <Area type="monotone" dataKey="expense" name="Expense" stroke="#ff6b6b" strokeWidth={2} fill="url(#gExp)" animationDuration={1100} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </HudPanel>

        <HudPanel className="p-4 sm:p-5">
          <div className="mb-4">
            <p className="text-sm font-semibold">Expense Breakdown</p>
            <p className="hud-label mt-0.5">BY HEAD · TOP 8</p>
          </div>
          <div className="h-56">
            {data.expenseByHead.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Landmark className="mb-2 h-8 w-8 text-muted-foreground/40" />
                <p className="text-xs font-medium">No expenses recorded yet</p>
                <button onClick={() => setView("expenses")} className="mt-2 text-[11px] font-medium text-[var(--gold)] hover:underline">
                  Record your first bill →
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.expenseByHead}
                    dataKey="amount"
                    nameKey="name"
                    innerRadius="55%"
                    outerRadius="85%"
                    paddingAngle={3}
                    strokeWidth={0}
                    animationDuration={900}
                  >
                    {data.expenseByHead.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 space-y-1.5 overflow-y-auto max-h-24">
            {data.expenseByHead.slice(0, 6).map((h, i) => (
              <div key={h.name} className="flex items-center gap-2 text-[11px]">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                <span className="flex-1 truncate text-muted-foreground">{h.name}</span>
                <span className="font-mono tnum">{formatPKRCompact(h.amount)}</span>
              </div>
            ))}
          </div>
        </HudPanel>
      </div>

      {/* Budget consumption */}
      <div className="mt-4">
        <BudgetConsumptionPanel />
      </div>

      {/* Heatmap row */}
      <HudPanel className="mt-4 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">Fee Collection Heatmap</p>
            <p className="hud-label mt-0.5">DAILY RECEIPTS · LAST 12 WEEKS</p>
          </div>
          <button onClick={() => setView("fees")} className="text-[11px] font-medium text-[var(--gold)] hover:underline">
            Fee register →
          </button>
        </div>
        <CollectionHeatmap cells={data.collectionHeatmap} />
        {data.collectionHeatmap.every((c) => c.amount === 0) && (
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            No collections in this window yet — recorded fee payments light up their day.
          </p>
        )}
      </HudPanel>

      {/* Alerts + lists row */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* Anomalies */}
        <HudPanel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className={cn("h-4 w-4", data.openAnomalies > 0 ? "text-[var(--signal-amber)]" : "text-[var(--signal-emerald)]")} />
              <p className="text-sm font-semibold">Anomaly Watch</p>
            </div>
            {data.openAnomalies > 0 && (
              <span className="rounded-full bg-[rgba(255,176,32,0.12)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--signal-amber)] tnum">
                {data.openAnomalies} OPEN
              </span>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto">
            {data.anomalies.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-10 text-center">
                <ShieldCheck className="mb-2 h-7 w-7 text-[var(--signal-emerald)]" />
                <p className="text-xs font-medium">Ledger is clean</p>
                <p className="mt-1 text-[11px] text-muted-foreground">AI scanned every voucher — no duplicates, splits or suspicious patterns.</p>
              </div>
            ) : (
              data.anomalies.map((a) => (
                <div key={a.id} className="border-b border-border/50 px-4 py-3 last:border-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={a.severity} />
                    {a.voucherNo && <span className="font-mono text-[10px] text-muted-foreground">{a.voucherNo}</span>}
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-foreground/85">{a.description}</p>
                </div>
              ))
            )}
          </div>
        </HudPanel>

        {/* Upcoming bills */}
        <HudPanel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">Upcoming Bills</p>
            <button onClick={() => setView("expenses")} className="text-[11px] font-medium text-[var(--gold)] hover:underline">Manage →</button>
          </div>
          <div className="max-h-72 overflow-y-auto">
            {data.upcomingBills.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-10 text-center">
                <FileWarning className="mb-2 h-7 w-7 text-muted-foreground/40" />
                <p className="text-xs font-medium">No unpaid bills</p>
                <p className="mt-1 text-[11px] text-muted-foreground">Register vendor bills and this panel tracks every due date for you.</p>
              </div>
            ) : (
              data.upcomingBills.map((b) => {
                const overdue = new Date(b.dueDate) < new Date();
                return (
                  <div key={b.id} className="hud-row flex items-center justify-between gap-3 border-b border-border/50 px-4 py-3 last:border-0">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{b.title}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                        {b.vendor ?? "—"} · due{" "}
                        <span className={overdue ? "text-[var(--signal-red)]" : ""}>
                          {new Date(b.dueDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                          {overdue ? " (OVERDUE)" : ""}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold tnum">{formatPKRCompact(b.amount)}</span>
                  </div>
                );
              })
            )}
          </div>
        </HudPanel>

        {/* Recent activity */}
        <HudPanel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">Audit Stream</p>
            <button onClick={() => setView("audit")} className="text-[11px] font-medium text-[var(--gold)] hover:underline">Full trail →</button>
          </div>
          <div className="max-h-72 overflow-y-auto">
            {data.recentAudit.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-10 text-center">
                <Users className="mb-2 h-7 w-7 text-muted-foreground/40" />
                <p className="text-xs font-medium">No activity yet</p>
                <p className="mt-1 text-[11px] text-muted-foreground">Every action in PHINE-ERP lands here — user, IP, before/after, hash.</p>
              </div>
            ) : (
              data.recentAudit.map((a) => (
                <div key={a.id} className="border-b border-border/50 px-4 py-2.5 last:border-0">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={a.action} />
                    <span className="font-mono text-[9.5px] text-muted-foreground tnum">
                      {new Date(a.timestamp).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-foreground/80">{a.summary}</p>
                  <p className="mt-0.5 font-mono text-[9.5px] text-muted-foreground">by {a.userName}</p>
                </div>
              ))
            )}
          </div>
        </HudPanel>
      </div>
    </div>
  );
}
