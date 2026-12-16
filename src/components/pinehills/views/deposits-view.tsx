"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Banknote,
  Ban,
  Hourglass,
  Info,
  Loader2,
  Lock,
  Percent,
  Plus,
  ShieldCheck,
  StickyNote,
  Undo2,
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
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { usePineHills } from "@/lib/store";
import { canAction } from "@/lib/permissions";
import { cn } from "@/lib/utils";

/* ------------------------------ types ------------------------------ */

type PartyType = "STUDENT" | "STAFF";
type PartyTab = "ALL" | PartyType;

interface Deposit {
  id: string;
  partyType: PartyType;
  partyId: string;
  partyName: string;
  amount: number;
  refundedAmount: number;
  status: string;
  receivedDate: string;
  notes: string | null;
  refundApprovedBy: string | null;
  refundRequestedBy?: string | null;
}

interface InterestSummary {
  approved: number;
  pending: number;
  count: number;
}

/** Mirrors RefundRequestPayload from src/lib/server/deposit-refund.ts */
interface RefundRequest {
  principal: number;
  interest: number;
  wht: number;
  deduction: number;
  deductionAccountCode?: string | null;
  paymentMode: string;
  reference?: string | null;
  reason?: string | null;
  coversFull: boolean;
  requestedAt: string;
}

/** Mirrors RefundBreakdown from src/lib/server/deposit-refund.ts */
interface RefundBreakdown {
  principal: number;
  interest: number;
  wht: number;
  deduction: number;
  payout: number;
  liabilityTotal: number;
}

interface DepositDetail {
  deposit: Deposit;
  interest: InterestSummary;
  refundRequest: RefundRequest | null;
}

interface RefundVoucher {
  id: string;
  voucherNo: string;
  status: string;
}

interface DepositVoucher {
  voucherNo: string;
  status: string;
}

