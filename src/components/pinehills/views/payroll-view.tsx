"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight, BadgeCheck, Calculator, CheckCircle2, Download, FileSpreadsheet,
  Loader2, Lock, Plus, Printer, Send, ShieldAlert, ThumbsDown, Wallet, XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import {
  Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  PageHeader, StatCard, HudPanel, StatusBadge, EmptyState, TableSkeleton, formatPKR,
} from "@/components/pinehills/kit/core";
import { ExportMenu } from "@/components/pinehills/kit/export-menu";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { usePineHills } from "@/lib/store";
import { canAction } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import {
  PayslipPrintBody,
  PrintDocDialog,
  type PayslipDocData,
} from "@/components/pinehills/kit/print-docs";

/* -------------------------------------------------------------- */
/* Types                                                           */
/* -------------------------------------------------------------- */

interface PayrollRun {
  id: string;
  month: number;
  year: number;
  status: string; // DRAFT | PENDING_APPROVAL | APPROVED | POSTED | REJECTED
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  createdBy: string;
  approvedBy: string | null;
  voucherId: string | null;
  _count?: { payslips: number };
  voucher?: { voucherNo: string } | null;
}

interface VoucherLine {
  id: string;
  debit: number;
  credit: number;
  narration?: string | null;
  account?: { code: string; name: string } | null;
}

interface VoucherFull {
  id: string;
  voucherNo: string;
  type: string;
  date: string;
  amount: number;
  status: string;
  narration: string;
  paymentMode: string;
  lines?: VoucherLine[];
}

interface Payslip {
  id: string;
  basic: number;
  allowancesJson: string;
  gross: number;
  tax: number;
  eobi: number;
  otherDeductions: number;
  deductionsJson: string;
  net: number;
  status: string;
  payDate: string | null;
  staff: { id: string; empNo: string; name: string; designation: string; department: string; cnic?: string | null; bankName?: string | null; bankAccount?: string | null };
}

interface PayrollRunDetail extends PayrollRun {
  payslips: Payslip[];
  voucher?: VoucherFull | null;
}

interface BreakdownLine {
  name: string;
  amount: number;
}

/* -------------------------------------------------------------- */
/* Helpers                                                         */
/* -------------------------------------------------------------- */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function parseBreakdown(json: string | null | undefined): BreakdownLine[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json) as BreakdownLine[];
    return Array.isArray(parsed) ? parsed.filter((b) => b && typeof b.amount === "number") : [];
  } catch {
    return [];
  }
}

function periodLabel(month: number, year: number): string {
  return `${MONTHS[Math.min(Math.max(month, 1), 12) - 1]} ${year}`;
}

const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1;

function downloadCsv(name: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/* Flow pipeline chips — Compute → Submit → Approve (different user) → Post */
const FLOW_STEPS = [
  { label: "COMPUTE", hint: "tax u/s 149 + EOBI" },
  { label: "SUBMIT", hint: "draft → pending" },
  { label: "APPROVE", hint: "different user" },
  { label: "POST", hint: "books the voucher" },
];

function FlowPipeline() {
  return (
    <HudPanel className="mb-4 px-4 py-3 no-print">
      <div className="flex flex-wrap items-center gap-y-2">
        <span className="hud-label mr-4 shrink-0">PIPELINE</span>
        <div className="flex flex-1 flex-wrap items-center gap-1.5">
          {FLOW_STEPS.map((step, i) => (
            <div key={step.label} className="flex items-center gap-1.5">
              <div className="flex items-center gap-2 rounded-full border border-[rgba(240,165,0,0.28)] bg-[rgba(240,165,0,0.06)] px-3 py-1">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--gold)]">
                  {String(i + 1).padStart(2, "0")} {step.label}
                </span>
                <span className="hidden text-[10px] text-muted-foreground sm:inline">{step.hint}</span>
              </div>
              {i < FLOW_STEPS.length - 1 && (
                <div className="flex items-center gap-1" aria-hidden>
                  <div className="h-px w-5 bg-gradient-to-r from-[rgba(240,165,0,0.45)] to-[rgba(240,165,0,0.12)] sm:w-8" />
                  <ArrowRight className="h-3 w-3 text-[var(--gold)]/60" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </HudPanel>
  );
}

/* Allowance / deduction chips */
function Chips({ items }: { items: BreakdownLine[] }) {
  if (items.length === 0) return <span className="text-[11px] text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {items.slice(0, 3).map((b, i) => (
        <span
          key={`${b.name}-${i}`}
          className="rounded border border-border bg-white/5 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wide text-foreground/80"
        >
          {b.name} {formatPKR(b.amount)}
        </span>
      ))}
      {items.length > 3 && (
        <span className="rounded border border-border bg-white/5 px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground">
          +{items.length - 3}
        </span>
      )}
    </div>
  );
}

