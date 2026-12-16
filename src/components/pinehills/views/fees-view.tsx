"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Banknote,
  BellRing,
  Copy,
  Hourglass,
  Loader2,
  Plus,
  Printer,
  ReceiptText,
  RotateCw,
  Send,
  TrendingUp,
  X,
} from "lucide-react";
import {
  AnimatedNumber,
  EmptyState,
  HudPanel,
  PageHeader,
  StatCard,
  StatusBadge,
  TableSkeleton,
  formatPKR,
} from "@/components/pinehills/kit/core";
import { ExportMenu } from "@/components/pinehills/kit/export-menu";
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
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { usePineHills } from "@/lib/store";
import { canAction } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import {
  ChallanPrintBody,
  PrintDocDialog,
  pkrInWords,
  type ChallanDocData,
} from "@/components/pinehills/kit/print-docs";

/* ------------------------------ types ------------------------------ */

interface FeeHead {
  head: string;
  amount: number;
}

interface ChallanStudent {
  id: string;
  name: string;
  rollNo: string;
  program: string;
  className: string;
  qrToken: string;
  guardianPhone: string | null;
}

interface ChallanVoucher {
  voucherNo: string;
  status: string;
}

interface Challan {
  id: string;
  challanNo: string;
  studentId: string;
  month: number;
  year: number;
  headsJson: string;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: string;
  paidDate: string | null;
  paymentMode: string | null;
  voucherId: string | null;
  student: ChallanStudent;
  voucher: ChallanVoucher | null;
}

interface GenerateResponse {
  created: number;
  skipped: number;
  dueDate: string;
}

interface PayResponse {
  challan: Challan;
  voucher: ChallanVoucher | null;
}

interface ExtraHeadDraft {
  head: string;
  amount: string;
}

interface AgingBucket {
  key: string;
  label: string;
  tone: string;
  count: number;
  amount: number;
}

interface DefaulterRow {
  studentId: string;
  name: string;
  rollNo: string;
  program: string;
  guardianPhone: string;
  total: number;
  oldestDays: number;
  challans: { challanNo: string; month: number; year: number; amount: number; dueDate: string }[];
}

interface ReminderSettings {
  graceDays: number;
  cooldownDays: number;
}

interface ReminderLog {
  id: string;
  studentName: string;
  rollNo: string;
  program: string;
  guardianPhone: string;
  challanCount: number;
  challanNos: string;
  totalAmount: number;
  daysOverdue: number;
  round: number;
  channel: string;
  message: string;
  deliveryStatus: string | null;
  deliveryNote: string | null;
  createdBy: string;
  createdAt: string;
}

interface ReminderStats {
  defaulters: number;
  overdueChallans: number;
  totalOutstanding: number;
  remindersThisWeek: number;
  lastRunAt: string | null;
  lastRunBy: string | null;
}

interface ReminderData {
  settings: ReminderSettings;
  logs: ReminderLog[];
  stats: ReminderStats;
}

interface ReminderSweepCreated {
  studentName: string;
  rollNo: string;
  round: number;
  challanCount: number;
  total: number;
  daysOverdue: number;
  delivery: string;
}

interface ReminderSweepResult {
  created: ReminderSweepCreated[];
  skipped: { studentName: string; reason: string }[];
  settings: ReminderSettings;
  gateway: { mode: string; note: string };
  totalOutstanding: number;
}

const REMINDER_CHANNELS = ["TEXT", "SMS", "WHATSAPP"] as const;

const CHANNEL_CHIP: Record<string, string> = {
  TEXT: "border-border bg-white/5 text-muted-foreground",
  SMS: "border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] text-[var(--signal-cyan)]",
  WHATSAPP: "border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.08)] text-[var(--signal-emerald)]",
};

const DELIVERY_CHIP: Record<string, string> = {
  SANDBOX: "border-border bg-white/5 text-muted-foreground",
  DELIVERED: "border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.08)] text-[var(--signal-emerald)]",
  FAILED: "border-[rgba(255,59,59,0.35)] bg-[rgba(255,59,59,0.12)] text-[var(--signal-red)]",
  QUEUED: "border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.12)] text-[var(--signal-amber)]",
};

/* ----------------------------- helpers ----------------------------- */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const PAYMENT_MODES = ["CASH", "BANK", "CHEQUE", "ONLINE"] as const;
const STATUS_FILTERS = ["ALL", "UNPAID", "PARTIAL", "PAID", "OVERDUE"] as const;

function parseHeads(json: string): FeeHead[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return (parsed as FeeHead[]).filter(
      (h) => h && typeof h.head === "string" && typeof h.amount === "number"
    );
  } catch {
    return [];
  }
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function daysOverdue(dueIso: string, now: Date): number {
  const due = new Date(dueIso);
  due.setHours(0, 0, 0, 0);
  return Math.floor((now.getTime() - due.getTime()) / 86_400_000);
}

function buildReminder(d: DefaulterRow): string {
  const lines = d.challans
    .map((c) => `${c.challanNo} (${new Date(c.year, c.month - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}) ${formatPKR(c.amount)} due ${fmtDate(c.dueDate)}`)
    .join("; ");
  return `Dear Guardian, the following fee challan(s) of ${d.name} (${d.rollNo}, ${d.program}) at Pine Hills INAHS Abbottabad remain unpaid: ${lines}. Total outstanding: ${formatPKR(d.total)}. Kindly clear the dues at the accounts office at your earliest convenience. — Accounts Office, Pine Hills INAHS`;
}

const AGING_TONES: Record<string, string> = {
  "1-30": "bg-[rgba(255,176,32,0.5)]",
  "31-60": "bg-[rgba(255,176,32,0.8)]",
  "61-90": "bg-[rgba(255,107,107,0.75)]",
  "90+": "bg-[var(--signal-red)]",
};