interface InterestAccrual {
  id: string;
  month: string;
  days: number;
  ratePct: number;
  amount: number;
  depositId: string;
  createdAt: string;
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

interface InterestSettings {
  ratePct: number;
  accountCode: string;
}

interface InterestData {
  settings: InterestSettings;
  currentMonth: string;
  accruals: InterestAccrual[];
}

interface InterestRunResult {
  month: string;
  ratePct: number;
  created: { depositId: string; partyName: string; days: number; amount: number; voucherNo: string }[];
  skipped: { depositId: string; partyName: string; reason: string }[];
  total: number;
}

interface StudentOption {
  id: string;
  name: string;
  rollNo: string;
  status: string;
}

interface StaffOption {
  id: string;
  name: string;
  empNo: string;
  status: string;
}

/* ----------------------------- helpers ----------------------------- */

const PAYMENT_MODES = ["CASH", "BANK", "CHEQUE", "ONLINE"] as const;
const REFUND_MODES = ["CASH", "BANK"] as const;
const REFUNDABLE_STATUSES = ["HELD", "PARTIALLY_REFUNDED", "REFUND_PENDING"];
const AMBER_BADGE_TONE =
  "bg-[rgba(255,176,32,0.12)] text-[var(--signal-amber)] border-[rgba(255,176,32,0.35)]";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/** REFUND_PENDING has no kit tone yet (kit is read-only) — overlay the amber tone locally. */
function DepositStatusBadge({ status, className }: { status: string; className?: string }) {
  return <StatusBadge status={status} className={cn(status === "REFUND_PENDING" && AMBER_BADGE_TONE, className)} />;
}

/** Ledger-style refund preview — mirrors buildRefundBreakdown(): payout = principal + approved interest − WHT − deduction. */
function computePayoutPreview(
  principal: number,
  approvedInterest: number,
  deduction: number,
  whtPct: number | null
): RefundBreakdown {
  const wht =
    approvedInterest > 0 && whtPct !== null && whtPct > 0 ? round2((approvedInterest * whtPct) / 100) : 0;
  const liabilityTotal = round2(principal + approvedInterest);
  const payout = round2(Math.max(0, liabilityTotal - wht - round2(Math.max(0, deduction))));
  return {
    principal: round2(principal),
    interest: approvedInterest,
    wht,
    deduction: round2(Math.max(0, deduction)),
    payout,
    liabilityTotal,
  };
}

/* ------------------------------ view ------------------------------- */

export function DepositsView() {
  const { toast } = useToast();
  const actingUser = usePineHills((s) => s.actingUser);
  const role = (actingUser?.role ?? "").toUpperCase();
  const canReceiveDeposit = canAction(role, actingUser?.permissions ?? null, "deposits", "CREATE");

  const [tab, setTab] = useState<PartyTab>("ALL");
  const [deposits, setDeposits] = useState<Deposit[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveBusy, setReceiveBusy] = useState(false);
  const [rcvType, setRcvType] = useState<PartyType>("STUDENT");
  const [rcvPartyId, setRcvPartyId] = useState("");
  const [rcvAmount, setRcvAmount] = useState("");
  const [rcvMode, setRcvMode] = useState<string>("CASH");
  const [rcvDate, setRcvDate] = useState("");
  const [rcvNotes, setRcvNotes] = useState("");

  /* Deposit detail sheet (governed refund flow lives inside it) */
  const [detailTarget, setDetailTarget] = useState<Deposit | null>(null);
  const [detail, setDetail] = useState<DepositDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  /* Refund request dialog */
  const [reqOpen, setReqOpen] = useState(false);
  const [reqAmount, setReqAmount] = useState("");
  const [reqMode, setReqMode] = useState<string>("BANK");
  const [reqDeduction, setReqDeduction] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [reqBusy, setReqBusy] = useState(false);

  /* Approve / cancel pending refund */
  const [approveBusy, setApproveBusy] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [payoutVoucherNo, setPayoutVoucherNo] = useState<string | null>(null);

  /* WHT % on deposit interest (fetched once from settings, mirrors the vouchers-view threshold pattern) */
  const [whtPct, setWhtPct] = useState<number | null>(null);
  const whtFetched = useRef(false);

  const [forfeitTarget, setForfeitTarget] = useState<Deposit | null>(null);
  const [forfeitReason, setForfeitReason] = useState("");
  const [forfeitBusy, setForfeitBusy] = useState(false);

  const [notesTarget, setNotesTarget] = useState<Deposit | null>(null);

  const [interest, setInterest] = useState<InterestData | null>(null);
  const [interestLoading, setInterestLoading] = useState(true);
  const [accrualMonth, setAccrualMonth] = useState("");
  const [runBusy, setRunBusy] = useState(false);
  const [runResult, setRunResult] = useState<InterestRunResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const loadInterest = useCallback(async () => {
    try {
      const d = await api<InterestData>("/api/deposits/interest");
      setInterest(d);
      setAccrualMonth((m) => m || d.currentMonth);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Failed to load interest accruals",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setInterestLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadInterest();
  }, [loadInterest]);

  /* WHT % on deposit interest — read once from settings (0 = off). */
  useEffect(() => {
    if (whtFetched.current) return;
    whtFetched.current = true;
    api<{ settings: { key: string; value: string }[] }>("/api/settings")
      .then((s) => {
        const raw = s.settings.find((it) => it.key === "deposit_interest_wht_pct")?.value;
        const n = raw !== undefined ? Number.parseFloat(raw) : Number.NaN;
        setWhtPct(Number.isFinite(n) && n > 0 ? n : 0);
      })
      .catch(() => {
        whtFetched.current = false;
      });
  }, []);

  /* Detail sheet data — GET /api/deposits/[id] → { deposit, interest, refundRequest } */
  async function loadDetail(id: string) {
    setDetailLoading(true);
    try {
      const d = await api<DepositDetail>(`/api/deposits/${id}`);
      setDetail(d);
    } catch (e) {
      setDetail(null);
      toast({
        variant: "destructive",
        title: "Failed to load deposit detail",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    if (detailTarget) void loadDetail(detailTarget.id);
    else setDetail(null);
  }, [detailTarget]);

  const ratePct = interest?.settings.ratePct ?? null;
  const accrualDisabled = ratePct !== null && ratePct <= 0;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = tab === "ALL" ? "" : `?partyType=${tab}`;
      const d = await api<{ deposits: Deposit[] }>(`/api/deposits${qs}`);
      setDeposits(d.deposits ?? []);
    } catch (e) {
      setDeposits([]);
      toast({
        variant: "destructive",
        title: "Failed to load deposits",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setLoading(false);
    }
  }, [tab, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void (async () => {
      try {
        const [s, t] = await Promise.all([
          api<{ students: StudentOption[] }>("/api/students"),
          api<{ staff: StaffOption[] }>("/api/staff"),
        ]);
        setStudents(s.students ?? []);
        setStaff(t.staff ?? []);
      } catch {
        /* party pickers degrade gracefully */
      }
    })();
  }, []);

  const stats = useMemo(() => {
    const list = deposits ?? [];
    const totalReceived = list.reduce((s, d) => s + (d.amount ?? 0), 0);
    const refunded = list.reduce((s, d) => s + (d.refundedAmount ?? 0), 0);
    const held = list
      .filter((d) => d.status === "HELD" || d.status === "PARTIALLY_REFUNDED" || d.status === "REFUND_PENDING")
      .reduce((s, d) => s + Math.max((d.amount ?? 0) - (d.refundedAmount ?? 0), 0), 0);
    const forfeited = list
      .filter((d) => d.status === "FORFEITED")
      .reduce((s, d) => s + Math.max((d.amount ?? 0) - (d.refundedAmount ?? 0), 0), 0);
    return { totalReceived, refunded, held, forfeited };
  }, [deposits]);

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const staffMap = useMemo(() => new Map(staff.map((t) => [t.id, t])), [staff]);

  function partyCaption(d: Deposit): string {
    if (d.partyType === "STUDENT") return studentMap.get(d.partyId)?.rollNo ?? d.partyId;
    return staffMap.get(d.partyId)?.empNo ?? d.partyId;
  }

  function outstandingOf(d: Deposit): number {
    return Math.max((d.amount ?? 0) - (d.refundedAmount ?? 0), 0);
  }

  function openReceive() {
    setRcvType("STUDENT");
    setRcvPartyId("");
    setRcvAmount("");
    setRcvMode("CASH");
    setRcvDate(new Date().toISOString().slice(0, 10));
    setRcvNotes("");
    setReceiveOpen(true);
  }

  function openRefundRequest() {
    if (!detail) return;
    setReqAmount(String(outstandingOf(detail.deposit)));
    setReqMode("BANK");
    setReqDeduction("");
    setReqReason("");
    setReqOpen(true);
  }

  async function submitRefundRequest() {
    if (!detail) return;
    const amount = Number(reqAmount);
    const outstanding = outstandingOf(detail.deposit);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({ variant: "destructive", title: "Amount required", description: "Enter the principal to release from this deposit." });
      return;
    }
    if (amount > outstanding) {
      toast({
        variant: "destructive",
        title: "Amount exceeds the held balance",
        description: `Refund principal must be between Rs 1 and Rs ${outstanding.toLocaleString()} (held balance).`,
      });
      return;
    }
    setReqBusy(true);
    try {
      const d = await api<{ deposit: Deposit; breakdown: RefundBreakdown }>(`/api/deposits/${detail.deposit.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "REQUEST_REFUND",
          amount,
          paymentMode: reqMode === "CASH" ? "CASH" : "BANK",
          deduction: reqDeduction.trim() !== "" ? Number(reqDeduction) : undefined,
          reason: reqReason.trim() || undefined,
        }),
      });
      toast({
        title: "Refund requested",
        description: `${formatPKR(d.breakdown.payout)} payout via ${reqMode} — awaiting approver sign-off.`,
      });
      setReqOpen(false);
      setPayoutVoucherNo(null);
      void load();
      await loadDetail(detail.deposit.id);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Refund request rejected",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setReqBusy(false);
    }
  }

  async function approveRefund() {
    if (!detail) return;
    setApproveBusy(true);
    try {
      const d = await api<{ deposit: Deposit; voucher: RefundVoucher; breakdown: RefundBreakdown }>(
        `/api/deposits/${detail.deposit.id}`,
        { method: "PATCH", body: JSON.stringify({ action: "APPROVE_REFUND" }) }
      );
      setPayoutVoucherNo(d.voucher.voucherNo);
      toast({
        title: "Refund approved",
        description: `Payout voucher ${d.voucher.voucherNo} (${formatPKR(d.breakdown.payout)}) joins the approval queue — the deposit settles when the checker approves it.`,
      });
      void load();
      await loadDetail(detail.deposit.id);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Refund approval rejected",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setApproveBusy(false);
    }
  }

  async function cancelRefund() {
    if (!detail) return;
    setCancelBusy(true);
    try {
      await api<{ deposit: Deposit }>(`/api/deposits/${detail.deposit.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "CANCEL_REFUND" }),
      });
      toast({ title: "Refund request cancelled", description: `${detail.deposit.partyName}'s deposit is back to its held state.` });
      setPayoutVoucherNo(null);
      void load();
      await loadDetail(detail.deposit.id);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not cancel refund request",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setCancelBusy(false);
    }
  }

