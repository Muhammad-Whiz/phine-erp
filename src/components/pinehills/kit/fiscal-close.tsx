"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  FileCheck2,
  Loader2,
  Lock,
  PlusCircle,
  RefreshCw,
  Scale,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { EmptyState, HudPanel, StatusBadge, formatPKR } from "@/components/pinehills/kit/core";
import { api } from "@/lib/api";
import { usePineHills } from "@/lib/store";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/* ==================================================================== */
/* FISCAL YEAR CLOSE WIZARD                                              */
/* Governed year-end: checklist → closing entry (maker-checker) → seal.  */
/* Sealing is irreversible and audited with a LOCK action.               */
/* ==================================================================== */

interface ClosingVoucher {
  id: string;
  voucherNo: string;
  status: string;
  approvedBy: string | null;
  amount: number;
  createdBy: string;
}

interface CloseChecklist {
  fiscalYear: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    status: string;
    closedAt: string | null;
    closedBy: string | null;
  };
  checklist: {
    tbBalanced: boolean;
    tbDebits: number;
    tbCredits: number;
    unapproved: number;
    pendingPayroll: number;
    netResult: number;
    income: number;
    expense: number;
    closingRequired: boolean;
    closingVoucher: ClosingVoucher | null;
    closingApproved: boolean;
    hasActivity: boolean;
    /* advisory pre-close signals — surfaced, never hard blockers */
    boardReportForEndMonth: { periodLabel: string; generatedBy: string; updatedAt: string } | null;
    undeliveredReminders: number;
    pendingInterestVouchers: number;
  };
  nextFiscalYear: { id: string; name: string; status: string } | null;
}

