"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  BookLock,
  Building,
  CalendarClock,
  Coins,
  FileText,
  Landmark,
  Link2,
  MapPin,
  Percent,
  Receipt,
  RefreshCw,
  Scale,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AnimatedNumber,
  EmptyState,
  HudPanel,
  PageHeader,
  Skeleton,
  StatusBadge,
  formatPKR,
} from "@/components/pinehills/kit/core";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

/* ---------------- API payload contracts ---------------- */

interface SettingDto {
  key: string;
  value: string;
  updatedBy: string | null;
  updatedAt: string;
}

interface SlabDto {
  id: string;
  taxYear: string;
  minIncome: number;
  maxIncome: number | null;
  rate: number;
  fixedAmount: number;
  surcharge: number;
  marginalRelief: number;
  section: string;
  notes: string | null;
  effectiveFrom: string;
}

interface FiscalYearDto {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
}

interface EntityDto {
  id: string;
  name: string;
  shortName: string | null;
  legalType: string | null;
  ntn: string | null;
  strn: string | null;
  city: string | null;
}

interface SettingsResponse {
  entity: EntityDto;
  settings: SettingDto[];
  slabs: SlabDto[];
  fiscalYears: FiscalYearDto[];
}

interface AuditLogDto {
  id: string;
  userName: string;
  action: string;
  timestamp: string;
}

interface AuditResponse {
  logs: AuditLogDto[];
  chainValid: boolean;
  chainLength: number;
  latestHash: string;
}

interface InterestAccrual {
  id: string;
  month: string;
  days: number;
  ratePct: number;
  amount: number;
  deposit: {
    id: string;
    partyName: string;
    partyType: string;
    amount: number;
    refundedAmount: number;
    status: string;
  };
  voucher: { id: string; voucherNo: string; status: string; date: string } | null;
}

interface InterestPayload {
  settings: { ratePct: number; accountCode: string };
  accruals: InterestAccrual[];
  currentMonth: string;
}

const DEFAULT_DISCLAIMER =
  "Statutory figures below are configurable reference data seeded from the Finance Act 2024. Rates change with each Finance Act and provincial ordinance — verify with a registered tax consultant before filing.";

interface WhtRef {
  section: string;
  title: string;
  desc: string;
}

const WHT_REFS: WhtRef[] = [
  {
    section: "u/s 149",
    title: "Salary",
    desc: "Employer withholds advance tax from every salary payment using the applicable annual slab table, averaged across the twelve monthly payments.",
  },
  {
    section: "u/s 153",
    title: "Goods, Services and Contracts",
    desc: "Advance tax collected at source on the sale of goods, rendering of services and execution of contracts — rates differ by category and filer status.",
  },
  {
    section: "u/s 155",
    title: "Rent",
    desc: "Withholding on rent payments made by the institute for buildings, land and machinery, charged on gross rent under prescribed slabs.",
  },
  {
    section: "u/s 150",
    title: "Dividends",
    desc: "Withholding deducted by the paying company when distributing dividends out of reserves or accumulated profits.",
  },
];

function formatSlabRange(min: number, max: number | null): string {
  if (max === null) return `Above ${formatPKR(min)}`;
  if (min <= 0) return `Up to ${formatPKR(max)}`;
  return `${formatPKR(min + 1)} – ${formatPKR(max)}`;
}

function RatePanel({
  label,
  value,
  money,
  sub,
  delay,
  tone,
}: {
  label: string;
  value: number | null;
  money?: boolean;
  sub: string;
  delay?: number;
  tone?: "gold" | "cyan" | "emerald" | "amber" | "plain";
}) {
  const toneClass =
    tone === "gold"
      ? "text-[var(--gold)]"
      : tone === "cyan"
        ? "text-[var(--signal-cyan)]"
        : tone === "emerald"
          ? "text-[var(--signal-emerald)]"
          : tone === "amber"
            ? "text-[var(--signal-amber)]"
            : undefined;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: delay ?? 0 }}
    >
      <HudPanel className="p-4">
        <p className="hud-label">{label}</p>
        <p className={cn("mt-2 font-mono text-xl font-semibold tracking-tight tnum", toneClass)}>
          {value === null ? (
            <span className="text-muted-foreground">—</span>
          ) : money ? (
            formatPKR(value)
          ) : (
            `${value}%`
          )}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">{sub}</p>
      </HudPanel>
    </motion.div>
  );
}