/* -------------------------------------------------------------- */
/* PayrollView                                                     */
/* -------------------------------------------------------------- */

export function PayrollView() {
  const { toast } = useToast();
  const actingUser = usePineHills((s) => s.actingUser);
  const canCreateRun = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "payroll", "CREATE");

  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [loading, setLoading] = useState(true);

  /* new-run dialog */
  const [newOpen, setNewOpen] = useState(false);
  const [newMonth, setNewMonth] = useState(String(CURRENT_MONTH));
  const [newYear, setNewYear] = useState(String(CURRENT_YEAR));
  const [creating, setCreating] = useState(false);

  /* detail sheet */
  const [sheetOpen, setSheetOpen] = useState(false);
  const [detail, setDetail] = useState<PayrollRunDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [printSlip, setPrintSlip] = useState<Payslip | null>(null);

  /* post dialog */
  const [postTarget, setPostTarget] = useState<PayrollRun | null>(null);
  const [postMode, setPostMode] = useState("BANK");
  const [posting, setPosting] = useState(false);

  /* busy per-run action */
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ runs: PayrollRun[] }>("/api/payroll/runs")
      .then((d) => setRuns(d.runs ?? []))
      .catch((e: Error) => toast({ title: "Failed to load payroll runs", description: e.message, variant: "destructive" }))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = useCallback((id: string) => {
    setSheetOpen(true);
    setDetailLoading(true);
    setDetail(null);
    api<{ run: PayrollRunDetail }>(`/api/payroll/runs/${id}`)
      .then((d) => setDetail(d.run))
      .catch((e: Error) => {
        toast({ title: "Failed to open payroll run", description: e.message, variant: "destructive" });
        setSheetOpen(false);
      })
      .finally(() => setDetailLoading(false));
  }, [toast]);

  const refreshDetail = useCallback((id: string) => {
    api<{ run: PayrollRunDetail }>(`/api/payroll/runs/${id}`)
      .then((d) => setDetail(d.run))
      .catch(() => undefined);
  }, []);

  const createRun = useCallback(async () => {
    setCreating(true);
    try {
      const d = await api<{ run: PayrollRun }>("/api/payroll/runs", {
        method: "POST",
        body: JSON.stringify({ month: Number(newMonth), year: Number(newYear) }),
      });
      toast({
        title: "Payroll computed",
        description: `${periodLabel(d.run.month, d.run.year)} draft ready — tax u/s 149 from dated slabs + EOBI 1%.`,
      });
      setNewOpen(false);
      load();
      openDetail(d.run.id);
    } catch (e) {
      toast({ title: "Payroll run failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  }, [newMonth, newYear, load, openDetail, toast]);

  const patchRun = useCallback(
    async (run: PayrollRun, action: "SUBMIT" | "APPROVE" | "REJECT") => {
      setBusyId(run.id);
      try {
        const d = await api<{ run: PayrollRun }>(`/api/payroll/runs/${run.id}`, {
          method: "PATCH",
          body: JSON.stringify({ action }),
        });
        const verb = action === "SUBMIT" ? "submitted for approval" : action === "APPROVE" ? "approved" : "rejected";
        toast({ title: `Payroll ${verb}`, description: `${periodLabel(d.run.month, d.run.year)} — status ${d.run.status.replace(/_/g, " ")}.` });
        load();
        if (sheetOpen) refreshDetail(run.id);
      } catch (e) {
        toast({ title: "Action blocked by server", description: (e as Error).message, variant: "destructive" });
      } finally {
        setBusyId(null);
      }
    },
    [load, sheetOpen, refreshDetail, toast]
  );

  const postRun = useCallback(async () => {
    if (!postTarget) return;
    setPosting(true);
    try {
      const d = await api<{ run: PayrollRun; voucher?: VoucherFull }>(`/api/payroll/runs/${postTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "POST", paymentMode: postMode }),
      });
      toast({
        title: "Payroll posted to ledger",
        description: d.voucher ? `Voucher ${d.voucher.voucherNo} booked · net ${formatPKR(d.run.totalNet)} via ${postMode}.` : "Payment voucher booked.",
      });
      setPostTarget(null);
      load();
      if (sheetOpen) refreshDetail(postTarget.id);
    } catch (e) {
      toast({ title: "Post failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setPosting(false);
    }
  }, [postTarget, postMode, load, sheetOpen, refreshDetail, toast]);

  const exportPayslips = useCallback(() => {
    if (!detail) return;
    const rows: (string | number)[][] = [
      ["Emp No", "Name", "Designation", "Department", "Basic", "Allowances", "Gross", "EOBI", "Tax u/s 149", "Other Deductions", "Net", "Status"],
      ...detail.payslips.map((p) => [
        p.staff.empNo, p.staff.name, p.staff.designation, p.staff.department,
        p.basic.toFixed(2), parseBreakdown(p.allowancesJson).reduce((s, a) => s + a.amount, 0).toFixed(2),
        p.gross.toFixed(2), p.eobi.toFixed(2), p.tax.toFixed(2), p.otherDeductions.toFixed(2),
        p.net.toFixed(2), p.status,
      ]),
      ["", "", "", "", detail.totalGross.toFixed(2), "", "", "", "", "", detail.totalNet.toFixed(2), ""],
    ];
    downloadCsv(`payslips-${detail.month}-${detail.year}.csv`, rows);
    toast({ title: "Payslip register exported", description: `${detail.payslips.length} payslips → CSV.` });
  }, [detail, toast]);

  const years = useMemo(
    () => Array.from({ length: 6 }, (_, i) => CURRENT_YEAR + 1 - i),
    []
  );

  return (
    <div>
      <PageHeader
        kicker="PAYROLL ENGINE"
        title="Payroll"
        subtitle="Compute gross → statutory deductions (tax u/s 149 from dated slabs, EOBI) → approve → post. Posting books the real voucher."
        actions={
          <>
            <ExportMenu type="payroll" label="Payroll Register" />
            {canCreateRun && (
              <Button onClick={() => setNewOpen(true)} className="h-9">
                <Plus className="h-3.5 w-3.5" /> New Payroll Run
              </Button>
            )}
          </>
        }
      />

      <FlowPipeline />

      {loading ? (
        <HudPanel className="overflow-hidden">
          <TableSkeleton rows={6} cols={7} />
        </HudPanel>
      ) : runs.length === 0 ? (
        <HudPanel>
          <EmptyState
            icon={<Calculator className="h-6 w-6" />}
            title="No payroll runs yet"
            message="Compute your first monthly run — gross, EOBI 1% and income tax u/s 149 are derived from dated slabs in the database, never hardcoded."
            action={
              canCreateRun ? (
                <Button className="h-9" onClick={() => setNewOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> New Payroll Run
                </Button>
              ) : undefined
            }
          />
        </HudPanel>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
          <HudPanel className="overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Period</TableHead>
                    <TableHead className="text-center">Employees</TableHead>
                    <TableHead className="text-right">Gross</TableHead>
                    <TableHead className="text-right">Deductions</TableHead>
                    <TableHead className="text-right">Net</TableHead>
                    <TableHead>Computed By</TableHead>
                    <TableHead>Approved By</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right no-print">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((run) => (
                    <TableRow key={run.id} className="hud-row">
                      <TableCell className="text-xs font-medium">
                        {periodLabel(run.month, run.year)}
                        {run.voucher?.voucherNo && (
                          <span className="ml-2 rounded border border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.08)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--signal-emerald)]">
                            {run.voucher.voucherNo}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs tnum">{run._count?.payslips ?? 0}</TableCell>
                      <TableCell className="text-right font-mono text-xs tnum">{formatPKR(run.totalGross)}</TableCell>
                      <TableCell className="text-right font-mono text-xs tnum text-[var(--signal-red)]">{formatPKR(run.totalDeductions)}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tnum text-[var(--gold)]">{formatPKR(run.totalNet)}</TableCell>
                      <TableCell className="text-[11px] text-muted-foreground">{run.createdBy}</TableCell>
                      <TableCell className="text-[11px] text-muted-foreground">{run.approvedBy ?? "—"}</TableCell>
                      <TableCell><StatusBadge status={run.status} /></TableCell>
                      <TableCell className="no-print">
                        <div className="flex justify-end gap-1.5">
                          {run.status === "DRAFT" && (
                            <Button
                              variant="outline" size="sm" className="h-8"
                              disabled={busyId === run.id}
                              onClick={() => patchRun(run, "SUBMIT")}
                            >
                              {busyId === run.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                              Submit for Approval
                            </Button>
                          )}
                          {run.status === "PENDING_APPROVAL" && (
                            <>
                              <Button size="sm" className="h-8" disabled={busyId === run.id} onClick={() => patchRun(run, "APPROVE")}>
                                {busyId === run.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                                Approve
                              </Button>
                              <Button variant="outline" size="sm" className="h-8 text-[var(--signal-red)]" disabled={busyId === run.id} onClick={() => patchRun(run, "REJECT")}>
                                <ThumbsDown className="h-3 w-3" /> Reject
                              </Button>
                            </>
                          )}
                          {run.status === "APPROVED" && (
                            <Button size="sm" className="h-8" onClick={() => { setPostMode("BANK"); setPostTarget(run); }}>
                              <Wallet className="h-3 w-3" /> Post to Ledger
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" className="h-8" onClick={() => openDetail(run.id)}>
                            Open <ArrowRight className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
              <span className="hud-label">{runs.length} PAYROLL RUNS · MAKER-CHECKER ENFORCED</span>
              {actingUser && <span className="font-mono text-[10px] text-muted-foreground">ACTING · {actingUser.name.toUpperCase()}</span>}
            </div>
          </HudPanel>
        </motion.div>
      )}

      {/* New payroll run dialog */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">New Payroll Run</DialogTitle>
            <DialogDescription className="text-xs">
              Computes a draft: gross = basic + allowances, EOBI 1%, income tax u/s 149 from dated slabs in the database.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-[11px]">Month</Label>
              <Select value={newMonth} onValueChange={setNewMonth}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m, i) => (
                    <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px]">Year</Label>
              <Select value={newYear} onValueChange={setNewYear}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {years.map((y) => (
                    <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button className="h-9" disabled={creating} onClick={createRun}>
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Calculator className="h-3.5 w-3.5" />}
              Compute Draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Post-to-ledger dialog */}
      <Dialog open={!!postTarget} onOpenChange={(o) => !o && setPostTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Post {postTarget ? periodLabel(postTarget.month, postTarget.year) : ""} to Ledger</DialogTitle>
            <DialogDescription className="text-xs">
              Books the real payment voucher: DR Salaries (gross) · CR EOBI Payable · CR WHT Payable u/s 149 · CR bank/cash (net).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label className="text-[11px]">Payment mode</Label>
            <Select value={postMode} onValueChange={setPostMode}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="BANK">BANK</SelectItem>
                <SelectItem value="CASH">CASH</SelectItem>
                <SelectItem value="CHEQUE">CHEQUE</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {postTarget && (
            <div className="rounded-lg border border-border bg-white/[0.03] px-3 py-2 font-mono text-[11px] tnum">
              NET PAYABLE <span className="font-semibold text-[var(--gold)]">{formatPKR(postTarget.totalNet)}</span>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setPostTarget(null)}>Cancel</Button>
            <Button className="h-9" disabled={posting} onClick={() => postRun()}>
              {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BadgeCheck className="h-3.5 w-3.5" />}
              Post &amp; Book Voucher
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-2xl">
          {detailLoading || !detail ? (
            <div className="p-6">
              <SheetTitle className="sr-only">Payroll run detail</SheetTitle>
              <TableSkeleton rows={8} cols={4} />
            </div>
          ) : (
            <div className="flex min-h-full flex-col">
              <SheetHeader className="space-y-1 border-b border-border px-5 pb-4 pt-5 text-left">
                <div className="flex items-center gap-3">
                  <SheetTitle className="text-base font-semibold">
                    Payroll — {periodLabel(detail.month, detail.year)}
                  </SheetTitle>
                  <StatusBadge status={detail.status} />
                </div>
                <SheetDescription className="text-xs">
                  Computed by {detail.createdBy}{detail.approvedBy ? ` · approved by ${detail.approvedBy}` : ""} · tax u/s 149 from dated slabs, EOBI 1%.
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-4 px-5 py-4">
                {/* Totals */}
                <div className="grid grid-cols-3 gap-3">
                  <StatCard label="Gross" value={detail.totalGross} money compact />
                  <StatCard label="Deductions" value={detail.totalDeductions} money compact tone="red" />
                  <StatCard label="Net" value={detail.totalNet} money compact tone="gold" />
                </div>

                {/* Voucher summary */}
                {detail.voucher && (
                  <HudPanel glow className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="hud-label mb-1">PAYMENT VOUCHER · BOOKED</p>
                        <p className="font-mono text-sm font-semibold text-[var(--gold)]">{detail.voucher.voucherNo}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-xs tnum">{formatPKR(detail.voucher.amount)}</p>
                        <p className="mt-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                          {detail.voucher.type} · {detail.voucher.paymentMode}
                        </p>
                      </div>
                    </div>
                    {detail.voucher.lines && detail.voucher.lines.length > 0 && (
                      <div className="mt-3 space-y-1 border-t border-border pt-3">
                        {detail.voucher.lines.map((l) => (
                          <div key={l.id} className="flex items-center justify-between gap-3 text-[10.5px]">
                            <span className="truncate font-mono text-muted-foreground">
                              {l.account ? `${l.account.code} ${l.account.name}` : (l.narration ?? "—")}
                            </span>
                            <span className="shrink-0 font-mono tnum">
                              {l.debit > 0 ? `DR ${formatPKR(l.debit)}` : `CR ${formatPKR(l.credit)}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </HudPanel>
                )}

                {/* Payslips */}
                <HudPanel className="overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                      <p className="text-sm font-semibold">Payslips</p>
                    </div>
                    <Button variant="outline" size="sm" className="h-8" onClick={exportPayslips}>
                      <FileSpreadsheet className="h-3 w-3" /> Export CSV
                    </Button>
                  </div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>Employee</TableHead>
                          <TableHead className="text-right">Basic</TableHead>
                          <TableHead>Allowances</TableHead>
                          <TableHead className="text-right">Gross</TableHead>
                          <TableHead>Deductions</TableHead>
                          <TableHead className="text-right">EOBI</TableHead>
                          <TableHead className="text-right">Tax u/s 149</TableHead>
                          <TableHead className="text-right">Net</TableHead>
                          <TableHead className="text-right">Slip</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detail.payslips.map((p) => (
                          <TableRow key={p.id}>
                            <TableCell>
                              <p className="text-xs font-medium">{p.staff.name}</p>
                              <p className="font-mono text-[10px] text-muted-foreground">{p.staff.empNo}</p>
                              <p className="text-[10px] text-muted-foreground">{p.staff.designation}</p>
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tnum">{formatPKR(p.basic)}</TableCell>
                            <TableCell className="max-w-40"><Chips items={parseBreakdown(p.allowancesJson)} /></TableCell>
                            <TableCell className="text-right font-mono text-xs tnum">{formatPKR(p.gross)}</TableCell>
                            <TableCell className="max-w-40"><Chips items={parseBreakdown(p.deductionsJson)} /></TableCell>
                            <TableCell className="text-right font-mono text-xs tnum text-[var(--signal-cyan)]">{formatPKR(p.eobi)}</TableCell>
                            <TableCell className="text-right font-mono text-xs tnum text-[var(--signal-amber)]">{formatPKR(p.tax)}</TableCell>
                            <TableCell className="text-right font-mono text-xs font-semibold tnum text-[var(--gold)]">{formatPKR(p.net)}</TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                title="Print payslip"
                                onClick={() => setPrintSlip(p)}
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                      <TableFooter>
                        <TableRow className="hover:bg-transparent">
                          <TableCell className="hud-label">TOTALS</TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold tnum">
                            {formatPKR(detail.payslips.reduce((s, p) => s + p.basic, 0))}
                          </TableCell>
                          <TableCell />
                          <TableCell className="text-right font-mono text-xs font-semibold tnum">{formatPKR(detail.totalGross)}</TableCell>
                          <TableCell />
                          <TableCell className="text-right font-mono text-xs font-semibold tnum">
                            {formatPKR(detail.payslips.reduce((s, p) => s + p.eobi, 0))}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold tnum">
                            {formatPKR(detail.payslips.reduce((s, p) => s + p.tax, 0))}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold tnum text-[var(--gold)]">
                            {formatPKR(detail.totalNet)}
                          </TableCell>
                          <TableCell />
                        </TableRow>
                      </TableFooter>
                    </Table>
                  </div>
                  {detail.payslips.length === 0 && (
                    <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                      No payslips in this run — no active staff were found at compute time.
                    </div>
                  )}
                </HudPanel>

                {detail.status === "REJECTED" && (
                  <HudPanel className="flex items-center gap-3 border-[rgba(255,59,59,0.35)] p-4">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--signal-red)]" />
                    <p className="text-xs text-foreground/85">
                      This run was rejected{detail.approvedBy ? ` by ${detail.approvedBy}` : ""}. Recompute the month to start a fresh draft.
                    </p>
                    <XCircle className="ml-auto h-4 w-4 shrink-0 text-[var(--signal-red)]/60" />
                  </HudPanel>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Payslip print dialog */}
      <PrintDocDialog
        open={!!printSlip}
        onOpenChange={(o) => { if (!o) setPrintSlip(null); }}
        title="Print Payslip"
        description="Salary slip with earnings, statutory deductions (tax u/s 149, EOBI) and net pay in words."
        docTitle="Payslip"
        docNo={printSlip?.staff.empNo ?? ""}
        fileName={printSlip ? `payslip-${printSlip.staff.empNo}-${detail?.year ?? ""}-${String(detail?.month ?? 0).padStart(2, "0")}` : "payslip"}
        ready={!!printSlip && !!detail}
      >
        {printSlip && detail && (
          <PayslipPrintBody
            open={!!printSlip}
            payslip={{
              month: detail.month,
              year: detail.year,
              basic: printSlip.basic,
              allowancesJson: printSlip.allowancesJson,
              gross: printSlip.gross,
              tax: printSlip.tax,
              eobi: printSlip.eobi,
              otherDeductions: printSlip.otherDeductions,
              deductionsJson: printSlip.deductionsJson,
              net: printSlip.net,
              status: printSlip.status,
              payDate: printSlip.payDate,
              staff: {
                name: printSlip.staff.name,
                empNo: printSlip.staff.empNo,
                designation: printSlip.staff.designation,
                department: printSlip.staff.department,
                cnic: printSlip.staff.cnic ?? null,
                bankName: printSlip.staff.bankName ?? null,
                bankAccount: printSlip.staff.bankAccount ?? null,
              },
              runStatus: detail.status,
            } satisfies PayslipDocData}
          />
        )}
      </PrintDocDialog>
    </div>
  );
}
