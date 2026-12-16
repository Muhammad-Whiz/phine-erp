"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Plus, FileText, Check, X, Undo2, Sparkles, Loader2, Link2,
  Receipt, Banknote, Repeat, ArrowLeftRight, AlertTriangle, Copy, ShieldCheck, Printer,
  Paperclip, Upload, Trash2, Image as ImageIcon, FileSpreadsheet, ExternalLink,
} from "lucide-react";
import {
  PageHeader, StatCard, HudPanel, StatusBadge, EmptyState, TableSkeleton,
  AnimatedNumber, formatPKR, formatPKRCompact,
} from "@/components/pinehills/kit/core";
import { ExportMenu } from "@/components/pinehills/kit/export-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { usePineHills } from "@/lib/store";
import { canAction } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import {
  PrintDocDialog,
  VoucherPrintBody,
  type VoucherDocData,
} from "@/components/pinehills/kit/print-docs";

/* ------------------------------------------------------------ */
/* Types                                                        */
/* ------------------------------------------------------------ */

interface AccountRow { id: string; code: string; name: string; type: string; isBank: boolean; isCash: boolean; isActive: boolean }
interface LineRow { accountId: string; debit: string; credit: string; narration: string }
interface VoucherLineRow { id: string; accountId: string; debit: number; credit: number; narration: string | null; account: AccountRow }
interface VoucherRow {
  id: string; voucherNo: string; type: string; date: string; narration: string;
  paymentMode: string; reference: string | null; costCenter: string | null;
  amount: number; status: string; createdBy: string; approvedBy: string | null;
  hash: string; prevHash: string; partyType: string | null; partyName: string | null;
  source: string; createdAt: string; reversalOfId: string | null;
  escalated?: boolean;
  lines: VoucherLineRow[];
  reversalOf?: { voucherNo: string } | null;
}
interface AttachmentRow {
  name: string; type: string; size: number; path: string;
  uploadedBy: string; uploadedAt: string;
}
interface AnomalyRow { id: string; voucherId?: string | null; type: string; severity: string; description: string; resolved: boolean }

const TYPE_META: Record<string, { label: string; icon: React.ElementType; hint: string }> = {
  RECEIPT: { label: "Receipt", icon: Receipt, hint: "Money in — DR cash/bank, CR income" },
  PAYMENT: { label: "Payment", icon: Banknote, hint: "Money out — DR expense, CR cash/bank" },
  JOURNAL: { label: "Journal", icon: Repeat, hint: "Adjustment — non-cash entries" },
  CONTRA: { label: "Contra", icon: ArrowLeftRight, hint: "Cash ⇄ bank transfers" },
};

const PAY_MODES = ["CASH", "BANK", "CHEQUE", "ONLINE", "ADJUSTMENT"];

function emptyLine(): LineRow {
  return { accountId: "", debit: "", credit: "", narration: "" };
}

function attachmentIcon(mime: string) {
  if (mime.startsWith("image/")) return ImageIcon;
  if (mime.includes("excel") || mime.includes("spreadsheetml") || mime === "text/csv") return FileSpreadsheet;
  if (mime === "application/pdf" || mime.startsWith("text/") || mime.includes("word") || mime.includes("wordprocessingml")) return FileText;
  return FileText;
}

function humanSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

const ADMIN_ROLES = ["MD", "INSTITUTE_ADMIN", "SUPER_ADMIN"];

/* ------------------------------------------------------------ */
/* View                                                         */
/* ------------------------------------------------------------ */