  async function submitReceive() {
    if (!rcvPartyId) {
      toast({ variant: "destructive", title: "Select a party", description: "Choose the student or staff member this deposit belongs to." });
      return;
    }
    if (!(Number(rcvAmount) > 0)) {
      toast({ variant: "destructive", title: "Amount required", description: "Enter the security deposit amount received." });
      return;
    }
    setReceiveBusy(true);
    try {
      const d = await api<{ deposit: Deposit; voucher: DepositVoucher | null }>("/api/deposits", {
        method: "POST",
        body: JSON.stringify({
          partyType: rcvType,
          partyId: rcvPartyId,
          amount: Number(rcvAmount),
          paymentMode: rcvMode,
          receivedDate: rcvDate || undefined,
          notes: rcvNotes.trim() || undefined,
        }),
      });
      const partyName = rcvType === "STUDENT"
        ? students.find((s) => s.id === rcvPartyId)?.name
        : staff.find((t) => t.id === rcvPartyId)?.name;
      toast({
        title: d.voucher ? `Deposit received · Voucher ${d.voucher.voucherNo} posted` : "Deposit received",
        description: `${partyName ?? "Party"} · ${formatPKR(Number(rcvAmount))} held as liability`,
      });
      setReceiveOpen(false);
      void load();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not receive deposit",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setReceiveBusy(false);
    }
  }