/* ------------------------------ view ------------------------------- */

export function FeesView() {
  const { toast } = useToast();
  const actingUser = usePineHills((s) => s.actingUser);
  const canRetryDelivery = (actingUser?.role ?? "").toUpperCase() !== "VIEWER";
  const canCreateChallans = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "fees", "CREATE");

  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const [challans, setChallans] = useState<Challan[] | null>(null);
  const [loading, setLoading] = useState(true);

  const [genOpen, setGenOpen] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [genMonth, setGenMonth] = useState(String(now.getMonth() + 1));
  const [genYear, setGenYear] = useState(String(now.getFullYear()));
  const [genDueDay, setGenDueDay] = useState("10");
  const [genProgram, setGenProgram] = useState("ALL");
  const [genHostel, setGenHostel] = useState(false);
  const [genHostelFee, setGenHostelFee] = useState("");
  const [genTransport, setGenTransport] = useState(false);
  const [genTransportFee, setGenTransportFee] = useState("");
  const [genExtra, setGenExtra] = useState<ExtraHeadDraft[]>([]);

  const [payTarget, setPayTarget] = useState<Challan | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<string>("CASH");
  const [payRef, setPayRef] = useState("");
  const [payDate, setPayDate] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  const [printChallan, setPrintChallan] = useState<Challan | null>(null);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [copiedRow, setCopiedRow] = useState<string | null>(null);

  /* Reminder Desk scheduler state */
  const [reminders, setReminders] = useState<ReminderData | null>(null);
  const [remindersLoading, setRemindersLoading] = useState(false);
  const [sweepChannel, setSweepChannel] = useState<string>("SMS");
  const [sweepBusy, setSweepBusy] = useState(false);
  const [sweepResult, setSweepResult] = useState<ReminderSweepResult | null>(null);
  const [sweepError, setSweepError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadReminders = useCallback(async () => {
    setRemindersLoading(true);
    try {
      const d = await api<ReminderData>("/api/fees/reminders");
      setReminders(d);
      setSweepResult(null);
      setSweepError(null);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Failed to load reminder desk",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setRemindersLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (reminderOpen) void loadReminders();
  }, [reminderOpen, loadReminders]);

  async function runSweep() {
    setSweepBusy(true);
    setSweepError(null);
    try {
      const d = await api<ReminderSweepResult>("/api/fees/reminders", {
        method: "POST",
        body: JSON.stringify({ channel: sweepChannel }),
      });
      setSweepResult(d);
      const remindedTotal = d.created.reduce((s, c) => s + c.total, 0);
      toast({
        title:
          d.created.length > 0
            ? `Reminded ${d.created.length} student${d.created.length === 1 ? "" : "s"} · ${formatPKR(remindedTotal)}`
            : "All quiet — nothing past the grace period.",
        description:
          d.skipped.length > 0
            ? `${d.skipped.length} skipped (cooldown or already current).`
            : "Message log updated with the sweep.",
      });
      const fresh = await api<ReminderData>("/api/fees/reminders");
      setReminders(fresh);
      /* Keep the aging desk + register in sync with the sweep. */
      void loadUnsettled();
      void load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unexpected error";
      setSweepError(msg);
      toast({ variant: "destructive", title: "Reminder sweep failed", description: msg });
    } finally {
      setSweepBusy(false);
    }
  }

  function copyLogMessage(l: ReminderLog) {
    navigator.clipboard.writeText(l.message).then(() => {
      toast({ title: "Reminder message copied", description: `${l.studentName} · ${l.challanCount} challan(s) · ${formatPKR(l.totalAmount)}` });
    }).catch(() => {
      toast({ variant: "destructive", title: "Clipboard unavailable", description: "Copy the stored message manually from the history row." });
    });
  }

  /* Re-attempt delivery of one stored log through the CURRENT gateway.
     DELIVERED rows never offer the button (no double-send, server refuses). */
  async function retryDelivery(l: ReminderLog) {
    setRetryingId(l.id);
    try {
      const d = await api<{ deliveryStatus: string; deliveryNote: string; previousStatus: string }>(
        `/api/fees/reminders/${l.id}/retry`,
        { method: "POST" }
      );
      toast({
        title: `Delivery ${d.deliveryStatus.toLowerCase()} — ${l.studentName}`,
        description: `${d.previousStatus} → ${d.deliveryStatus} · ${d.deliveryNote}`,
        variant: d.deliveryStatus === "FAILED" ? "destructive" : "default",
      });
      const fresh = await api<ReminderData>("/api/fees/reminders");
      setReminders((prev) => (prev ? { ...fresh, stats: fresh.stats } : fresh));
    } catch (e) {
      toast({ variant: "destructive", title: "Retry refused", description: e instanceof Error ? e.message : "Unexpected error" });
    } finally {
      setRetryingId(null);
    }
  }

  /* All unsettled challans across every period — the aging desk never
     narrows to the register's month filter. Refetchable after a sweep. */
  const [unsettled, setUnsettled] = useState<Challan[]>([]);
  const loadUnsettled = useCallback(async () => {
    try {
      const [u, p, o] = await Promise.all([
        api<{ challans: Challan[] }>("/api/fees/challans?status=UNPAID"),
        api<{ challans: Challan[] }>("/api/fees/challans?status=PARTIAL"),
        api<{ challans: Challan[] }>("/api/fees/challans?status=OVERDUE"),
      ]);
      setUnsettled([...u.challans, ...p.challans, ...o.challans]);
    } catch {
      /* aging desk degrades gracefully */
    }
  }, []);
  useEffect(() => {
    void loadUnsettled();
  }, [loadUnsettled]);

  const yearOptions = useMemo(
    () => [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1],
    []
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("month", month);
      params.set("year", year);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      const d = await api<{ challans: Challan[] }>(`/api/fees/challans?${params.toString()}`);
      setChallans(d.challans ?? []);
    } catch (e) {
      setChallans([]);
      toast({
        variant: "destructive",
        title: "Failed to load challans",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setLoading(false);
    }
  }, [month, year, statusFilter, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const list = challans ?? [];
    const billed = list.reduce((s, c) => s + (c.totalAmount ?? 0), 0);
    const collected = list.reduce((s, c) => s + (c.paidAmount ?? 0), 0);
    const outstanding = billed - collected;
    const overdueCount = list.filter((c) => c.status === "OVERDUE").length;
    const rate = billed > 0 ? Math.round((collected / billed) * 100) : 0;
    return { billed, collected, outstanding, overdueCount, rate };
  }, [challans]);

  const programs = useMemo(() => {
    const set = new Set<string>();
    (challans ?? []).forEach((c) => {
      if (c.student?.program) set.add(c.student.program);
    });
    return Array.from(set).sort();
  }, [challans]);

  function resetGenerateForm() {
    const n = new Date();
    setGenMonth(String(n.getMonth() + 1));
    setGenYear(String(n.getFullYear()));
    setGenDueDay("10");
    setGenProgram("ALL");
    setGenHostel(false);
    setGenHostelFee("");
    setGenTransport(false);
    setGenTransportFee("");
    setGenExtra([]);
  }

  function openGenerate() {
    resetGenerateForm();
    setGenOpen(true);
  }

  function openPay(c: Challan) {
    setPayTarget(c);
    setPayAmount(String(Math.max(c.totalAmount - c.paidAmount, 0)));
    setPayMode("CASH");
    setPayRef("");
    setPayDate(new Date().toISOString().slice(0, 10));
  }

  async function submitGenerate() {
    setGenBusy(true);
    try {
      const d = await api<GenerateResponse>("/api/fees/challans", {
        method: "POST",
        body: JSON.stringify({
          month: Number(genMonth),
          year: Number(genYear),
          dueDay: Number(genDueDay) || 10,
          program: genProgram === "ALL" ? "" : genProgram,
          includeHostel: genHostel,
          includeTransport: genTransport,
          hostelFee: Number(genHostelFee) || 0,
          transportFee: Number(genTransportFee) || 0,
          extraHeads: genExtra
            .filter((h) => h.head.trim() !== "")
            .map((h) => ({ head: h.head.trim(), amount: Number(h.amount) || 0 })),
        }),
      });
      toast({
        title: "Monthly challans generated",
        description: `${d.created} created · ${d.skipped} skipped · due ${fmtDate(d.dueDate)}`,
      });
      setGenOpen(false);
      resetGenerateForm();
      void load();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Generation failed",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setGenBusy(false);
    }
  }

  async function submitPay() {
    if (!payTarget) return;
    setPayBusy(true);
    try {
      const d = await api<PayResponse>(`/api/fees/challans/${payTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          amount: Number(payAmount) || undefined,
          paymentMode: payMode,
          date: payDate || undefined,
          reference: payRef.trim() || undefined,
        }),
      });
      toast({
        title: d.voucher ? `Receipt ${d.voucher.voucherNo} posted` : "Payment recorded",
        description: `${payTarget.challanNo} · ${payTarget.student.name} · ${formatPKR(Number(payAmount) || 0)} via ${payMode}`,
      });
      setPayTarget(null);
      void load();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Payment failed",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setPayBusy(false);
    }
  }

  const list = challans ?? [];
  const today = startOfToday();

  /* Aging buckets from all unsettled challans, oldest-first awareness. */
  const aging = useMemo(() => {
    const now = new Date();
    const buckets: AgingBucket[] = [
      { key: "1-30", label: "1–30 days", tone: AGING_TONES["1-30"], count: 0, amount: 0 },
      { key: "31-60", label: "31–60 days", tone: AGING_TONES["31-60"], count: 0, amount: 0 },
      { key: "61-90", label: "61–90 days", tone: AGING_TONES["61-90"], count: 0, amount: 0 },
      { key: "90+", label: "90+ days", tone: AGING_TONES["90+"], count: 0, amount: 0 },
    ];
    const byStudent = new Map<string, DefaulterRow>();
    for (const c of unsettled) {
      const outstanding = c.totalAmount - c.paidAmount;
      if (outstanding <= 0) continue;
      const days = daysOverdue(c.dueDate, now);
      if (days <= 0) continue; // not yet due — not a defaulter
      const bucket = days <= 30 ? buckets[0] : days <= 60 ? buckets[1] : days <= 90 ? buckets[2] : buckets[3];
      bucket.count += 1;
      bucket.amount += outstanding;
      const sid = c.studentId;
      const fallback: DefaulterRow = {
        studentId: sid, name: c.student?.name ?? "—", rollNo: c.student?.rollNo ?? "—",
        program: c.student?.program ?? "", guardianPhone: c.student?.guardianPhone ?? "",
        total: 0, oldestDays: 0, challans: [],
      };
      const row = byStudent.get(sid) ?? fallback;
      row.total += outstanding;
      row.oldestDays = Math.max(row.oldestDays, days);
      row.challans.push({ challanNo: c.challanNo, month: c.month, year: c.year, amount: outstanding, dueDate: c.dueDate });
      byStudent.set(sid, row);
    }
    const defaulters = Array.from(byStudent.values()).sort((a, b) => b.oldestDays - a.oldestDays);
    const total = buckets.reduce((s, b) => s + b.amount, 0);
    return { buckets, defaulters, total };
  }, [unsettled]);

  function copyReminder(d: DefaulterRow) {
    const text = buildReminder(d);
    navigator.clipboard.writeText(text).then(() => {
      setCopiedRow(d.studentId);
      setTimeout(() => setCopiedRow(null), 1800);
      toast({ title: "Reminder copied", description: `${d.name} · ${d.challans.length} challan(s) · ${formatPKR(d.total)}` });
    }).catch(() => {
      toast({ variant: "destructive", title: "Clipboard unavailable", description: "Copy the reminder text manually from the dialog." });
    });
  }

  const challanDocData: ChallanDocData | null = printChallan
    ? {
        challanNo: printChallan.challanNo,
        month: printChallan.month,
        year: printChallan.year,
        headsJson: printChallan.headsJson,
        totalAmount: printChallan.totalAmount,
        paidAmount: printChallan.paidAmount,
        dueDate: printChallan.dueDate,
        status: printChallan.status,
        paidDate: printChallan.paidDate,
        paymentMode: printChallan.paymentMode,
        voucherId: printChallan.voucherId,
        student: {
          name: printChallan.student?.name ?? "—",
          rollNo: printChallan.student?.rollNo ?? "—",
          program: printChallan.student?.program ?? "",
          className: printChallan.student?.className ?? null,
          guardianPhone: printChallan.student?.guardianPhone ?? null,
        },
        studentQrToken: printChallan.student?.qrToken ?? null,
      }
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <PageHeader
        kicker="INCOME ENGINE"
        title="Fee Challans"
        subtitle="Generate monthly challans, record collections, and every payment posts a hash-chained receipt voucher automatically."
        actions={
          <>
            <ExportMenu type="challans" label="Fee Challan Register" />
            <Button onClick={openGenerate}>
              <Plus className="h-3.5 w-3.5" /> Generate Monthly Challans
            </Button>
          </>
        }
      />

      {/* Register controls */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2">
          <span className="hud-label">PERIOD</span>
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger className="h-9 w-36 text-xs">
              <SelectValue placeholder="Month" />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m, i) => (
                <SelectItem key={m} value={String(i + 1)}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger className="h-9 w-24 text-xs">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Separator orientation="vertical" className="h-6" />
        <div className="flex items-center gap-2">
          <span className="hud-label">STATUS</span>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-32 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s === "ALL" ? "All statuses" : s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Billed" value={stats.billed} money tone="default" icon={<ReceiptText className="h-4 w-4" />} sub={`${list.length} challans · ${MONTHS[Number(month) - 1]} ${year}`} delay={0} />
        <StatCard label="Collected" value={stats.collected} money tone="emerald" icon={<Banknote className="h-4 w-4" />} sub="Posted receipt vouchers" delay={0.05} />
        <StatCard label="Outstanding" value={stats.outstanding} money tone="amber" icon={<Hourglass className="h-4 w-4" />} sub="Awaiting collection" delay={0.1} />
        <StatCard label="Overdue" value={stats.overdueCount} tone="red" icon={<AlertTriangle className="h-4 w-4" />} sub="Challans past due date" delay={0.15} />
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="col-span-2 lg:col-span-1"
        >
          <HudPanel glow className="relative flex h-full flex-col justify-between overflow-hidden p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="hud-label">COLLECTION RATE</span>
              <TrendingUp className="h-4 w-4 text-muted-foreground/70" />
            </div>
            <div className="mt-2">
              <span className="font-mono text-xl font-semibold tracking-tight tnum text-[var(--signal-emerald)] sm:text-2xl">
                <AnimatedNumber value={stats.rate} format={(n) => `${Math.round(n)}%`} />
              </span>
            </div>
            <Progress value={Math.min(stats.rate, 100)} className="mt-3 h-1 bg-white/8 [&>div]:bg-[var(--signal-emerald)]" />
            <p className="mt-2 text-xs text-muted-foreground">Collected vs billed this period</p>
          </HudPanel>
        </motion.div>
      </div>

      {/* Defaulter aging & follow-up */}
      <HudPanel className="mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Defaulter Aging & Follow-up</p>
            <p className="hud-label mt-0.5">ALL PERIODS · UNSETTLED CHALLANS PAST DUE DATE</p>
          </div>
          <div className="flex items-center gap-2">
            {aging.defaulters.length > 0 && (
              <span className="font-mono text-[10px] text-muted-foreground tnum">
                {aging.defaulters.length} DEFAULTERS · {formatPKR(aging.total)} OVERDUE
              </span>
            )}
            <Button
              variant="outline"
              className="h-9 text-xs"
              disabled={aging.defaulters.length === 0}
              onClick={() => setReminderOpen(true)}
            >
              <BellRing className="h-3.5 w-3.5" /> Reminder Desk
            </Button>
          </div>
        </div>
        {aging.defaulters.length === 0 ? (
          <div className="px-4 py-5">
            <p className="text-xs text-muted-foreground">
              No overdue challans right now — every unsettled challan is still within its due date.
            </p>
          </div>
        ) : (
          <div className="px-4 py-4">
            {/* segmented aging bar */}
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/5">
              {aging.buckets.map((b) =>
                b.amount > 0 ? (
                  <div
                    key={b.key}
                    className={cn("h-full", b.tone)}
                    style={{ width: `${Math.max((b.amount / aging.total) * 100, 2)}%` }}
                    title={`${b.label}: ${formatPKR(b.amount)}`}
                  />
                ) : null
              )}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {aging.buckets.map((b) => (
                <div key={b.key} className="rounded-lg border border-border bg-white/[0.02] px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <span className={cn("h-2 w-2 rounded-full", b.tone)} />
                    <span className="hud-label">{b.label}</span>
                  </div>
                  <p className="mt-1 font-mono text-sm font-semibold tnum">{formatPKR(b.amount)}</p>
                  <p className="hud-label mt-0.5">{b.count} CHALLAN{b.count === 1 ? "" : "S"}</p>
                </div>
              ))}
            </div>
            {aging.defaulters.slice(0, 4).map((d) => (
              <div key={d.studentId} className="mt-2 flex items-center justify-between rounded-lg border border-border/70 bg-white/[0.015] px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium">
                    {d.name}
                    <span className="ml-2 font-mono text-[10px] text-muted-foreground">{d.rollNo}</span>
                  </p>
                  <p className="hud-label mt-0.5">OLDEST DUE {d.oldestDays} DAYS · {d.challans.length} CHALLAN{d.challans.length === 1 ? "" : "S"}</p>
                </div>
                <span className={cn(
                  "shrink-0 font-mono text-xs font-semibold tnum",
                  d.oldestDays > 90 ? "text-[var(--signal-red)]" : "text-[var(--signal-amber)]"
                )}>
                  {formatPKR(d.total)}
                </span>
              </div>
            ))}
            {aging.defaulters.length > 4 && (
              <p className="mt-2 text-[10px] text-muted-foreground">
                + {aging.defaulters.length - 4} more in the Reminder Desk
              </p>
            )}
          </div>
        )}
      </HudPanel>

      {/* Register table */}
      <HudPanel className="mt-4 overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Challan Register</p>
            <p className="hud-label mt-0.5">{MONTHS[Number(month) - 1]} {year} · {statusFilter === "ALL" ? "ALL STATUSES" : statusFilter}</p>
          </div>
          <span className="font-mono text-[10px] text-muted-foreground tnum">{list.length} RECORDS</span>
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<ReceiptText className="h-6 w-6" />}
            title="No challans for this period"
            message="Generate the monthly run to bill every active student — tuition, hostel, transport and any extra heads, each challan linked to its receipt voucher on payment."
            action={
              canCreateChallans ? (
                <Button onClick={openGenerate}>
                  <Plus className="h-3.5 w-3.5" /> Generate Monthly Challans
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="hud-label">Challan No</TableHead>
                  <TableHead className="hud-label">Student</TableHead>
                  <TableHead className="hud-label">Month</TableHead>
                  <TableHead className="hud-label">Heads</TableHead>
                  <TableHead className="hud-label">Due Date</TableHead>
                  <TableHead className="hud-label text-right">Amount</TableHead>
                  <TableHead className="hud-label text-right">Paid</TableHead>
                  <TableHead className="hud-label">Status</TableHead>
                  <TableHead className="hud-label">Receipt Voucher</TableHead>
                  <TableHead className="hud-label text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((c) => {
                  const heads = parseHeads(c.headsJson);
                  const due = new Date(c.dueDate);
                  const isOverdue = c.status !== "PAID" && c.status !== "WAIVED" && due < today;
                  const settled = c.status === "PAID" || c.status === "WAIVED";
                  return (
                    <TableRow key={c.id} className="hud-row border-border/50">
                      <TableCell className="font-mono text-xs font-semibold">{c.challanNo}</TableCell>
                      <TableCell>
                        <p className="text-xs font-medium">{c.student?.name ?? "—"}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                          {c.student?.rollNo ?? "—"}
                          {c.student?.program ? ` · ${c.student.program}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {MONTHS[(c.month ?? 1) - 1]?.slice(0, 3)} {c.year}
                      </TableCell>
                      <TableCell>
                        <div className="flex max-w-44 flex-wrap gap-1">
                          {heads.slice(0, 3).map((h) => (
                            <span key={h.head} className="rounded border border-border bg-white/5 px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground">
                              {h.head} {formatPKR(h.amount)}
                            </span>
                          ))}
                          {heads.length > 3 && (
                            <span className="rounded border border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.08)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--gold)]">
                              +{heads.length - 3}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className={cn("font-mono text-xs", isOverdue && "font-semibold text-[var(--signal-red)]")}>
                          {fmtDate(c.dueDate)}
                        </span>
                        {isOverdue && <p className="hud-label mt-0.5 text-[var(--signal-red)]">PAST DUE</p>}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold tnum">{formatPKR(c.totalAmount)}</TableCell>
                      <TableCell className="text-right font-mono text-xs tnum text-[var(--signal-emerald)]">{formatPKR(c.paidAmount)}</TableCell>
                      <TableCell>
                        <StatusBadge status={c.status} />
                      </TableCell>
                      <TableCell>
                        {c.voucher ? (
                          <div className="flex flex-col items-start gap-1">
                            <span className="font-mono text-[11px]">{c.voucher.voucherNo}</span>
                            <StatusBadge status={c.voucher.status} className="px-1.5 py-0 text-[8.5px]" />
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 shrink-0"
                            title="Print challan slip"
                            onClick={() => setPrintChallan(c)}
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            className="h-9 text-xs"
                            disabled={settled}
                            onClick={() => openPay(c)}
                          >
                            <Banknote className="h-3.5 w-3.5" /> Record Payment
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </HudPanel>

      {/* Generate dialog */}
      <Dialog
        open={genOpen}
        onOpenChange={(o) => {
          if (!o) resetGenerateForm();
          setGenOpen(o);
        }}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Generate Monthly Challans</DialogTitle>
            <DialogDescription>
              Batch-bills every active student for the selected month. Already-billed students are skipped automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-1">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="gen-month">Billing month</Label>
                <Select value={genMonth} onValueChange={setGenMonth}>
                  <SelectTrigger id="gen-month" className="w-full text-xs">
                    <SelectValue placeholder="Month" />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m, i) => (
                      <SelectItem key={m} value={String(i + 1)}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="gen-year">Year</Label>
                <Select value={genYear} onValueChange={setGenYear}>
                  <SelectTrigger id="gen-year" className="w-full text-xs">
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent>
                    {yearOptions.map((y) => (
                      <SelectItem key={y} value={String(y)}>
                        {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="gen-due-day">Due day</Label>
                <Input
                  id="gen-due-day"
                  type="number"
                  min={1}
                  max={28}
                  value={genDueDay}
                  onChange={(e) => setGenDueDay(e.target.value)}
                  className="h-9"
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="gen-program">Program</Label>
              <Select value={genProgram} onValueChange={setGenProgram}>
                <SelectTrigger id="gen-program" className="w-full text-xs">
                  <SelectValue placeholder="All programs" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All programs</SelectItem>
                  {programs.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="hud-label">LEAVE ON ALL PROGRAMS TO BILL THE ENTIRE INSTITUTE</p>
            </div>

            <Separator />

            <div className="space-y-2">
              <p className="hud-label">OPTIONAL HEADS</p>
              <div className="flex items-center justify-between rounded-lg border border-border bg-white/[0.02] px-3 py-2.5">
                <div>
                  <p className="text-xs font-medium">Include Hostel Fee</p>
                  <p className="hud-label mt-0.5">BILLED TO HOSTEL RESIDENTS</p>
                </div>
                <div className="flex items-center gap-2">
                  {genHostel && (
                    <Input
                      type="number"
                      min={0}
                      placeholder="Rs"
                      value={genHostelFee}
                      onChange={(e) => setGenHostelFee(e.target.value)}
                      className="h-9 w-28 text-xs"
                    />
                  )}
                  <Switch checked={genHostel} onCheckedChange={setGenHostel} />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border bg-white/[0.02] px-3 py-2.5">
                <div>
                  <p className="text-xs font-medium">Include Transport Fee</p>
                  <p className="hud-label mt-0.5">BILLED TO TRANSPORT USERS</p>
                </div>
                <div className="flex items-center gap-2">
                  {genTransport && (
                    <Input
                      type="number"
                      min={0}
                      placeholder="Rs"
                      value={genTransportFee}
                      onChange={(e) => setGenTransportFee(e.target.value)}
                      className="h-9 w-28 text-xs"
                    />
                  )}
                  <Switch checked={genTransport} onCheckedChange={setGenTransport} />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="hud-label">EXTRA HEADS</p>
              {genExtra.map((h, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input
                    placeholder="Head name (e.g. Lab Fee)"
                    value={h.head}
                    onChange={(e) =>
                      setGenExtra((prev) => prev.map((x, j) => (j === i ? { ...x, head: e.target.value } : x)))
                    }
                    className="h-9 flex-1 text-xs"
                  />
                  <Input
                    type="number"
                    min={0}
                    placeholder="Amount"
                    value={h.amount}
                    onChange={(e) =>
                      setGenExtra((prev) => prev.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))
                    }
                    className="h-9 w-28 text-xs"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 text-muted-foreground hover:text-[var(--signal-red)]"
                    onClick={() => setGenExtra((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                className="h-9 text-xs"
                onClick={() => setGenExtra((prev) => [...prev, { head: "", amount: "" }])}
              >
                <Plus className="h-3.5 w-3.5" /> Add Head
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setGenOpen(false)} disabled={genBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitGenerate()} disabled={genBusy}>
              {genBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Generate Challans
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Record payment dialog */}
      <Dialog open={!!payTarget} onOpenChange={(o) => !o && setPayTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              {payTarget ? `${payTarget.challanNo} · ${payTarget.student.name}` : ""}
            </DialogDescription>
          </DialogHeader>
          {payTarget && (
            <div className="space-y-4 py-1">
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-white/[0.02] p-3 text-center">
                <div>
                  <p className="hud-label">TOTAL</p>
                  <p className="mt-1 font-mono text-xs font-semibold tnum">{formatPKR(payTarget.totalAmount)}</p>
                </div>
                <div>
                  <p className="hud-label">PAID</p>
                  <p className="mt-1 font-mono text-xs tnum text-[var(--signal-emerald)]">{formatPKR(payTarget.paidAmount)}</p>
                </div>
                <div>
                  <p className="hud-label">OUTSTANDING</p>
                  <p className="mt-1 font-mono text-xs tnum text-[var(--signal-amber)]">
                    {formatPKR(Math.max(payTarget.totalAmount - payTarget.paidAmount, 0))}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="pay-amount">Amount</Label>
                  <Input
                    id="pay-amount"
                    type="number"
                    min={0}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="h-9"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="pay-mode">Payment mode</Label>
                  <Select value={payMode} onValueChange={setPayMode}>
                    <SelectTrigger id="pay-mode" className="w-full text-xs">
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
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="pay-date">Payment date</Label>
                  <Input
                    id="pay-date"
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="pay-ref">Reference</Label>
                  <Input
                    id="pay-ref"
                    placeholder="Cheque no / txn id"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="h-9"
                  />
                </div>
              </div>
              <p className="hud-label">A HASH-CHAINED RECEIPT VOUCHER IS POSTED AUTOMATICALLY</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setPayTarget(null)} disabled={payBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitPay()} disabled={payBusy}>
              {payBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Post Receipt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Challan print dialog */}
      <PrintDocDialog
        open={!!printChallan}
        onOpenChange={(o) => { if (!o) setPrintChallan(null); }}
        title="Print Fee Challan"
        description="Three-copy bank slip (Bank / Institute / Student) with QR verification. Print at 100% scale for filing."
        docTitle="Fee Challan"
        docNo={printChallan?.challanNo ?? ""}
        fileName={printChallan ? `${printChallan.challanNo}-challan` : "challan"}
        ready={!!challanDocData}
      >
        {challanDocData && <ChallanPrintBody open={!!printChallan} challan={challanDocData} />}
      </PrintDocDialog>

      {/* Reminder desk — live scheduler */}
      <Dialog open={reminderOpen} onOpenChange={setReminderOpen}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Reminder Desk</DialogTitle>
            <DialogDescription>
              Sweep defaulters past the grace period, log every guardian message verbatim, and re-run safely within the cooldown.
              {aging.defaulters.length > 0 ? ` ${aging.defaulters.length} defaulter(s) · ${formatPKR(aging.total)} overdue.` : ""}
            </DialogDescription>
          </DialogHeader>

          {remindersLoading || !reminders ? (
            <TableSkeleton rows={4} cols={4} />
          ) : (
            <div className="space-y-4">
              {/* mini-stats header */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-lg border border-border bg-white/[0.02] px-3 py-2">
                  <p className="hud-label">Defaulters</p>
                  <p className="mt-1 font-mono text-lg font-semibold tnum">{reminders.stats.defaulters}</p>
                </div>
                <div className="rounded-lg border border-border bg-white/[0.02] px-3 py-2">
                  <p className="hud-label">Outstanding</p>
                  <p className="mt-1 font-mono text-lg font-semibold tnum text-[var(--signal-amber)]">
                    {formatPKR(reminders.stats.totalOutstanding)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-white/[0.02] px-3 py-2">
                  <p className="hud-label">Sent this week</p>
                  <p className="mt-1 font-mono text-lg font-semibold tnum">{reminders.stats.remindersThisWeek}</p>
                </div>
                <div className="rounded-lg border border-border bg-white/[0.02] px-3 py-2">
                  <p className="hud-label">Last run</p>
                  <p className="mt-1 font-mono text-xs font-semibold tnum">
                    {reminders.stats.lastRunAt
                      ? `${fmtDate(reminders.stats.lastRunAt)} ${new Date(reminders.stats.lastRunAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
                      : "—"}
                  </p>
                  <p className="text-[10px] text-muted-foreground">{reminders.stats.lastRunBy ?? "not run yet"}</p>
                </div>
              </div>

              {/* settings chips + sweep controls */}
              <div className="flex flex-wrap items-center gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="cursor-help rounded-full border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[var(--signal-cyan)]">
                      Grace {reminders.settings.graceDays}d
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>Configurable in Settings.</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="cursor-help rounded-full border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[var(--signal-cyan)]">
                      Cooldown {reminders.settings.cooldownDays}d
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>Configurable in Settings.</TooltipContent>
                </Tooltip>
                <div className="ml-auto flex items-center gap-2">
                  <Select value={sweepChannel} onValueChange={setSweepChannel}>
                    <SelectTrigger className="h-9 w-36 text-xs" aria-label="Reminder channel">
                      <SelectValue placeholder="Channel" />
                    </SelectTrigger>
                    <SelectContent>
                      {REMINDER_CHANNELS.map((ch) => (
                        <SelectItem key={ch} value={ch}>
                          {ch}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button onClick={() => void runSweep()} disabled={sweepBusy}>
                    {sweepBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    Run sweep now
                  </Button>
                </div>
              </div>

              {sweepError && (
                <div className="flex items-start gap-2 rounded-md border border-[rgba(255,59,59,0.35)] bg-[rgba(255,59,59,0.07)] px-3 py-2 text-xs text-[var(--signal-red)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{sweepError}</span>
                </div>
              )}

              {/* sweep result strip */}
              {sweepResult && (
                <div className="rounded-md border border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.05)] px-3 py-2.5">
                  <p className="flex items-center gap-2 text-xs font-semibold text-[var(--signal-emerald)]">
                    <BellRing className="h-3.5 w-3.5 shrink-0" />
                    {sweepResult.created.length > 0
                      ? `Reminded ${sweepResult.created.length} student${sweepResult.created.length === 1 ? "" : "s"} · ${formatPKR(
                          sweepResult.created.reduce((s, c) => s + c.total, 0)
                        )}`
                      : "All quiet — nothing past the grace period."}
                  </p>
                  {sweepResult.created.length > 0 && (
                    <div className="mt-1.5 space-y-0.5">
                      {sweepResult.created.map((c) => (
                        <div key={`${c.rollNo}-${c.round}`} className="flex items-center gap-2 pl-5 text-[11px]">
                          <span className="min-w-0 flex-1 truncate text-foreground/85">
                            {c.studentName}
                            <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">{c.rollNo}</span>
                          </span>
                          <span className="shrink-0 rounded border border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.08)] px-1 py-0 font-mono text-[9px] text-[var(--gold)]">
                            R{c.round}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 rounded border px-1 py-0 font-mono text-[9px] tracking-wider",
                              DELIVERY_CHIP[c.delivery] ?? DELIVERY_CHIP.SANDBOX
                            )}
                          >
                            {c.delivery}
                          </span>
                          <span className="w-14 shrink-0 text-right font-mono text-muted-foreground tnum">{c.daysOverdue}d</span>
                          <span className="w-20 shrink-0 text-right font-mono font-semibold tnum">{formatPKR(c.total)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {sweepResult.skipped.length > 0 && (
                    <div className="mt-1.5 space-y-0.5">
                      {sweepResult.skipped.map((s) => (
                        <div key={s.studentName} className="flex items-center gap-2 pl-5 text-[11px] text-muted-foreground">
                          <span className="min-w-0 flex-1 truncate">{s.studentName}</span>
                          <span className="shrink-0">{s.reason}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {sweepResult.gateway?.note && (
                    <p className="mt-1.5 pl-5 font-mono text-[9.5px] uppercase tracking-wider text-muted-foreground">
                      Gateway {sweepResult.gateway.mode} · {sweepResult.gateway.note}
                    </p>
                  )}
                </div>
              )}

              {/* message history */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="text-sm font-semibold">Message history</p>
                  <span className="hud-label">{reminders.logs.length} LOGGED</span>
                </div>
                <div className="max-h-72 overflow-auto rounded-lg border border-border">
                  {reminders.logs.length === 0 ? (
                    <p className="px-3 py-4 text-center text-[11px] text-muted-foreground">
                      No reminders sent yet — run the first sweep above.
                    </p>
                  ) : (
                    <Table className="text-xs">
                      <TableHeader>
                        <TableRow className="border-border/60 hover:bg-transparent">
                          <TableHead className="hud-label">Student</TableHead>
                          <TableHead className="hud-label">Round</TableHead>
                          <TableHead className="hud-label text-right">Challans</TableHead>
                          <TableHead className="hud-label text-right">Overdue</TableHead>
                          <TableHead className="hud-label text-right">Amount</TableHead>
                          <TableHead className="hud-label">Channel</TableHead>
                          <TableHead className="hud-label">Delivery</TableHead>
                          <TableHead className="hud-label">When</TableHead>
                          <TableHead className="hud-label text-right">Msg</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {reminders.logs.map((l) => (
                          <TableRow key={l.id} className="hud-row border-border/50">
                            <TableCell>
                              <p className="max-w-[140px] truncate text-xs font-medium" title={l.studentName}>
                                {l.studentName}
                              </p>
                              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{l.rollNo}</p>
                            </TableCell>
                            <TableCell>
                              <span className="rounded border border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.08)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--gold)]">
                                R{l.round}
                              </span>
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tnum">{l.challanCount}</TableCell>
                            <TableCell
                              className={cn(
                                "text-right font-mono text-xs tnum",
                                l.daysOverdue > 30 ? "text-[var(--signal-red)]" : "text-[var(--signal-amber)]"
                              )}
                            >
                              {l.daysOverdue}d
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs font-semibold tnum">{formatPKR(l.totalAmount)}</TableCell>
                            <TableCell>
                              <span
                                className={cn(
                                  "rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wider",
                                  CHANNEL_CHIP[l.channel] ?? CHANNEL_CHIP.TEXT
                                )}
                              >
                                {l.channel}
                              </span>
                            </TableCell>
                            <TableCell>
                              {l.deliveryStatus ? (
                                <div className="flex items-center gap-1.5">
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span
                                        className={cn(
                                          "inline-block cursor-help rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wider",
                                          DELIVERY_CHIP[l.deliveryStatus] ?? DELIVERY_CHIP.SANDBOX
                                        )}
                                      >
                                        {l.deliveryStatus}
                                      </span>
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-64">
                                      <span className="block text-[10px] leading-snug">{l.deliveryNote ?? l.deliveryStatus}</span>
                                    </TooltipContent>
                                  </Tooltip>
                                  {l.deliveryStatus !== "DELIVERED" && (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="retry-btn h-6 w-6 text-muted-foreground hover:text-[var(--gold)]"
                                          disabled={!canRetryDelivery || retryingId === l.id}
                                          aria-label={`Retry delivery for ${l.studentName}`}
                                          onClick={() => void retryDelivery(l)}
                                        >
                                          {retryingId === l.id ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                          ) : (
                                            <RotateCw className="h-3 w-3" />
                                          )}
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent className="max-w-56">
                                        <span className="block text-[10px] leading-snug">
                                          {canRetryDelivery
                                            ? "Re-attempt delivery through the current gateway"
                                            : "Viewers cannot retry deliveries"}
                                        </span>
                                      </TooltipContent>
                                    </Tooltip>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-[9px] text-muted-foreground">LEGACY</span>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="retry-btn h-6 w-6 text-muted-foreground hover:text-[var(--gold)]"
                                        disabled={!canRetryDelivery || retryingId === l.id}
                                        aria-label={`Deliver legacy reminder for ${l.studentName}`}
                                        onClick={() => void retryDelivery(l)}
                                      >
                                        {retryingId === l.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCw className="h-3 w-3" />}
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-56">
                                      <span className="block text-[10px] leading-snug">
                                        {canRetryDelivery
                                          ? "Pre-gateway log — deliver through the current gateway"
                                          : "Viewers cannot retry deliveries"}
                                      </span>
                                    </TooltipContent>
                                  </Tooltip>
                                </div>
                              )}
                            </TableCell>
                            <TableCell>
                              <span className="font-mono text-[11px] text-muted-foreground">{fmtDate(l.createdAt)}</span>
                              <span className="block text-[9.5px] text-muted-foreground">
                                {new Date(l.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-muted-foreground hover:text-[var(--gold)]"
                                    aria-label={`Copy stored reminder message for ${l.studentName}`}
                                    onClick={() => copyLogMessage(l)}
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Copy the stored message verbatim</TooltipContent>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </div>

              {/* manual fallback — one guardian at a time */}
              {aging.defaulters.length > 0 && (
                <div>
                  <p className="hud-label mb-1.5">COPY MANUALLY · OLDEST DUES FIRST</p>
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {aging.defaulters.map((d) => (
                      <div key={d.studentId} className="rounded-lg border border-border bg-white/[0.02] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold">{d.name}</p>
                            <p className="hud-label mt-0.5">
                              {d.rollNo} · {d.program || "—"}
                              {d.guardianPhone ? ` · ${d.guardianPhone}` : ""} · OVERDUE {d.oldestDays} DAYS
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <span className="font-mono text-sm font-semibold tnum text-[var(--signal-amber)]">{formatPKR(d.total)}</span>
                            <Button variant="outline" className="h-8 text-xs" onClick={() => copyReminder(d)}>
                              <Copy className="h-3 w-3" /> {copiedRow === d.studentId ? "Copied" : "Copy SMS"}
                            </Button>
                          </div>
                        </div>
                        <p className="mt-2 line-clamp-2 rounded-md border border-border/60 bg-black/20 p-2 text-[10.5px] leading-relaxed text-muted-foreground">
                          {buildReminder(d)}
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[10px] text-muted-foreground">
                    Amounts in words, where needed: {pkrInWords(aging.total)}
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
