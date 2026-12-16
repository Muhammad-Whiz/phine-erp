"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Building2,
  CheckCheck,
  Download,
  FileSpreadsheet,
  Landmark,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Unlink,
  EyeOff,
} from "lucide-react";
import {
  EmptyState,
  HudPanel,
  PageHeader,
  StatCard,
  StatusBadge,
  TableSkeleton,
  formatPKR,
} from "@/components/pinehills/kit/core";
import { ExportMenu } from "@/components/pinehills/kit/export-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { usePineHills } from "@/lib/store";
import { canAction } from "@/lib/permissions";
import { cn } from "@/lib/utils";

/* ==================================================================== */
/* BANK RECONCILIATION                                                   */
/* Import the bank's CSV statement, auto-match every line against        */
/* approved vouchers on the same bank account, close the gap manually.   */
/* The ledger is evidence-untouched: rec matches, it never posts.        */
/* ==================================================================== */

interface BankAccount {
  id: string;
  code: string;
  name: string;
  subtype: string | null;
}

interface StatementRow {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  periodLabel: string;
  fileName: string | null;
  openingBalance: number;
  closingBalance: number;
  lineCount: number;
  importedBy: string;
  createdAt: string;
  matched: number;
  unmatched: number;
  ignored: number;
  reconciled: boolean;
}

interface StatementLine {
  id: string;
  txnDate: string;
  description: string;
  reference: string | null;
  amount: number;
  status: string;
  matchedVoucherId: string | null;
  matchedVoucherNo: string | null;
  matchedAt: string | null;
  matchedBy: string | null;
}

interface RecSummary {
  bookBalance: number;
  bookPeriodNet: number;
  statementNet: number;
  difference: number;
  reconciled: boolean;
  matchedCount: number;
  unmatchedCount: number;
  ignoredCount: number;
  matchedAmount: number;
  unmatchedAmount: number;
}

interface StatementDetail {
  statement: StatementRow;
  lines: StatementLine[];
  summary: RecSummary;
}

interface CandidateVoucher {
  id: string;
  voucherNo: string;
  type: string;
  date: string;
  narration: string;
  reference: string | null;
  paymentMode: string;
  createdBy: string;
  amountOnAccount: number | null;
  exact: boolean;
  deltaDays: number;
}

/* ----------------------------- helpers ----------------------------- */

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const CSV_PLACEHOLDER = `date,description,reference,amount
05/09/2026,IBFT CREDIT FEE RV,FT260905,6500
07/09/2026,UTILITY BILL PAYMENT,BILL-224,-18500
12/09/2026,CHEQUE 004321 SALARY,CHQ-004321,-108355
18/09/2026,CASH DEPOSIT BRANCH,DEP-118,12000

Also accepted: ISO dates (2026-09-05), debit/credit columns
(date,description,debit,credit), Rs prefixes, (1,234) negatives.`;

/* ------------------------------ view ------------------------------- */