  async function submitForfeit() {
    if (!forfeitTarget) return;
    setForfeitBusy(true);
    try {
      const d = await api<{ deposit: Deposit; voucher: DepositVoucher | null }>(`/api/deposits/${forfeitTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "FORFEIT", reason: forfeitReason.trim() }),
      });
      toast({
        title: d.voucher ? `Forfeited · Voucher ${d.voucher.voucherNo} posted` : "Deposit forfeited",
        description: `${forfeitTarget.partyName} · reason logged in the audit trail`,
      });
      setForfeitTarget(null);
      setForfeitReason("");
      void load();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Forfeit rejected",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setForfeitBusy(false);
    }
  }

  async function runAccrual() {
    if (!accrualMonth) {
      toast({ variant: "destructive", title: "Pick a month", description: "Choose the month to accrue interest for." });
      return;
    }
    setRunBusy(true);
    setRunError(null);
    setRunResult(null);
    try {
      const d = await api<{ result: InterestRunResult }>("/api/deposits/interest", {
        method: "POST",
        body: JSON.stringify({ month: accrualMonth }),
      });
      setRunResult(d.result);
      toast({
        title: `Interest accrued for ${d.result.month}`,
        description:
          d.result.created.length > 0
            ? `${formatPKR(d.result.total)} across ${d.result.created.length} deposit${
                d.result.created.length === 1 ? "" : "s"
              } — journal voucher posted.`
            : "Nothing to accrue — see the skipped reasons.",
      });
      const fresh = await api<InterestData>("/api/deposits/interest");
      setInterest(fresh);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unexpected error";
      setRunError(msg);
      toast({ variant: "destructive", title: "Accrual failed", description: msg });
    } finally {
      setRunBusy(false);
    }
  }

  const list = deposits ?? [];

  function resetReceiveForm() {
    setRcvType("STUDENT");
    setRcvPartyId("");
    setRcvAmount("");
    setRcvMode("CASH");
    setRcvDate("");
    setRcvNotes("");
  }

  function refundDisabled(d: Deposit): boolean {
    if (d.status === "REFUNDED" || d.status === "FORFEITED") return true;
    return outstandingOf(d) <= 0;
  }

  function forfeitDisabled(d: Deposit): boolean {
    return d.status === "FORFEITED" || outstandingOf(d) <= 0;
  }

  const partyOptions: { id: string; label: string }[] =
    rcvType === "STUDENT"
      ? students.map((s) => ({ id: s.id, label: `${s.name} · ${s.rollNo}` }))
      : staff.map((t) => ({ id: t.id, label: `${t.name} · ${t.empNo}` }));

  const isAdminRole = role === "MD" || role === "INSTITUTE_ADMIN" || role === "SUPER_ADMIN";
  const canApproveRefund = role === "APPROVER" || isAdminRole;
  const canCancelRefund =
    isAdminRole || (!!detail?.deposit.refundRequestedBy && detail.deposit.refundRequestedBy === actingUser?.name);

  /* Payout preview for the detail sheet — pending deposits show the recorded request snapshot,
     held/partially-refunded ones estimate from live settings (deduction 0). */
  const refundPreview = useMemo(() => {
    if (!detail) return null;
    const dep = detail.deposit;
    if (dep.status === "REFUND_PENDING" && detail.refundRequest) {
      const rr = detail.refundRequest;
      const liabilityTotal = round2(rr.principal + rr.interest);
      return {
        principal: rr.principal,
        interest: rr.interest,
        wht: rr.wht,
        deduction: rr.deduction,
        liabilityTotal,
        payout: round2(Math.max(0, liabilityTotal - rr.wht - rr.deduction)),
      };
    }
    return computePayoutPreview(outstandingOf(dep), detail.interest.approved, 0, whtPct);
  }, [detail, whtPct]);

  /* Live payout preview inside the request dialog — recomputed as inputs change. */
  const reqPreview = useMemo(() => {
    if (!detail || detail.deposit.status === "REFUND_PENDING") return null;
    return computePayoutPreview(
      Number(reqAmount) || 0,
      detail.interest.approved,
      Number(reqDeduction) || 0,
      whtPct
    );
  }, [detail, reqAmount, reqDeduction, whtPct]);

  const reqZeroPayout =
    reqPreview !== null &&
    (Number(reqDeduction) || 0) > 0 &&
    round2(reqPreview.liabilityTotal - reqPreview.wht - (Number(reqDeduction) || 0)) <= 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <PageHeader
        kicker="LIABILITY REGISTER"
        title="Security Deposits"
        subtitle="Held as a liability — refundable, forfeitable, never booked as income. Refunds require an approver."
        actions={
          <>
            <ExportMenu type="deposits" label="Security Deposit Register" />
            <Button onClick={openReceive}>
              <Plus className="h-3.5 w-3.5" /> Receive Deposit
            </Button>
          </>
        }
      />

      {/* Party type tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as PartyTab)} className="mb-4">
        <TabsList>
          <TabsTrigger value="ALL" className="text-xs">All</TabsTrigger>
          <TabsTrigger value="STUDENT" className="text-xs">Students</TabsTrigger>
          <TabsTrigger value="STAFF" className="text-xs">Staff</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Received" value={stats.totalReceived} money tone="default" icon={<Banknote className="h-4 w-4" />} sub="All deposits ever received" delay={0} />
        <StatCard label="Held (Liability)" value={stats.held} money tone="cyan" icon={<Lock className="h-4 w-4" />} sub="On the balance sheet — not income" delay={0.05} />
        <StatCard label="Refunded" value={stats.refunded} money tone="emerald" icon={<Undo2 className="h-4 w-4" />} sub="Returned to parties" delay={0.1} />
        <StatCard label="Forfeited" value={stats.forfeited} money tone="red" icon={<Ban className="h-4 w-4" />} sub="Written off with reason" delay={0.15} />
      </div>

      {/* Interest accrual */}
      <HudPanel className="mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <Percent className="h-4 w-4 text-[var(--gold)]" />
          <p className="text-sm font-semibold">Interest Accrual</p>
          {ratePct === null ? null : accrualDisabled ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex cursor-help items-center rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground">
                  Disabled — 0%
                </span>
              </TooltipTrigger>
              <TooltipContent>
                Set a rate above 0 in Settings → "Deposit Interest Rate (% p.a.)" to enable accrual.
              </TooltipContent>
            </Tooltip>
          ) : (
            <span className="rounded-full border border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.12)] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[var(--signal-amber)]">
              {ratePct}% p.a.
            </span>
          )}
          {interest?.settings.accountCode ? (
            <span className="rounded-full border border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.08)] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[var(--gold)]">
              A/C {interest.settings.accountCode}
            </span>
          ) : null}
          <span className="hud-label ml-auto hidden sm:inline">MONTHLY JOURNAL · HELD DEPOSITS</span>
        </div>

        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
          <Input
            type="month"
            aria-label="Accrual month"
            value={accrualMonth}
            onChange={(e) => setAccrualMonth(e.target.value)}
            className="h-9 w-full font-mono text-xs tnum sm:w-44"
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-block">
                <Button onClick={() => void runAccrual()} disabled={runBusy || interestLoading || accrualDisabled}>
                  {runBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Percent className="h-3.5 w-3.5" />}
                  Run Accrual
                </Button>
              </span>
            </TooltipTrigger>
            {accrualDisabled && (
              <TooltipContent>
                Interest accrual is disabled (rate 0%) — configure "Deposit Interest Rate (% p.a.)" in Settings first.
              </TooltipContent>
            )}
          </Tooltip>
          <p className="text-[10px] leading-relaxed text-muted-foreground sm:ml-auto sm:max-w-xs sm:text-right">
            Posts a monthly interest journal on HELD deposits — expense to the accrual account, income stays unbooked until refund.
          </p>
        </div>

        {runError && (
          <div className="mx-4 mb-3 flex items-start gap-2 rounded-md border border-[rgba(255,59,59,0.35)] bg-[rgba(255,59,59,0.07)] px-3 py-2 text-xs text-[var(--signal-red)]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{runError}</span>
          </div>
        )}

        {runResult && (
          <div className="mx-4 mb-3 rounded-md border border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.05)] px-3 py-2.5">
            <p className="flex items-center gap-2 text-xs font-semibold text-[var(--signal-emerald)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              {runResult.created.length > 0
                ? `Accrued ${formatPKR(runResult.total)} for ${runResult.created.length} deposit${
                    runResult.created.length === 1 ? "" : "s"
                  } in ${runResult.month}`
                : `No accruals created for ${runResult.month} (${runResult.skipped.length} skipped)`}
            </p>
            {runResult.created.length > 0 && (
              <div className="mt-1.5 space-y-0.5">
                {runResult.created.map((c) => (
                  <div key={c.depositId} className="flex items-center gap-2 pl-5 font-mono text-[11px] tnum">
                    <span className="min-w-0 flex-1 truncate text-foreground/85">{c.partyName}</span>
                    <span className="shrink-0 text-muted-foreground">{c.days}d</span>
                    <span className="w-24 shrink-0 text-right">{formatPKR(c.amount)}</span>
                    <span className="w-28 shrink-0 text-right font-semibold text-[var(--gold)]">{c.voucherNo}</span>
                  </div>
                ))}
              </div>
            )}
            {runResult.skipped.length > 0 && (
              <div className="mt-1.5 space-y-0.5">
                {runResult.skipped.map((s) => (
                  <div key={s.depositId} className="flex items-center gap-2 pl-5 text-[11px] text-muted-foreground">
                    <span className="min-w-0 flex-1 truncate">{s.partyName}</span>
                    <span className="shrink-0 font-mono">{s.reason}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="border-t border-border">
          {interestLoading ? (
            <TableSkeleton rows={2} cols={6} />
          ) : (interest?.accruals.length ?? 0) === 0 ? (
            <p className="px-4 py-4 text-center text-[11px] text-muted-foreground">No interest accrued yet.</p>
          ) : (
            <div className="max-h-72 overflow-auto">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow className="border-border/60 hover:bg-transparent">
                    <TableHead className="hud-label">Month</TableHead>
                    <TableHead className="hud-label">Party</TableHead>
                    <TableHead className="hud-label">Type</TableHead>
                    <TableHead className="hud-label text-right">Days</TableHead>
                    <TableHead className="hud-label text-right">Rate</TableHead>
                    <TableHead className="hud-label text-right">Amount</TableHead>
                    <TableHead className="hud-label">Voucher</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(interest?.accruals ?? []).map((a) => (
                    <TableRow key={a.id} className="hud-row border-border/50">
                      <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground tnum">{a.month}</TableCell>
                      <TableCell className="max-w-[180px] truncate text-xs font-medium" title={a.deposit.partyName}>
                        {a.deposit.partyName}
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wider",
                            a.deposit.partyType === "STUDENT"
                              ? "border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] text-[var(--signal-cyan)]"
                              : "border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.08)] text-[var(--gold)]"
                          )}
                        >
                          {a.deposit.partyType}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tnum">{a.days}</TableCell>
                      <TableCell className="text-right font-mono text-xs tnum">{a.ratePct}%</TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tnum">{formatPKR(a.amount)}</TableCell>
                      <TableCell>
                        {a.voucher ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-[var(--gold)]">{a.voucher.voucherNo}</span>
                            <StatusBadge status={a.voucher.status} />
                          </div>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </HudPanel>

      {/* Register table */}
      <HudPanel className="mt-4 overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Deposit Register</p>
            <p className="hud-label mt-0.5">{tab === "ALL" ? "ALL PARTIES" : tab}</p>
          </div>
          <span className="font-mono text-[10px] text-muted-foreground tnum">{list.length} RECORDS</span>
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6" />}
            title="No security deposits on record"
            message="Security deposits sit on the balance sheet as a liability — money held in trust, never revenue. Receive the first deposit to open the register; refunds will require an approver sign-off."
            action={
              canReceiveDeposit ? (
                <Button onClick={openReceive}>
                  <Plus className="h-3.5 w-3.5" /> Receive First Deposit
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="hud-label">Party</TableHead>
                  <TableHead className="hud-label">Received</TableHead>
                  <TableHead className="hud-label text-right">Amount</TableHead>
                  <TableHead className="hud-label text-right">Refunded</TableHead>
                  <TableHead className="hud-label text-right">Outstanding</TableHead>
                  <TableHead className="hud-label">Status</TableHead>
                  <TableHead className="hud-label">Refund Approved By</TableHead>
                  <TableHead className="hud-label text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((d) => (
                  <TableRow
                    key={d.id}
                    className="hud-row cursor-pointer border-border/50"
                    onClick={() => setDetailTarget(d)}
                  >
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-medium">{d.partyName}</p>
                        <span
                          className={cn(
                            "rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wider",
                            d.partyType === "STUDENT"
                              ? "border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] text-[var(--signal-cyan)]"
                              : "border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.08)] text-[var(--gold)]"
                          )}
                        >
                          {d.partyType}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{partyCaption(d)}</p>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{fmtDate(d.receivedDate)}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold tnum">{formatPKR(d.amount)}</TableCell>
                    <TableCell className="text-right font-mono text-xs tnum text-[var(--signal-emerald)]">{formatPKR(d.refundedAmount)}</TableCell>
                    <TableCell className="text-right font-mono text-xs tnum">{formatPKR(outstandingOf(d))}</TableCell>
                    <TableCell>
                      <DepositStatusBadge status={d.status} />
                    </TableCell>
                    <TableCell>
                      <span className="text-[11px] text-muted-foreground">{d.refundApprovedBy ?? "—"}</span>
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {d.notes && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-muted-foreground"
                            onClick={() => setNotesTarget(d)}
                          >
                            <StickyNote className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-block">
                              <Button
                                variant="outline"
                                className="h-9 text-xs"
                                disabled={refundDisabled(d)}
                                onClick={() => setDetailTarget(d)}
                              >
                                <Undo2 className="h-3.5 w-3.5" /> Refund
                              </Button>
                            </span>
                          </TooltipTrigger>
                          {role === "ACCOUNTANT" && (
                            <TooltipContent>You can request a refund — the payout needs an Approver or Admin sign-off.</TooltipContent>
                          )}
                        </Tooltip>
                        <Button
                          variant="outline"
                          className="h-9 text-muted-foreground text-xs hover:text-[var(--signal-red)]"
                          disabled={forfeitDisabled(d)}
                          onClick={() => {
                            setForfeitTarget(d);
                            setForfeitReason("");
                          }}
                        >
                          <Ban className="h-3.5 w-3.5" /> Forfeit
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </HudPanel>

      {/* Receive deposit dialog */}
      <Dialog
        open={receiveOpen}
        onOpenChange={(o) => {
          if (!o) resetReceiveForm();
          setReceiveOpen(o);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Receive Security Deposit</DialogTitle>
            <DialogDescription>
              Booked as a liability against the party — never recognized as income.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="grid gap-1.5">
              <Label>Party type</Label>
              <Tabs
                value={rcvType}
                onValueChange={(v) => {
                  setRcvType(v as PartyType);
                  setRcvPartyId("");
                }}
              >
                <TabsList className="w-full">
                  <TabsTrigger value="STUDENT" className="flex-1 text-xs">Student</TabsTrigger>
                  <TabsTrigger value="STAFF" className="flex-1 text-xs">Staff</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rcv-party">Party</Label>
              <Select value={rcvPartyId} onValueChange={setRcvPartyId}>
                <SelectTrigger id="rcv-party" className="w-full text-xs">
                  <SelectValue placeholder={rcvType === "STUDENT" ? "Select student" : "Select staff member"} />
                </SelectTrigger>
                <SelectContent>
                  {partyOptions.length === 0 ? (
                    <div className="px-3 py-2 text-xs text-muted-foreground">No {rcvType === "STUDENT" ? "students" : "staff"} found.</div>
                  ) : (
                    partyOptions.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.label}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="rcv-amount">Amount</Label>
                <Input
                  id="rcv-amount"
                  type="number"
                  min={0}
                  placeholder="Rs"
                  value={rcvAmount}
                  onChange={(e) => setRcvAmount(e.target.value)}
                  className="h-9"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rcv-mode">Payment mode</Label>
                <Select value={rcvMode} onValueChange={setRcvMode}>
                  <SelectTrigger id="rcv-mode" className="w-full text-xs">
                    <SelectValue placeholder="Mode" />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_MODES.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rcv-date">Received date</Label>
              <Input
                id="rcv-date"
                type="date"
                value={rcvDate}
                onChange={(e) => setRcvDate(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rcv-notes">Notes</Label>
              <Textarea
                id="rcv-notes"
                placeholder="e.g. Laboratory caution deposit — refundable on clearance"
                value={rcvNotes}
                onChange={(e) => setRcvNotes(e.target.value)}
                className="min-h-20 text-xs"
              />
            </div>
            <p className="hud-label">A HELD-LIABILITY VOUCHER IS POSTED AUTOMATICALLY</p>
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setReceiveOpen(false)} disabled={receiveBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitReceive()} disabled={receiveBusy}>
              {receiveBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Receive Deposit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deposit detail sheet — governed, interest-aware refund flow */}
      <Sheet
        open={!!detailTarget}
        onOpenChange={(o) => {
          if (!o) {
            setDetailTarget(null);
            setPayoutVoucherNo(null);
          }
        }}
      >
        <SheetContent
          side="right"
          aria-describedby={undefined}
          className="w-full overflow-y-auto border-border bg-popover p-0 sm:max-w-xl"
        >
          {!detail && <SheetTitle className="sr-only">Deposit detail</SheetTitle>}
          {detail && (
            <div className="p-5">
              <SheetHeader className="p-0 text-left">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <SheetTitle className="text-lg">{detail.deposit.partyName}</SheetTitle>
                    <p className="hud-label mt-1">
                      {detail.deposit.partyType} DEPOSIT · RECEIVED {fmtDate(detail.deposit.receivedDate)}
                    </p>
                  </div>
                  <DepositStatusBadge status={detail.deposit.status} />
                </div>
              </SheetHeader>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-border bg-white/[0.02] p-3">
                  <p className="hud-label">Original</p>
                  <p className="mt-1 font-mono text-sm font-semibold tnum">{formatPKR(detail.deposit.amount)}</p>
                </div>
                <div className="rounded-lg border border-border bg-white/[0.02] p-3">
                  <p className="hud-label">Released</p>
                  <p className="mt-1 font-mono text-sm tnum text-[var(--signal-emerald)]">{formatPKR(detail.deposit.refundedAmount)}</p>
                </div>
                <div className="rounded-lg border border-border bg-white/[0.02] p-3">
                  <p className="hud-label">Held now</p>
                  <p className="mt-1 font-mono text-sm font-semibold tnum text-[var(--signal-cyan)]">{formatPKR(outstandingOf(detail.deposit))}</p>
                </div>
              </div>

              {detail.deposit.notes && (
                <p className="mt-3 rounded-lg border border-border bg-white/[0.02] px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  {detail.deposit.notes}
                </p>
              )}

              {detail.interest.pending > 0 && (
                <p className="mt-3 flex items-start gap-1.5 text-[11px] text-muted-foreground">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {formatPKR(detail.interest.pending)} of accrued interest is still pending approval — it is excluded from the payout until its journal is approved.
                  </span>
                </p>
              )}

              {REFUNDABLE_STATUSES.includes(detail.deposit.status) && refundPreview && (
                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-sm font-semibold">Refund</p>
                    <span className="hud-label">INTEREST-AWARE · MAKER-CHECKER</span>
                  </div>

                  {detail.deposit.status === "REFUND_PENDING" && (
                    <>
                      <div className="mt-2 flex items-start gap-2 rounded-md border border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.07)] px-3 py-2.5 text-xs font-medium text-[var(--signal-amber)]">
                        <Hourglass className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          Refund requested by {detail.deposit.refundRequestedBy ?? "unknown"} — awaiting approver sign-off. The payout
                          voucher joins the approval queue; the deposit settles when the checker approves it.
                        </span>
                      </div>
                      {detail.refundRequest?.reason && (
                        <p className="mt-2 text-[11px] text-muted-foreground">Reason: {detail.refundRequest.reason}</p>
                      )}
                      {payoutVoucherNo && (
                        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-muted-foreground">
                          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--signal-emerald)]" />
                          <span>
                            Signed off — payout voucher{" "}
                            <span className="font-mono font-semibold text-[var(--gold)]">{payoutVoucherNo}</span> is in the approval
                            queue. Approve it in Vouchers to settle the deposit.
                          </span>
                        </p>
                      )}
                    </>
                  )}

                  {/* Ledger-style payout breakdown (client preview mirrors the server formula) */}
                  <div className="mt-3 rounded-lg border border-border bg-white/[0.02] p-3">
                    <p className="hud-label">PAYOUT PREVIEW</p>
                    <div className="mt-2 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">Principal held</span>
                        <span className="font-mono tnum">{formatPKR(refundPreview.principal)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">Accrued interest (approved)</span>
                        <span className="font-mono font-semibold tnum text-[var(--gold)]">{formatPKR(refundPreview.interest)}</span>
                      </div>
                      {refundPreview.wht > 0 && (
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-muted-foreground">
                            WHT on interest
                            <span className="block text-[10px] opacity-70">deposit_interest_wht_pct setting</span>
                          </span>
                          <span className="font-mono tnum text-[var(--signal-amber)]">−{formatPKR(refundPreview.wht)}</span>
                        </div>
                      )}
                      {refundPreview.deduction > 0 && (
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-muted-foreground">
                            Deduction{detail.refundRequest?.reason ? ` — ${detail.refundRequest.reason}` : ""}
                          </span>
                          <span className="font-mono tnum text-[var(--signal-amber)]">−{formatPKR(refundPreview.deduction)}</span>
                        </div>
                      )}
                      <Separator className="my-1.5" />
                      <div className="flex items-center justify-between gap-3">
                        <span className="hud-label">PAYOUT</span>
                        <span className="font-mono text-sm font-bold tnum text-[var(--gold)]">{formatPKR(refundPreview.payout)}</span>
                      </div>
                      {(detail.refundRequest?.paymentMode || detail.deposit.status === "REFUND_PENDING") && (
                        <p className="text-[10px] text-muted-foreground">
                          {detail.deposit.status === "REFUND_PENDING"
                            ? "Recorded at request time"
                            : "Estimated at current settings"}
                          {detail.refundRequest?.paymentMode ? ` · pays out via ${detail.refundRequest.paymentMode}` : ""}
                          {detail.refundRequest?.coversFull ? " · covers the full held balance" : ""}
                        </p>
                      )}
                    </div>
                  </div>

                  {detail.deposit.status === "REFUND_PENDING" ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-block">
                            <Button onClick={() => void approveRefund()} disabled={!canApproveRefund || approveBusy}>
                              {approveBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                              Approve refund
                            </Button>
                          </span>
                        </TooltipTrigger>
                        {!canApproveRefund && (
                          <TooltipContent>Requires an Approver, Institute Admin or Super Admin sign-off.</TooltipContent>
                        )}
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-block">
                            <Button
                              variant="outline"
                              className="h-9 text-muted-foreground text-xs"
                              disabled={!canCancelRefund || cancelBusy}
                              onClick={() => void cancelRefund()}
                            >
                              {cancelBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
                              Cancel request
                            </Button>
                          </span>
                        </TooltipTrigger>
                        {!canCancelRefund && (
                          <TooltipContent>Only the requester or an institute admin can cancel the request.</TooltipContent>
                        )}
                      </Tooltip>
                    </div>
                  ) : (
                    <>
                      <Button
                        className="mt-3"
                        onClick={openRefundRequest}
                        disabled={outstandingOf(detail.deposit) <= 0 || role === "VIEWER"}
                      >
                        <Undo2 className="h-3.5 w-3.5" /> Request refund
                      </Button>
                      <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                        Requesting a refund marks the deposit REFUND_PENDING — an approver signs off before any money moves, and the
                        deposit settles only when the payout voucher itself is approved.
                      </p>
                    </>
                  )}
                </div>
              )}

              {!REFUNDABLE_STATUSES.includes(detail.deposit.status) && (
                <p className="mt-5 text-[11px] text-muted-foreground">
                  This deposit is {detail.deposit.status.toLowerCase().replace(/_/g, " ")} — no refund is possible on it.
                </p>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Refund request dialog */}
      <Dialog open={reqOpen} onOpenChange={(o) => !o && setReqOpen(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request Refund</DialogTitle>
            <DialogDescription>
              {detail
                ? `${detail.deposit.partyName} · held ${formatPKR(outstandingOf(detail.deposit))}${
                    detail.interest.approved > 0 ? ` · interest approved ${formatPKR(detail.interest.approved)}` : ""
                  }`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4 py-1">
              <div className="grid gap-1.5">
                <Label htmlFor="req-amount">Principal to release</Label>
                <Input
                  id="req-amount"
                  type="number"
                  min={0}
                  value={reqAmount}
                  onChange={(e) => setReqAmount(e.target.value)}
                  className="h-9"
                />
                {Number(reqAmount) > outstandingOf(detail.deposit) && (
                  <p className="text-[11px] font-medium text-[var(--signal-amber)]">
                    Cannot exceed the held balance of {formatPKR(outstandingOf(detail.deposit))}.
                  </p>
                )}
              </div>
              <div className="grid gap-1.5">
                <Label>Payment mode</Label>
                <Tabs value={reqMode} onValueChange={setReqMode}>
                  <TabsList className="w-full">
                    {REFUND_MODES.map((m) => (
                      <TabsTrigger key={m} value={m} className="flex-1 text-xs">
                        {m}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="req-deduction">Deduction (optional)</Label>
                  <Input
                    id="req-deduction"
                    type="number"
                    min={0}
                    placeholder="Rs"
                    value={reqDeduction}
                    onChange={(e) => setReqDeduction(e.target.value)}
                    className="h-9"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="req-reason">Reason</Label>
                  <Input
                    id="req-reason"
                    placeholder="e.g. Damages, unpaid dues"
                    value={reqReason}
                    onChange={(e) => setReqReason(e.target.value)}
                    className="h-9"
                  />
                </div>
              </div>

              {reqPreview && (
                <div className="rounded-md border border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.06)] px-3 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">Principal + interest</span>
                    <span className="font-mono tnum">{formatPKR(reqPreview.liabilityTotal)}</span>
                  </div>
                  {reqPreview.wht > 0 && (
                    <div className="mt-1 flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">WHT ({whtPct}% on interest)</span>
                      <span className="font-mono tnum text-[var(--signal-amber)]">−{formatPKR(reqPreview.wht)}</span>
                    </div>
                  )}
                  {reqPreview.deduction > 0 && (
                    <div className="mt-1 flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Deduction</span>
                      <span className="font-mono tnum text-[var(--signal-amber)]">−{formatPKR(reqPreview.deduction)}</span>
                    </div>
                  )}
                  <div className="mt-1.5 flex items-center justify-between gap-3 border-t border-[rgba(240,165,0,0.25)] pt-1.5">
                    <span className="hud-label">PAYOUT TO {reqMode}</span>
                    <span className="font-mono text-sm font-bold tnum text-[var(--gold)]">{formatPKR(reqPreview.payout)}</span>
                  </div>
                </div>
              )}

              {reqZeroPayout && (
                <div className="flex items-start gap-2 rounded-md border border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.07)] px-3 py-2 text-xs font-medium text-[var(--signal-amber)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Deduction exceeds principal + interest − WHT — the payout computes to zero and the request will be rejected. Reduce
                    the deduction.
                  </span>
                </div>
              )}

              <p className="hud-label">NO LEDGER MOVEMENT UNTIL AN APPROVER SIGNS OFF</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setReqOpen(false)} disabled={reqBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitRefundRequest()} disabled={reqBusy || reqZeroPayout}>
              {reqBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Request Refund
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Forfeit confirm */}
      <AlertDialog
        open={!!forfeitTarget}
        onOpenChange={(o) => {
          if (!o) setForfeitReason("");
          if (!o) setForfeitTarget(null);
        }}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Forfeit security deposit?</AlertDialogTitle>
            <AlertDialogDescription>
              {forfeitTarget
                ? `${formatPKR(outstandingOf(forfeitTarget))} from ${forfeitTarget.partyName} will be written off and a FORFEIT voucher posted. The reason is permanently logged. This cannot be undone.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="forfeit-reason">Reason (required)</Label>
            <Input
              id="forfeit-reason"
              placeholder="e.g. Damage to laboratory equipment"
              value={forfeitReason}
              onChange={(e) => setForfeitReason(e.target.value)}
              className="h-9"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-[var(--signal-red)] text-white hover:bg-[var(--signal-red)]/90"
              onClick={(e) => {
                if (!forfeitReason.trim()) {
                  e.preventDefault();
                  toast({
                    variant: "destructive",
                    title: "Reason required",
                    description: "Document why this deposit is being forfeited before posting.",
                  });
                  return;
                }
                void submitForfeit();
              }}
            >
              {forfeitBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Forfeit Deposit
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Notes viewer */}
      <Dialog open={!!notesTarget} onOpenChange={(o) => !o && setNotesTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Deposit Notes</DialogTitle>
            <DialogDescription>
              {notesTarget ? `${notesTarget.partyName} · received ${fmtDate(notesTarget.receivedDate)}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-border bg-white/[0.02] p-3">
            <p className="text-xs leading-relaxed text-foreground/85">{notesTarget?.notes || "No notes recorded."}</p>
          </div>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
