"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { usePineHills } from "@/lib/store";
import { canAction } from "@/lib/permissions";
import {
  AlertTriangle,
  Briefcase,
  IdCard as IdBadgeIcon,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  EmptyState,
  HudPanel,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
  TableSkeleton,
  formatPKR,
} from "@/components/pinehills/kit/core";
import { ExportMenu } from "@/components/pinehills/kit/export-menu";
import { Button } from "@/components/ui/button";
import { IdCardDialog } from "@/components/pinehills/kit/id-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Types — API payloads (no any, ever)                                 */
/* ------------------------------------------------------------------ */

interface Allowance {
  name: string;
  amount: number;
}

interface PayslipSummary {
  id: string;
  gross: number;
  net: number;
  tax: number;
  eobi: number;
  status: string;
  payDate: string | null;
}

interface PayslipDetail extends PayslipSummary {
  payrollRun: { id: string; month: number; year: number; status: string } | null;
}

interface StaffBase {
  id: string;
  empNo: string;
  name: string;
  fatherName: string | null;
  cnic: string | null;
  designation: string;
  department: string;
  employmentType: string;
  joinDate: string | null;
  exitDate: string | null;
  phone: string | null;
  email: string | null;
  bankAccount: string | null;
  bankName: string | null;
  eobiNo: string | null;
  basicSalary: number;
  allowancesJson: string | null;
  status: string;
  qualifications: string | null;
  notes: string | null;
  createdAt: string;
}

interface StaffRow extends StaffBase {
  payslips: PayslipSummary[];
}

interface StaffDetail extends StaffBase {
  payslips: PayslipDetail[];
}

interface VoucherAccount {
  name: string;
  code: string;
}

interface VoucherLine {
  id: string;
  accountId: string;
  debit: number;
  credit: number;
  narration: string | null;
  account: VoucherAccount;
}

interface Voucher {
  id: string;
  voucherNo: string;
  type: string;
  date: string;
  narration: string;
  paymentMode: string;
  amount: number;
  status: string;
  lines: VoucherLine[];
}

interface SecurityDeposit {
  id: string;
  amount: number;
  refundedAmount: number;
  status: string;
  receivedDate: string;
  notes: string | null;
}

interface StaffDetailPayload {
  staff: StaffDetail;
  deposits: SecurityDeposit[];
  vouchers: Voucher[];
  totals: { lifetimeGross: number; lifetimeTax: number; depositHeld: number };
}

interface StaffFormState {
  name: string;
  fatherName: string;
  empNo: string;
  designation: string;
  department: string;
  employmentType: string;
  cnic: string;
  phone: string;
  email: string;
  joinDate: string;
  basicSalary: string;
  bankName: string;
  bankAccount: string;
  eobiNo: string;
  status: string;
  qualifications: string;
  notes: string;
  allowances: { name: string; amount: string }[];
}

/* ------------------------------------------------------------------ */
/* Constants & helpers                                                 */
/* ------------------------------------------------------------------ */

const DEPARTMENTS = [
  "NURSING",
  "ALLIED_HEALTH",
  "ADMIN",
  "FINANCE",
  "MAINTENANCE",
  "IT",
  "LIBRARY",
] as const;

const EMPLOYMENT_TYPES = ["PERMANENT", "CONTRACT", "VISITING"] as const;

const STAFF_STATUSES: { value: string; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "ON_LEAVE", label: "On Leave" },
  { value: "EXITED", label: "Exited" },
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function deptLabel(d: string): string {
  return d.replace(/_/g, " ");
}

function monthLabel(month: number, year: number): string {
  return `${MONTHS[month - 1] ?? "Month"} ${year}`;
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2);
  const letters = parts.map((p) => p[0]?.toUpperCase() ?? "").join("");
  return letters || "?";
}

function parseAllowances(json: string | null | undefined): Allowance[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (a): a is Allowance =>
          !!a && typeof a === "object" && typeof (a as Allowance).name === "string" && typeof (a as Allowance).amount === "number"
      )
      .map((a) => ({ name: a.name, amount: a.amount }));
  } catch {
    return [];
  }
}

function staffMonthlyCost(s: StaffRow): number {
  return s.basicSalary + parseAllowances(s.allowancesJson).reduce((a, al) => a + al.amount, 0);
}

function emptyStaffForm(): StaffFormState {
  return {
    name: "",
    fatherName: "",
    empNo: "",
    designation: "",
    department: "",
    employmentType: "PERMANENT",
    cnic: "",
    phone: "",
    email: "",
    joinDate: new Date().toISOString().slice(0, 10),
    basicSalary: "",
    bankName: "",
    bankAccount: "",
    eobiNo: "",
    status: "ACTIVE",
    qualifications: "",
    notes: "",
    allowances: [],
  };
}