export function BankRecView() {
  const { toast } = useToast();
  const actingUser = usePineHills((s) => s.actingUser);
  const role = (actingUser?.role ?? "").toUpperCase();
  const canImportStatement = canAction(role, actingUser?.permissions ?? null, "bankrec", "CREATE");

  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [statements, setStatements] = useState<StatementRow[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<StatementDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  /* import dialog state */
  const [importOpen, setImportOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [impAccountId, setImpAccountId] = useState("");
  const [impPeriod, setImpPeriod] = useState("");
  const [impOpening, setImpOpening] = useState("");
  const [impClosing, setImpClosing] = useState("");
  const [impCsv, setImpCsv] = useState("");
  const [impFileName, setImpFileName] = useState("");

  /* manual match dialog state */
  const [matchTarget, setMatchTarget] = useState<StatementLine | null>(null);
  const [candidates, setCandidates] = useState<CandidateVoucher[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [matchBusy, setMatchBusy] = useState(false);

  /* opening balance dialog state */
  const [openingOpen, setOpeningOpen] = useState(false);
  const [openingAmount, setOpeningAmount] = useState("");
  const [openingDate, setOpeningDate] = useState("");
  const [openingBusy, setOpeningBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StatementRow | null>(null);
  const [busyLineId, setBusyLineId] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    try {
      const d = await api<{ accounts: BankAccount[]; statements: StatementRow[] }>("/api/bank-rec");
      setAccounts(d.accounts);
      setStatements(d.statements);
      return d.statements;
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
      setStatements([]);
      return [];
    }
  }, [toast]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const d = await api<StatementDetail>(`/api/bank-rec?statementId=${id}`);
      setDetail(d);
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadList().then((list) => {
      if (list && list.length > 0) {
        setSelectedId((prev) => prev ?? list[0].id);
      }
    });
  }, [loadList]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const refreshAll = useCallback(async () => {
    const list = await loadList();
    if (selectedId && list?.some((s) => s.id === selectedId)) {
      await loadDetail(selectedId);
    } else if (list && list.length > 0) {
      setSelectedId(list[0].id);
    } else {
      setSelectedId(null);
      setDetail(null);
    }
  }, [loadList, loadDetail, selectedId]);

  /* ------------------------- derived stats ------------------------- */

  const stats = useMemo(() => {
    const list = statements ?? [];
    const unmatchedItems = list.reduce((s, st) => s + st.unmatched, 0);
    const fullyRec = list.filter((s) => s.reconciled).length;
    const latest = list[0];
    return {
      statements: list.length,
      unmatchedItems,
      fullyRec,
      latestClosing: latest ? latest.closingBalance : 0,
      accounts: accounts.length,
    };
  }, [statements, accounts]);

  /* ---------------------------- actions ---------------------------- */

  function openImport() {
    setImpAccountId(accounts[0]?.id ?? "");
    setImpPeriod("");
    setImpOpening("");
    setImpClosing("");
    setImpCsv("");
    setImpFileName("");
    setImportOpen(true);
  }

  async function onImportFile(file: File) {
    setImpFileName(file.name);
    try {
      const text = await file.text();
      setImpCsv(text);
      if (!impPeriod) {
        const guess = file.name.replace(/\.[a-z]+$/i, "").slice(0, 40);
        if (guess) setImpPeriod(guess);
      }
    } catch {
      toast({ variant: "destructive", description: "Could not read the selected file." });
    }
  }

  async function submitImport() {
    if (!impAccountId) {
      toast({ variant: "destructive", description: "Choose the bank account first." });
      return;
    }
    if (!impCsv.trim()) {
      toast({ variant: "destructive", description: "Paste the statement CSV or pick a file." });
      return;
    }
    setImportBusy(true);
    try {
      const d = await api<{ lines: number; skipped: number; autoMatched: number; statementId: string }>("/api/bank-rec", {
        method: "POST",
        body: JSON.stringify({
          accountId: impAccountId,
          csv: impCsv,
          periodLabel: impPeriod || undefined,
          openingBalance: impOpening ? Number(impOpening) : undefined,
          closingBalance: impClosing ? Number(impClosing) : undefined,
          fileName: impFileName || undefined,
        }),
      });
      toast({
        description: `Imported ${d.lines} statement lines${d.skipped ? `, ${d.skipped} rows skipped` : ""} — auto-matched ${d.autoMatched}.`,
      });
      setImportOpen(false);
      await refreshAll();
      setSelectedId(d.statementId);
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
    } finally {
      setImportBusy(false);
    }
  }

  function openMatch(line: StatementLine) {
    setMatchTarget(line);
    setCandidates([]);
    setCandidatesLoading(true);
    api<{ candidates: CandidateVoucher[] }>(`/api/bank-rec/candidates?lineId=${line.id}`)
      .then((d) => setCandidates(d.candidates))
      .catch((e) => toast({ variant: "destructive", description: (e as Error).message }))
      .finally(() => setCandidatesLoading(false));
  }

  async function confirmMatch(voucherId: string) {
    if (!matchTarget) return;
    setMatchBusy(true);
    try {
      await api("/api/bank-rec/lines", {
        method: "PATCH",
        body: JSON.stringify({ action: "match", lineId: matchTarget.id, voucherId }),
      });
      toast({ description: "Line reconciled to the voucher." });
      setMatchTarget(null);
      await refreshAll();
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
    } finally {
      setMatchBusy(false);
    }
  }

  async function lineAction(lineId: string, action: "unmatch" | "ignore", ignore?: boolean) {
    setBusyLineId(lineId);
    try {
      await api("/api/bank-rec/lines", {
        method: "PATCH",
        body: JSON.stringify({ action, lineId, ignore }),
      });
      toast({
        description: action === "unmatch" ? "Line unmatched." : ignore ? "Line ignored — excluded from the gap." : "Line restored.",
      });
      await refreshAll();
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
    } finally {
      setBusyLineId(null);
    }
  }

  async function runAutoMatch(statementId: string) {
    setBusyLineId("auto");
    try {
      const d = await api<{ matched: number }>("/api/bank-rec/lines", {
        method: "POST",
        body: JSON.stringify({ statementId }),
      });
      toast({ description: d.matched > 0 ? `Auto-match reconciled ${d.matched} more line(s).` : "No further automatic matches found." });
      await refreshAll();
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
    } finally {
      setBusyLineId(null);
    }
  }

  function exportStatementCsv(statementId: string) {
    toast({ description: "Exporting reconciliation CSV…" });
    const a = document.createElement("a");
    a.href = `/api/bank-rec/export?statementId=${encodeURIComponent(statementId)}`;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await api(`/api/bank-rec?id=${deleteTarget.id}`, { method: "DELETE" });
      toast({ description: `Statement "${deleteTarget.periodLabel}" removed.` });
      setDeleteTarget(null);
      await refreshAll();
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
    }
  }

  function openOpening() {
    if (!detail) return;
    setOpeningAmount("");
    setOpeningDate(detail.lines.length ? detail.lines[0].txnDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setOpeningOpen(true);
  }

  async function submitOpening() {
    if (!detail) return;
    const amt = Number(openingAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast({ variant: "destructive", description: "Enter the opening balance as a positive amount." });
      return;
    }
    setOpeningBusy(true);
    try {
      const d = await api<{ voucherNo: string }>("/api/bank-rec/opening", {
        method: "POST",
        body: JSON.stringify({
          accountId: detail.statement.accountId,
          amount: amt,
          date: openingDate || undefined,
        }),
      });
      toast({ description: `Opening entry ${d.voucherNo} posted — pending approval by a different user. Book balance updates once approved.` });
      setOpeningOpen(false);
      await refreshAll();
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
    } finally {
      setOpeningBusy(false);
    }
  }

  /* ----------------------------- render ----------------------------- */

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <PageHeader
        kicker="COMMAND · BANK REC"
        title="Bank Reconciliation"
        subtitle="Import the bank's statement, auto-match every line against approved vouchers on the same account, and close the gap. Reconciliation is evidence — it never posts to the ledger."
        actions={
          <>
            <ExportMenu type="bankrec" label="Bank Reconciliation" />
            <Button onClick={openImport} className="h-9 bg-primary text-primary-foreground">
              <Plus className="h-3.5 w-3.5" /> Import Statement
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Statements" value={stats.statements} icon={<Landmark className="h-4 w-4" />} sub="Imported bank files" delay={0} />
        <StatCard label="Bank accounts" value={stats.accounts} icon={<Building2 className="h-4 w-4" />} sub="Active bank ledgers" tone="cyan" delay={0.05} />
        <StatCard label="Unmatched items" value={stats.unmatchedItems} icon={<Unlink className="h-4 w-4" />} sub="Awaiting reconciliation" tone={stats.unmatchedItems > 0 ? "amber" : "emerald"} delay={0.1} />
        <StatCard label="Latest closing" value={stats.latestClosing} money compact icon={<FileSpreadsheet className="h-4 w-4" />} sub="Most recent statement" tone="gold" delay={0.15} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
        {/* Statement list */}
        <HudPanel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Landmark className="h-4 w-4 text-[var(--gold)]" />
            <p className="text-sm font-semibold">Statements</p>
            <span className="hud-label ml-auto tnum">{statements?.length ?? 0}</span>
          </div>
          {statements === null ? (
            <TableSkeleton rows={4} cols={2} />
          ) : statements.length === 0 ? (
            <EmptyState
              icon={<Landmark className="h-6 w-6" />}
              title="No statements imported"
              message="Export the bank statement CSV from HBL / Meezan / your bank portal and import it here to reconcile."
              action={
                canImportStatement ? (
                  <Button onClick={openImport} className="h-9 bg-primary text-primary-foreground">
                    <Plus className="h-3.5 w-3.5" /> Import Statement
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="max-h-[560px] overflow-y-auto p-2">
              {statements.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSelectedId(s.id)}
                  className={cn(
                    "hud-row mb-1 w-full rounded-lg border px-3 py-2.5 text-left transition-colors",
                    selectedId === s.id
                      ? "border-[rgba(240,165,0,0.4)] bg-[rgba(240,165,0,0.07)]"
                      : "border-transparent hover:border-border hover:bg-white/[0.03]"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] tracking-wider text-muted-foreground">{s.accountCode}</span>
                    <span className="truncate text-xs font-semibold">{s.periodLabel}</span>
                    {s.reconciled ? (
                      <StatusBadge status="APPROVED" className="ml-auto" />
                    ) : s.unmatched > 0 ? (
                      <span className="ml-auto font-mono text-[10px] text-[var(--signal-amber)] tnum">{s.unmatched} open</span>
                    ) : (
                      <span className="ml-auto font-mono text-[10px] text-muted-foreground tnum">—</span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground tnum">{formatPKR(s.closingBalance)}</span>
                    <span className="font-mono text-[9.5px] text-muted-foreground tnum">
                      {s.matched}/{s.lineCount} matched
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={cn("h-full rounded-full transition-all", s.reconciled ? "bg-[var(--signal-emerald)]" : "bg-[var(--gold)]")}
                      style={{ width: `${s.lineCount ? (s.matched / s.lineCount) * 100 : 0}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </HudPanel>

        {/* Detail */}
        <div className="min-w-0 space-y-4">
          {detailLoading && !detail ? (
            <HudPanel>
              <TableSkeleton rows={8} cols={5} />
            </HudPanel>
          ) : !detail ? (
            <HudPanel>
              <EmptyState
                icon={<Link2 className="h-6 w-6" />}
                title="Select a statement"
                message="Pick a statement on the left — or import a fresh bank CSV — to run the reconciliation."
              />
            </HudPanel>
          ) : (
            <>
              {/* Summary strip */}
              <HudPanel glow className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
                  <Landmark className="h-4 w-4 text-[var(--gold)]" />
                  <p className="text-sm font-semibold">
                    {detail.statement.accountCode} · {detail.statement.accountName}
                  </p>
                  <span className="font-mono text-[11px] text-muted-foreground">— {detail.statement.periodLabel}</span>
                  {detail.summary.reconciled && <StatusBadge status="APPROVED" className="ml-1" />}
                  <div className="ml-auto flex items-center gap-1.5 no-print">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="outline" size="sm" className="h-8" onClick={openOpening}>
                          <Landmark className="h-3.5 w-3.5" /> Opening Balance
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Post this account's opening balance into the ledger (maker-checker)</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8"
                          disabled={busyLineId === "auto" || detail.summary.unmatchedCount === 0}
                          onClick={() => void runAutoMatch(detail.statement.id)}
                        >
                          {busyLineId === "auto" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
                          Auto-Match
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Re-match every open line against approved vouchers</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8"
                          onClick={() => exportStatementCsv(detail.statement.id)}
                        >
                          <Download className="h-3.5 w-3.5" /> Export CSV
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Download the reconciliation statement as CSV evidence</TooltipContent>
                    </Tooltip>
                    {["MD", "INSTITUTE_ADMIN", "SUPER_ADMIN"].includes(role) && (
                      <Button variant="outline" size="sm" className="h-8 text-[var(--signal-red)] hover:text-[var(--signal-red)]" onClick={() => setDeleteTarget(detail.statement)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
                <div className="grid gap-px bg-border sm:grid-cols-4">
                  <div className="bg-background/60 px-4 py-3">
                    <p className="hud-label">Statement closing</p>
                    <p className="mt-1 font-mono text-lg font-semibold tnum">{formatPKR(detail.statement.closingBalance)}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground tnum">
                      opening {formatPKR(detail.statement.openingBalance)} · {detail.statement.lineCount} lines
                    </p>
                  </div>
                  <div className="bg-background/60 px-4 py-3">
                    <p className="hud-label">Book balance (ledger)</p>
                    <p className="mt-1 font-mono text-lg font-semibold tnum">{formatPKR(detail.summary.bookBalance)}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground tnum">
                      approved vouchers ≤ {fmtDate(detail.lines.length ? detail.lines[detail.lines.length - 1].txnDate : null)}
                    </p>
                  </div>
                  <div className="bg-background/60 px-4 py-3">
                    <p className="hud-label">Unreconciled gap</p>
                    <p
                      className={cn(
                        "mt-1 font-mono text-lg font-semibold tnum",
                        detail.summary.difference === 0 ? "text-[var(--signal-emerald)]" : "text-[var(--signal-amber)]"
                      )}
                    >
                      {formatPKR(detail.summary.difference)}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground tnum">
                      statement net {formatPKR(detail.summary.statementNet)}
                    </p>
                  </div>
                  <div className="bg-background/60 px-4 py-3">
                    <p className="hud-label">Matched</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-[var(--gold)] tnum">
                      {detail.summary.matchedCount}/{detail.statement.lineCount}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[var(--gold)] transition-all"
                        style={{ width: `${detail.statement.lineCount ? (detail.summary.matchedCount / detail.statement.lineCount) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              </HudPanel>

              {/* Lines */}
              <HudPanel className="overflow-hidden">
                <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                  <p className="text-sm font-semibold">Statement Lines</p>
                  <span className="hud-label ml-auto tnum">
                    {detail.summary.unmatchedCount} open · {detail.summary.ignoredCount} ignored
                  </span>
                </div>
                {detail.lines.length === 0 ? (
                  <EmptyState title="No lines" message="This statement imported with zero parsable transaction rows." />
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="w-24">Date</TableHead>
                          <TableHead className="min-w-[220px]">Description</TableHead>
                          <TableHead className="w-32 text-right">Amount</TableHead>
                          <TableHead className="w-28">Status</TableHead>
                          <TableHead className="w-32">Voucher</TableHead>
                          <TableHead className="w-28 text-right no-print">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detail.lines.map((l) => (
                          <TableRow key={l.id} className="hud-row">
                            <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground tnum">{fmtDate(l.txnDate)}</TableCell>
                            <TableCell>
                              <p className="truncate text-xs font-medium" title={l.description}>{l.description}</p>
                              {l.reference && <p className="font-mono text-[10px] text-muted-foreground">{l.reference}</p>}
                            </TableCell>
                            <TableCell
                              className={cn(
                                "whitespace-nowrap text-right font-mono text-xs font-semibold tnum",
                                l.amount >= 0 ? "text-[var(--signal-emerald)]" : "text-[var(--signal-red)]"
                              )}
                            >
                              {l.amount >= 0 ? "+" : "−"}
                              {formatPKR(Math.abs(l.amount))}
                            </TableCell>
                            <TableCell>
                              <StatusBadge status={l.status} />
                            </TableCell>
                            <TableCell>
                              {l.matchedVoucherNo ? (
                                <div>
                                  <p className="font-mono text-[11px] font-semibold text-[var(--gold)]">{l.matchedVoucherNo}</p>
                                  <p className="font-mono text-[9px] text-muted-foreground">
                                    {l.matchedBy === "AUTO-MATCH" ? "auto" : (l.matchedBy ?? "").split(" ")[0]} · {fmtDate(l.matchedAt)}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-[11px] text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="no-print">
                              <div className="flex items-center justify-end gap-1">
                                {l.status === "UNMATCHED" && (
                                  <>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button variant="outline" size="sm" className="h-7 px-2" onClick={() => openMatch(l)}>
                                          <Link2 className="h-3 w-3" /> Match
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Reconcile against a ledger voucher</TooltipContent>
                                    </Tooltip>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-1.5 text-muted-foreground"
                                          disabled={busyLineId === l.id}
                                          onClick={() => void lineAction(l.id, "ignore", true)}
                                        >
                                          <EyeOff className="h-3 w-3" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>Ignore line (duplicate / statement error)</TooltipContent>
                                    </Tooltip>
                                  </>
                                )}
                                {l.status === "MATCHED" && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-muted-foreground"
                                    disabled={busyLineId === l.id}
                                    onClick={() => void lineAction(l.id, "unmatch")}
                                  >
                                    <Unlink className="h-3 w-3" /> Unmatch
                                  </Button>
                                )}
                                {l.status === "IGNORED" && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-muted-foreground"
                                    disabled={busyLineId === l.id}
                                    onClick={() => void lineAction(l.id, "ignore", false)}
                                  >
                                    <RotateCcw className="h-3 w-3" /> Restore
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </HudPanel>
            </>
          )}
        </div>
      </div>

      {/* ------------------------- Import dialog ------------------------- */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Import Bank Statement</DialogTitle>
            <DialogDescription>
              Paste the CSV from your bank portal (or pick the file). Every row is parsed flexibly, stored as
              evidence, and auto-matched against approved vouchers on the chosen account.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label className="text-xs">Bank account</Label>
              <Select value={impAccountId} onValueChange={setImpAccountId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Select bank account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="grid gap-1.5">
                <Label htmlFor="rec-period" className="text-xs">Period label</Label>
                <Input id="rec-period" value={impPeriod} onChange={(e) => setImpPeriod(e.target.value)} placeholder="Sep 2026" className="h-9" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rec-open" className="text-xs">Opening balance</Label>
                <Input id="rec-open" type="number" value={impOpening} onChange={(e) => setImpOpening(e.target.value)} placeholder="auto" className="h-9 font-mono tnum" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rec-close" className="text-xs">Closing balance</Label>
                <Input id="rec-close" type="number" value={impClosing} onChange={(e) => setImpClosing(e.target.value)} placeholder="auto" className="h-9 font-mono tnum" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rec-file" className="text-xs">Statement file (.csv)</Label>
              <Input
                id="rec-file"
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                className="h-9 cursor-pointer file:mr-3 file:h-7 file:rounded-md file:border-0 file:bg-primary file:px-3 file:text-xs file:font-semibold file:text-primary-foreground"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onImportFile(f);
                }}
              />
              {impFileName && <p className="font-mono text-[10px] text-muted-foreground">Loaded: {impFileName}</p>}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rec-csv" className="text-xs">Or paste CSV rows</Label>
              <Textarea
                id="rec-csv"
                value={impCsv}
                onChange={(e) => setImpCsv(e.target.value)}
                placeholder={CSV_PLACEHOLDER}
                className="min-h-[140px] font-mono text-[11px]"
                spellCheck={false}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)} className="h-9">Cancel</Button>
            <Button onClick={() => void submitImport()} disabled={importBusy} className="h-9 bg-primary text-primary-foreground">
              {importBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
              Import & Auto-Match
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------- Manual match dialog ------------------------- */}
      <Dialog open={!!matchTarget} onOpenChange={(o) => !o && setMatchTarget(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Reconcile Line</DialogTitle>
            <DialogDescription>
              {matchTarget && (
                <>
                  {fmtDate(matchTarget.txnDate)} · {matchTarget.description}
                  {matchTarget.reference ? ` · ref ${matchTarget.reference}` : ""} ·{" "}
                  <span className={cn("font-mono font-semibold tnum", matchTarget.amount >= 0 ? "text-[var(--signal-emerald)]" : "text-[var(--signal-red)]")}>
                    {matchTarget.amount >= 0 ? "+" : "−"}
                    {formatPKR(Math.abs(matchTarget.amount))}
                  </span>
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          {candidatesLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[var(--gold)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="hud-label">SEARCHING LEDGER</span>
            </div>
          ) : candidates.length === 0 ? (
            <EmptyState
              title="No candidate vouchers"
              message="No approved voucher hits this bank account within ±35 days of the statement line. The money may not be recorded in the ledger yet — record it first, then match."
            />
          ) : (
            <div className="max-h-[46vh] overflow-y-auto rounded-lg border border-border">
              {candidates.map((c) => (
                <button
                  key={c.id}
                  disabled={matchBusy}
                  onClick={() => void confirmMatch(c.id)}
                  className="hud-row flex w-full items-center gap-3 border-b border-border px-3 py-2.5 text-left last:border-b-0 transition-colors hover:bg-white/[0.04] disabled:opacity-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--gold)]">{c.voucherNo}</span>
                      <span className="font-mono text-[10px] text-muted-foreground tnum">{fmtDate(c.date)}</span>
                      {c.exact && (
                        <span className="rounded-full border border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.1)] px-1.5 py-px font-mono text-[8.5px] tracking-wider text-[var(--signal-emerald)] uppercase">
                          exact amount
                        </span>
                      )}
                      <span className="font-mono text-[9.5px] text-muted-foreground tnum">±{c.deltaDays}d</span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{c.narration}</p>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold tnum">{formatPKR(c.amountOnAccount ?? 0)}</span>
                  {matchBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--gold)]" /> : <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                </button>
              ))}
            </div>
          )}
          <DialogFooter>
            <p className="mr-auto font-mono text-[10px] text-muted-foreground">
              Ranking: exact amount first, then date proximity. Only APPROVED vouchers qualify.
            </p>
            <Button variant="outline" onClick={() => setMatchTarget(null)} className="h-9">Cancel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------- Opening balance dialog ------------------------- */}
      <Dialog open={openingOpen} onOpenChange={setOpeningOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Post Opening Balance</DialogTitle>
            <DialogDescription>
              {detail && (
                <>
                  {detail.statement.accountCode} · {detail.statement.accountName}. Posts a JOURNAL (DR bank / CR 3030
                  Retained Surplus) so the book balance reflects reality and statements can reconcile. Maker-checker
                  applies — a different user must approve it.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="rec-open-amt" className="text-xs">Opening balance (PKR)</Label>
              <Input
                id="rec-open-amt"
                type="number"
                min="0"
                step="0.01"
                value={openingAmount}
                onChange={(e) => setOpeningAmount(e.target.value)}
                placeholder="e.g. 300000"
                className="h-9 font-mono tnum"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rec-open-date" className="text-xs">Effective from</Label>
              <Input
                id="rec-open-date"
                type="date"
                value={openingDate}
                onChange={(e) => setOpeningDate(e.target.value)}
                className="h-9 font-mono"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpeningOpen(false)} className="h-9">Cancel</Button>
            <Button onClick={() => void submitOpening()} disabled={openingBusy} className="h-9 bg-primary text-primary-foreground">
              {openingBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Landmark className="h-3.5 w-3.5" />}
              Post Opening Entry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------- Delete confirm ------------------------- */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete imported statement?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && (
                <>
                  "{deleteTarget.periodLabel}" ({deleteTarget.accountCode}) and its {deleteTarget.lineCount} reconciled lines will be
                  removed. The ledger is never touched — reconciliation is evidence only. This action is audited.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-9">Cancel</AlertDialogCancel>
            <AlertDialogAction className="h-9 bg-[var(--signal-red)] text-white hover:bg-[var(--signal-red)]/90" onClick={() => void confirmDelete()}>
              <Trash2 className="h-3.5 w-3.5" /> Delete Statement
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>
  );
}
