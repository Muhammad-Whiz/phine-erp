"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Camera,
  Download,
  Eraser,
  FileText,
  GraduationCap,
  IdCard as IdBadgeIcon,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Pencil,
  PenLine,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  UserRound,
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
import { Button } from "@/components/ui/button";
import { IdCardDialog } from "@/components/pinehills/kit/id-card";
import { PrintDocDialog, StatementPrintBody, type StatementDocData } from "@/components/pinehills/kit/print-docs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ExportMenu } from "@/components/pinehills/kit/export-menu";
import { usePineHills } from "@/lib/store";
import { can } from "@/lib/permissions";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Types — API payloads (no any, ever)                                 */
/* ------------------------------------------------------------------ */

interface FeeChallan {
  id: string;
  challanNo: string;
  month: number;
  year: number;
  totalAmount: number;
  paidAmount: number;
  status: string;
  dueDate: string | null;
}

/** One row of the student's document register (Student.documentsJson). */
interface StudentDocument {
  name: string;
  kind: string; // B-FORM | CNIC | CERTIFICATE | PHOTO | OTHER
  addedAt: string;
  dataUrl?: string;
}

interface StudentBase {
  id: string;
  rollNo: string;
  name: string;
  fatherName: string;
  cnic: string | null;
  dob: string | null;
  gender: string | null;
  program: string;
  programId: string | null;
  className: string | null;
  section: string | null;
  shift: string | null;
  phone: string | null;
  guardianPhone: string | null;
  address: string | null;
  photoUrl: string | null;
  signatureUrl: string | null;
  status: string;
  admissionDate: string | null;
  monthlyFee: number;
  registrationFee: number;
  registrationWaived: boolean;
  syllabusJson: string | null;
  documentsJson: string | null;
  hostelResident: boolean;
  hostelRoom: string | null;
  transportRoute: string | null;
  medicalNotes: string | null;
  notes: string | null;
  createdAt: string;
  programRef?: { id: string; name: string; code: string; durationLabel: string | null; registrationWaived: boolean; registrationFee: number } | null;
}

interface ProgramSummary {
  id: string;
  code: string;
  name: string;
  durationLabel: string | null;
  affiliationBody?: string | null;
  monthlyFee: number;
  registrationFee: number;
  registrationWaived: boolean;
  admissionFee: number;
  syllabusJson: string | null;
  description: string | null;
  isActive: boolean;
  _count?: { students: number };
}

export interface SyllabusTerm { term: string; subjects: string[] }

function parseSyllabus(json: string | null | undefined): SyllabusTerm[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json) as Array<{ term?: string; subjects?: string[] }>;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((t) => ({ term: String(t.term ?? ""), subjects: Array.isArray(t.subjects) ? t.subjects.map(String) : [] }));
  } catch {
    return [];
  }
}

function parseDocuments(json: string | null | undefined): StudentDocument[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json) as Array<Partial<StudentDocument>>;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((d) => ({
      name: String(d?.name ?? "Untitled"),
      kind: String(d?.kind ?? "OTHER"),
      addedAt: String(d?.addedAt ?? new Date().toISOString()),
      dataUrl: typeof d?.dataUrl === "string" && d.dataUrl.startsWith("data:") ? d.dataUrl : undefined,
    }));
  } catch {
    return [];
  }
}

interface StudentRow extends StudentBase {
  challans: FeeChallan[];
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

interface StudentDetailPayload {
  student: StudentRow;
  deposits: SecurityDeposit[];
  vouchers: Voucher[];
  totals: { billed: number; paid: number; outstanding: number; depositHeld: number };
}

interface StudentFormState {
  name: string;
  fatherName: string;
  rollNo: string;
  program: string;
  programId: string;
  className: string;
  section: string;
  shift: string;
  phone: string;
  guardianPhone: string;
  cnic: string;
  dob: string;
  address: string;
  monthlyFee: string;
  status: string;
  admissionDate: string;
  hostelResident: boolean;
  hostelRoom: string;
  transportRoute: string;
  medicalNotes: string;
  notes: string;
}

/* ------------------------------------------------------------------ */
/* Constants & helpers                                                 */
/* ------------------------------------------------------------------ */

const STUDENT_STATUSES: { value: string; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "PASSOUT", label: "Passout" },
  { value: "DROPPED", label: "Dropped" },
  { value: "SUSPENDED", label: "Suspended" },
];

// Fallback program names for the filter dropdown when the catalog has not
// loaded yet — the live catalog from /api/programs always takes precedence.
const FALLBACK_PROGRAMS = [
  "BS Nursing (Generic)",
  "Post RN BSN",
  "Certified Nursing Assistant",
  "Lady Health Visitor",
  "Radiology Technician",
  "Anesthesia Technician",
  "Surgical Technology",
  "B-Pharmacy",
] as const;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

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

function studentDues(s: StudentRow): number {
  return s.challans.reduce((acc, c) => acc + (c.totalAmount - c.paidAmount), 0);
}

/* ---------------- identity media helpers ---------------- */

const MAX_PHOTO_EDGE = 320; // px — client-side downscale before upload

/** Approximate decoded byte size of a data URL (base64 ≈ 4/3 of binary). */
function dataUrlBytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(",");
  if (idx < 0) return Number.MAX_SAFE_INTEGER;
  const b64 = dataUrl.slice(idx + 1);
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
}

/**
 * Downscale an image file through a canvas — max 320px on the long edge,
 * JPEG quality 0.8 — so a photo lands as a ~10–30 KB data URL, never a
 * multi-megabyte blob.
 */
async function downscaleImageFile(file: File): Promise<string> {
  const raw = await readFileAsDataUrl(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new window.Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("That file could not be decoded as an image."));
    el.src = raw;
  });
  const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

/* ---------------- defaulter derivation (real challans only) ---------------- */

const OVERDUE_STATUSES = new Set(["UNPAID", "PARTIAL", "OVERDUE"]);

/** Number of challans past their due date without full payment. */
function countOverdueChallans(challans: FeeChallan[]): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return challans.filter(
    (c) => OVERDUE_STATUSES.has(c.status) && !!c.dueDate && new Date(c.dueDate) < today
  ).length;
}

function emptyStudentForm(): StudentFormState {
  return {
    name: "",
    fatherName: "",
    rollNo: "",
    program: "",
    programId: "",
    className: "",
    section: "",
    shift: "",
    phone: "",
    guardianPhone: "",
    cnic: "",
    dob: "",
    address: "",
    monthlyFee: "",
    status: "ACTIVE",
    admissionDate: new Date().toISOString().slice(0, 10),
    hostelResident: false,
    hostelRoom: "",
    transportRoute: "",
    medicalNotes: "",
    notes: "",
  };
}