function staffToForm(s: StaffBase): StaffFormState {
  return {
    name: s.name,
    fatherName: s.fatherName ?? "",
    empNo: s.empNo,
    designation: s.designation,
    department: s.department,
    employmentType: s.employmentType,
    cnic: s.cnic ?? "",
    phone: s.phone ?? "",
    email: s.email ?? "",
    joinDate: s.joinDate ? s.joinDate.slice(0, 10) : "",
    basicSalary: String(s.basicSalary ?? 0),
    bankName: s.bankName ?? "",
    bankAccount: s.bankAccount ?? "",
    eobiNo: s.eobiNo ?? "",
    status: s.status,
    qualifications: s.qualifications ?? "",
    notes: s.notes ?? "",
    allowances: parseAllowances(s.allowancesJson).map((a) => ({ name: a.name, amount: String(a.amount) })),
  };
}

function Field({ label, htmlFor, children, className }: { label: string; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className="hud-label">
        {label}
      </Label>
      {children}
    </div>
  );
}

function ProfileField({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn(wide && "col-span-2")}>
      <p className="hud-label mb-0.5">{label}</p>
      <p className="break-words text-xs leading-relaxed text-foreground/85">{value}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* StaffView — Staff 360°                                              */
/* ------------------------------------------------------------------ */

export function StaffView() {
  const actingUser = usePineHills((s) => s.actingUser);
  const canOnboardStaff = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "payroll", "CREATE");
  /* list state */
  const [rows, setRows] = useState<StaffRow[]>([]);
  const [depositHeld, setDepositHeld] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /* filters */
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [department, setDepartment] = useState("ALL");
  const [status, setStatus] = useState("ALL");

  /* 360 sheet */
  const [sheetOpen, setSheetOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeRow, setActiveRow] = useState<StaffRow | null>(null);
  const [detail, setDetail] = useState<StaffDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  /* create / edit form */
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [cardTarget, setCardTarget] = useState<{ id: string; name: string } | null>(null);
  const [form, setForm] = useState<StaffFormState>(emptyStaffForm);
  const [saving, setSaving] = useState(false);

  /* ledger drill-down */
  const [voucher, setVoucher] = useState<Voucher | null>(null);

  /* debounced search */
  useEffect(() => {
    const t = window.setTimeout(() => setQ(searchInput.trim()), 350);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (department !== "ALL") params.set("department", department);
      if (status !== "ALL") params.set("status", status);
      const qs = params.toString();
      const [list, deps] = await Promise.all([
        api<{ staff: StaffRow[] }>(`/api/staff${qs ? `?${qs}` : ""}`),
        api<{ deposits: SecurityDeposit[] }>("/api/deposits?partyType=STAFF"),
      ]);
      setRows(list.staff);
      setDepositHeld(
        deps.deposits
          .filter((d) => d.status === "HELD" || d.status === "PARTIALLY_REFUNDED")
          .reduce((sum, d) => sum + (d.amount - d.refundedAmount), 0)
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load staff");
    } finally {
      setLoading(false);
    }
  }, [q, department, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setDetailError(null);
    setDetail(null);
    try {
      const d = await api<StaffDetailPayload>(`/api/staff/${id}`);
      setDetail(d);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const openStaff = useCallback(
    (id: string) => {
      setActiveRow(rows.find((r) => r.id === id) ?? null);
      setActiveId(id);
      setSheetOpen(true);
      void loadDetail(id);
    },
    [rows, loadDetail]
  );

  const openForm = useCallback((mode: "create" | "edit", member?: StaffBase) => {
    setForm(mode === "edit" && member ? staffToForm(member) : emptyStaffForm());
    setFormMode(mode);
  }, []);

  const submitForm = useCallback(async () => {
    if (!form.name.trim() || !form.designation.trim() || !form.department) {
      toast({ title: "Missing fields", description: "Name, designation and department are required.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const allowances = form.allowances
        .filter((a) => a.name.trim())
        .map((a) => ({ name: a.name.trim(), amount: Number(a.amount) || 0 }));
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        fatherName: form.fatherName.trim() || null,
        designation: form.designation.trim(),
        department: form.department,
        employmentType: form.employmentType || "PERMANENT",
        cnic: form.cnic.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        joinDate: form.joinDate || null,
        basicSalary: Number(form.basicSalary) || 0,
        bankName: form.bankName.trim() || null,
        bankAccount: form.bankAccount.trim() || null,
        eobiNo: form.eobiNo.trim() || null,
        qualifications: form.qualifications.trim() || null,
        notes: form.notes.trim() || null,
        status: form.status || "ACTIVE",
        allowances,
      };
      if (formMode === "create") {
        payload.empNo = form.empNo.trim() || undefined;
        const res = await api<{ staff: StaffBase }>("/api/staff", { method: "POST", body: JSON.stringify(payload) });
        toast({ title: "Staff onboarded", description: `${res.staff.empNo} — ${res.staff.name}` });
      } else if (activeId) {
        const res = await api<{ staff: StaffBase }>(`/api/staff/${activeId}`, { method: "PATCH", body: JSON.stringify(payload) });
        setDetail((d) => (d ? { ...d, staff: { ...d.staff, ...res.staff } } : d));
        setActiveRow((r) => (r ? { ...r, ...res.staff } : r));
        toast({ title: "Staff record updated", description: `${res.staff.empNo} — ${res.staff.name}` });
      }
      setFormMode(null);
      void load();
    } catch (err) {
      toast({
        title: "Could not save staff record",
        description: err instanceof Error ? err.message : "Request failed",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }, [form, formMode, activeId, load]);

  /* derived stats */
  const stats = useMemo(() => {
    const active = rows.filter((s) => s.status === "ACTIVE");
    return {
      activeCount: active.length,
      payrollCost: active.reduce((sum, s) => sum + staffMonthlyCost(s), 0),
      lifetimeGross: rows.reduce((sum, s) => sum + s.payslips.reduce((a, p) => a + p.gross, 0), 0),
      filtered: q !== "" || department !== "ALL" || status !== "ALL",
    };
  }, [rows, q, department, status]);

  const formDepartmentOptions = useMemo(() => {
    const set = new Set<string>(DEPARTMENTS);
    if (form.department) set.add(form.department);
    return Array.from(set);
  }, [form.department]);

  const header = detail?.staff ?? activeRow;

  /* ---------------- loading / error shells ---------------- */

  if (loading && rows.length === 0) {
    return (
      <div>
        <PageHeader
          kicker="REGISTRY · STAFF"
          title="Staff"
          subtitle="Click any employee for the 360° profile — payroll history, deposits, full financial ledger, everything traceable."
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <HudPanel className="mt-4 overflow-hidden">
          <TableSkeleton rows={6} cols={7} />
        </HudPanel>
      </div>
    );
  }

  if (error && rows.length === 0) {
    return (
      <div>
        <PageHeader
          kicker="REGISTRY · STAFF"
          title="Staff"
          subtitle="Click any employee for the 360° profile — payroll history, deposits, full financial ledger, everything traceable."
        />
        <HudPanel className="flex flex-col items-center px-6 py-14 text-center">
          <AlertTriangle className="mb-3 h-8 w-8 text-[var(--signal-red)]" />
          <p className="text-sm font-semibold">Failed to load staff</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">{error}</p>
          <Button variant="outline" className="mt-5 h-9 gap-2" onClick={() => void load()}>
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </HudPanel>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        kicker="REGISTRY · STAFF"
        title="Staff"
        subtitle="Click any employee for the 360° profile — payroll history, deposits, full financial ledger, everything traceable."
      />

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
        {/* Toolbar */}
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative sm:min-w-[220px] sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, emp no or designation"
              className="h-9 pl-9"
            />
          </div>
          <Select value={department} onValueChange={setDepartment}>
            <SelectTrigger className="h-9 w-full sm:w-[190px]">
              <SelectValue placeholder="All departments" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Departments</SelectItem>
              {DEPARTMENTS.map((d) => (
                <SelectItem key={d} value={d}>
                  {deptLabel(d)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-9 w-full sm:w-[150px]">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              {STAFF_STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2 sm:ml-auto">
            <ExportMenu type="staff" label="Staff Register" />
            {canOnboardStaff && (
              <Button className="h-9 gap-2" onClick={() => openForm("create")}>
                <UserPlus className="h-3.5 w-3.5" /> Onboard Staff
              </Button>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Active Staff" value={stats.activeCount} tone="gold" icon={<Users className="h-4 w-4" />} sub="Status ACTIVE on payroll" delay={0} />
          <StatCard label="Payroll Cost / Month" value={stats.payrollCost} money compact tone="default" icon={<Wallet className="h-4 w-4" />} sub="Basic + allowances, active staff" delay={0.05} />
          <StatCard label="Lifetime Gross Paid" value={stats.lifetimeGross} money compact tone="emerald" icon={<Landmark className="h-4 w-4" />} sub="From loaded payslips" delay={0.1} />
          <StatCard label="On Deposits Held" value={depositHeld} money compact tone="cyan" icon={<ShieldCheck className="h-4 w-4" />} sub="Security deposits · STAFF" delay={0.15} />
        </div>

        {/* Registry table / empty state */}
        {rows.length === 0 ? (
          <HudPanel className="mt-4">
            {stats.filtered ? (
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title="No staff match the current filters"
                message="Adjust the search term, department or status filter to widen the sweep."
                action={
                  <Button
                    variant="outline"
                    className="h-9"
                    onClick={() => {
                      setSearchInput("");
                      setDepartment("ALL");
                      setStatus("ALL");
                    }}
                  >
                    Clear Filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Briefcase className="h-6 w-6" />}
                title="No staff onboarded yet"
                message="The employee register is empty. Onboard the first staff member to activate payroll, deposits and the 360° trail."
                action={
                  canOnboardStaff ? (
                    <Button className="h-9 gap-2" onClick={() => openForm("create")}>
                      <UserPlus className="h-3.5 w-3.5" /> Onboard Staff
                    </Button>
                  ) : undefined
                }
              />
            )}
          </HudPanel>
        ) : (
          <HudPanel className="mt-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="text-sm font-semibold">Employee Register</p>
                <p className="hud-label mt-0.5">{rows.length} RECORDS · NEWEST ONBOARDING FIRST</p>
              </div>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="hud-label px-3">Emp No</TableHead>
                  <TableHead className="hud-label px-3">Name</TableHead>
                  <TableHead className="hud-label px-3">Department</TableHead>
                  <TableHead className="hud-label px-3">Type</TableHead>
                  <TableHead className="hud-label px-3 text-right">Basic Salary</TableHead>
                  <TableHead className="hud-label px-3 text-right">Payslips</TableHead>
                  <TableHead className="hud-label px-3">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((s) => (
                  <TableRow key={s.id} className="hud-row cursor-pointer" onClick={() => openStaff(s.id)}>
                    <TableCell className="px-3">
                      <span className="font-mono text-xs text-foreground/90">{s.empNo}</span>
                    </TableCell>
                    <TableCell className="px-3">
                      <p className="text-xs font-medium">{s.name}</p>
                      <p className="mt-0.5 max-w-[180px] truncate text-[10.5px] text-muted-foreground">{s.designation}</p>
                    </TableCell>
                    <TableCell className="px-3">
                      <span className="inline-flex items-center rounded border border-[rgba(0,229,255,0.22)] bg-[rgba(0,229,255,0.06)] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[var(--signal-cyan)]">
                        {deptLabel(s.department)}
                      </span>
                    </TableCell>
                    <TableCell className="px-3">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{s.employmentType}</span>
                    </TableCell>
                    <TableCell className="px-3 text-right">
                      <span className="font-mono text-xs tnum">{formatPKR(s.basicSalary)}</span>
                    </TableCell>
                    <TableCell className="px-3 text-right">
                      <span className="font-mono text-xs tnum" title="Recent payslips loaded on this row">
                        {s.payslips.length}
                        {s.payslips.length >= 6 ? "+" : ""}
                      </span>
                    </TableCell>
                    <TableCell className="px-3">
                      <StatusBadge status={s.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </HudPanel>
        )}
      </motion.div>

      {/* ---------------- 360 Sheet ---------------- */}
      <Sheet
        open={sheetOpen}
        onOpenChange={(o) => {
          if (!o) {
            setSheetOpen(false);
            setActiveId(null);
            setActiveRow(null);
            setDetail(null);
            setVoucher(null);
          }
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-xl gap-0 overflow-y-auto p-0">
          {!header && <SheetTitle className="sr-only">Staff 360 profile</SheetTitle>}
          {header && (
            <SheetHeader className="gap-0 border-b border-border px-5 py-4">
              <div className="flex items-start gap-3.5 pr-8">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.07)] font-mono text-sm font-bold tracking-wider text-[var(--gold)]">
                  {initials(header.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SheetTitle className="text-base font-semibold tracking-tight">{header.name}</SheetTitle>
                    <StatusBadge status={header.status} />
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                    {header.empNo} · {header.designation} · {deptLabel(header.department)}
                  </p>
                </div>
              </div>
              <SheetDescription className="sr-only">Staff 360 degree profile with payroll history, deposits and financial ledger</SheetDescription>
            </SheetHeader>
          )}

          <div className="flex-1">
            {detailLoading && (
              <div className="space-y-3 p-5">
                <div className="grid grid-cols-2 gap-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-24" />
                  ))}
                </div>
                <Skeleton className="h-44" />
                <Skeleton className="h-32" />
                <Skeleton className="h-40" />
              </div>
            )}

            {!detailLoading && detailError && (
              <div className="flex flex-col items-center px-6 py-14 text-center">
                <AlertTriangle className="mb-3 h-8 w-8 text-[var(--signal-red)]" />
                <p className="text-sm font-semibold">Could not load profile</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">{detailError}</p>
                <Button variant="outline" className="mt-5 h-9 gap-2" onClick={() => activeId && void loadDetail(activeId)}>
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </Button>
              </div>
            )}

            {!detailLoading && !detailError && detail && (
              <>
                {/* Financial position */}
                <div className="grid grid-cols-2 gap-2.5 px-5 pt-4">
                  <StatCard label="Lifetime Gross" value={detail.totals.lifetimeGross} money compact tone="gold" sub="All payslips processed" />
                  <StatCard label="Lifetime Tax u/s 149" value={detail.totals.lifetimeTax} money compact tone="amber" sub="Withholding income tax" delay={0.05} />
                  <StatCard label="Payslips" value={detail.staff.payslips.length} tone="cyan" sub="Processed payroll periods" delay={0.1} />
                  <StatCard label="Deposit Held" value={detail.totals.depositHeld} money compact tone="default" sub="Liability on balance sheet" delay={0.15} />
                </div>

                {/* 1 · Profile */}
                <section className="border-b border-border/60 px-5 py-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="hud-label">PROFILE · EMPLOYEE RECORD</p>
                    <div className="flex gap-2">
                      <Button variant="outline" className="h-9 gap-1.5 px-3" onClick={() => setCardTarget({ id: detail.staff.id, name: detail.staff.name })}>
                        <IdBadgeIcon /> ID Card
                      </Button>
                      <Button variant="outline" className="h-9 gap-1.5 px-3" onClick={() => openForm("edit", detail.staff)}>
                        <Pencil className="h-3 w-3" /> Edit
                      </Button>
                    </div>
                  </div>
                  <p className="hud-label mb-1.5">MONTHLY ALLOWANCES</p>
                  {parseAllowances(detail.staff.allowancesJson).length === 0 ? (
                    <p className="mb-3 text-[11px] text-muted-foreground">No allowances configured — basic salary only.</p>
                  ) : (
                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {parseAllowances(detail.staff.allowancesJson).map((a, i) => (
                        <span
                          key={`${a.name}-${i}`}
                          className="rounded-full border border-[rgba(240,165,0,0.25)] bg-[rgba(240,165,0,0.06)] px-2.5 py-1 font-mono text-[10.5px] tnum text-[var(--gold)]"
                        >
                          {a.name} {formatPKR(a.amount)}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <ProfileField label="Father Name" value={detail.staff.fatherName ?? "—"} />
                    <ProfileField label="CNIC" value={detail.staff.cnic ?? "—"} />
                    <ProfileField label="Phone" value={detail.staff.phone ?? "—"} />
                    <ProfileField label="Email" value={detail.staff.email ?? "—"} />
                    <ProfileField label="Bank" value={detail.staff.bankName ?? "—"} />
                    <ProfileField label="Account No" value={detail.staff.bankAccount ?? "—"} />
                    <ProfileField label="EOBI No" value={detail.staff.eobiNo ?? "—"} />
                    <ProfileField label="Join Date" value={fmtDate(detail.staff.joinDate)} />
                    <ProfileField label="Department" value={deptLabel(detail.staff.department)} />
                    <ProfileField label="Employment Type" value={detail.staff.employmentType} />
                    <ProfileField label="Basic Salary" value={formatPKR(detail.staff.basicSalary)} />
                    <ProfileField label="Onboarded On" value={fmtDate(detail.staff.createdAt)} />
                    <ProfileField label="Qualifications" value={detail.staff.qualifications ?? "—"} wide />
                    <ProfileField label="Notes" value={detail.staff.notes ?? "—"} wide />
                  </div>
                </section>

                {/* 2 · Salary history */}
                <section className="border-b border-border/60 px-5 py-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="hud-label">SALARY HISTORY · PAYROLL RUNS</p>
                    <span className="font-mono text-[10px] text-muted-foreground tnum">{detail.staff.payslips.length} PAYSLIPS</span>
                  </div>
                  {detail.staff.payslips.length === 0 ? (
                    <div className="flex flex-col items-center rounded-lg border border-dashed border-border/70 px-4 py-8 text-center">
                      <Wallet className="mb-2 h-6 w-6 text-muted-foreground/50" />
                      <p className="text-xs font-medium">No payslips processed yet</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">Run payroll from the Payroll module to generate salary history.</p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {detail.staff.payslips.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="text-xs font-medium">
                              {p.payrollRun ? monthLabel(p.payrollRun.month, p.payrollRun.year) : "Period unavailable"}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground tnum">
                              gross {formatPKR(p.gross)} · tax {formatPKR(p.tax)} · eobi {formatPKR(p.eobi)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <span className="font-mono text-xs font-semibold tnum">{formatPKR(p.net)}</span>
                            <StatusBadge status={p.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 3 · Security deposits */}
                <section className="border-b border-border/60 px-5 py-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="hud-label">SECURITY DEPOSITS · LIABILITY HELD</p>
                    <span className="font-mono text-[10px] text-muted-foreground tnum">{detail.deposits.length} RECORDS</span>
                  </div>
                  {detail.deposits.length === 0 ? (
                    <div className="flex flex-col items-center rounded-lg border border-dashed border-border/70 px-4 py-8 text-center">
                      <ShieldCheck className="mb-2 h-6 w-6 text-muted-foreground/50" />
                      <p className="text-xs font-medium">No security deposits on file</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">Deposits received for this employee will appear here as held liability.</p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {detail.deposits.map((d) => (
                        <div key={d.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-semibold tnum">{formatPKR(d.amount)}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-muted-foreground tnum">
                              refunded {formatPKR(d.refundedAmount)} · {fmtDate(d.receivedDate)}
                            </p>
                          </div>
                          <StatusBadge status={d.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 4 · Financial ledger */}
                <section className="px-5 py-4 pb-8">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="hud-label">FINANCIAL LEDGER · VOUCHERS</p>
                    <span className="font-mono text-[10px] text-muted-foreground tnum">{detail.vouchers.length} ENTRIES</span>
                  </div>
                  {detail.vouchers.length === 0 ? (
                    <div className="flex flex-col items-center rounded-lg border border-dashed border-border/70 px-4 py-8 text-center">
                      <ReceiptText className="mb-2 h-6 w-6 text-muted-foreground/50" />
                      <p className="text-xs font-medium">No vouchers linked yet</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">Payroll and deposit vouchers for this employee will appear here.</p>
                    </div>
                  ) : (
                    <>
                      <p className="mb-2 text-[10.5px] text-muted-foreground">Click a voucher for its full double-entry journal lines.</p>
                      <div className="rounded-lg border border-border/60">
                        <Table>
                          <TableHeader>
                            <TableRow className="hover:bg-transparent">
                              <TableHead className="hud-label px-2.5 py-2">Voucher</TableHead>
                              <TableHead className="hud-label px-2.5 py-2">Narration</TableHead>
                              <TableHead className="hud-label px-2.5 py-2">Mode</TableHead>
                              <TableHead className="hud-label px-2.5 py-2 text-right">Debit</TableHead>
                              <TableHead className="hud-label px-2.5 py-2 text-right">Credit</TableHead>
                              <TableHead className="hud-label px-2.5 py-2">Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {detail.vouchers.map((v) => {
                              const debit = v.lines.reduce((a, l) => a + l.debit, 0);
                              const credit = v.lines.reduce((a, l) => a + l.credit, 0);
                              return (
                                <TableRow key={v.id} className="hud-row cursor-pointer" onClick={() => setVoucher(v)}>
                                  <TableCell className="px-2.5 py-2">
                                    <p className="font-mono text-[11px]">{v.voucherNo}</p>
                                    <p className="mt-0.5 font-mono text-[9.5px] text-muted-foreground">{fmtDate(v.date)}</p>
                                  </TableCell>
                                  <TableCell className="max-w-[150px] px-2.5 py-2">
                                    <p className="truncate text-[11px] text-foreground/85">{v.narration}</p>
                                  </TableCell>
                                  <TableCell className="px-2.5 py-2">
                                    <span className="inline-flex items-center rounded border border-border/70 bg-white/5 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                                      {v.paymentMode}
                                    </span>
                                  </TableCell>
                                  <TableCell className="px-2.5 py-2 text-right">
                                    <span className="font-mono text-[11px] tnum">{formatPKR(debit)}</span>
                                  </TableCell>
                                  <TableCell className="px-2.5 py-2 text-right">
                                    <span className="font-mono text-[11px] tnum">{formatPKR(credit)}</span>
                                  </TableCell>
                                  <TableCell className="px-2.5 py-2">
                                    <StatusBadge status={v.status} />
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </>
                  )}
                </section>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* ---------------- Onboard / Edit dialog ---------------- */}
      <Dialog open={formMode !== null} onOpenChange={(o) => { if (!o && !saving) setFormMode(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{formMode === "create" ? "Onboard Staff" : "Edit Staff Record"}</DialogTitle>
            <DialogDescription>
              {formMode === "create"
                ? "Register a new employee on the Pine Hills payroll. Employee number auto-generates when left blank."
                : "Update the record. Every change is written to the hash-chained audit log."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <p className="hud-label sm:col-span-2">IDENTITY</p>
            <Field label="Full Name" htmlFor="sf-name">
              <Input id="sf-name" className="h-9" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Col. (R) Imran Yousafzai" />
            </Field>
            <Field label="Father Name" htmlFor="sf-father">
              <Input id="sf-father" className="h-9" value={form.fatherName} onChange={(e) => setForm((f) => ({ ...f, fatherName: e.target.value }))} placeholder="Abdul Wali Khan" />
            </Field>
            <Field label="CNIC" htmlFor="sf-cnic">
              <Input id="sf-cnic" className="h-9 font-mono" value={form.cnic} onChange={(e) => setForm((f) => ({ ...f, cnic: e.target.value }))} placeholder="35202-1234567-1" />
            </Field>
            <Field label="Employee No" htmlFor="sf-empno" className={formMode === "create" ? "" : "opacity-70"}>
              <Input
                id="sf-empno"
                className="h-9 font-mono"
                value={form.empNo}
                onChange={(e) => setForm((f) => ({ ...f, empNo: e.target.value }))}
                placeholder="Auto-generated if blank"
                disabled={formMode !== "create"}
              />
            </Field>

            <p className="hud-label pt-1 sm:col-span-2">ROLE &amp; STATUS</p>
            <Field label="Designation" htmlFor="sf-designation">
              <Input id="sf-designation" className="h-9" value={form.designation} onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))} placeholder="Principal / Clinical Instructor" />
            </Field>
            <Field label="Department" htmlFor="sf-department">
              <Select value={form.department} onValueChange={(v) => setForm((f) => ({ ...f, department: v }))}>
                <SelectTrigger id="sf-department" className="h-9 w-full">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {formDepartmentOptions.map((d) => (
                    <SelectItem key={d} value={d}>
                      {deptLabel(d)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Employment Type" htmlFor="sf-type">
              <Select value={form.employmentType} onValueChange={(v) => setForm((f) => ({ ...f, employmentType: v }))}>
                <SelectTrigger id="sf-type" className="h-9 w-full">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {EMPLOYMENT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t.charAt(0) + t.slice(1).toLowerCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Status" htmlFor="sf-status">
              <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}>
                <SelectTrigger id="sf-status" className="h-9 w-full">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {STAFF_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Join Date" htmlFor="sf-join">
              <Input id="sf-join" type="date" className="h-9" value={form.joinDate} onChange={(e) => setForm((f) => ({ ...f, joinDate: e.target.value }))} />
            </Field>
            <div />

            <p className="hud-label pt-1 sm:col-span-2">CONTACT</p>
            <Field label="Phone" htmlFor="sf-phone">
              <Input id="sf-phone" className="h-9 font-mono" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="0300-0000000" />
            </Field>
            <Field label="Email" htmlFor="sf-email">
              <Input id="sf-email" type="email" className="h-9" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="name@pinehills.edu.pk" />
            </Field>

            <p className="hud-label pt-1 sm:col-span-2">BANKING &amp; COMPLIANCE</p>
            <Field label="Bank Name" htmlFor="sf-bank">
              <Input id="sf-bank" className="h-9" value={form.bankName} onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))} placeholder="Bank of Khyber" />
            </Field>
            <Field label="Account No" htmlFor="sf-account">
              <Input id="sf-account" className="h-9 font-mono" value={form.bankAccount} onChange={(e) => setForm((f) => ({ ...f, bankAccount: e.target.value }))} placeholder="0012-3456789-01" />
            </Field>
            <Field label="EOBI No" htmlFor="sf-eobi">
              <Input id="sf-eobi" className="h-9 font-mono" value={form.eobiNo} onChange={(e) => setForm((f) => ({ ...f, eobiNo: e.target.value }))} placeholder="EOBI-0000000" />
            </Field>
            <div />

            <p className="hud-label pt-1 sm:col-span-2">COMPENSATION</p>
            <Field label="Basic Salary (PKR)" htmlFor="sf-salary">
              <Input id="sf-salary" type="number" min={0} className="h-9 font-mono" value={form.basicSalary} onChange={(e) => setForm((f) => ({ ...f, basicSalary: e.target.value }))} placeholder="45000" />
            </Field>
            <div className="flex items-end pb-0.5">
              <p className="text-[10.5px] leading-relaxed text-muted-foreground">Allowances below are added to basic salary for the monthly payroll cost.</p>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between">
                <Label className="hud-label">Allowances</Label>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                  onClick={() => setForm((f) => ({ ...f, allowances: [...f.allowances, { name: "", amount: "" }] }))}
                >
                  <Plus className="h-3 w-3" /> Add Allowance
                </Button>
              </div>
              {form.allowances.length === 0 && (
                <p className="text-[11px] text-muted-foreground">No allowances — basic salary only.</p>
              )}
              {form.allowances.map((a, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input
                    value={a.name}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        allowances: f.allowances.map((x, xi) => (xi === i ? { ...x, name: e.target.value } : x)),
                      }))
                    }
                    placeholder="House Rent"
                    className="h-9 flex-1"
                    aria-label={`Allowance ${i + 1} name`}
                  />
                  <Input
                    value={a.amount}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        allowances: f.allowances.map((x, xi) => (xi === i ? { ...x, amount: e.target.value } : x)),
                      }))
                    }
                    type="number"
                    min={0}
                    placeholder="0"
                    className="h-9 w-28 font-mono"
                    aria-label={`Allowance ${i + 1} amount`}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 w-9 shrink-0 p-0 text-muted-foreground hover:text-[var(--signal-red)]"
                    onClick={() => setForm((f) => ({ ...f, allowances: f.allowances.filter((_, xi) => xi !== i) }))}
                    aria-label={`Remove allowance ${i + 1}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <p className="hud-label pt-1 sm:col-span-2">NOTES</p>
            <Field label="Qualifications" htmlFor="sf-quals" className="sm:col-span-2">
              <Textarea id="sf-quals" rows={2} value={form.qualifications} onChange={(e) => setForm((f) => ({ ...f, qualifications: e.target.value }))} placeholder="BSN, MSc Nursing, PMC registered" />
            </Field>
            <Field label="Notes" htmlFor="sf-notes" className="sm:col-span-2">
              <Textarea id="sf-notes" rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Internal remarks" />
            </Field>
          </div>

          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setFormMode(null)} disabled={saving}>
              Cancel
            </Button>
            <Button className="h-9 gap-2" onClick={() => void submitForm()} disabled={saving}>
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {formMode === "create" ? "Onboard Staff" : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------------- Voucher lines dialog ---------------- */}
      <Dialog open={voucher !== null} onOpenChange={(o) => { if (!o) setVoucher(null); }}>
        {voucher && (
          <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-mono text-sm">{voucher.voucherNo}</DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">{voucher.narration}</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              <ProfileField label="Date" value={fmtDate(voucher.date)} />
              <ProfileField label="Type" value={voucher.type} />
              <ProfileField label="Payment Mode" value={voucher.paymentMode} />
              <div>
                <p className="hud-label mb-0.5">Status</p>
                <StatusBadge status={voucher.status} />
              </div>
            </div>
            <Separator />
            <div>
              <p className="hud-label mb-2">JOURNAL LINES · DOUBLE ENTRY</p>
              <div className="space-y-1.5">
                {voucher.lines.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-white/[0.02] px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">
                        <span className="font-mono text-[10px] text-muted-foreground">{l.account.code}</span> · {l.account.name}
                      </p>
                      {l.narration && <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">{l.narration}</p>}
                    </div>
                    <div className="flex shrink-0 gap-4 font-mono text-xs tnum">
                      <span className="w-20 text-right">{l.debit ? formatPKR(l.debit) : "—"}</span>
                      <span className="w-20 text-right text-muted-foreground">{l.credit ? formatPKR(l.credit) : "—"}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <DialogFooter className="items-center">
              <span className="mr-auto font-mono text-[10.5px] text-muted-foreground tnum">
                DR {formatPKR(voucher.lines.reduce((a, l) => a + l.debit, 0))} · CR {formatPKR(voucher.lines.reduce((a, l) => a + l.credit, 0))}
              </span>
              <Button variant="outline" className="h-9" onClick={() => setVoucher(null)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* ID card generator (ISO ID-1, QR-verified) */}
      <IdCardDialog
        open={!!cardTarget}
        onOpenChange={(o) => !o && setCardTarget(null)}
        endpoint={cardTarget ? `/api/staff/${cardTarget.id}/card` : ""}
        title={cardTarget ? `ID Card — ${cardTarget.name}` : "Staff ID Card"}
      />
    </div>
  );
}