export function ComplianceView() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [interest, setInterest] = useState<InterestPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [taxYear, setTaxYear] = useState<string | null>(null);
  const didLoad = useRef(false);

  const load = useCallback(async () => {
    if (!didLoad.current) setLoading(true);
    try {
      const [s, a, i] = await Promise.all([
        api<SettingsResponse>("/api/settings"),
        api<AuditResponse>("/api/audit"),
        api<InterestPayload>("/api/deposits/interest"),
      ]);
      setSettings(s);
      setAudit(a);
      setInterest(i);
      setLoadError(false);
      didLoad.current = true;
      const years = Array.from(new Set(s.slabs.map((sl) => sl.taxYear))).sort().reverse();
      setTaxYear((prev) => (prev !== null && years.includes(prev) ? prev : (years[0] ?? null)));
    } catch (e) {
      setLoadError(true);
      toast({ title: "Failed to load compliance data", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const settingsMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const s of settings?.settings ?? []) m[s.key] = s.value;
    return m;
  }, [settings]);

  const num = useCallback(
    (key: string): number | null => {
      const raw = settingsMap[key];
      if (raw === undefined || raw.trim() === "") return null;
      const n = Number(raw);
      return Number.isNaN(n) ? null : n;
    },
    [settingsMap]
  );

  const taxYears = useMemo(
    () => Array.from(new Set((settings?.slabs ?? []).map((s) => s.taxYear))).sort().reverse(),
    [settings]
  );

  const activeSlabs = useMemo(
    () =>
      (settings?.slabs ?? [])
        .filter((s) => s.taxYear === taxYear)
        .sort((a, b) => a.minIncome - b.minIncome),
    [settings, taxYear]
  );

  const disclaimer = settingsMap["compliance_disclaimer"]?.trim() || DEFAULT_DISCLAIMER;

  const whtPct = num("deposit_interest_wht_pct");
  const interestTotals = useMemo(() => {
    const accrued = (interest?.accruals ?? []).reduce((s, a) => s + a.amount, 0);
    const wht = whtPct !== null && whtPct > 0 ? Math.round(((accrued * whtPct) / 100) * 100) / 100 : 0;
    return { accrued: Math.round(accrued * 100) / 100, wht, net: Math.round((accrued - wht) * 100) / 100 };
  }, [interest, whtPct]);

  if (loading) {
    return (
      <div>
        <PageHeader kicker="REGULATORY ENGINE" title="Compliance — Pakistan" />
        <Skeleton className="h-20" />
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (!settings || !audit || loadError) {
    return (
      <div>
        <PageHeader kicker="REGULATORY ENGINE" title="Compliance — Pakistan" />
        <HudPanel>
          <EmptyState
            icon={<Scale className="h-6 w-6" />}
            title="Regulatory engine unreachable"
            message="Statutory reference data could not be loaded. Retry to restore the compliance panel."
            action={
              <Button variant="outline" className="h-9" onClick={() => void load()}>
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </Button>
            }
          />
        </HudPanel>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        kicker="REGULATORY ENGINE"
        title="Compliance — Pakistan"
        subtitle="Dated, configurable statutory reference. Rates shown are from Finance Act 2024 — verify with a registered tax consultant before filing."
      />

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
        {/* 1 — Disclaimer banner */}
        <HudPanel className="border-l-2 border-l-[var(--signal-amber)] p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--signal-amber)]" />
            <div>
              <p className="hud-label mb-1 text-[var(--signal-amber)]">STATUTORY DISCLAIMER</p>
              <p className="text-[13px] leading-relaxed text-foreground/90">{disclaimer}</p>
            </div>
          </div>
        </HudPanel>

        {/* 2 — Income tax slabs */}
        <section className="mt-6">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="hud-label">INCOME TAX SLABS · SECTION 149 · WITHHOLDING FROM SALARY</p>
            {taxYears.length > 1 && (
              <Tabs value={taxYear ?? undefined} onValueChange={(v) => setTaxYear(v)}>
                <TabsList className="h-9">
                  {taxYears.map((y) => (
                    <TabsTrigger key={y} value={y} className="font-mono text-[11px]">
                      FY {y}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            )}
          </div>
          <HudPanel className="overflow-hidden">
            {activeSlabs.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title="No slabs seeded"
                message={`No income tax slab data exists for ${taxYear ?? "the selected year"}. Slabs are managed as dated statutory reference data.`}
                className="py-10"
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="hud-label h-10">Annual Income Range</TableHead>
                    <TableHead className="hud-label h-10 text-right">Rate</TableHead>
                    <TableHead className="hud-label h-10 text-right">Fixed Amount</TableHead>
                    <TableHead className="hud-label h-10">Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeSlabs.map((s) => (
                    <TableRow key={s.id} className="hud-row border-border/60">
                      <TableCell className="py-3 font-mono text-xs tnum">{formatSlabRange(s.minIncome, s.maxIncome)}</TableCell>
                      <TableCell className="py-3 text-right font-mono text-xs font-semibold text-[var(--gold)] tnum">
                        {s.rate}%
                      </TableCell>
                      <TableCell className="py-3 text-right font-mono text-xs tnum">
                        {s.fixedAmount > 0 ? formatPKR(s.fixedAmount) : "—"}
                      </TableCell>
                      <TableCell className="max-w-xs py-3 text-[11px] text-muted-foreground">
                        {s.notes ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="border-t border-border px-4 py-2.5">
              <p className="font-mono text-[10px] tracking-wide text-muted-foreground">
                WITHHOLDING COMPUTED MONTHLY = ANNUAL TAX ÷ 12
              </p>
            </div>
          </HudPanel>
        </section>

        {/* 3 — Statutory rates grid */}
        <section className="mt-6">
          <p className="hud-label mb-3">STATUTORY RATES · PAYROLL AND APPROVALS</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <RatePanel label="EOBI — Employee" value={num("eobi_employee_rate")} sub="Of minimum wage, u/s EOBI Act 1976" delay={0} />
            <RatePanel label="EOBI — Employer" value={num("eobi_employer_rate")} sub="Of minimum wage, employer contribution" delay={0.05} />
            <RatePanel label="EOBI Minimum Wage" value={num("eobi_minimum_wage")} money sub="Contribution base per month" delay={0.1} />
            <RatePanel label="PESSI — Employer" value={num("pessi_employer_rate")} sub="Provincial social security, Punjab" delay={0.15} />
            <RatePanel label="Approval Threshold" value={num("approval_threshold")} money sub="Vouchers above require checker sign-off" delay={0.2} />
          </div>
        </section>

        {/* 4 — Withholding reference + provincial note */}
        <section className="mt-6">
          <p className="hud-label mb-3">WITHHOLDING TAX REFERENCE · INCOME TAX ORDINANCE 2001</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {WHT_REFS.map((r, i) => (
              <motion.div
                key={r.section}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: i * 0.05 }}
              >
                <HudPanel className="h-full p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded border border-[rgba(240,165,0,0.35)] bg-[rgba(240,165,0,0.08)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--gold)]">
                      {r.section}
                    </span>
                    {i === 0 ? (
                      <Receipt className="h-3.5 w-3.5 text-muted-foreground/60" />
                    ) : i === 1 ? (
                      <Building className="h-3.5 w-3.5 text-muted-foreground/60" />
                    ) : i === 2 ? (
                      <MapPin className="h-3.5 w-3.5 text-muted-foreground/60" />
                    ) : (
                      <Coins className="h-3.5 w-3.5 text-muted-foreground/60" />
                    )}
                  </div>
                  <p className="mt-2.5 text-xs font-semibold">{r.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{r.desc}</p>
                </HudPanel>
              </motion.div>
            ))}
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <HudPanel className="border-l-2 border-l-[var(--signal-cyan)] p-4">
              <div className="flex items-start gap-3">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--signal-cyan)]" />
                <div>
                  <p className="hud-label mb-1 text-[var(--signal-cyan)]">MONTHLY STATEMENT · SECTION 165</p>
                  <p className="text-[13px] leading-relaxed text-foreground/90">
                    Every withholding agent files the monthly statement u/s 165 by the 15th of the following month —
                    covering salary, rent, goods, services and contract payments withheld during the period.
                  </p>
                </div>
              </div>
            </HudPanel>
            <HudPanel className="border-l-2 border-l-[#b98aff] p-4">
              <div className="flex items-start gap-3">
                <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-[#b98aff]" />
                <div>
                  <p className="hud-label mb-1 text-[#b98aff]">PROVINCIAL SALES TAX ON SERVICES</p>
                  <p className="text-[13px] leading-relaxed text-foreground/90">
                    Services are taxed province-wise: PRA (Punjab), SRB (Sindh), KPRA (Khyber Pakhtunkhwa) and BRA
                    (Balochistan). Registration, rates and return schedules follow the province where the service is
                    rendered or consumed.
                  </p>
                </div>
              </div>
            </HudPanel>
          </div>
        </section>

        {/* 4b — Deposit interest & WHT (live, from the ledger) */}
        {interest && (
          <section className="mt-6">
            <p className="hud-label mb-3">SECURITY DEPOSIT INTEREST · SECTION 151 + WHT · LIVE FROM THE LEDGER</p>
            <HudPanel className="p-4 sm:p-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <RatePanel label="Interest rate" value={interest.settings.ratePct} sub="Configurable · Settings" tone="gold" />
                <RatePanel label="WHT on interest" value={whtPct} sub="u/s 151 · withheld at source" tone="cyan" delay={0.04} />
                <RatePanel label="Interest accrued" value={interestTotals.accrued} money sub={`${interest.accruals.length} posted accrual(s)`} tone="emerald" delay={0.08} />
                <RatePanel label="WHT withheld" value={interestTotals.wht} money sub="Payable to FBR with s.165 statement" tone="amber" delay={0.12} />
                <RatePanel label="Net payable" value={interestTotals.net} money sub="Credited to depositors" delay={0.16} />
              </div>

              {interest.accruals.length === 0 ? (
                <EmptyState
                  icon={<Coins className="h-6 w-6" />}
                  title="No interest accrued yet"
                  message={`Accruals post at month-start (rate ${interest.settings.ratePct}% p.a. on HELD deposit balances) and every figure is queued to the voucher ledger for maker-checker approval.`}
                  className="py-8"
                />
              ) : (
                <div className="mt-4">
                  <div className="hud-scroll max-h-72 overflow-y-auto rounded-md border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="hud-label">Month</TableHead>
                          <TableHead className="hud-label">Depositor</TableHead>
                          <TableHead className="hud-label text-right">Principal</TableHead>
                          <TableHead className="hud-label text-right">Days</TableHead>
                          <TableHead className="hud-label text-right">Interest</TableHead>
                          <TableHead className="hud-label text-right">WHT</TableHead>
                          <TableHead className="hud-label text-right">Net</TableHead>
                          <TableHead className="hud-label">Ledger voucher</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {interest.accruals.map((a) => {
                          const wht = whtPct !== null && whtPct > 0 ? Math.round(((a.amount * whtPct) / 100) * 100) / 100 : 0;
                          return (
                            <TableRow key={a.id} className="hud-row">
                              <TableCell className="font-mono text-[11px] tnum">{a.month}</TableCell>
                              <TableCell>
                                <span className="text-[12px] font-medium">{a.deposit.partyName}</span>
                                <span className="hud-label ml-2">{a.deposit.partyType}</span>
                              </TableCell>
                              <TableCell className="text-right font-mono text-[11.5px] tnum">{formatPKR(a.deposit.amount)}</TableCell>
                              <TableCell className="text-right font-mono text-[11px] text-muted-foreground tnum">{a.days}</TableCell>
                              <TableCell className="text-right font-mono text-[11.5px] text-[var(--signal-emerald)] tnum">
                                {formatPKR(a.amount)}
                              </TableCell>
                              <TableCell className="text-right font-mono text-[11.5px] text-[var(--signal-amber)] tnum">
                                −{formatPKR(wht)}
                              </TableCell>
                              <TableCell className="text-right font-mono text-[11.5px] tnum">{formatPKR(a.amount - wht)}</TableCell>
                              <TableCell>
                                {a.voucher ? (
                                  <span className="flex items-center gap-2">
                                    <span className="font-mono text-[10.5px] text-[var(--gold)]">{a.voucher.voucherNo}</span>
                                    <StatusBadge status={a.voucher.status} />
                                  </span>
                                ) : (
                                  <span className="hud-label">PENDING VOUCHER</span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
                    <BookLock className="h-3 w-3 shrink-0 text-[var(--gold)]" />
                    Interest on return of a deposit is computed per month on the held balance ({interest.settings.ratePct}% p.a., account {interest.settings.accountCode}), posted as a maker-checker journal, and the WHT slice is withheld at source u/s 151 — the refund paysheet nets it automatically.
                  </p>
                </div>
              )}
            </HudPanel>
          </section>
        )}

        {/* 5 — Data retention and audit chain */}
        <section className="mt-6">
          <p className="hud-label mb-3">DATA RETENTION AND AUDIT CHAIN</p>
          <HudPanel className="p-4 sm:p-5">
            <div className="grid gap-5 lg:grid-cols-3">
              <div>
                <div className="flex items-center gap-2">
                  {audit.chainValid ? (
                    <ShieldCheck className="h-4 w-4 text-[var(--signal-emerald)]" />
                  ) : (
                    <ShieldX className="h-4 w-4 text-[var(--signal-red)]" />
                  )}
                  <p className="text-sm font-semibold">Audit Chain Integrity</p>
                </div>
                <span
                  className={cn(
                    "mt-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-wider uppercase",
                    audit.chainValid
                      ? "border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)]"
                      : "border-[rgba(255,59,59,0.35)] bg-[rgba(255,59,59,0.12)] text-[var(--signal-red)]"
                  )}
                >
                  {audit.chainValid ? "SEALED" : "BROKEN"}
                </span>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  {audit.chainValid
                    ? "Every entry re-hashes cleanly against its predecessor — the ledger has not been tampered with."
                    : "Chain verification failed. Treat recent entries as unverified and investigate immediately."}
                </p>
              </div>

              <div className="lg:col-span-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-md border border-border bg-white/[0.02] p-3">
                    <p className="hud-label">Chained Entries</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-[var(--gold)] tnum">
                      <AnimatedNumber value={audit.chainLength} />
                    </p>
                  </div>
                  <div className="rounded-md border border-border bg-white/[0.02] p-3">
                    <p className="hud-label">Latest Hash</p>
                    <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                      <Link2 className="h-3 w-3 shrink-0" />
                      {audit.latestHash ? `${audit.latestHash.slice(0, 16)}…` : "—"}
                    </p>
                  </div>
                </div>
                <ul className="mt-4 space-y-2">
                  {[
                    "Append-only audit log — 6-year retention per Income Tax Ordinance s.174",
                    "Fiscal year locking — closed years read-only",
                    "Every export watermarked",
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-foreground/85">
                      <BookLock className="mt-0.5 h-3 w-3 shrink-0 text-[var(--gold)]" />
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
              <Percent className="h-3 w-3 text-muted-foreground/60" />
              <p className="font-mono text-[10px] text-muted-foreground">
                REFERENCE ONLY · EFFECTIVE DATES AND RATES ARE EDITABLE IN STATUTORY SETTINGS
              </p>
            </div>
          </HudPanel>
        </section>
      </motion.div>
    </div>
  );
}
