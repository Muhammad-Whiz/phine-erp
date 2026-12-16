"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { usePineHills } from "@/lib/store";
import { canAction } from "@/lib/permissions";
import {
  AlertTriangle,
  Banknote,
  Building2,
  CalendarClock,
  FileText,
  FileWarning,
  Loader2,
  Plus,
  RefreshCw,
  Repeat,
  ScanLine,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  EmptyState,
  HudPanel,
  PageHeader,
  StatCard,
  StatusBadge,
  TableSkeleton,
  formatPKR,
  formatPKRCompact,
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/* ------------------------------ types ------------------------------ */

interface Vendor {
  id: string;
  name: string;
  category: string;
}

interface Account {
  id: string;
  code: string;
  name: string;
  type: string;
  isBank: boolean;
  isCash: boolean;
}

interface BillVoucher {
  voucherNo: string;
  status: string;
}

interface Bill {
  id: string;
  vendorId: string | null;
  accountId: string;
  title: string;
  billNo: string | null;
  amount: number;
  paidAmount: number;
  billDate: string;
  dueDate: string;
  meterReading: string | null;
  recurring: string;
  status: string;
  attachmentUrl: string | null;
  ocrJson: string | null;
  voucherId: string | null;
  vendor: { id: string; name: string } | null;
  account: { code: string; name: string };
  voucher: BillVoucher | null;
}

interface OcrExtracted {
  vendor: string | null;
  billNo: string | null;
  amount: number | null;
  billDate: string | null;
  dueDate: string | null;
  meterReading: string | null;
  category: string | null;
}

interface Renewal {
  id: string;
  name: string;
  vendor: string;
  category: string | null;
  amount: number;
  frequency: string;
  nextDue: string;
  status: string;
  lastPaidAt: string | null;
  account: { code: string; name: string } | null;
  voucherId: string | null;
}

/* ----------------------------- helpers ----------------------------- */

const PAYMENT_MODES = ["CASH", "BANK", "CHEQUE", "ONLINE"] as const;
const FREQUENCIES = ["MONTHLY", "QUARTERLY", "YEARLY"] as const;
const RECURRING_OPTIONS = ["NONE", "MONTHLY", "QUARTERLY", "YEARLY"] as const;

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/* ------------------------------ view ------------------------------- */

export function ExpensesView() {
  const { toast } = useToast();
  const actingUser = usePineHills((s) => s.actingUser);
  const canCreateExpense = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "expenses", "CREATE");

  const [tab, setTab] = useState<string>("bills");
  const [loading, setLoading] = useState(true);

  const [bills, setBills] = useState<Bill[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [renewals, setRenewals] = useState<Renewal[]>([]);

  /* New bill dialog */
  const [billOpen, setBillOpen] = useState(false);
  const [billBusy, setBillBusy] = useState(false);
  const [bTitle, setBTitle] = useState("");
  const [bBillNo, setBBillNo] = useState("");
  const [bVendorId, setBVendorId] = useState("NONE");
  const [bAccountId, setBAccountId] = useState("");
  const [bAmount, setBAmount] = useState("");
  const [bBillDate, setBBillDate] = useState("");
  const [bDueDate, setBDueDate] = useState("");
  const [bMeter, setBMeter] = useState("");
  const [bRecurring, setBRecurring] = useState<string>("NONE");
  const [scanFile, setScanFile] = useState<File | null>(null);
  const [scanPreview, setScanPreview] = useState<string | null>(null);
  const [scanVendor, setScanVendor] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /* New vendor dialog */
  const [vendorOpen, setVendorOpen] = useState(false);
  const [vendorBusy, setVendorBusy] = useState(false);
  const [vName, setVName] = useState("");
  const [vCategory, setVCategory] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vNtn, setVNtn] = useState("");
  const [vIban, setVIban] = useState("");
  const [vAddress, setVAddress] = useState("");

  /* Pay bill dialog */
  const [payTarget, setPayTarget] = useState<Bill | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<string>("BANK");
  const [payRef, setPayRef] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  /* Approval threshold (fetched once from settings — mirrors the vouchers-view pattern) */
  const [threshold, setThreshold] = useState<number | null>(null);
  const thresholdFetched = useRef(false);

  useEffect(() => {
    if (thresholdFetched.current) return;
    thresholdFetched.current = true;
    api<{ settings: { key: string; value: string }[] }>("/api/settings")
      .then((s) => {
        const raw = s.settings.find((it) => it.key === "approval_threshold")?.value;
        const n = raw !== undefined ? Number.parseFloat(raw) : Number.NaN;
        setThreshold(Number.isFinite(n) ? n : 100000);
      })
      .catch(() => {
        thresholdFetched.current = false;
      });
  }, []);

  /* Track renewal dialog */
  const [renewalOpen, setRenewalOpen] = useState(false);
  const [renewalBusy, setRenewalBusy] = useState(false);
  const [rName, setRName] = useState("");
  const [rVendor, setRVendor] = useState("");
  const [rCategory, setRCategory] = useState("");
  const [rAmount, setRAmount] = useState("");
  const [rFrequency, setRFrequency] = useState<string>("MONTHLY");
  const [rNextDue, setRNextDue] = useState("");
  const [rAccountId, setRAccountId] = useState("NONE");
  const [rNotes, setRNotes] = useState("");

  /* Renew & pay dialog */
  const [rpTarget, setRpTarget] = useState<Renewal | null>(null);
  const [rpMode, setRpMode] = useState<string>("BANK");
  const [rpDate, setRpDate] = useState("");
  const [rpRef, setRpRef] = useState("");
  const [rpBusy, setRpBusy] = useState(false);

  const expenseAccounts = useMemo(() => accounts.filter((a) => a.type === "EXPENSE"), [accounts]);

  const loadBills = useCallback(async () => {
    const d = await api<{ bills: Bill[] }>("/api/bills");
    setBills(d.bills ?? []);
  }, []);

  const loadVendors = useCallback(async () => {
    const d = await api<{ vendors: Vendor[] }>("/api/vendors");
    setVendors(d.vendors ?? []);
  }, []);

  const loadAccounts = useCallback(async () => {
    const d = await api<{ accounts: Account[] }>("/api/accounts");
    setAccounts(d.accounts ?? []);
  }, []);

  const loadRenewals = useCallback(async () => {
    const d = await api<{ renewals: Renewal[] }>("/api/renewals");
    setRenewals(d.renewals ?? []);
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        await Promise.all([loadBills(), loadVendors(), loadAccounts(), loadRenewals()]);
      } catch (e) {
        toast({
          variant: "destructive",
          title: "Failed to load expenses register",
          description: e instanceof Error ? e.message : "Unexpected error",
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [loadBills, loadVendors, loadAccounts, loadRenewals, toast]);

  const billStats = useMemo(() => {
    const t = startOfToday();
    const payable = bills.reduce((s, b) => s + Math.max((b.amount ?? 0) - (b.paidAmount ?? 0), 0), 0);
    const paid = bills.reduce((s, b) => s + (b.paidAmount ?? 0), 0);
    const overdueCount = bills.filter(
      (b) => new Date(b.dueDate) < t && (b.amount ?? 0) - (b.paidAmount ?? 0) > 0
    ).length;
    return { payable, paid, overdueCount, count: bills.length };
  }, [bills]);

  const renewalStats = useMemo(() => {
    const t = startOfToday();
    const horizon = addDays(t, 30);
    const active = renewals.filter((r) => r.status === "ACTIVE");
    const dueIn30 = active.filter((r) => new Date(r.nextDue) <= horizon).length;
    const annualized = renewals.reduce((s, r) => {
      const f = (r.frequency ?? "").toUpperCase();
      const mult = f === "YEARLY" ? 1 : f === "QUARTERLY" ? 4 : 12;
      return s + (r.amount ?? 0) * mult;
    }, 0);
    return { active: active.length, dueIn30, annualized };
  }, [renewals]);

  /* --------------------- bill dialog handlers --------------------- */

  function resetBillForm() {
    setBTitle("");
    setBBillNo("");
    setBVendorId("NONE");
    setBAccountId("");
    setBAmount("");
    setBBillDate("");
    setBDueDate("");
    setBMeter("");
    setBRecurring("NONE");
    setScanVendor(null);
    if (scanPreview) URL.revokeObjectURL(scanPreview);
    setScanPreview(null);
    setScanFile(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  function openBillDialog() {
    resetBillForm();
    const today = new Date().toISOString().slice(0, 10);
    setBBillDate(today);
    setBillOpen(true);
  }

  function pickFile(f: File | null) {
    if (scanPreview) URL.revokeObjectURL(scanPreview);
    setScanFile(f);
    setScanPreview(f ? URL.createObjectURL(f) : null);
    setScanVendor(null);
  }

  async function runScan() {
    if (!scanFile) return;
    setScanning(true);
    try {
      const fd = new FormData();
      fd.append("image", scanFile);
      const d = await api<{ extracted: OcrExtracted }>("/api/ai/ocr-bill", {
        method: "POST",
        body: fd,
      });
      const ex = d.extracted;
      if (ex.billNo) setBBillNo(ex.billNo);
      if (typeof ex.amount === "number" && ex.amount > 0) setBAmount(String(ex.amount));
      if (ex.billDate) setBBillDate(String(ex.billDate).slice(0, 10));
      if (ex.dueDate) setBDueDate(String(ex.dueDate).slice(0, 10));
      if (ex.meterReading) setBMeter(String(ex.meterReading));
      const vendorName = ex.vendor ?? "";
      setScanVendor(vendorName || null);
      if (vendorName) {
        const match = vendors.find((v) => v.name.toLowerCase() === vendorName.toLowerCase());
        if (match) setBVendorId(match.id);
        else if (!bTitle.trim()) setBTitle(`${vendorName} bill`);
      }
      toast({
        title: "Bill scanned",
        description: `Extracted: ${vendorName || "unknown vendor"}${typeof ex.amount === "number" && ex.amount > 0 ? ` · ${formatPKR(ex.amount)}` : ""}`,
      });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "AI scan failed",
        description: e instanceof Error ? e.message : "Could not read this image — try a sharper photo.",
      });
    } finally {
      setScanning(false);
    }
  }

  async function submitBill() {
    if (!bTitle.trim()) {
      toast({ variant: "destructive", title: "Title required", description: "Give the bill a short title." });
      return;
    }
    if (!bAccountId) {
      toast({ variant: "destructive", title: "Expense account required", description: "Select which expense head this bill hits." });
      return;
    }
    if (!(Number(bAmount) > 0)) {
      toast({ variant: "destructive", title: "Amount required", description: "Enter the billed amount." });
      return;
    }
    if (!bDueDate) {
      toast({ variant: "destructive", title: "Due date required", description: "Enter when this bill must be paid." });
      return;
    }
    setBillBusy(true);
    try {
      await api<{ bill: Bill }>("/api/bills", {
        method: "POST",
        body: JSON.stringify({
          vendorId: bVendorId === "NONE" ? undefined : bVendorId,
          accountId: bAccountId,
          title: bTitle.trim(),
          billNo: bBillNo.trim() || undefined,
          amount: Number(bAmount),
          billDate: bBillDate || undefined,
          dueDate: bDueDate,
          meterReading: bMeter.trim() || undefined,
          recurring: bRecurring,
        }),
      });
      toast({ title: "Bill registered", description: `${bTitle.trim()} · ${formatPKR(Number(bAmount))} booked as payable.` });
      setBillOpen(false);
      resetBillForm();
      void loadBills();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not register bill",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setBillBusy(false);
    }
  }

  async function submitVendor() {
    if (!vName.trim()) {
      toast({ variant: "destructive", title: "Vendor name required", description: "Enter the vendor or utility company name." });
      return;
    }
    setVendorBusy(true);
    try {
      await api<{ vendor: Vendor }>("/api/vendors", {
        method: "POST",
        body: JSON.stringify({
          name: vName.trim(),
          category: vCategory.trim() || undefined,
          phone: vPhone.trim() || undefined,
          ntn: vNtn.trim() || undefined,
          iban: vIban.trim() || undefined,
          address: vAddress.trim() || undefined,
        }),
      });
      toast({ title: "Vendor registered", description: `${vName.trim()} added to the vendor directory.` });
      setVendorOpen(false);
      setVName("");
      setVCategory("");
      setVPhone("");
      setVNtn("");
      setVIban("");
      setVAddress("");
      void loadVendors();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not register vendor",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setVendorBusy(false);
    }
  }

  function openPayBill(b: Bill) {
    setPayTarget(b);
    setPayAmount(String(Math.max((b.amount ?? 0) - (b.paidAmount ?? 0), 0)));
    setPayMode("BANK");
    setPayRef("");
  }

  async function submitPayBill() {
    if (!payTarget) return;
    setPayBusy(true);
    try {
      const d = await api<{ bill: Bill; voucher: BillVoucher | null }>(`/api/bills/${payTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          amount: Number(payAmount) || undefined,
          paymentMode: payMode,
          reference: payRef.trim() || undefined,
        }),
      });
      toast({
        title: d.voucher ? `Payment posted · Voucher ${d.voucher.voucherNo}` : "Payment recorded",
        description: `${payTarget.title} · ${formatPKR(Number(payAmount) || 0)} via ${payMode}`,
      });
      setPayTarget(null);
      void loadBills();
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

  /* --------------------- renewal handlers --------------------- */

  function resetRenewalForm() {
    setRName("");
    setRVendor("");
    setRCategory("");
    setRAmount("");
    setRFrequency("MONTHLY");
    setRNextDue("");
    setRAccountId("NONE");
    setRNotes("");
  }

  function openRenewalDialog() {
    resetRenewalForm();
    setRenewalOpen(true);
  }

  async function submitRenewal() {
    if (!rName.trim()) {
      toast({ variant: "destructive", title: "Name required", description: "e.g. Peshawar Electric Supply — meter 2." });
      return;
    }
    if (!(Number(rAmount) > 0)) {
      toast({ variant: "destructive", title: "Amount required", description: "Enter the recurring amount per cycle." });
      return;
    }
    if (!rNextDue) {
      toast({ variant: "destructive", title: "Next due date required", description: "Enter when the next payment is due." });
      return;
    }
    setRenewalBusy(true);
    try {
      await api<{ renewal: Renewal }>("/api/renewals", {
        method: "POST",
        body: JSON.stringify({
          name: rName.trim(),
          vendor: rVendor.trim() || undefined,
          category: rCategory.trim() || undefined,
          amount: Number(rAmount),
          frequency: rFrequency,
          nextDue: rNextDue,
          accountId: rAccountId === "NONE" ? undefined : rAccountId,
          notes: rNotes.trim() || undefined,
        }),
      });
      toast({ title: "Renewal tracked", description: `${rName.trim()} · ${rFrequency.toLowerCase()} · next due ${fmtDate(rNextDue)}` });
      setRenewalOpen(false);
      resetRenewalForm();
      void loadRenewals();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not track renewal",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setRenewalBusy(false);
    }
  }

  function openRenewPay(r: Renewal) {
    setRpTarget(r);
    setRpMode("BANK");
    setRpDate(new Date().toISOString().slice(0, 10));
    setRpRef("");
  }

  async function submitRenewPay() {
    if (!rpTarget) return;
    setRpBusy(true);
    try {
      const d = await api<{ renewal: Renewal; voucher: BillVoucher | null }>(`/api/renewals/${rpTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "PAY",
          paymentMode: rpMode,
          date: rpDate || undefined,
          reference: rpRef.trim() || undefined,
        }),
      });
      toast({
        title: d.voucher ? `Renewed · Voucher ${d.voucher.voucherNo} posted` : "Renewal paid",
        description: `${rpTarget.name} · next due ${fmtDate(d.renewal?.nextDue)}`,
      });
      setRpTarget(null);
      void loadRenewals();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Renewal payment failed",
        description: e instanceof Error ? e.message : "Unexpected error",
      });
    } finally {
      setRpBusy(false);
    }
  }

  const today = startOfToday();

  /* Pay-dialog advisory — recomputed as the amount changes; hidden at/below the threshold. */
  const payAboveThreshold = threshold !== null && (Number(payAmount) || 0) > threshold;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <PageHeader
        kicker="OUTFLOW CONTROL"
        title="Bills & Renewals"
        subtitle="Register vendor bills, scan paper bills with AI OCR, and never miss a utility, license or subscription renewal — every payment posts a voucher."
        actions={
          tab === "bills" ? (
            <>
              <ExportMenu type="bills" label="Bills & Payables" />
              <Button variant="outline" className="h-9 text-xs" onClick={() => setVendorOpen(true)}>
                <Building2 className="h-3.5 w-3.5" /> New Vendor
              </Button>
              <Button onClick={openBillDialog}>
                <Plus className="h-3.5 w-3.5" /> New Bill
              </Button>
            </>
          ) : (
            <Button onClick={openRenewalDialog}>
              <Plus className="h-3.5 w-3.5" /> Track Renewal
            </Button>
          )
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="bills" className="text-xs">Vendor Bills</TabsTrigger>
          <TabsTrigger value="renewals" className="text-xs">Renewals</TabsTrigger>
        </TabsList>

        {/* ------------------------------ BILLS ------------------------------ */}
        <TabsContent value="bills" className="mt-0">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total Payable" value={billStats.payable} money tone="amber" icon={<Wallet className="h-4 w-4" />} sub="Outstanding across all bills" delay={0} />
            <StatCard label="Overdue" value={billStats.overdueCount} tone="red" icon={<FileWarning className="h-4 w-4" />} sub="Bills past their due date" delay={0.05} />
            <StatCard label="Paid This Register" value={billStats.paid} money tone="emerald" icon={<Banknote className="h-4 w-4" />} sub="Settled against vouchers" delay={0.1} />
            <StatCard label="Bills" value={billStats.count} tone="default" icon={<FileText className="h-4 w-4" />} sub="Registered vendor bills" delay={0.15} />
          </div>

          <HudPanel className="mt-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="text-sm font-semibold">Vendor Bills</p>
                <p className="hud-label mt-0.5">ACCOUNTS PAYABLE REGISTER</p>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground tnum">{bills.length} RECORDS</span>
            </div>

            {loading ? (
              <TableSkeleton rows={5} cols={6} />
            ) : bills.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title="No vendor bills registered"
                message="Log electricity, internet, lab supplies and every vendor invoice here. Snap a photo of a paper bill and AI OCR extracts the details for you."
                action={
                  canCreateExpense ? (
                    <Button onClick={openBillDialog}>
                      <Plus className="h-3.5 w-3.5" /> Register First Bill
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <Table className="text-xs">
                  <TableHeader>
                    <TableRow className="border-border/60 hover:bg-transparent">
                      <TableHead className="hud-label">Title</TableHead>
                      <TableHead className="hud-label">Vendor</TableHead>
                      <TableHead className="hud-label">Expense Account</TableHead>
                      <TableHead className="hud-label text-right">Amount</TableHead>
                      <TableHead className="hud-label text-right">Paid / Outstanding</TableHead>
                      <TableHead className="hud-label">Due</TableHead>
                      <TableHead className="hud-label">Recurring</TableHead>
                      <TableHead className="hud-label">Meter</TableHead>
                      <TableHead className="hud-label">Status</TableHead>
                      <TableHead className="hud-label text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bills.map((b) => {
                      const outstanding = Math.max((b.amount ?? 0) - (b.paidAmount ?? 0), 0);
                      const overdue = new Date(b.dueDate) < today && outstanding > 0;
                      return (
                        <TableRow key={b.id} className="hud-row border-border/50">
                          <TableCell>
                            <p className="text-xs font-medium">{b.title}</p>
                            {b.billNo && <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{b.billNo}</p>}
                          </TableCell>
                          <TableCell>
                            {b.vendor ? (
                              <span className="rounded border border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.08)] px-1.5 py-0.5 text-[10px] text-[var(--gold)]">
                                {b.vendor.name}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <p className="text-xs">{b.account?.name ?? "—"}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{b.account?.code ?? ""}</p>
                          </TableCell>
                          <TableCell className="text-right">
                            <p className="font-mono text-xs font-semibold tnum">{formatPKR(b.amount)}</p>
                            {threshold !== null && outstanding > threshold && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="mt-0.5 inline-block cursor-help rounded border border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.12)] px-1 py-0 font-mono text-[8.5px] tracking-wider text-[var(--signal-amber)]">
                                    ESCALATES
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>Payout voucher will require Institute Admin sign-off.</TooltipContent>
                              </Tooltip>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <p className="font-mono text-xs tnum text-[var(--signal-emerald)]">{formatPKR(b.paidAmount)}</p>
                            <p className="mt-0.5 font-mono text-[10px] tnum text-[var(--signal-amber)]">{formatPKR(outstanding)}</p>
                          </TableCell>
                          <TableCell>
                            <span className={cn("font-mono text-xs", overdue && "font-semibold text-[var(--signal-red)]")}>
                              {fmtDate(b.dueDate)}
                            </span>
                            {overdue && <p className="hud-label mt-0.5 text-[var(--signal-red)]">OVERDUE</p>}
                          </TableCell>
                          <TableCell>
                            {b.recurring && b.recurring !== "NONE" ? (
                              <span className="inline-flex items-center gap-1 rounded border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--signal-cyan)]">
                                <Repeat className="h-3 w-3" /> {b.recurring}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {b.meterReading ? (
                              <span className="font-mono text-[10px] text-muted-foreground">{b.meterReading}</span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={b.status} />
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              className="h-9 text-xs"
                              disabled={outstanding <= 0}
                              onClick={() => openPayBill(b)}
                            >
                              <Banknote className="h-3.5 w-3.5" /> Pay
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </HudPanel>
        </TabsContent>

        {/* ---------------------------- RENEWALS ---------------------------- */}
        <TabsContent value="renewals" className="mt-0">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Active Renewals" value={renewalStats.active} tone="default" icon={<RefreshCw className="h-4 w-4" />} sub="Recurring obligations tracked" delay={0} />
            <StatCard label="Due in 30 Days" value={renewalStats.dueIn30} tone={renewalStats.dueIn30 > 0 ? "amber" : "default"} icon={<CalendarClock className="h-4 w-4" />} sub="Including anything overdue" delay={0.05} />
            <StatCard label="Annualized Cost" value={renewalStats.annualized} money compact tone="red" icon={<TrendingUp className="h-4 w-4" />} sub="Monthly ×12 · quarterly ×4" delay={0.1} />
            <StatCard label="Tracked Items" value={renewals.length} tone="default" icon={<Repeat className="h-4 w-4" />} sub="Utilities, licenses, services" delay={0.15} />
          </div>

          <HudPanel className="mt-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="text-sm font-semibold">Renewals Tracker</p>
                <p className="hud-label mt-0.5">RECURRING PAYMENTS · NEXT DUE ADVANCES ON PAYMENT</p>
              </div>
              <Button variant="outline" className="h-9 text-xs" onClick={openRenewalDialog}>
                <Plus className="h-3.5 w-3.5" /> Track Renewal
              </Button>
            </div>

            {loading ? (
              <TableSkeleton rows={4} cols={6} />
            ) : renewals.length === 0 ? (
              <EmptyState
                icon={<RefreshCw className="h-6 w-6" />}
                title="No renewals tracked"
                message="Track utilities, domain licenses, lab calibrations and subscriptions — PHINE-ERP watches every next-due date and annualizes the cost automatically."
                action={
                  canCreateExpense ? (
                    <Button onClick={openRenewalDialog}>
                      <Plus className="h-3.5 w-3.5" /> Track First Renewal
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <Table className="text-xs">
                  <TableHeader>
                    <TableRow className="border-border/60 hover:bg-transparent">
                      <TableHead className="hud-label">Name</TableHead>
                      <TableHead className="hud-label text-right">Amount</TableHead>
                      <TableHead className="hud-label">Frequency</TableHead>
                      <TableHead className="hud-label">Next Due</TableHead>
                      <TableHead className="hud-label">Last Paid</TableHead>
                      <TableHead className="hud-label">Account</TableHead>
                      <TableHead className="hud-label">Status</TableHead>
                      <TableHead className="hud-label text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {renewals.map((r) => {
                      const due = new Date(r.nextDue);
                      const past = due < today;
                      const soon = !past && due <= addDays(today, 30);
                      return (
                        <TableRow key={r.id} className="hud-row border-border/50">
                          <TableCell>
                            <p className="text-xs font-medium">{r.name}</p>
                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                              {r.vendor || "—"}
                              {r.category ? ` · ${r.category}` : ""}
                            </p>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold tnum">{formatPKR(r.amount)}</TableCell>
                          <TableCell>
                            <span className="rounded border border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--signal-cyan)]">
                              {r.frequency}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className={cn("font-mono text-xs", past ? "font-semibold text-[var(--signal-red)]" : soon ? "font-semibold text-[var(--signal-amber)]" : "")}>
                              {fmtDate(r.nextDue)}
                            </span>
                            {past && <p className="hud-label mt-0.5 text-[var(--signal-red)]">PAST DUE</p>}
                            {soon && <p className="hud-label mt-0.5 text-[var(--signal-amber)]">DUE SOON</p>}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">{fmtDate(r.lastPaidAt)}</TableCell>
                          <TableCell>
                            {r.account ? (
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {r.account.code} · {r.account.name}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={r.status} />
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              className="h-9 text-xs"
                              disabled={r.status === "CANCELLED"}
                              onClick={() => openRenewPay(r)}
                            >
                              <RefreshCw className="h-3.5 w-3.5" /> Renew &amp; Pay
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </HudPanel>
        </TabsContent>
      </Tabs>

      {/* New bill dialog */}
      <Dialog
        open={billOpen}
        onOpenChange={(o) => {
          if (!o) resetBillForm();
          setBillOpen(o);
        }}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Register Vendor Bill</DialogTitle>
            <DialogDescription>
              Booked as an accounts-payable against the selected expense head until settled.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {/* AI OCR scan area */}
            <div className="rounded-lg border border-dashed border-[rgba(240,165,0,0.35)] bg-[rgba(240,165,0,0.04)] p-3">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {scanPreview ? (
                    <img src={scanPreview} alt="Bill preview" className="h-14 w-14 rounded-md border border-border object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-md border border-border bg-white/5">
                      <ScanLine className="h-5 w-5 text-[var(--gold)]" />
                    </div>
                  )}
                  <div>
                    <p className="hud-label">SCAN BILL WITH AI</p>
                    <p className="mt-0.5 max-w-56 text-[11px] leading-snug text-muted-foreground">
                      Upload or capture the paper bill — OCR fills vendor, amount and dates.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" className="h-9 text-xs" onClick={() => fileRef.current?.click()}>
                    Choose Image
                  </Button>
                  <Button variant="outline" className="h-9 text-xs" onClick={() => void runScan()} disabled={!scanFile || scanning}>
                    {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanLine className="h-3.5 w-3.5" />}
                    Scan
                  </Button>
                </div>
              </div>
              {scanFile && (
                <p className="mt-2 truncate font-mono text-[10px] text-muted-foreground">
                  {scanFile.name}
                  {scanVendor ? ` · vendor detected: ${scanVendor}` : ""}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="b-title">Title</Label>
                <Input id="b-title" placeholder="e.g. Electricity — June" value={bTitle} onChange={(e) => setBTitle(e.target.value)} className="h-9" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="b-billno">Bill / invoice no</Label>
                <Input id="b-billno" placeholder="Optional" value={bBillNo} onChange={(e) => setBBillNo(e.target.value)} className="h-9" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="b-vendor">Vendor</Label>
                <Select value={bVendorId} onValueChange={setBVendorId}>
                  <SelectTrigger id="b-vendor" className="w-full text-xs">
                    <SelectValue placeholder="Select vendor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No vendor / walk-in</SelectItem>
                    {vendors.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.name}
                        {v.category ? ` · ${v.category}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="b-account">Expense account</Label>
                <Select value={bAccountId} onValueChange={setBAccountId}>
                  <SelectTrigger id="b-account" className="w-full text-xs">
                    <SelectValue placeholder="Select expense head" />
                  </SelectTrigger>
                  <SelectContent>
                    {expenseAccounts.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-muted-foreground">No expense accounts found.</div>
                    ) : (
                      expenseAccounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.code} · {a.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="grid gap-1.5">
                <Label htmlFor="b-amount">Amount</Label>
                <Input id="b-amount" type="number" min={0} placeholder="Rs" value={bAmount} onChange={(e) => setBAmount(e.target.value)} className="h-9" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="b-billdate">Bill date</Label>
                <Input id="b-billdate" type="date" value={bBillDate} onChange={(e) => setBBillDate(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="b-duedate">Due date</Label>
                <Input id="b-duedate" type="date" value={bDueDate} onChange={(e) => setBDueDate(e.target.value)} className="h-9 text-xs" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="b-recurring">Recurring</Label>
                <Select value={bRecurring} onValueChange={setBRecurring}>
                  <SelectTrigger id="b-recurring" className="w-full text-xs">
                    <SelectValue placeholder="Cycle" />
                  </SelectTrigger>
                  <SelectContent>
                    {RECURRING_OPTIONS.map((o) => (
                      <SelectItem key={o} value={o}>
                        {o}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="b-meter">Meter reading</Label>
              <Input id="b-meter" placeholder="Optional — e.g. 12480 kWh" value={bMeter} onChange={(e) => setBMeter(e.target.value)} className="h-9" />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setBillOpen(false)} disabled={billBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitBill()} disabled={billBusy}>
              {billBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Register Bill
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New vendor dialog */}
      <Dialog open={vendorOpen} onOpenChange={setVendorOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Vendor</DialogTitle>
            <DialogDescription>Add a supplier, utility or service provider to the directory.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="v-name">Name</Label>
                <Input id="v-name" placeholder="e.g. PESCO" value={vName} onChange={(e) => setVName(e.target.value)} className="h-9" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="v-category">Category</Label>
                <Input id="v-category" placeholder="e.g. Utility" value={vCategory} onChange={(e) => setVCategory(e.target.value)} className="h-9" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="v-phone">Phone</Label>
                <Input id="v-phone" placeholder="Optional" value={vPhone} onChange={(e) => setVPhone(e.target.value)} className="h-9" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="v-ntn">NTN</Label>
                <Input id="v-ntn" placeholder="Optional" value={vNtn} onChange={(e) => setVNtn(e.target.value)} className="h-9" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="v-iban">IBAN</Label>
              <Input id="v-iban" placeholder="Optional" value={vIban} onChange={(e) => setVIban(e.target.value)} className="h-9" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="v-address">Address</Label>
              <Input id="v-address" placeholder="Optional" value={vAddress} onChange={(e) => setVAddress(e.target.value)} className="h-9" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setVendorOpen(false)} disabled={vendorBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitVendor()} disabled={vendorBusy}>
              {vendorBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Vendor
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pay bill dialog */}
      <Dialog open={!!payTarget} onOpenChange={(o) => !o && setPayTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pay Vendor Bill</DialogTitle>
            <DialogDescription>
              {payTarget ? `${payTarget.title} · outstanding ${formatPKR(Math.max((payTarget.amount ?? 0) - (payTarget.paidAmount ?? 0), 0))}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="payb-amount">Amount</Label>
                <Input id="payb-amount" type="number" min={0} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="h-9" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="payb-mode">Payment mode</Label>
                <Select value={payMode} onValueChange={setPayMode}>
                  <SelectTrigger id="payb-mode" className="w-full text-xs">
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
              <Label htmlFor="payb-ref">Reference</Label>
              <Input id="payb-ref" placeholder="Cheque no / txn id" value={payRef} onChange={(e) => setPayRef(e.target.value)} className="h-9" />
            </div>
            <Separator />
            <p className="hud-label">AN EXPENSE VOUCHER IS POSTED FROM THE LINKED BANK OR CASH ACCOUNT</p>
            {payAboveThreshold && (
              <div className="flex items-start gap-2 rounded-md border border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.07)] px-3 py-2 text-xs font-medium text-[var(--signal-amber)]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Above the {formatPKR(threshold ?? 0)} approval threshold — the payout voucher will be escalated to the Institute
                  Admin for sign-off.
                </span>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setPayTarget(null)} disabled={payBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitPayBill()} disabled={payBusy}>
              {payBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Post Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Track renewal dialog */}
      <Dialog
        open={renewalOpen}
        onOpenChange={(o) => {
          if (!o) resetRenewalForm();
          setRenewalOpen(o);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Track Renewal</DialogTitle>
            <DialogDescription>
              Recurring obligations — on payment, the next due date advances automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="r-name">Name</Label>
                <Input id="r-name" placeholder="e.g. Electricity — main meter" value={rName} onChange={(e) => setRName(e.target.value)} className="h-9" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="r-vendor">Vendor</Label>
                <Input id="r-vendor" placeholder="Optional" value={rVendor} onChange={(e) => setRVendor(e.target.value)} className="h-9" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="r-category">Category</Label>
                <Input id="r-category" placeholder="e.g. Utility" value={rCategory} onChange={(e) => setRCategory(e.target.value)} className="h-9" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="r-amount">Amount per cycle</Label>
                <Input id="r-amount" type="number" min={0} placeholder="Rs" value={rAmount} onChange={(e) => setRAmount(e.target.value)} className="h-9" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="r-frequency">Frequency</Label>
                <Select value={rFrequency} onValueChange={setRFrequency}>
                  <SelectTrigger id="r-frequency" className="w-full text-xs">
                    <SelectValue placeholder="Frequency" />
                  </SelectTrigger>
                  <SelectContent>
                    {FREQUENCIES.map((f) => (
                      <SelectItem key={f} value={f}>
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="r-nextdue">Next due</Label>
                <Input id="r-nextdue" type="date" value={rNextDue} onChange={(e) => setRNextDue(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="r-account">Expense account</Label>
              <Select value={rAccountId} onValueChange={setRAccountId}>
                <SelectTrigger id="r-account" className="w-full text-xs">
                  <SelectValue placeholder="Optional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Not linked</SelectItem>
                  {expenseAccounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.code} · {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="r-notes">Notes</Label>
              <Textarea id="r-notes" placeholder="Optional — meter no, contract ref, escalation contact" value={rNotes} onChange={(e) => setRNotes(e.target.value)} className="min-h-16 text-xs" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setRenewalOpen(false)} disabled={renewalBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitRenewal()} disabled={renewalBusy}>
              {renewalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Track Renewal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Renew & pay dialog */}
      <Dialog open={!!rpTarget} onOpenChange={(o) => !o && setRpTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Renew &amp; Pay</DialogTitle>
            <DialogDescription>
              {rpTarget ? `${rpTarget.name} · ${formatPKRCompact(rpTarget.amount)} ${rpTarget.frequency.toLowerCase()} · due ${fmtDate(rpTarget.nextDue)}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="rp-mode">Payment mode</Label>
                <Select value={rpMode} onValueChange={setRpMode}>
                  <SelectTrigger id="rp-mode" className="w-full text-xs">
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
              <div className="grid gap-1.5">
                <Label htmlFor="rp-date">Payment date</Label>
                <Input id="rp-date" type="date" value={rpDate} onChange={(e) => setRpDate(e.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rp-ref">Reference</Label>
              <Input id="rp-ref" placeholder="Cheque no / txn id" value={rpRef} onChange={(e) => setRpRef(e.target.value)} className="h-9" />
            </div>
            <Separator />
            <p className="hud-label">PAYMENT POSTS A VOUCHER AND ADVANCES THE NEXT DUE DATE</p>
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setRpTarget(null)} disabled={rpBusy}>
              Cancel
            </Button>
            <Button onClick={() => void submitRenewPay()} disabled={rpBusy}>
              {rpBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Pay &amp; Advance
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