function studentToForm(s: StudentBase): StudentFormState {
  return {
    name: s.name,
    fatherName: s.fatherName,
    rollNo: s.rollNo,
    program: s.program,
    programId: s.programId ?? "",
    className: s.className ?? "",
    section: s.section ?? "",
    shift: s.shift ?? "",
    phone: s.phone ?? "",
    guardianPhone: s.guardianPhone ?? "",
    cnic: s.cnic ?? "",
    dob: s.dob ? s.dob.slice(0, 10) : "",
    address: s.address ?? "",
    monthlyFee: String(s.monthlyFee ?? 0),
    status: s.status,
    admissionDate: s.admissionDate ? s.admissionDate.slice(0, 10) : "",
    hostelResident: s.hostelResident,
    hostelRoom: s.hostelRoom ?? "",
    transportRoute: s.transportRoute ?? "",
    medicalNotes: s.medicalNotes ?? "",
    notes: s.notes ?? "",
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

/* ------------------------------------------------------------------ */
/* StudentsView — Students 360°                                        */
/* ------------------------------------------------------------------ */

export function StudentsView() {
  const { actingUser, setView } = usePineHills();
  const canWriteStudents = can(actingUser?.role ?? "VIEWER", actingUser?.permissions, "students", "WRITE");
  const canWritePrograms = can(actingUser?.role ?? "VIEWER", actingUser?.permissions, "programs", "WRITE");

  /* list state */
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /* program catalog */
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);

  /* filters */
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [program, setProgram] = useState("ALL");
  const [status, setStatus] = useState("ALL");

  /* 360 sheet */
  const [sheetOpen, setSheetOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeRow, setActiveRow] = useState<StudentRow | null>(null);
  const [detail, setDetail] = useState<StudentDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  /* create / edit form */
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [cardTarget, setCardTarget] = useState<{ id: string; name: string } | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);
  const [form, setForm] = useState<StudentFormState>(emptyStudentForm);
  const [saving, setSaving] = useState(false);

  /* program manager */
  const [programsOpen, setProgramsOpen] = useState(false);

  /* ledger drill-down */
  const [voucher, setVoucher] = useState<Voucher | null>(null);

  /* identity media — PATCH-in-place inside the 360° sheet, or held
     pending on the enroll dialog until the student exists */
  const [updatingMedia, setUpdatingMedia] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [pendingSignature, setPendingSignature] = useState<string | null>(null);

  /* debounced search */
  useEffect(() => {
    const t = window.setTimeout(() => setQ(searchInput.trim()), 350);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (program !== "ALL") params.set("program", program);
      if (status !== "ALL") params.set("status", status);
      const qs = params.toString();
      const d = await api<{ students: StudentRow[] }>(`/api/students${qs ? `?${qs}` : ""}`);
      setRows(d.students);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load students");
    } finally {
      setLoading(false);
    }
  }, [q, program, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadPrograms = useCallback(async () => {
    try {
      const d = await api<{ programs: ProgramSummary[] }>("/api/programs");
      setPrograms(d.programs);
    } catch {
      /* catalog is supplementary — the registry still renders without it */
    }
  }, []);

  useEffect(() => {
    void loadPrograms();
  }, [loadPrograms]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setDetailError(null);
    setDetail(null);
    try {
      const d = await api<StudentDetailPayload>(`/api/students/${id}`);
      setDetail(d);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const openStudent = useCallback(
    (id: string) => {
      setActiveRow(rows.find((r) => r.id === id) ?? null);
      setActiveId(id);
      setSheetOpen(true);
      void loadDetail(id);
    },
    [rows, loadDetail]
  );

  const openForm = useCallback((mode: "create" | "edit", student?: StudentBase) => {
    setForm(mode === "edit" && student ? studentToForm(student) : emptyStudentForm());
    setPendingPhoto(null);
    setPendingSignature(null);
    setFormMode(mode);
  }, []);

  /**
   * PATCH identity-media / document fields for the active student and
   * fold the updated row back into every live state copy.
   */
  const patchStudent = useCallback(
    async (fields: Record<string, unknown>, successTitle: string) => {
      if (!activeId) return false;
      setUpdatingMedia(true);
      try {
        const res = await api<{ student: StudentBase }>(`/api/students/${activeId}`, {
          method: "PATCH",
          body: JSON.stringify(fields),
        });
        setDetail((d) => (d ? { ...d, student: { ...d.student, ...res.student } } : d));
        setActiveRow((r) => (r ? { ...r, ...res.student } : r));
        toast({ title: successTitle });
        return true;
      } catch (err) {
        toast({
          title: "Could not update the profile",
          description: err instanceof Error ? err.message : "Request failed",
          variant: "destructive",
        });
        return false;
      } finally {
        setUpdatingMedia(false);
      }
    },
    [activeId]
  );

  const submitForm = useCallback(async () => {
    if (!form.name.trim() || !form.fatherName.trim()) {
      toast({ title: "Missing fields", description: "Name and father name are required.", variant: "destructive" });
      return;
    }
    if (formMode === "create" && !form.program) {
      toast({ title: "Program required", description: "Select a program of study for this student.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        fatherName: form.fatherName.trim(),
        program: form.program,
        programId: form.programId || null,
        className: form.className.trim() || null,
        section: form.section.trim() || null,
        shift: form.shift || null,
        phone: form.phone.trim() || null,
        guardianPhone: form.guardianPhone.trim() || null,
        cnic: form.cnic.trim() || null,
        dob: form.dob || null,
        address: form.address.trim() || null,
        monthlyFee: Number(form.monthlyFee) || 0,
        hostelResident: form.hostelResident,
        hostelRoom: form.hostelRoom.trim() || null,
        transportRoute: form.transportRoute.trim() || null,
        medicalNotes: form.medicalNotes.trim() || null,
        notes: form.notes.trim() || null,
        status: form.status || "ACTIVE",
        admissionDate: form.admissionDate || null,
      };
      if (formMode === "create") {
        payload.rollNo = form.rollNo.trim() || undefined;
        const res = await api<{ student: StudentBase }>("/api/students", { method: "POST", body: JSON.stringify(payload) });
        // Identity media captured pre-enrollment lands right after the row exists.
        if (pendingPhoto || pendingSignature) {
          try {
            await api(`/api/students/${res.student.id}`, {
              method: "PATCH",
              body: JSON.stringify({
                ...(pendingPhoto ? { photoUrl: pendingPhoto } : {}),
                ...(pendingSignature ? { signatureUrl: pendingSignature } : {}),
              }),
            });
          } catch {
            toast({ title: "Enrolled — but the photo/signature could not be attached", description: "Add it from the 360° profile.", variant: "destructive" });
          }
        }
        toast({ title: "Student enrolled", description: `${res.student.rollNo} — ${res.student.name}${res.student.registrationWaived ? " · registration FREE" : ""}` });
      } else if (activeId) {
        const res = await api<{ student: StudentBase }>(`/api/students/${activeId}`, { method: "PATCH", body: JSON.stringify(payload) });
        setDetail((d) => (d ? { ...d, student: { ...d.student, ...res.student } } : d));
        setActiveRow((r) => (r ? { ...r, ...res.student } : r));
        toast({ title: "Student record updated", description: `${res.student.rollNo} — ${res.student.name}` });
      }
      setFormMode(null);
      void load();
      void loadPrograms();
    } catch (err) {
      toast({
        title: "Could not save student",
        description: err instanceof Error ? err.message : "Request failed",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }, [form, formMode, activeId, load, pendingPhoto, pendingSignature]);

  /* derived stats */
  const stats = useMemo(() => {
    const active = rows.filter((s) => s.status === "ACTIVE");
    return {
      activeCount: active.length,
      programs: new Set(rows.map((s) => s.program)).size,
      monthlyBill: active.reduce((sum, s) => sum + s.monthlyFee, 0),
      outstanding: rows.reduce((sum, s) => sum + studentDues(s), 0),
      filtered: q !== "" || program !== "ALL" || status !== "ALL",
    };
  }, [rows, q, program, status]);

  const formProgramOptions = useMemo(() => {
    if (form.programId) {
      const selected = programs.find((p) => p.id === form.programId);
      if (selected) return [selected];
    }
    return programs;
  }, [form.programId, programs]);

  const selectedProgram = useMemo(
    () => programs.find((p) => p.id === form.programId) ?? null,
    [form.programId, programs]
  );

  const filterProgramOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of programs) set.add(p.name);
    for (const r of rows) set.add(r.program);
    if (set.size === 0) FALLBACK_PROGRAMS.forEach((p) => set.add(p));
    return Array.from(set).sort();
  }, [programs, rows]);

  const header = detail?.student ?? activeRow;
  const sheetOverdue = header ? countOverdueChallans(header.challans) : 0;

  /* ---------------- loading / error shells ---------------- */

  if (loading && rows.length === 0) {
    return (
      <div>
        <PageHeader
          kicker="REGISTRY · STUDENTS"
          title="Students"
          subtitle="Click any student for the 360° profile — fees, deposits, full financial ledger, everything traceable."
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
          kicker="REGISTRY · STUDENTS"
          title="Students"
          subtitle="Click any student for the 360° profile — fees, deposits, full financial ledger, everything traceable."
        />
        <HudPanel className="flex flex-col items-center px-6 py-14 text-center">
          <AlertTriangle className="mb-3 h-8 w-8 text-[var(--signal-red)]" />
          <p className="text-sm font-semibold">Failed to load students</p>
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
        kicker="REGISTRY · STUDENTS"
        title="Students"
        subtitle="Click any student for the 360° profile — fees, deposits, full financial ledger, everything traceable."
      />

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
        {/* Toolbar */}
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative sm:min-w-[220px] sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, roll no or father name"
              className="h-9 pl-9"
            />
          </div>
          <Select value={program} onValueChange={setProgram}>
            <SelectTrigger className="h-9 w-full sm:w-[190px]">
              <SelectValue placeholder="All programs" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Programs</SelectItem>
              {filterProgramOptions.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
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
              {STUDENT_STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2 sm:ml-auto">
            {canWritePrograms && (
              <Button variant="outline" className="h-9 gap-2" onClick={() => setProgramsOpen(true)}>
                <BookOpen className="h-3.5 w-3.5" /> Programs
              </Button>
            )}
            <ExportMenu type="students" label="Student Register" />
            {canWriteStudents && (
              <Button className="h-9 gap-2" onClick={() => openForm("create")}>
                <UserPlus className="h-3.5 w-3.5" /> Enroll Student
              </Button>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Active Students" value={stats.activeCount} tone="gold" icon={<GraduationCap className="h-4 w-4" />} sub="Status ACTIVE on the roll" delay={0} />
          <StatCard label="Programs" value={stats.programs} tone="cyan" icon={<BookOpen className="h-4 w-4" />} sub="Distinct programs loaded" delay={0.05} />
          <StatCard label="Monthly Fee Bill" value={stats.monthlyBill} money compact tone="default" icon={<Wallet className="h-4 w-4" />} sub="Sum of active student fees" delay={0.1} />
          <StatCard label="Outstanding" value={stats.outstanding} money compact tone="amber" icon={<AlertTriangle className="h-4 w-4" />} sub="From loaded challans" delay={0.15} />
        </div>

        {/* Registry table / empty state */}
        {rows.length === 0 ? (
          <HudPanel className="mt-4">
            {stats.filtered ? (
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title="No students match the current filters"
                message="Adjust the search term, program or status filter to widen the sweep."
                action={
                  <Button
                    variant="outline"
                    className="h-9"
                    onClick={() => {
                      setSearchInput("");
                      setProgram("ALL");
                      setStatus("ALL");
                    }}
                  >
                    Clear Filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<GraduationCap className="h-6 w-6" />}
                title="No students enrolled yet"
                message="The registry is empty. Enroll the first student to start billing, hostels and the 360° trail."
                action={
                  canWriteStudents ? (
                    <Button className="h-9 gap-2" onClick={() => openForm("create")}>
                      <UserPlus className="h-3.5 w-3.5" /> Enroll Student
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
                <p className="text-sm font-semibold">Student Registry</p>
                <p className="hud-label mt-0.5">{rows.length} RECORDS · NEWEST ENROLLMENT FIRST</p>
              </div>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="hud-label px-3">Roll No</TableHead>
                  <TableHead className="hud-label px-3">Student</TableHead>
                  <TableHead className="hud-label px-3">Program</TableHead>
                  <TableHead className="hud-label px-3">Contact</TableHead>
                  <TableHead className="hud-label px-3 text-right">Monthly Fee</TableHead>
                  <TableHead className="hud-label px-3 text-right">Dues</TableHead>
                  <TableHead className="hud-label px-3">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((s) => {
                  const dues = studentDues(s);
                  const overdue = countOverdueChallans(s.challans);
                  return (
                    <TableRow key={s.id} className="hud-row cursor-pointer" onClick={() => openStudent(s.id)}>
                      <TableCell className="px-3">
                        <span className="font-mono text-xs text-foreground/90">{s.rollNo}</span>
                      </TableCell>
                      <TableCell className="px-3">
                        <p className="flex items-center gap-1.5 text-xs font-medium">
                          <span className="truncate">{s.name}</span>
                          {overdue > 0 && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  data-testid="defaulter-dot"
                                  className="inline-block h-2 w-2 shrink-0 cursor-help rounded-full bg-[var(--signal-red)] shadow-[0_0_7px_rgba(255,59,59,0.85)]"
                                />
                              </TooltipTrigger>
                              <TooltipContent>
                                Defaulter — {overdue} overdue challan{overdue === 1 ? "" : "s"}
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-muted-foreground">s/o {s.fatherName}</p>
                      </TableCell>
                      <TableCell className="px-3">
                        <p className="text-xs">{s.program}</p>
                        <p className="mt-0.5 max-w-[180px] truncate text-[10.5px] text-muted-foreground">{s.className ?? "—"}</p>
                      </TableCell>
                      <TableCell className="px-3">
                        <span className="font-mono text-xs text-muted-foreground">{s.phone ?? "—"}</span>
                      </TableCell>
                      <TableCell className="px-3 text-right">
                        <span className="font-mono text-xs tnum">{formatPKR(s.monthlyFee)}</span>
                      </TableCell>
                      <TableCell className="px-3 text-right">
                        <span className={cn("font-mono text-xs tnum", dues > 0 ? "font-semibold text-[var(--signal-amber)]" : "text-muted-foreground")}>
                          {formatPKR(dues)}
                        </span>
                      </TableCell>
                      <TableCell className="px-3">
                        <StatusBadge status={s.status} />
                      </TableCell>
                    </TableRow>
                  );
                })}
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
          {!header && <SheetTitle className="sr-only">Student 360 profile</SheetTitle>}
          {header && (
            <SheetHeader className="gap-0 border-b border-border px-5 py-4">
              <div className="flex items-start gap-3.5 pr-8">
                {header.photoUrl ? (
                  <img
                    src={header.photoUrl}
                    alt={`Photo of ${header.name}`}
                    className="h-12 w-12 shrink-0 rounded-xl border border-[rgba(240,165,0,0.3)] object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[rgba(240,165,0,0.3)] bg-[rgba(240,165,0,0.07)] font-mono text-sm font-bold tracking-wider text-[var(--gold)]">
                    {initials(header.name)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SheetTitle className="text-base font-semibold tracking-tight">{header.name}</SheetTitle>
                    <StatusBadge status={header.status} />
                    {sheetOverdue > 0 && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            data-testid="defaulter-chip"
                            className="inline-flex cursor-help items-center gap-1.5 rounded-full border border-[rgba(255,59,59,0.4)] bg-[rgba(255,59,59,0.12)] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--signal-red)]"
                          >
                            <span className="pulse-dot" data-tone="red" aria-hidden />
                            Defaulter · {sheetOverdue} overdue
                          </span>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-[220px]">
                          {sheetOverdue} challan{sheetOverdue === 1 ? "" : "s"} past the due date without full payment — collect or escalate.
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                    {header.rollNo} · {header.program}
                    {header.section ? ` · Sec ${header.section}` : ""}
                    {header.shift ? ` · ${header.shift}` : ""}
                  </p>
                </div>
              </div>
              <SheetDescription className="sr-only">Student 360 degree profile with fees, deposits and financial ledger</SheetDescription>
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
                  <StatCard label="Total Billed" value={detail.totals.billed} money compact tone="gold" sub="All challans raised" />
                  <StatCard label="Total Paid" value={detail.totals.paid} money compact tone="emerald" sub="Collected to date" delay={0.05} />
                  <StatCard label="Outstanding" value={detail.totals.outstanding} money compact tone="amber" sub="Billed minus paid" delay={0.1} />
                  <StatCard label="Deposit Held" value={detail.totals.depositHeld} money compact tone="cyan" sub="Liability on balance sheet" delay={0.15} />
                </div>

                {/* 1 · Profile */}
                <section className="border-b border-border/60 px-5 py-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="hud-label">PROFILE · IDENTITY &amp; CONTACT</p>
                    <div className="flex gap-2">
                      <Button variant="outline" className="h-9 gap-1.5 px-3" onClick={() => setStatementOpen(true)}>
                        <Printer className="h-3 w-3" /> Statement
                      </Button>
                      <Button variant="outline" className="h-9 gap-1.5 px-3" onClick={() => setCardTarget({ id: detail.student.id, name: detail.student.name })}>
                        <IdBadgeIcon /> ID Card
                      </Button>
                      <Button variant="outline" className="h-9 gap-1.5 px-3" onClick={() => openForm("edit", detail.student)}>
                        <Pencil className="h-3 w-3" /> Edit
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <ProfileField label="CNIC" value={detail.student.cnic ?? "—"} />
                    <ProfileField label="Date of Birth" value={fmtDate(detail.student.dob)} />
                    <ProfileField label="Guardian Phone" value={detail.student.guardianPhone ?? "—"} />
                    <ProfileField label="Phone" value={detail.student.phone ?? "—"} />
                    <ProfileField
                      label="Hostel Room"
                      value={
                        detail.student.hostelResident
                          ? detail.student.hostelRoom ?? "Room pending"
                          : "Day scholar"
                      }
                    />
                    <ProfileField label="Transport Route" value={detail.student.transportRoute ?? "—"} />
                    <ProfileField label="Monthly Fee" value={formatPKR(detail.student.monthlyFee)} />
                    <div>
                      <p className="hud-label mb-0.5">Registration Fee</p>
                      {detail.student.registrationWaived ? (
                        <span className="inline-flex items-center rounded border border-[rgba(16,185,129,0.35)] bg-[rgba(16,185,129,0.08)] px-2 py-0.5 text-[11px] font-semibold text-[var(--signal-emerald)]">FREE</span>
                      ) : (
                        <p className="text-xs leading-relaxed text-foreground/85">{formatPKR(detail.student.registrationFee)}</p>
                      )}
                    </div>
                    <ProfileField label="Admitted On" value={fmtDate(detail.student.admissionDate)} />
                    <ProfileField label="Address" value={detail.student.address ?? "—"} wide />
                    <ProfileField label="Medical Notes" value={detail.student.medicalNotes ?? "None recorded"} wide />
                    <ProfileField label="Notes" value={detail.student.notes ?? "—"} wide />
                  </div>
                </section>

                {/* 1a · Identity media — photo & signature, patched in place */}
                <section className="border-b border-border/60 px-5 py-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="hud-label">PHOTO &amp; SIGNATURE · IDENTITY MEDIA</p>
                    {updatingMedia && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--gold)]" />}
                  </div>
                  <MediaCapture
                    photoUrl={detail.student.photoUrl}
                    signatureUrl={detail.student.signatureUrl}
                    disabled={updatingMedia || !canWriteStudents}
                    onPhotoChange={(dataUrl) =>
                      void patchStudent({ photoUrl: dataUrl }, dataUrl ? "Photo updated" : "Photo removed")
                    }
                    onSignatureChange={(dataUrl) =>
                      void patchStudent({ signatureUrl: dataUrl }, dataUrl ? "Signature saved" : "Signature removed")
                    }
                  />
                </section>

                {/* 1b · Documents register — real files (≤ 150 KB inline) + metadata records */}
                <DocumentsSection
                  documents={parseDocuments(detail.student.documentsJson)}
                  disabled={updatingMedia || !canWriteStudents}
                  onSave={(docs, title) => void patchStudent({ documents: docs }, title)}
                />

                {/* 1c · Syllabus */}
                {(() => {
                  const syllabus = parseSyllabus(detail.student.syllabusJson);
                  if (syllabus.length === 0) return null;
                  return (
                    <section className="border-b border-border/60 px-5 py-4">
                      <div className="mb-3 flex items-center justify-between">
                        <p className="hud-label">SYLLABUS · {detail.student.program.toUpperCase()}</p>
                        <span className="font-mono text-[10px] text-muted-foreground">{syllabus.length} TERM(S)</span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {syllabus.map((t, i) => (
                          <div key={`${t.term}-${i}`} className="rounded-lg border border-[rgba(240,165,0,0.18)] bg-[rgba(240,165,0,0.04)] px-3 py-2.5">
                            <p className="text-[11px] font-semibold text-[var(--gold)]">{t.term || `Term ${i + 1}`}</p>
                            <ul className="mt-1.5 space-y-0.5">
                              {t.subjects.map((s, si) => (
                                <li key={si} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-foreground/80">
                                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[rgba(240,165,0,0.6)]" />
                                  {s}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </section>
                  );
                })()}

                {/* 2 · Fee ledger — challan-by-challan, derived from real rows */}
                <section className="border-b border-border/60 px-5 py-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="hud-label">FEE LEDGER · CHALLANS</p>
                    <span className="font-mono text-[10px] text-muted-foreground tnum">{detail.student.challans.length} CHALLANS</span>
                  </div>
                  {detail.student.challans.length === 0 ? (
                    <EmptyState
                      className="py-8"
                      icon={<ReceiptText className="h-6 w-6" />}
                      title="No challans raised yet"
                      message="Monthly billing lands here challan by challan. Run the billing batch from the Fee Challans module."
                      action={
                        <Button variant="outline" className="h-9 gap-2" onClick={() => setView("fees")}>
                          <Wallet className="h-3.5 w-3.5" /> Open Fee Challans
                        </Button>
                      }
                    />
                  ) : (
                    <>
                      <div className="overflow-hidden rounded-lg border border-border/60">
                        <Table>
                          <TableHeader>
                            <TableRow className="hover:bg-transparent">
                              <TableHead className="hud-label px-2.5 py-2">Challan</TableHead>
                              <TableHead className="hud-label px-2.5 py-2">Month</TableHead>
                              <TableHead className="hud-label px-2.5 py-2 text-right">Total</TableHead>
                              <TableHead className="hud-label px-2.5 py-2 text-right">Paid</TableHead>
                              <TableHead className="hud-label px-2.5 py-2">Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {detail.student.challans.map((c) => (
                              <TableRow key={c.id} className="hud-row">
                                <TableCell className="px-2.5 py-2">
                                  <p className="font-mono text-[11px]">{c.challanNo}</p>
                                  <p className="mt-0.5 font-mono text-[9.5px] text-muted-foreground">due {fmtDate(c.dueDate)}</p>
                                </TableCell>
                                <TableCell className="px-2.5 py-2 text-[11px]">{monthLabel(c.month, c.year)}</TableCell>
                                <TableCell className="px-2.5 py-2 text-right">
                                  <span className="font-mono text-[11px] tnum">{formatPKR(c.totalAmount)}</span>
                                </TableCell>
                                <TableCell className="px-2.5 py-2 text-right">
                                  <span className="font-mono text-[11px] tnum text-muted-foreground">{formatPKR(c.paidAmount)}</span>
                                </TableCell>
                                <TableCell className="px-2.5 py-2">
                                  <StatusBadge status={c.status} />
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg border border-[rgba(240,165,0,0.22)] bg-[rgba(240,165,0,0.04)] px-3 py-2">
                        <span className="hud-label">BALANCE · BILLED {formatPKR(detail.totals.billed)} · PAID {formatPKR(detail.totals.paid)}</span>
                        <span className={cn("shrink-0 font-mono text-xs font-semibold tnum", detail.totals.outstanding > 0 ? "text-[var(--signal-amber)]" : "text-[var(--signal-emerald)]")}>
                          {formatPKR(detail.totals.outstanding)}
                        </span>
                      </div>
                    </>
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
                      <p className="mt-1 text-[11px] text-muted-foreground">Deposits received for this student will appear here as held liability.</p>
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
                      <p className="mt-1 text-[11px] text-muted-foreground">Fee receipts and deposit vouchers for this student will appear here.</p>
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

      {/* ---------------- Enroll / Edit dialog ---------------- */}
      <Dialog open={formMode !== null} onOpenChange={(o) => { if (!o && !saving) setFormMode(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{formMode === "create" ? "Enroll Student" : "Edit Student Record"}</DialogTitle>
            <DialogDescription>
              {formMode === "create"
                ? "Register a new student on the Pine Hills roll. Roll number auto-generates when left blank."
                : "Update the record. Every change is written to the hash-chained audit log."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <p className="hud-label sm:col-span-2">IDENTITY</p>
            <Field label="Full Name" htmlFor="st-name">
              <Input id="st-name" className="h-9" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Ayesha Khan" />
            </Field>
            <Field label="Father Name" htmlFor="st-father">
              <Input id="st-father" className="h-9" value={form.fatherName} onChange={(e) => setForm((f) => ({ ...f, fatherName: e.target.value }))} placeholder="Muhammad Khan" />
            </Field>
            <Field label="CNIC" htmlFor="st-cnic">
              <Input id="st-cnic" className="h-9 font-mono" value={form.cnic} onChange={(e) => setForm((f) => ({ ...f, cnic: e.target.value }))} placeholder="35202-1234567-1" />
            </Field>
            <Field label="Date of Birth" htmlFor="st-dob">
              <Input id="st-dob" type="date" className="h-9" value={form.dob} onChange={(e) => setForm((f) => ({ ...f, dob: e.target.value }))} />
            </Field>
            <Field label="Roll No" htmlFor="st-roll" className={formMode === "create" ? "" : "opacity-70"}>
              <Input
                id="st-roll"
                className="h-9 font-mono"
                value={form.rollNo}
                onChange={(e) => setForm((f) => ({ ...f, rollNo: e.target.value }))}
                placeholder="Auto-generated if blank"
                disabled={formMode !== "create"}
              />
            </Field>
            <Field label="Admission Date" htmlFor="st-admission">
              <Input id="st-admission" type="date" className="h-9" value={form.admissionDate} onChange={(e) => setForm((f) => ({ ...f, admissionDate: e.target.value }))} />
            </Field>

            {formMode === "create" && (
              <div className="rounded-lg border border-border/60 bg-white/[0.02] p-3 sm:col-span-2">
                <div className="mb-2.5 flex items-center justify-between">
                  <p className="hud-label">IDENTITY MEDIA · OPTIONAL</p>
                  <span className="font-mono text-[9.5px] text-muted-foreground">ATTACHES AT ENROLLMENT</span>
                </div>
                <MediaCapture
                  photoUrl={pendingPhoto}
                  signatureUrl={pendingSignature}
                  disabled={saving}
                  onPhotoChange={setPendingPhoto}
                  onSignatureChange={setPendingSignature}
                />
              </div>
            )}

            <p className="hud-label pt-1 sm:col-span-2">CONTACT</p>
            <Field label="Phone" htmlFor="st-phone">
              <Input id="st-phone" className="h-9 font-mono" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="0300-0000000" />
            </Field>
            <Field label="Guardian Phone" htmlFor="st-gphone">
              <Input id="st-gphone" className="h-9 font-mono" value={form.guardianPhone} onChange={(e) => setForm((f) => ({ ...f, guardianPhone: e.target.value }))} placeholder="0345-0000000" />
            </Field>
            <Field label="Address" htmlFor="st-address" className="sm:col-span-2">
              <Textarea id="st-address" rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder="House, street, town, district" />
            </Field>

            <p className="hud-label pt-1 sm:col-span-2">ACADEMICS &amp; FEES</p>
            <Field label="Program" htmlFor="st-program">
              <Select
                value={form.programId || form.program}
                onValueChange={(v) => {
                  const p = programs.find((x) => x.id === v);
                  if (p) {
                    setForm((f) => ({
                      ...f,
                      programId: p.id,
                      program: p.name,
                      // auto-fill the fee structure from the catalog — the
                      // registrar can still override the monthly fee below
                      monthlyFee: formMode === "create" ? String(p.monthlyFee ?? 0) : f.monthlyFee,
                    }));
                  } else {
                    setForm((f) => ({ ...f, programId: "", program: v }));
                  }
                }}
              >
                <SelectTrigger id="st-program" className="h-9 w-full">
                  <SelectValue placeholder="Select program" />
                </SelectTrigger>
                <SelectContent>
                  {formProgramOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                  {/* allow keeping a legacy free-text program value on edit */}
                  {form.program && !programs.some((p) => p.id === form.programId) && (
                    <SelectItem value={form.program}>{form.program}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Class" htmlFor="st-class">
              <Input id="st-class" className="h-9" value={form.className} onChange={(e) => setForm((f) => ({ ...f, className: e.target.value }))} placeholder="Generic BSN — Semester 1" />
            </Field>
            <Field label="Section" htmlFor="st-section">
              <Input id="st-section" className="h-9" value={form.section} onChange={(e) => setForm((f) => ({ ...f, section: e.target.value }))} placeholder="A" />
            </Field>
            <Field label="Shift" htmlFor="st-shift">
              <Select value={form.shift} onValueChange={(v) => setForm((f) => ({ ...f, shift: v }))}>
                <SelectTrigger id="st-shift" className="h-9 w-full">
                  <SelectValue placeholder="Select shift" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MORNING">Morning</SelectItem>
                  <SelectItem value="EVENING">Evening</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Monthly Fee (PKR)" htmlFor="st-fee">
              <Input id="st-fee" type="number" min={0} className="h-9 font-mono" value={form.monthlyFee} onChange={(e) => setForm((f) => ({ ...f, monthlyFee: e.target.value }))} placeholder="6500" />
            </Field>
            <div className={cn("space-y-1.5", formMode === "create" ? "" : "hidden")}>
              <Label className="hud-label">Registration Fee</Label>
              <div
                className={cn(
                  "flex h-9 items-center gap-2 rounded-md border px-3 text-xs font-semibold",
                  selectedProgram && !selectedProgram.registrationWaived
                    ? "border-border bg-muted/40 text-foreground"
                    : "border-[rgba(16,185,129,0.35)] bg-[rgba(16,185,129,0.08)] text-[var(--signal-emerald)]"
                )}
              >
                {selectedProgram && !selectedProgram.registrationWaived
                  ? `Rs ${Number(selectedProgram.registrationFee || 0).toLocaleString()} — charged at admission`
                  : "FREE — registration fee waived for this program"}
              </div>
            </div>
            {selectedProgram && formMode === "create" && parseSyllabus(selectedProgram.syllabusJson).length > 0 && (
              <div className="rounded-lg border border-[rgba(240,165,0,0.25)] bg-[rgba(240,165,0,0.05)] px-3 py-2.5 sm:col-span-2">
                <p className="hud-label mb-1.5">SYLLABUS PREVIEW · {selectedProgram.name.toUpperCase()}</p>
                <div className="flex flex-wrap gap-1.5">
                  {parseSyllabus(selectedProgram.syllabusJson).map((t) => (
                    <span key={t.term} className="rounded border border-border/70 bg-background/60 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {t.term || "Term"} · {t.subjects.length} subjects
                    </span>
                  ))}
                </div>
                <p className="mt-1.5 text-[10px] text-muted-foreground">The program syllabus is copied into this student's profile at enrollment.</p>
              </div>
            )}
            <Field label="Status" htmlFor="st-status">
              <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v }))}>
                <SelectTrigger id="st-status" className="h-9 w-full">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {STUDENT_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <p className="hud-label pt-1 sm:col-span-2">FACILITY &amp; NOTES</p>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2">
              <div>
                <Label htmlFor="st-hostel" className="text-xs font-medium">
                  Hostel Resident
                </Label>
                <p className="mt-0.5 text-[10px] text-muted-foreground">Student lives in institute hostel</p>
              </div>
              <Switch id="st-hostel" checked={form.hostelResident} onCheckedChange={(v) => setForm((f) => ({ ...f, hostelResident: v }))} />
            </div>
            <Field label="Hostel Room" htmlFor="st-room">
              <Input id="st-room" className="h-9" value={form.hostelRoom} onChange={(e) => setForm((f) => ({ ...f, hostelRoom: e.target.value }))} placeholder="H-1 · Room 12" disabled={!form.hostelResident} />
            </Field>
            <Field label="Transport Route" htmlFor="st-route">
              <Input id="st-route" className="h-9" value={form.transportRoute} onChange={(e) => setForm((f) => ({ ...f, transportRoute: e.target.value }))} placeholder="Abbottabad City — Route 2" />
            </Field>
            <div />
            <Field label="Medical Notes" htmlFor="st-medical" className="sm:col-span-2">
              <Textarea id="st-medical" rows={2} value={form.medicalNotes} onChange={(e) => setForm((f) => ({ ...f, medicalNotes: e.target.value }))} placeholder="Allergies, conditions, medication" />
            </Field>
            <Field label="Notes" htmlFor="st-notes" className="sm:col-span-2">
              <Textarea id="st-notes" rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Internal remarks" />
            </Field>
          </div>

          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setFormMode(null)} disabled={saving}>
              Cancel
            </Button>
            <Button className="h-9 gap-2" onClick={() => void submitForm()} disabled={saving}>
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {formMode === "create" ? "Enroll Student" : "Save Changes"}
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

      {/* ---------------- Program Manager ---------------- */}
      <ProgramManagerDialog
        open={programsOpen}
        onOpenChange={setProgramsOpen}
        programs={programs}
        onChanged={() => void loadPrograms()}
      />

      {/* ID card generator (ISO ID-1, QR-verified) */}
      <IdCardDialog
        open={!!cardTarget}
        onOpenChange={(o) => !o && setCardTarget(null)}
        endpoint={cardTarget ? `/api/students/${cardTarget.id}/card` : ""}
        title={cardTarget ? `ID Card — ${cardTarget.name}` : "Student ID Card"}
      />

      {/* Fee statement (paper-true ledger extract) */}
      {detail && (
        <PrintDocDialog
          open={statementOpen}
          onOpenChange={setStatementOpen}
          title="Student Fee Statement"
          description="Paper-true extract of this student's fee ledger — challans, deposits and outstanding dues."
          docTitle="Fee Statement"
          docNo={detail.student.rollNo}
          fileName={`statement-${detail.student.rollNo}.pdf`}
          ready={statementOpen}
        >
          <StatementPrintBody
            open={statementOpen}
            data={{
              student: {
                name: detail.student.name,
                rollNo: detail.student.rollNo,
                fatherName: detail.student.fatherName,
                program: detail.student.program,
                className: detail.student.className,
                guardianPhone: detail.student.guardianPhone,
                status: detail.student.status,
                admissionDate: detail.student.admissionDate,
              },
              challans: detail.student.challans.map((c) => ({
                challanNo: c.challanNo,
                month: c.month,
                year: c.year,
                totalAmount: c.totalAmount,
                paidAmount: c.paidAmount,
                dueDate: c.dueDate,
                status: c.status,
              })),
              deposits: detail.deposits.map((d) => ({
                amount: d.amount,
                refundedAmount: d.refundedAmount,
                status: d.status,
                receivedDate: d.receivedDate,
              })),
              totals: detail.totals,
            }}
          />
        </PrintDocDialog>
      )}
    </div>
  );
}

/* ---------------- small profile field ---------------- */

function ProfileField({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn(wide && "col-span-2")}>
      <p className="hud-label mb-0.5">{label}</p>
      <p className="break-words text-xs leading-relaxed text-foreground/85">{value}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Identity media — photo (downscaled client-side) + signature pad.    */
/* Everything stays inline (data URLs ≤ 200 KB) and lands on the ID    */
/* card, the 360° header and the audit log as size references only.    */
/* ------------------------------------------------------------------ */

function MediaCapture({
  photoUrl,
  signatureUrl,
  disabled,
  onPhotoChange,
  onSignatureChange,
}: {
  photoUrl: string | null;
  signatureUrl: string | null;
  disabled?: boolean;
  onPhotoChange: (dataUrl: string | null) => void;
  onSignatureChange: (dataUrl: string | null) => void;
}) {
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawOpen, setDrawOpen] = useState(false);

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      onPhotoChange(await downscaleImageFile(file));
    } catch (err) {
      toast({
        title: "Photo could not be used",
        description: err instanceof Error ? err.message : "Request failed",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        {/* photo */}
        <div className="rounded-lg border border-border/60 bg-white/[0.02] p-3">
          <p className="hud-label mb-2">PHOTO</p>
          <div className="mx-auto flex h-24 w-20 items-center justify-center overflow-hidden rounded-lg border border-[rgba(240,165,0,0.25)] bg-[rgba(240,165,0,0.04)]">
            {photoUrl ? (
              <img src={photoUrl} alt="Student photo" className="h-full w-full object-cover" />
            ) : (
              <UserRound className="h-7 w-7 text-muted-foreground/50" />
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void pickPhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="user"
              className="hidden"
              onChange={(e) => {
                void pickPhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button variant="outline" className="h-7 gap-1 px-2 text-[11px]" disabled={disabled || busy} onClick={() => photoInputRef.current?.click()}>
              <Upload className="h-3 w-3" /> Upload
            </Button>
            <Button variant="outline" className="h-7 gap-1 px-2 text-[11px]" disabled={disabled || busy} onClick={() => cameraInputRef.current?.click()}>
              <Camera className="h-3 w-3" /> Camera
            </Button>
            {photoUrl && (
              <Button
                variant="ghost"
                className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-[var(--signal-red)]"
                disabled={disabled || busy}
                onClick={() => onPhotoChange(null)}
              >
                <Trash2 className="h-3 w-3" /> Remove
              </Button>
            )}
          </div>
        </div>
        {/* signature */}
        <div className="rounded-lg border border-border/60 bg-white/[0.02] p-3">
          <p className="hud-label mb-2">SIGNATURE</p>
          <div className="mx-auto flex h-24 w-full max-w-[150px] items-center justify-center overflow-hidden rounded-lg border border-[rgba(240,165,0,0.25)] bg-[rgba(240,165,0,0.04)] px-2">
            {signatureUrl ? (
              <img src={signatureUrl} alt="Student signature" className="max-h-16 w-full object-contain" />
            ) : (
              <PenLine className="h-7 w-7 text-muted-foreground/50" />
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
            <Button
              variant="outline"
              className={cn("h-7 gap-1 px-2 text-[11px]", drawOpen && "border-[rgba(240,165,0,0.5)] text-[var(--gold)]")}
              disabled={disabled}
              onClick={() => setDrawOpen((o) => !o)}
            >
              <PenLine className="h-3 w-3" /> {drawOpen ? "Close pad" : "Draw"}
            </Button>
            {signatureUrl && (
              <Button
                variant="ghost"
                className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-[var(--signal-red)]"
                disabled={disabled}
                onClick={() => onSignatureChange(null)}
              >
                <Trash2 className="h-3 w-3" /> Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      {drawOpen && (
        <SignaturePad
          onSave={(dataUrl) => {
            onSignatureChange(dataUrl);
            setDrawOpen(false);
          }}
          onClose={() => setDrawOpen(false)}
        />
      )}
      {busy && (
        <p className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" /> Downscaling photo to 320px…
        </p>
      )}
    </div>
  );
}

/** 300×120 draw pad — pointer events (mouse / touch / stylus), gold ink, PNG export. */
function SignaturePad({ onSave, onClose }: { onSave: (dataUrl: string) => void; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = 300 * dpr;
    canvas.height = 120 * dpr;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineWidth = 2.25;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#F0A500";
    }
  }, []);

  const pointFrom = (e: ReactPointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 300,
      y: ((e.clientY - rect.top) / rect.height) * 120,
    };
  };

  const start = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* capture is best-effort */
    }
    drawing.current = true;
    lastPoint.current = pointFrom(e);
  };

  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    const p = pointFrom(e);
    const lp = lastPoint.current;
    if (ctx && lp) {
      ctx.beginPath();
      ctx.moveTo(lp.x, lp.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    lastPoint.current = p;
    if (!dirty) setDirty(true);
  };

  const end = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    drawing.current = false;
    lastPoint.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* release is best-effort */
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDirty(false);
  };

  const save = () => {
    const canvas = canvasRef.current;
    if (!canvas || !dirty) return;
    const dataUrl = canvas.toDataURL("image/png");
    if (dataUrlBytes(dataUrl) > 200 * 1024) {
      toast({ title: "Signature too large", description: "Clear the pad and draw with fewer strokes.", variant: "destructive" });
      return;
    }
    onSave(dataUrl);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-lg border border-[rgba(240,165,0,0.25)] bg-[rgba(240,165,0,0.04)] p-3"
    >
      <div className="mb-2 flex items-center justify-between">
        <p className="hud-label">DRAW SIGNATURE · GOLD INK</p>
        <span className="font-mono text-[9.5px] text-muted-foreground">300×120 · PNG</span>
      </div>
      <canvas
        ref={canvasRef}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        style={{ width: 300, height: 120, touchAction: "none" }}
        className="mx-auto block cursor-crosshair rounded-md border border-border/70 bg-[#0d0f13]"
      />
      <div className="mt-2.5 flex items-center justify-end gap-2">
        <Button variant="ghost" className="h-7 px-2 text-[11px]" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="outline" className="h-7 gap-1 px-2 text-[11px]" onClick={clear} disabled={!dirty}>
          <Eraser className="h-3 w-3" /> Clear
        </Button>
        <Button className="h-7 gap-1 px-2.5 text-[11px]" onClick={save} disabled={!dirty}>
          <PenLine className="h-3 w-3" /> Save signature
        </Button>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Documents register — real files (≤ 150 KB, stored inline on the     */
/* student row) or metadata-only records. Replaces nothing, fakes      */
/* nothing: every entry is written through PATCH /api/students/[id].   */
/* ------------------------------------------------------------------ */

const DOCUMENT_KINDS = ["B-FORM", "CNIC", "CERTIFICATE", "PHOTO", "OTHER"] as const;
const MAX_DOCUMENT_BYTES = 150 * 1024;

function documentKindIcon(kind: string) {
  switch (kind) {
    case "B-FORM":
      return <FileText className="h-3.5 w-3.5" />;
    case "CNIC":
      return <IdBadgeIcon className="h-3.5 w-3.5" />;
    case "CERTIFICATE":
      return <Award className="h-3.5 w-3.5" />;
    case "PHOTO":
      return <ImageIcon className="h-3.5 w-3.5" />;
    default:
      return <Paperclip className="h-3.5 w-3.5" />;
  }
}

function DocumentsSection({
  documents,
  disabled,
  onSave,
}: {
  documents: StudentDocument[];
  disabled?: boolean;
  onSave: (docs: StudentDocument[], title: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<string>("B-FORM");
  const [busy, setBusy] = useState(false);

  const addFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_DOCUMENT_BYTES) {
      toast({
        title: "File too large",
        description: `${file.name} is ${(file.size / 1024).toFixed(0)} KB — the inline limit is 150 KB. Record it as metadata instead.`,
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onSave(
        [
          ...documents,
          {
            name: file.name,
            kind: file.type.startsWith("image/") ? "PHOTO" : "OTHER",
            addedAt: new Date().toISOString(),
            dataUrl,
          },
        ],
        "Document filed"
      );
    } catch (err) {
      toast({
        title: "File could not be read",
        description: err instanceof Error ? err.message : "Request failed",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const addMetadata = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast({ title: "Name required", description: "Give the document a name before recording it.", variant: "destructive" });
      return;
    }
    onSave([...documents, { name: trimmed, kind, addedAt: new Date().toISOString() }], "Document recorded");
    setName("");
  };

  return (
    <section className="border-b border-border/60 px-5 py-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="hud-label">DOCUMENTS · FILE REGISTER</p>
        <span className="font-mono text-[10px] text-muted-foreground tnum">
          {documents.length} FILE{documents.length === 1 ? "" : "S"}
          {busy && <Loader2 className="ml-2 inline h-3 w-3 animate-spin text-[var(--gold)]" />}
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            void addFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button variant="outline" className="h-8 gap-1.5 px-3 text-xs" disabled={disabled || busy} onClick={() => fileInputRef.current?.click()}>
          <Upload className="h-3 w-3" /> Upload file
        </Button>
        <Input
          className="h-8 flex-1 text-xs"
          placeholder="Or record metadata — document name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={disabled}
          onKeyDown={(e) => {
            if (e.key === "Enter") addMetadata();
          }}
        />
        <Select value={kind} onValueChange={setKind}>
          <SelectTrigger className="h-8 w-full text-xs sm:w-[136px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DOCUMENT_KINDS.map((k) => (
              <SelectItem key={k} value={k}>
                {k}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" className="h-8 gap-1.5 px-3 text-xs" disabled={disabled} onClick={addMetadata}>
          <PenLine className="h-3 w-3" /> Record
        </Button>
      </div>

      {documents.length === 0 ? (
        <EmptyState
          className="py-8"
          icon={<Paperclip className="h-6 w-6" />}
          title="No documents on file"
          message="File B-forms, CNIC copies and certificates here — up to 150 KB per document, kept inside the student's own profile."
          action={
            <Button className="h-9 gap-2" disabled={disabled || busy} onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" /> Upload first document
            </Button>
          }
        />
      ) : (
        <div className="mt-3 space-y-1.5">
          {documents.map((d, i) => (
            <div key={`${d.name}-${i}`} className="flex items-center gap-3 rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[rgba(240,165,0,0.25)] bg-[rgba(240,165,0,0.06)] text-[var(--gold)]">
                {documentKindIcon(d.kind)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{d.name}</p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground tnum">
                  {d.kind} · {fmtDate(d.addedAt)}
                  {d.dataUrl ? ` · ${(dataUrlBytes(d.dataUrl) / 1024).toFixed(0)} KB` : " · metadata only"}
                </p>
              </div>
              {d.dataUrl && (
                <a
                  href={d.dataUrl}
                  download={d.name}
                  title={`Download ${d.name}`}
                  aria-label={`Download ${d.name}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-white/5 hover:text-[var(--gold)]"
                >
                  <Download className="h-3.5 w-3.5" />
                </a>
              )}
              <Button
                variant="ghost"
                className="h-7 w-7 shrink-0 p-0 text-muted-foreground hover:text-[var(--signal-red)]"
                disabled={disabled}
                onClick={() => onSave(documents.filter((_, j) => j !== i), "Document removed")}
                aria-label={`Remove ${d.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Program Manager — the MD / designated admissions office curates     */
/* the academic catalog: fees, FREE-registration policy and syllabus.  */
/* ------------------------------------------------------------------ */

interface ProgramFormState {
  id: string | null; // null = create
  code: string;
  name: string;
  durationLabel: string;
  monthlyFee: string;
  registrationFee: string;
  registrationWaived: boolean;
  admissionFee: string;
  description: string;
  syllabus: SyllabusTerm[];
}

function emptyProgramForm(): ProgramFormState {
  return {
    id: null,
    code: "",
    name: "",
    durationLabel: "",
    monthlyFee: "0",
    registrationFee: "0",
    registrationWaived: true,
    admissionFee: "0",
    description: "",
    syllabus: [],
  };
}

function ProgramManagerDialog({
  open,
  onOpenChange,
  programs,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  programs: ProgramSummary[];
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState<ProgramFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewingSyllabus, setViewingSyllabus] = useState<ProgramSummary | null>(null);

  const openCreate = () => setEditing(emptyProgramForm());
  const openEdit = (p: ProgramSummary) =>
    setEditing({
      id: p.id,
      code: p.code,
      name: p.name,
      durationLabel: p.durationLabel ?? "",
      monthlyFee: String(p.monthlyFee ?? 0),
      registrationFee: String(p.registrationFee ?? 0),
      registrationWaived: p.registrationWaived,
      admissionFee: String(p.admissionFee ?? 0),
      description: p.description ?? "",
      syllabus: parseSyllabus(p.syllabusJson),
    });

  const save = async () => {
    if (!editing) return;
    if (!editing.name.trim()) {
      toast({ title: "Program name required", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: editing.name.trim(),
        code: editing.code.trim() || undefined,
        durationLabel: editing.durationLabel.trim() || null,
        monthlyFee: Number(editing.monthlyFee) || 0,
        registrationFee: Number(editing.registrationFee) || 0,
        registrationWaived: editing.registrationWaived,
        admissionFee: Number(editing.admissionFee) || 0,
        description: editing.description.trim() || null,
        syllabus: editing.syllabus.filter((t) => t.term.trim() || t.subjects.some((s) => s.trim())),
      };
      if (editing.id) {
        await api(`/api/programs`, { method: "PATCH", body: JSON.stringify({ id: editing.id, ...body }) });
        toast({ title: "Program updated", description: `${body.name} saved to the catalog.` });
      } else {
        await api(`/api/programs`, { method: "POST", body: JSON.stringify(body) });
        toast({ title: "Program added", description: `${body.name} is now enrollable.` });
      }
      setEditing(null);
      onChanged();
    } catch (err) {
      toast({ title: "Could not save program", description: err instanceof Error ? err.message : "Request failed", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const setTerm = (idx: number, patch: Partial<SyllabusTerm>) =>
    setEditing((e) => (e ? { ...e, syllabus: e.syllabus.map((t, i) => (i === idx ? { ...t, ...patch } : t)) } : e));

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onOpenChange(false); setEditing(null); setViewingSyllabus(null); } }}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Academic Programs &amp; Syllabus</DialogTitle>
          <DialogDescription>
            The catalog every student enrolls against — fee structure, FREE-registration policy and the term-by-term syllabus.
          </DialogDescription>
        </DialogHeader>

        {editing === null ? (
          <>
            <div className="flex items-center justify-between">
              <p className="hud-label">PROGRAM CATALOG · {programs.length} PROGRAMS</p>
              <Button className="h-8 gap-1.5" onClick={openCreate}>
                <UserPlus className="h-3.5 w-3.5" /> Add Program
              </Button>
            </div>
            <div className="max-h-[52vh] space-y-2 overflow-y-auto pr-1 hud-scroll">
              {programs.length === 0 && (
                <EmptyState
                  icon={<BookOpen className="h-6 w-6" />}
                  title="No programs in the catalog yet"
                  message="Add the first program — students enroll against it and inherit its fee structure and syllabus."
                  action={<Button className="h-9 gap-2" onClick={openCreate}><UserPlus className="h-3.5 w-3.5" /> Add Program</Button>}
                />
              )}
              {programs.map((p) => (
                <div key={p.id} className="program-row flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-white/[0.02] px-3.5 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-semibold">{p.name}</p>
                      <span className="rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">{p.code}</span>
                      {!p.isActive && <span className="rounded border border-border/70 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">INACTIVE</span>}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10.5px] text-muted-foreground tnum">
                      <span>{p.durationLabel ?? "—"}</span>
                      <span>tuition {formatPKR(p.monthlyFee)}/mo</span>
                      {p.registrationWaived ? (
                        <span className="font-semibold text-[var(--signal-emerald)]">registration FREE</span>
                      ) : (
                        <span>registration {formatPKR(p.registrationFee)}</span>
                      )}
                      <span>{p._count?.students ?? 0} enrolled</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {parseSyllabus(p.syllabusJson).length > 0 && (
                      <Button variant="outline" className="h-8 gap-1.5 px-2.5" onClick={() => setViewingSyllabus(p)}>
                        <BookOpen className="h-3 w-3" /> Syllabus
                      </Button>
                    )}
                    <Button variant="outline" className="h-8 gap-1.5 px-2.5" onClick={() => openEdit(p)}>
                      <Pencil className="h-3 w-3" /> Edit
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Program Name" htmlFor="pg-name">
              <Input id="pg-name" className="h-9" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="BS Nursing (Generic)" />
            </Field>
            <Field label="Code" htmlFor="pg-code">
              <Input id="pg-code" className="h-9 font-mono" value={editing.code} onChange={(e) => setEditing({ ...editing, code: e.target.value })} placeholder="BS_NURSING" disabled={editing.id !== null} />
            </Field>
            <Field label="Duration" htmlFor="pg-duration">
              <Input id="pg-duration" className="h-9" value={editing.durationLabel} onChange={(e) => setEditing({ ...editing, durationLabel: e.target.value })} placeholder="4 Years" />
            </Field>
            <Field label="Monthly Tuition (PKR)" htmlFor="pg-monthly">
              <Input id="pg-monthly" type="number" min={0} className="h-9 font-mono" value={editing.monthlyFee} onChange={(e) => setEditing({ ...editing, monthlyFee: e.target.value })} />
            </Field>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2">
              <div>
                <Label htmlFor="pg-waive" className="text-xs font-medium">Free Registration</Label>
                <p className="mt-0.5 text-[10px] text-muted-foreground">Waive the registration fee for this program</p>
              </div>
              <Switch id="pg-waive" checked={editing.registrationWaived} onCheckedChange={(v) => setEditing({ ...editing, registrationWaived: v })} />
            </div>
            <Field label={editing.registrationWaived ? "Registration Fee (waived)" : "Registration Fee (PKR)"}>
              <Input type="number" min={0} className="h-9 font-mono" value={editing.registrationWaived ? "0" : editing.registrationFee} onChange={(e) => setEditing({ ...editing, registrationFee: e.target.value })} disabled={editing.registrationWaived} />
            </Field>
            <Field label="Admission Fee (PKR)" htmlFor="pg-admission">
              <Input id="pg-admission" type="number" min={0} className="h-9 font-mono" value={editing.admissionFee} onChange={(e) => setEditing({ ...editing, admissionFee: e.target.value })} />
            </Field>
            <Field label="Description" htmlFor="pg-desc" className="sm:col-span-2">
              <Textarea id="pg-desc" rows={2} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} placeholder="Eligibility, affiliation, notes shown to the admissions office" />
            </Field>

            <div className="sm:col-span-2">
              <div className="mb-2 flex items-center justify-between">
                <p className="hud-label">SYLLABUS · TERM BY TERM</p>
                <Button variant="outline" className="h-7 gap-1 px-2 text-[11px]" onClick={() => setEditing({ ...editing, syllabus: [...editing.syllabus, { term: `Semester ${editing.syllabus.length + 1}`, subjects: [] }] })}>
                  + Add Term
                </Button>
              </div>
              {editing.syllabus.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border/70 px-3 py-4 text-center text-[11px] text-muted-foreground">
                  No syllabus defined — students enrolling against this program will not carry one.
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1 hud-scroll">
                  {editing.syllabus.map((t, i) => (
                    <div key={i} className="rounded-lg border border-border/60 bg-white/[0.02] px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <Input className="h-8 flex-1 text-xs" value={t.term} onChange={(e) => setTerm(i, { term: e.target.value })} placeholder="Semester 1" />
                        <Button variant="ghost" className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:text-[var(--signal-red)]" aria-label="Remove term" onClick={() => setEditing({ ...editing, syllabus: editing.syllabus.filter((_, j) => j !== i) })}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <Textarea
                        className="mt-2 min-h-[52px] text-xs"
                        rows={2}
                        value={t.subjects.join("\n")}
                        onChange={(e) => setTerm(i, { subjects: e.target.value.split("\n").map((s) => s.replace(/^[-•]\s*/, "")).filter((s) => s.trim() || e.target.value.endsWith("\n")) })}
                        placeholder={"Anatomy\nPhysiology\nNursing Fundamentals"}
                      />
                      <p className="mt-1 text-[9.5px] text-muted-foreground">One subject per line · {t.subjects.filter((s) => s.trim()).length} subjects</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter className="sm:col-span-2">
              <Button variant="outline" className="h-9" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
              <Button className="h-9 gap-2" onClick={() => void save()} disabled={saving}>
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editing.id ? "Save Program" : "Add Program"}
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* syllabus viewer */}
        <Dialog open={viewingSyllabus !== null} onOpenChange={(o) => !o && setViewingSyllabus(null)}>
          {viewingSyllabus && (
            <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle className="text-sm">{viewingSyllabus.name} — Syllabus</DialogTitle>
                <DialogDescription>Term-by-term subjects copied into every enrolled student's profile.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-2">
                {parseSyllabus(viewingSyllabus.syllabusJson).map((t, i) => (
                  <div key={i} className="rounded-lg border border-[rgba(240,165,0,0.18)] bg-[rgba(240,165,0,0.04)] px-3 py-2.5">
                    <p className="text-[11px] font-semibold text-[var(--gold)]">{t.term || `Term ${i + 1}`}</p>
                    <ul className="mt-1 space-y-0.5">
                      {t.subjects.map((s, si) => (
                        <li key={si} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-foreground/80">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[rgba(240,165,0,0.6)]" />
                          {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </DialogContent>
          )}
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