function fmtDate(d: string | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function CheckRow({
  pass,
  warn,
  label,
  detail,
  pending,
}: {
  pass?: boolean;
  warn?: boolean;
  label: string;
  detail: string;
  pending?: boolean;
}) {
  const Icon = pending ? CircleDashed : pass ? CheckCircle2 : warn ? AlertTriangle : XCircle;
  const tone = pending
    ? "text-muted-foreground"
    : pass
      ? "text-[var(--signal-emerald)]"
      : warn
        ? "text-[var(--signal-amber)]"
        : "text-[var(--signal-red)]";
  return (
    <div className="hud-row flex items-start gap-2.5 rounded-md border border-transparent px-2 py-2 hover:border-border">
      <Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", tone)} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium">{label}</p>
        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground tnum">{detail}</p>
      </div>
    </div>
  );
}

export function FiscalCloseWizard({
  open,
  onOpenChange,
  yearId,
  onSealed,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  yearId: string | null;
  onSealed?: () => void;
}) {
  const { toast } = useToast();
  const actingUser = usePineHills((s) => s.actingUser);
  const role = (actingUser?.role ?? "").toUpperCase();
  const [data, setData] = useState<CloseChecklist | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const d = await api<CloseChecklist>(`/api/fiscal-close?yearId=${id}`);
      setData(d);
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (open && yearId) void load(yearId);
    if (!open) setData(null);
  }, [open, yearId, load]);

  async function runAction(action: "GENERATE_CLOSING" | "SEAL" | "CREATE_NEXT") {
    if (!yearId) return;
    setBusy(action);
    try {
      const res = await api<{ voucherNo?: string; netResult?: number; fiscalYear?: { name: string } }>("/api/fiscal-close", {
        method: "POST",
        body: JSON.stringify({ yearId, action }),
      });
      if (action === "GENERATE_CLOSING") {
        toast({
          description: `Closing entry ${res.voucherNo} created (net ${res.netResult !== undefined && res.netResult >= 0 ? "surplus" : "deficit"} ${formatPKR(Math.abs(res.netResult ?? 0))}) — pending approval by a different user.`,
        });
      } else if (action === "SEAL") {
        toast({ description: `${res.fiscalYear?.name ?? "Fiscal year"} sealed permanently. The operation is recorded in the audit trail.` });
        onSealed?.();
      } else {
        toast({ description: `Fiscal year ${res.fiscalYear?.name ?? ""} opened.` });
      }
      await load(yearId);
    } catch (e) {
      toast({ variant: "destructive", description: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const c = data?.checklist;
  const sealed = data?.fiscalYear.status === "CLOSED";
  const canSeal =
    !!c &&
    c.tbBalanced &&
    c.unapproved === 0 &&
    c.pendingPayroll === 0 &&
    (!c.closingRequired || c.closingApproved || !c.hasActivity) &&
    (!c.closingVoucher || c.closingApproved);
  const isAdmin = role === "MD" || role === "INSTITUTE_ADMIN" || role === "SUPER_ADMIN";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[var(--signal-red)]" /> Fiscal Year Close
          </DialogTitle>
          <DialogDescription>
            {data
              ? `${data.fiscalYear.name} · ${fmtDate(data.fiscalYear.startDate)} — ${fmtDate(data.fiscalYear.endDate)}`
              : "Loading checklist…"}
          </DialogDescription>
        </DialogHeader>

        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 py-12 text-[var(--gold)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="hud-label">RUNNING CLOSE CHECKLIST</span>
          </div>
        ) : !data || !c ? (
          <EmptyState title="Checklist unavailable" message="The fiscal year could not be loaded. Close and retry." />
        ) : sealed ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-lg border border-[rgba(255,59,59,0.3)] bg-[rgba(255,59,59,0.06)] px-4 py-3">
              <Lock className="h-4 w-4 shrink-0 text-[var(--signal-red)]" />
              <div>
                <p className="text-sm font-semibold">Year sealed</p>
                <p className="font-mono text-[10.5px] text-muted-foreground tnum">
                  {data.fiscalYear.closedBy ? `by ${data.fiscalYear.closedBy}` : ""} {data.fiscalYear.closedAt ? `· ${fmtDate(data.fiscalYear.closedAt)}` : ""}
                </p>
              </div>
              <StatusBadge status="CLOSED" className="ml-auto" />
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Every voucher, challan and payslip inside {data.fiscalYear.name} is permanent history. The ledger still
              answers reports; nothing inside the year can change again.
            </p>
          </div>
        ) : (
          <>
            {/* Checklist */}
            <HudPanel className="p-2">
              <p className="hud-label px-2 pb-1 pt-1.5">Close checklist</p>
              <CheckRow
                pass={c.tbBalanced}
                label="Trial balance balanced"
                detail={`Debits ${formatPKR(c.tbDebits)} · Credits ${formatPKR(c.tbCredits)} · approved vouchers in-year`}
              />
              <CheckRow
                pass={c.unapproved === 0}
                label="No draft or pending vouchers"
                detail={c.unapproved === 0 ? "All in-year vouchers are approved or rejected" : `${c.unapproved} voucher(s) awaiting action in Vouchers view`}
              />
              <CheckRow
                pass={c.pendingPayroll === 0}
                label="Payroll fully posted"
                detail={c.pendingPayroll === 0 ? "Every run in the year is posted" : `${c.pendingPayroll} run(s) not posted`}
              />
              <CheckRow
                pass={c.closingVoucher ? c.closingApproved : !c.closingRequired}
                warn={!c.closingVoucher && c.closingRequired}
                label={c.closingVoucher ? `Closing entry ${c.closingVoucher.voucherNo}` : "Closing entry"}
                detail={
                  c.closingVoucher
                    ? c.closingApproved
                      ? `Approved by ${c.closingVoucher.approvedBy ?? "—"} · ${formatPKR(c.closingVoucher.amount)}`
                      : `Pending approval (created by ${c.closingVoucher.createdBy}) — switch acting user to approve in Vouchers`
                    : c.closingRequired
                      ? "Required — income/expense balances must be transferred to Retained Surplus (3030)"
                      : "Not required — no income or expense activity"
                }
              />
            </HudPanel>

            {/* Advisory pre-close governance signals — never hard blockers */}
            <HudPanel className="p-2">
              <p className="hud-label px-2 pb-1 pt-1.5 text-[var(--signal-cyan)]">Advisory · governance signals</p>
              <CheckRow
                pass={!!c.boardReportForEndMonth}
                warn={!c.boardReportForEndMonth}
                label="AI board pack for the final month"
                detail={
                  c.boardReportForEndMonth
                    ? `${c.boardReportForEndMonth.periodLabel} tabled by ${c.boardReportForEndMonth.generatedBy} · ${fmtDate(c.boardReportForEndMonth.updatedAt)}`
                    : "No AI board report exists for the month this year ends — generate one from Reports before tabulating"
                }
              />
              <CheckRow
                pass={c.undeliveredReminders === 0}
                warn={c.undeliveredReminders > 0}
                label="Reminder deliveries settled"
                detail={
                  c.undeliveredReminders === 0
                    ? "No FAILED or QUEUED reminder logs outstanding"
                    : `${c.undeliveredReminders} reminder log(s) FAILED or QUEUED — retry from the Fee Challans Reminder Desk`
                }
              />
              <CheckRow
                pass={c.pendingInterestVouchers === 0}
                warn={c.pendingInterestVouchers > 0}
                label="Deposit-interest accruals approved"
                detail={
                  c.pendingInterestVouchers === 0
                    ? "No interest accrual vouchers pending inside the year"
                    : `${c.pendingInterestVouchers} interest accrual voucher(s) pending — unapproved accruals stay OUT of the closing trial balance`
                }
              />
            </HudPanel>

            {/* P&L summary */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-border px-3 py-2.5">
                <p className="hud-label">Income</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[var(--signal-emerald)] tnum">{formatPKR(c.income)}</p>
              </div>
              <div className="rounded-lg border border-border px-3 py-2.5">
                <p className="hud-label">Expense</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[var(--signal-red)] tnum">{formatPKR(c.expense)}</p>
              </div>
              <div className="rounded-lg border border-border px-3 py-2.5">
                <p className="hud-label">Net result</p>
                <p className={cn("mt-1 font-mono text-sm font-semibold tnum", c.netResult >= 0 ? "text-[var(--gold)]" : "text-[var(--signal-red)]")}>
                  {formatPKR(c.netResult)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-md border border-[rgba(255,176,32,0.3)] bg-[rgba(255,176,32,0.05)] px-3 py-2.5">
              <Scale className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--signal-amber)]" />
              <p className="text-[11px] leading-relaxed text-foreground/85">
                The closing entry zeroes every income &amp; expense account into{" "}
                <span className="font-mono">3030 Retained Surplus</span> and follows maker-checker: whoever generates it
                cannot approve it. Sealing locks the year forever — only the Institute Admin may seal.
              </p>
            </div>

            {data.nextFiscalYear && (
              <p className="font-mono text-[10px] text-muted-foreground">
                Successor year on record: {data.nextFiscalYear.name} ({data.nextFiscalYear.status})
              </p>
            )}
          </>
        )}

        <Separator />

        <DialogFooter className="gap-2 sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {!sealed && c && (
              <Button
                variant="outline"
                className="h-9"
                disabled={
                  busy !== null ||
                  !c.hasActivity ||
                  !c.tbBalanced ||
                  c.unapproved > 0 ||
                  (c.closingVoucher !== null && c.closingVoucher.status !== "REJECTED") ||
                  !["MD", "INSTITUTE_ADMIN", "SUPER_ADMIN", "APPROVER", "ACCOUNTANT"].includes(role)
                }
                onClick={() => void runAction("GENERATE_CLOSING")}
              >
                {busy === "GENERATE_CLOSING" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCheck2 className="h-3.5 w-3.5" />}
                Generate Closing Entry
              </Button>
            )}
            {!data?.nextFiscalYear && !sealed && (
              <Button
                variant="outline"
                className="h-9"
                disabled={busy !== null || !["MD", "INSTITUTE_ADMIN", "SUPER_ADMIN", "APPROVER", "ACCOUNTANT"].includes(role)}
                onClick={() => void runAction("CREATE_NEXT")}
              >
                {busy === "CREATE_NEXT" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="h-3.5 w-3.5" />}
                Open Next Year
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="h-9" onClick={() => data && yearId && void load(yearId)} disabled={busy !== null}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            {!sealed && (
              <Button
                className="h-9 bg-[var(--signal-red)] text-white hover:bg-[var(--signal-red)]/90"
                disabled={busy !== null || !canSeal || !isAdmin}
                onClick={() => void runAction("SEAL")}
              >
                {busy === "SEAL" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
                Seal Year Forever
              </Button>
            )}
          </div>
        </DialogFooter>
        {!sealed && !isAdmin && (
          <p className="text-center font-mono text-[10px] text-muted-foreground">
            Sealing requires the Institute Admin — switch the acting user in the topbar.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