export function VouchersView() {
  const { toast } = useToast();
  const actingUser = usePineHills((s) => s.actingUser);
  const role = (actingUser?.role ?? "").toUpperCase();
  const isAdmin = ADMIN_ROLES.includes(role);
  const canCreateVoucher = canAction(role, actingUser?.permissions ?? null, "vouchers", "CREATE");

  const [vouchers, setVouchers] = useState<VoucherRow[] | null>(null);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [chainLength, setChainLength] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // approval threshold (fetched once from settings, used by the create dialog advisory)
  const [threshold, setThreshold] = useState<number | null>(null);
  const thresholdFetched = useRef(false);

  // filters
  const [fType, setFType] = useState("ALL");
  const [fStatus, setFStatus] = useState("ALL");
  const [fMode, setFMode] = useState("ALL");
  const [fQuery, setFQuery] = useState("");

  // create dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [cType, setCType] = useState("PAYMENT");
  const [cDate, setCDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cMode, setCMode] = useState("CASH");
  const [cRef, setCRef] = useState("");
  const [cPartyName, setCPartyName] = useState("");
  const [cNarration, setCNarration] = useState("");
  const [cLines, setCLines] = useState<LineRow[]>([emptyLine(), emptyLine()]);
  const [cBusy, setCBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [draftMode, setDraftMode] = useState(false);

  // detail sheet
  const [detail, setDetail] = useState<VoucherRow | null>(null);
  const [detailChainValid, setDetailChainValid] = useState<boolean | null>(null);
  const [detailAnomalies, setDetailAnomalies] = useState<AnomalyRow[]>([]);
  const [printVoucher, setPrintVoucher] = useState<VoucherRow | null>(null);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseReason, setReverseReason] = useState("");
  const [busy, setBusy] = useState(false);

  // evidence attachments (detail sheet)
  const [attachments, setAttachments] = useState<AttachmentRow[]>([]);
  const [attachmentsLoaded, setAttachmentsLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AttachmentRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const params = new URLSearchParams();
      if (fType !== "ALL") params.set("type", fType);
      if (fStatus !== "ALL") params.set("status", fStatus);
      if (fMode !== "ALL") params.set("paymentMode", fMode);
      if (fQuery.trim()) params.set("q", fQuery.trim());
      params.set("limit", "200");
      const [v, a] = await Promise.all([
        api<{ vouchers: VoucherRow[]; chainLength: number }>(`/api/vouchers?${params.toString()}`),
        api<{ accounts: AccountRow[] }>("/api/accounts"),
      ]);
      setVouchers(v.vouchers);
      setChainLength(v.chainLength);
      setAccounts(a.accounts.filter((acc) => acc.isActive));
    } catch (e) {
      setError((e as Error).message);
      setVouchers([]);
    }
  }, [fType, fStatus, fMode, fQuery]);

  useEffect(() => {
    const t = setTimeout(load, fQuery ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, fQuery]);

  const postableAccounts = useMemo(
    () => accounts.filter((a) => a.type !== "EQUITY" || true),
    [accounts]
  );

  // totals of draft entry
  const totalDebit = useMemo(
    () => cLines.reduce((s, l) => s + (Number(l.debit) || 0), 0),
    [cLines]
  );
  const totalCredit = useMemo(
    () => cLines.reduce((s, l) => s + (Number(l.credit) || 0), 0),
    [cLines]
  );
  const balanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.01;
  const aboveThreshold = threshold !== null && totalDebit > threshold;

  const resetForm = () => {
    setCLines([emptyLine(), emptyLine()]);
    setCNarration("");
    setCPartyName("");
    setCRef("");
    setCMode("CASH");
    setDraftMode(false);
  };

  const openCreate = () => {
    setCreateOpen(true);
    if (!thresholdFetched.current) {
      thresholdFetched.current = true;
      api<{ settings: { key: string; value: string }[] }>("/api/settings")
        .then((s) => {
          const raw = s.settings.find((it) => it.key === "approval_threshold")?.value;
          const n = raw !== undefined ? Number.parseFloat(raw) : Number.NaN;
          setThreshold(Number.isFinite(n) ? n : null);
        })
        .catch(() => {
          thresholdFetched.current = false;
        });
    }
  };

  const loadAttachments = useCallback(async (voucherId: string) => {
    try {
      const d = await api<{ attachments: AttachmentRow[] }>(`/api/vouchers/${voucherId}/attachments`);
      setAttachments(d.attachments);
      setAttachmentsLoaded(true);
    } catch {
      setAttachmentsLoaded(true);
    }
  }, []);

  const writeNarration = async () => {
    setAiBusy(true);
    try {
      const res = await api<{ narration: string }>("/api/ai/narration", {
        method: "POST",
        body: JSON.stringify({
          type: cType, partyName: cPartyName, amount: totalDebit, paymentMode: cMode, date: cDate,
        }),
      });
      if (res.narration) setCNarration(res.narration);
      else toast({ title: "AI returned nothing", variant: "destructive" });
    } catch (e) {
      toast({ title: "AI narration unavailable", description: (e as Error).message, variant: "destructive" });
    } finally {
      setAiBusy(false);
    }
  };

  const submitVoucher = async () => {
    const lines = cLines
      .filter((l) => l.accountId && (Number(l.debit) > 0 || Number(l.credit) > 0))
      .map((l) => ({
        accountId: l.accountId,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        narration: l.narration || null,
      }));
    if (lines.length < 2) {
      toast({ title: "At least two lines required", description: "One debit and one credit.", variant: "destructive" });
      return;
    }
    if (!balanced) {
      toast({
        title: "Entry is not balanced",
        description: `Debits Rs ${totalDebit.toLocaleString()} ≠ credits Rs ${totalCredit.toLocaleString()}`,
        variant: "destructive",
      });
      return;
    }
    setCBusy(true);
    try {
      const res = await api<{ voucher: VoucherRow }>("/api/vouchers", {
        method: "POST",
        body: JSON.stringify({
          type: cType, date: cDate, narration: cNarration || `${TYPE_META[cType]?.label} voucher`,
          paymentMode: cMode, reference: cRef || null, partyName: cPartyName || null,
          partyType: cPartyName ? "OTHER" : null, lines,
          submitForApproval: !draftMode,
        }),
      });
      toast({
        title: `${res.voucher.voucherNo} created`,
        description: draftMode ? "Saved as draft." : "Submitted for approval — maker-checker applies.",
      });
      setCreateOpen(false);
      resetForm();
      load();
    } catch (e) {
      toast({ title: "Voucher rejected", description: (e as Error).message, variant: "destructive" });
    } finally {
      setCBusy(false);
    }
  };

  const openDetail = async (v: VoucherRow) => {
    setDetail(v);
    setDetailChainValid(null);
    setDetailAnomalies([]);
    setAttachments([]);
    setAttachmentsLoaded(false);
    void loadAttachments(v.id);
    try {
      const d = await api<{ voucher: VoucherRow; chainValid: boolean }>(`/api/vouchers/${v.id}`);
      setDetail(d.voucher);
      setDetailChainValid(d.chainValid);
      const anomalies = await api<{ anomalies: AnomalyRow[] }>("/api/anomalies");
      setDetailAnomalies(anomalies.anomalies.filter((a) => a.voucherId === v.id));
    } catch {
      /* keep basic detail */
    }
  };

  const act = async (id: string, action: "APPROVE" | "REJECT") => {
    setBusy(true);
    try {
      const res = await api<{ voucher: VoucherRow }>(`/api/vouchers/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      toast({
        title: `${res.voucher.voucherNo} ${action === "APPROVE" ? "approved" : "rejected"}`,
        description: `Approved by ${res.voucher.approvedBy}`,
      });
      setDetail(null);
      load();
    } catch (e) {
      toast({ title: "Action blocked", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const reverse = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      const res = await api<{ reversal: VoucherRow }>(`/api/vouchers/${detail.id}/reverse`, {
        method: "POST",
        body: JSON.stringify({ reason: reverseReason }),
      });
      toast({ title: `Reversed via ${res.reversal.voucherNo}`, description: "The original stays intact for the audit trail." });
      setReverseOpen(false);
      setReverseReason("");
      setDetail(null);
      load();
    } catch (e) {
      toast({ title: "Reversal failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const uploadEvidence = async (files: FileList | null) => {
    if (!detail || !files || files.length === 0) return;
    const fd = new FormData();
    for (const f of Array.from(files)) fd.append("files", f);
    setUploading(true);
    try {
      const d = await api<{ attachments: AttachmentRow[]; added: AttachmentRow[] }>(
        `/api/vouchers/${detail.id}/attachments`,
        { method: "POST", body: fd }
      );
      setAttachments(d.attachments);
      toast({
        title: `Evidence attached · ${d.added.length} file${d.added.length === 1 ? "" : "s"}`,
        description: d.added.map((a) => a.name).join(", "),
      });
      // refresh the voucher so hash/status metadata stay accurate
      try {
        const v = await api<{ voucher: VoucherRow }>(`/api/vouchers/${detail.id}`);
        setDetail(v.voucher);
      } catch {
        /* keep current detail */
      }
    } catch (e) {
      toast({ title: "Upload rejected", description: (e as Error).message, variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removeEvidence = async () => {
    if (!detail || !deleteTarget) return;
    setDeleting(true);
    try {
      const d = await api<{ attachments: AttachmentRow[] }>(
        `/api/vouchers/${detail.id}/attachments?file=${encodeURIComponent(deleteTarget.path.split("/").pop() ?? deleteTarget.name)}`,
        { method: "DELETE" }
      );
      setAttachments(d.attachments);
      toast({ title: "Evidence removed", description: `${deleteTarget.name} — deletion recorded in the audit trail.` });
      setDeleteTarget(null);
    } catch (e) {
      toast({ title: "Could not remove evidence", description: (e as Error).message, variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  };

  const viewEvidence = (a: AttachmentRow) => {
    if (!detail) return;
    window.open(`/api/vouchers/${detail.id}/attachments?file=${encodeURIComponent(a.path.split("/").pop() ?? a.name)}`, "_blank");
  };

  const stats = useMemo(() => {
    const v = vouchers ?? [];
    return {
      count: v.length,
      pending: v.filter((x) => x.status === "PENDING_APPROVAL").length,
      approvedValue: v.filter((x) => x.status === "APPROVED").reduce((s, x) => s + x.amount, 0),
      chain: chainLength,
    };
  }, [vouchers, chainLength]);

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <PageHeader
        kicker="DOUBLE-ENTRY ENGINE"
        title="Vouchers"
        subtitle="Every entry is balanced by force, hash-chained to the previous voucher, and subject to maker-checker approval. Vouchers are never deleted — only reversed."
        actions={
          <>
            <ExportMenu type="vouchers" label="Voucher Register" />
            {canCreateVoucher && (
              <Button className="h-9 bg-primary text-primary-foreground hover:bg-primary/90" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> New Voucher
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Vouchers in view" value={stats.count} icon={<FileText className="h-4 w-4" />} delay={0} />
        <StatCard label="Pending approval" value={stats.pending} tone={stats.pending ? "amber" : "default"} icon={<AlertTriangle className="h-4 w-4" />} delay={0.05} />
        <StatCard label="Approved value (view)" value={stats.approvedValue} money compact tone="emerald" icon={<Check className="h-4 w-4" />} delay={0.1} />
        <StatCard label="Ledger chain length" value={stats.chain} tone="gold" icon={<Link2 className="h-4 w-4" />} sub="SHA-256 linked" delay={0.15} />
      </div>

      {/* Filters */}
      <HudPanel className="mt-4 flex flex-wrap items-center gap-2 p-3 no-print">
        <Input
          placeholder="Search voucher no, narration, party…"
          value={fQuery}
          onChange={(e) => setFQuery(e.target.value)}
          className="h-9 min-w-0 flex-1 sm:min-w-64 sm:max-w-sm"
        />
        <Select value={fType} onValueChange={setFType}>
          <SelectTrigger className="h-9 w-[130px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All types</SelectItem>
            {Object.entries(TYPE_META).map(([k, m]) => (
              <SelectItem key={k} value={k}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={fStatus} onValueChange={setFStatus}>
          <SelectTrigger className="h-9 w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            {["DRAFT", "PENDING_APPROVAL", "APPROVED", "REJECTED"].map((s) => (
              <SelectItem key={s} value={s}>{s.replace(/_/g, " ")}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={fMode} onValueChange={setFMode}>
          <SelectTrigger className="h-9 w-[130px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All modes</SelectItem>
            {PAY_MODES.map((m) => (
              <SelectItem key={m} value={m}>{m}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </HudPanel>

      {/* List */}
      <HudPanel className="mt-4 overflow-hidden">
        {vouchers === null ? (
          <TableSkeleton rows={7} cols={6} />
        ) : vouchers.length === 0 ? (
          error ? (
            <EmptyState
              title="Could not load vouchers"
              message={error}
              action={<Button variant="outline" className="h-9" onClick={load}>Retry</Button>}
            />
          ) : (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title="No vouchers yet"
              message="Create the first double-entry voucher. Receipts, payments, journals and contras all live here — balanced, hashed and audit-ready."
              action={canCreateVoucher ? <Button className="h-9 bg-primary text-primary-foreground" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> New Voucher</Button> : undefined}
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  {["Voucher", "Date", "Narration / Party", "Mode", "Amount", "Status", ""].map((h, i) => (
                    <th key={i} className="hud-label px-4 py-3 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vouchers.map((v) => {
                  const Meta = TYPE_META[v.type]?.icon ?? FileText;
                  return (
                    <tr
                      key={v.id}
                      onClick={() => openDetail(v)}
                      className="hud-row cursor-pointer border-b border-border/50 last:border-0"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            "grid h-7 w-7 place-items-center rounded-md border",
                            v.type === "RECEIPT" && "border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.08)] text-[var(--signal-emerald)]",
                            v.type === "PAYMENT" && "border-[rgba(255,59,59,0.3)] bg-[rgba(255,59,59,0.07)] text-[var(--signal-red)]",
                            v.type === "JOURNAL" && "border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.07)] text-[var(--signal-cyan)]",
                            v.type === "CONTRA" && "border-[rgba(185,138,255,0.3)] bg-[rgba(185,138,255,0.07)] text-[#b98aff]"
                          )}>
                            <Meta className="h-3.5 w-3.5" />
                          </span>
                          <div>
                            <p className="font-mono text-xs font-semibold">{v.voucherNo}</p>
                            <p className="hud-label mt-0.5">{v.type}{v.reversalOf ? " · REVERSAL" : ""}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground tnum">
                        {new Date(v.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" })}
                      </td>
                      <td className="max-w-[260px] px-4 py-3">
                        <p className="truncate text-[13px]">{v.narration}</p>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                          {v.partyName ? `${v.partyName} · ` : ""}by {v.createdBy}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="font-mono text-[9px]">{v.paymentMode}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[13px] font-semibold tnum">
                        {formatPKR(v.amount)}
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={v.status} /></td>
                      <td className="px-4 py-3 text-right no-print">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          title="Print voucher"
                          onClick={(e) => { e.stopPropagation(); setPrintVoucher(v); }}
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </HudPanel>

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={(o) => { setCreateOpen(o); if (!o) resetForm(); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-border bg-popover sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              New Voucher
              <Badge variant="outline" className="font-mono text-[9px]">DOUBLE-ENTRY</Badge>
            </DialogTitle>
            <DialogDescription>
              {TYPE_META[cType]?.hint ?? ""} The entry must balance before it can be saved.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-1">
              <Label className="text-xs text-muted-foreground">Type</Label>
              <Select value={cType} onValueChange={setCType}>
                <SelectTrigger className="mt-1 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(TYPE_META).map(([k, m]) => (
                    <SelectItem key={k} value={k}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <Label className="text-xs text-muted-foreground">Date</Label>
              <Input type="date" value={cDate} onChange={(e) => setCDate(e.target.value)} className="mt-1 h-9" />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <Label className="text-xs text-muted-foreground">Payment mode</Label>
              <Select value={cMode} onValueChange={setCMode}>
                <SelectTrigger className="mt-1 h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAY_MODES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <Label className="text-xs text-muted-foreground">Reference / Cheque #</Label>
              <Input value={cRef} onChange={(e) => setCRef(e.target.value)} placeholder="optional" className="mt-1 h-9" />
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground">Party (student / staff / vendor name)</Label>
            <Input value={cPartyName} onChange={(e) => setCPartyName(e.target.value)} placeholder="optional" className="mt-1 h-9" />
          </div>

          {/* Lines editor */}
          <div className="rounded-lg border border-border p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="hud-label">JOURNAL LINES</p>
              <Button variant="outline" className="h-7 text-[11px]" onClick={() => setCLines((ls) => [...ls, emptyLine()])}>
                <Plus className="h-3 w-3" /> Add line
              </Button>
            </div>
            <div className="space-y-2">
              <div className="hidden grid-cols-[1fr_110px_110px_1fr_32px] gap-2 sm:grid">
                <span className="hud-label">ACCOUNT</span>
                <span className="hud-label text-right">DEBIT</span>
                <span className="hud-label text-right">CREDIT</span>
                <span className="hud-label">NARRATION</span>
                <span />
              </div>
              {cLines.map((line, i) => (
                <div key={i} className="grid grid-cols-[1fr_90px_90px] gap-2 sm:grid-cols-[1fr_110px_110px_1fr_32px]">
                  <Select
                    value={line.accountId}
                    onValueChange={(v) => setCLines((ls) => ls.map((l, j) => (j === i ? { ...l, accountId: v } : l)))}
                  >
                    <SelectTrigger className="h-9 w-full"><SelectValue placeholder="Select account" /></SelectTrigger>
                    <SelectContent className="max-h-64">
                      {postableAccounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          <span className="font-mono text-[11px] text-muted-foreground">{a.code}</span> · {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number" min="0" placeholder="Dr" value={line.debit}
                    onChange={(e) => setCLines((ls) => ls.map((l, j) => (j === i ? { ...l, debit: e.target.value, credit: e.target.value ? "" : l.credit } : l)))}
                    className="h-9 text-right font-mono tnum"
                  />
                  <Input
                    type="number" min="0" placeholder="Cr" value={line.credit}
                    onChange={(e) => setCLines((ls) => ls.map((l, j) => (j === i ? { ...l, credit: e.target.value, debit: e.target.value ? "" : l.debit } : l)))}
                    className="h-9 text-right font-mono tnum"
                  />
                  <Input
                    placeholder="optional" value={line.narration}
                    onChange={(e) => setCLines((ls) => ls.map((l, j) => (j === i ? { ...l, narration: e.target.value } : l)))}
                    className="hidden h-9 sm:block"
                  />
                  <Button
                    variant="ghost" size="icon"
                    className="hidden h-9 w-9 text-muted-foreground hover:text-[var(--signal-red)] sm:grid"
                    disabled={cLines.length <= 2}
                    onClick={() => setCLines((ls) => ls.filter((_, j) => j !== i))}
                    aria-label="Remove line"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
            <Separator className="my-3" />
            <div className="flex items-center justify-between font-mono text-xs tnum">
              <span className="text-muted-foreground">DR {formatPKR(totalDebit)}</span>
              <span className="text-muted-foreground">CR {formatPKR(totalCredit)}</span>
            </div>
            <div className={cn(
              "mt-2 flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium",
              balanced
                ? "border-[rgba(0,229,138,0.35)] bg-[rgba(0,229,138,0.07)] text-[var(--signal-emerald)]"
                : "border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.06)] text-[var(--signal-amber)]"
            )}>
              {balanced ? <Check className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
              {balanced
                ? "Balanced — ready to post to the hash chain"
                : `Out of balance by ${formatPKR(Math.abs(totalDebit - totalCredit))}`}
            </div>
            {aboveThreshold && (
              <div className="mt-2 flex items-start gap-2 rounded-md border border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.07)] px-3 py-2 text-xs font-medium text-[var(--signal-amber)]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Above the {formatPKR(threshold ?? 0)} approval threshold — this voucher will be escalated to the
                  Institute Admin for sign-off.
                </span>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Narration</Label>
              <Button variant="outline" className="h-7 gap-1.5 text-[11px]" onClick={writeNarration} disabled={aiBusy}>
                {aiBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3 text-[var(--gold)]" />}
                AI write
              </Button>
            </div>
            <Textarea value={cNarration} onChange={(e) => setCNarration(e.target.value)} rows={2} className="mt-1" placeholder="Formal description for the audit trail…" />
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={draftMode} onChange={(e) => setDraftMode(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--gold)]" />
              Save as draft (skip approval queue)
            </label>
            <div className="flex gap-2">
              <Button variant="outline" className="h-9" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button className="h-9 bg-primary text-primary-foreground hover:bg-primary/90" onClick={submitVoucher} disabled={cBusy || !balanced}>
                {cBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                {draftMode ? "Save draft" : "Submit for approval"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Detail sheet */}
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto border-border bg-popover p-0 sm:max-w-xl">
          {!detail && <SheetTitle className="sr-only">Voucher detail</SheetTitle>}
          {detail && (
            <div className="p-5">
              <SheetHeader className="p-0 text-left">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <SheetTitle className="flex items-center gap-2 font-mono text-lg">
                      {detail.voucherNo}
                      {detailChainValid && <ShieldCheck className="h-4 w-4 text-[var(--signal-emerald)]" />}
                    </SheetTitle>
                    <p className="hud-label mt-1">
                      {detail.type} · {detail.paymentMode}{detail.reversalOf ? ` · REVERSAL OF ${detail.reversalOf.voucherNo}` : ""}
                    </p>
                    {detail.escalated === true && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            className="mt-1.5 inline-flex cursor-help items-center gap-1 rounded-full border border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.12)] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[var(--signal-amber)]"
                          >
                            <AlertTriangle className="h-3 w-3" /> Threshold escalated
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          Amount exceeds the configured approval threshold — requires Institute Admin sign-off.
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                  <StatusBadge status={detail.status} />
                </div>
              </SheetHeader>

              <HudPanel className="mt-4 p-4">
                <p className="hud-label mb-2">NARRATION</p>
                <p className="text-[13px] leading-relaxed">{detail.narration}</p>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="hud-label mb-1">DATE</p>
                    <p className="font-mono tnum">{new Date(detail.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
                  </div>
                  <div>
                    <p className="hud-label mb-1">AMOUNT</p>
                    <p className="font-mono font-semibold tnum">{formatPKR(detail.amount)}</p>
                  </div>
                  <div>
                    <p className="hud-label mb-1">CREATED BY</p>
                    <p>{detail.createdBy}</p>
                  </div>
                  <div>
                    <p className="hud-label mb-1">APPROVED BY</p>
                    <p>{detail.approvedBy ?? "—"}</p>
                  </div>
                  {detail.partyName && (
                    <>
                      <div>
                        <p className="hud-label mb-1">PARTY</p>
                        <p>{detail.partyName}</p>
                      </div>
                      <div>
                        <p className="hud-label mb-1">REFERENCE</p>
                        <p className="font-mono">{detail.reference ?? "—"}</p>
                      </div>
                    </>
                  )}
                  <div>
                    <p className="hud-label mb-1">SOURCE</p>
                    <p className="font-mono text-[11px]">{detail.source}</p>
                  </div>
                  <div>
                    <p className="hud-label mb-1">CHAIN</p>
                    <p className="truncate font-mono text-[10px]" title={`prev: ${detail.prevHash}`}>
                      ← {detail.prevHash.slice(0, 12)}… · {detail.hash.slice(0, 12)}…
                    </p>
                  </div>
                </div>
              </HudPanel>

              {detailAnomalies.length > 0 && (
                <HudPanel className="mt-3 border-[rgba(255,176,32,0.3)] p-4">
                  <p className="hud-label mb-2 text-[var(--signal-amber)]">AI ANOMALY FLAGS</p>
                  {detailAnomalies.map((a) => (
                    <div key={a.id} className="flex items-start gap-2 py-1 text-xs">
                      <StatusBadge status={a.severity} />
                      <p className="flex-1 leading-relaxed text-foreground/85">{a.description}</p>
                    </div>
                  ))}
                </HudPanel>
              )}

              {/* Journal lines */}
              <div className="mt-4">
                <p className="hud-label mb-2">JOURNAL LINES</p>
                <div className="overflow-hidden rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/30 text-left">
                        <th className="hud-label px-3 py-2 font-normal">Account</th>
                        <th className="hud-label px-3 py-2 text-right font-normal">Debit</th>
                        <th className="hud-label px-3 py-2 text-right font-normal">Credit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.lines.map((l) => (
                        <tr key={l.id} className="border-b border-border/50 last:border-0">
                          <td className="px-3 py-2.5">
                            <p className="font-medium">{l.account.name}</p>
                            <p className="font-mono text-[10px] text-muted-foreground">{l.account.code}{l.narration ? ` · ${l.narration}` : ""}</p>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tnum">{l.debit ? formatPKR(l.debit) : "—"}</td>
                          <td className="px-3 py-2.5 text-right font-mono tnum">{l.credit ? formatPKR(l.credit) : "—"}</td>
                        </tr>
                      ))}
                      <tr className="bg-muted/30 font-semibold">
                        <td className="px-3 py-2.5">Total</td>
                        <td className="px-3 py-2.5 text-right font-mono tnum">{formatPKR(detail.lines.reduce((s, l) => s + l.debit, 0))}</td>
                        <td className="px-3 py-2.5 text-right font-mono tnum">{formatPKR(detail.lines.reduce((s, l) => s + l.credit, 0))}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Evidence attachments */}
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="hud-label">EVIDENCE</p>
                  <span className="font-mono text-[10px] text-muted-foreground tnum">
                    {attachments.length} FILE{attachments.length === 1 ? "" : "S"}
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.xls,.xlsx,.doc,.docx"
                  className="hidden"
                  onChange={(e) => void uploadEvidence(e.target.files)}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border px-3 py-3 text-xs text-muted-foreground transition-colors hover:border-[rgba(240,165,0,0.4)] hover:text-[var(--gold)] disabled:opacity-60"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading evidence…
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" /> Attach evidence (PDF, image, CSV ≤ 4 MB)
                    </>
                  )}
                </button>
                {attachments.length > 0 && (
                  <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                    {attachments.map((a) => {
                      const Icon = attachmentIcon(a.type);
                      return (
                        <div
                          key={a.path}
                          className="flex items-center gap-2.5 rounded-md border border-border bg-white/[0.02] px-2.5 py-2"
                        >
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-border bg-white/[0.03] text-muted-foreground">
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium" title={a.name}>{a.name}</p>
                            <p className="truncate font-mono text-[9.5px] text-muted-foreground">
                              {humanSize(a.size)} · {a.uploadedBy} · {new Date(a.uploadedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 shrink-0 gap-1 px-2 text-[11px] text-muted-foreground"
                            onClick={() => viewEvidence(a)}
                          >
                            <ExternalLink className="h-3 w-3" /> View
                          </Button>
                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-[var(--signal-red)]"
                              title="Remove evidence (admin only)"
                              onClick={() => setDeleteTarget(a)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                {attachmentsLoaded && attachments.length === 0 && (
                  <p className="mt-2 text-center text-[11px] text-muted-foreground">No evidence attached yet.</p>
                )}
              </div>

              {/* Actions */}
              {detail.status === "PENDING_APPROVAL" && (
                <div className="mt-5">
                  <div className="flex gap-2">
                    <Button className="h-9 flex-1 bg-[rgba(0,229,138,0.15)] text-[var(--signal-emerald)] hover:bg-[rgba(0,229,138,0.25)]" onClick={() => act(detail.id, "APPROVE")} disabled={busy}>
                      <Check className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button variant="outline" className="h-9 flex-1 border-[rgba(255,59,59,0.4)] text-[var(--signal-red)] hover:bg-[rgba(255,59,59,0.08)]" onClick={() => act(detail.id, "REJECT")} disabled={busy}>
                      <X className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </div>
                  {detail.escalated === true && (
                    <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[10px] text-[var(--signal-amber)]">
                      <AlertTriangle className="h-3 w-3" />
                      Escalated above the approval threshold — {isAdmin ? "admin sign-off will be recorded." : "only the Institute Admin can approve this voucher."}
                    </p>
                  )}
                </div>
              )}
              {detail.status === "APPROVED" && !detail.reversalOfId && (
                <div className="mt-5">
                  <Button variant="outline" className="h-9 w-full border-[rgba(255,176,32,0.4)] text-[var(--signal-amber)] hover:bg-[rgba(255,176,32,0.08)]" onClick={() => setReverseOpen(true)}>
                    <Undo2 className="h-3.5 w-3.5" /> Reverse voucher
                  </Button>
                  <p className="mt-2 text-center text-[10px] text-muted-foreground">
                    Reversal is admin-only and joins the approval queue; the original is preserved.
                  </p>
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Reverse dialog */}
      <Dialog open={reverseOpen} onOpenChange={setReverseOpen}>
        <DialogContent className="border-border bg-popover sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse {detail?.voucherNo}</DialogTitle>
            <DialogDescription>
              A mirrored voucher with swapped debits/credits will be posted and linked back to this one. The original is never altered.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label className="text-xs text-muted-foreground">Reason (required, recorded in audit log)</Label>
            <Textarea value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} rows={3} className="mt-1" placeholder="e.g. Duplicate entry, wrong account used…" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="h-9" onClick={() => setReverseOpen(false)}>Cancel</Button>
            <Button className="h-9 bg-[rgba(255,176,32,0.15)] text-[var(--signal-amber)] hover:bg-[rgba(255,176,32,0.25)]" onClick={reverse} disabled={busy || !reverseReason.trim()}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />} Confirm reversal
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Evidence delete confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove evidence?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget &&
                `"${deleteTarget.name}" will be deleted from ${detail?.voucherNo ?? "this voucher"}. Evidence removal is admin-only and permanently recorded in the audit trail.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-9">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="h-9 bg-[var(--signal-red)] text-white hover:bg-[var(--signal-red)]/90"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void removeEvidence();
              }}
            >
              {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} Remove File
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Voucher print dialog */}
      <PrintDocDialog
        open={!!printVoucher}
        onOpenChange={(o) => { if (!o) setPrintVoucher(null); }}
        title="Print Voucher"
        description="Journal printout with DR/CR lines, approvals and the SHA-256 hash-chain reference for the physical file."
        docTitle="Voucher"
        docNo={printVoucher?.voucherNo ?? ""}
        fileName={printVoucher ? `${printVoucher.voucherNo}-voucher` : "voucher"}
        ready={!!printVoucher}
      >
        {printVoucher && (
          <VoucherPrintBody
            open={!!printVoucher}
            voucher={{
              voucherNo: printVoucher.voucherNo,
              type: printVoucher.type,
              date: printVoucher.date,
              narration: printVoucher.narration,
              paymentMode: printVoucher.paymentMode,
              reference: printVoucher.reference,
              amount: printVoucher.amount,
              status: printVoucher.status,
              createdBy: printVoucher.createdBy,
              approvedBy: printVoucher.approvedBy,
              hash: printVoucher.hash,
              prevHash: printVoucher.prevHash || null,
              partyName: printVoucher.partyName,
              lines: printVoucher.lines.map((l) => ({
                account: { code: l.account.code, name: l.account.name },
                debit: l.debit,
                credit: l.credit,
                narration: l.narration,
              })),
            } satisfies VoucherDocData}
          />
        )}
      </PrintDocDialog>
    </motion.div>
  );
}
