"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle, ChevronLeft, ChevronRight, Copy, Download, Fingerprint, Search, ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  PageHeader, HudPanel, StatusBadge, EmptyState, TableSkeleton,
} from "@/components/pinehills/kit/core";
import { ExportMenu } from "@/components/pinehills/kit/export-menu";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------- */
/* Types                                                           */
/* -------------------------------------------------------------- */

interface AuditLog {
  id: string;
  userName: string;
  userRole: string;
  action: string; // CREATE | UPDATE | APPROVE | APPROVED | REJECT | REJECTED | REVERSE | DELETE | POST | EXPORT | LOGIN | LOCK
  tableName: string;
  recordId: string;
  summary: string | null;
  beforeJson: string | null;
  afterJson: string | null;
  ip: string;
  hash: string;
  prevHash: string | null;
  timestamp: string;
}

interface AuditResponse {
  logs: AuditLog[];
  chainValid: boolean;
  chainLength: number;
  latestHash: string | null;
}

const ACTION_FILTERS = [
  "ALL", "CREATE", "UPDATE", "APPROVE", "APPROVED", "REJECT", "REJECTED",
  "REVERSE", "DELETE", "POST", "EXPORT",
] as const;

const PAGE_SIZE = 50;

/* Action → badge tone overrides (StatusBadge fallback is muted) */
const ACTION_TONES: Record<string, string> = {
  CREATE: "border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.09)] text-[var(--signal-cyan)]",
  POST: "border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)]",
  APPROVE: "border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)]",
  APPROVED: "border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)]",
  UPDATE: "border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.1)] text-[var(--signal-amber)]",
  REVERSE: "border-[rgba(255,176,32,0.35)] bg-[rgba(255,176,32,0.1)] text-[var(--signal-amber)]",
  REJECT: "border-[rgba(255,59,59,0.35)] bg-[rgba(255,59,59,0.1)] text-[var(--signal-red)]",
  REJECTED: "border-[rgba(255,59,59,0.35)] bg-[rgba(255,59,59,0.1)] text-[var(--signal-red)]",
  DELETE: "border-[rgba(255,59,59,0.35)] bg-[rgba(255,59,59,0.1)] text-[var(--signal-red)]",
  EXPORT: "border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.09)] text-[var(--signal-cyan)]",
  LOGIN: "border-white/10 bg-white/5 text-muted-foreground",
  LOCK: "border-white/10 bg-white/5 text-muted-foreground",
};

function prettyJson(raw: string | null | undefined): string {
  if (!raw) return "null";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function truncateHash(hash: string | null | undefined, chars = 12): string {
  if (!hash) return "—";
  return hash.length <= chars ? hash : `${hash.slice(0, chars)}…`;
}

/* -------------------------------------------------------------- */
/* AuditView                                                       */
/* -------------------------------------------------------------- */

export function AuditView() {
  const { toast } = useToast();

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [chainValid, setChainValid] = useState(true);
  const [chainLength, setChainLength] = useState(0);
  const [latestHash, setLatestHash] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  /* filters */
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [action, setAction] = useState<string>("ALL");

  /* expandable summaries */
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  /* before/after dialog */
  const [detailLog, setDetailLog] = useState<AuditLog | null>(null);

  /* pagination */
  const [page, setPage] = useState(1);

  /* debounce search */
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    const params = new URLSearchParams({ limit: "200" });
    if (debouncedQ) params.set("q", debouncedQ);
    if (action !== "ALL") params.set("action", action);
    api<AuditResponse>(`/api/audit?${params.toString()}`)
      .then((d) => {
        setLogs(d.logs ?? []);
        setChainValid(d.chainValid);
        setChainLength(d.chainLength ?? 0);
        setLatestHash(d.latestHash ?? null);
        setPage(1);
        setLoading(false);
      })
      .catch((e: Error) => {
        setLoading(false);
        toast({ title: "Failed to load audit trail", description: e.message, variant: "destructive" });
      });
  }, [debouncedQ, action, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const pageCount = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const pageLogs = useMemo(
    () => logs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [logs, page]
  );

  const copyText = useCallback((text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(
      () => toast({ title: `${label} copied`, description: truncateHash(text, 24) }),
      () => toast({ title: "Clipboard unavailable", variant: "destructive" })
    );
  }, [toast]);

  const toggleExpand = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const exportCsv = useCallback(() => {
    const esc = (v: string | number | null | undefined) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows: (string | number)[][] = [
      ["Timestamp", "User", "Role", "Action", "Table", "Record", "Summary", "IP", "Hash", "Prev Hash"],
      ...logs.map((l) => [
        new Date(l.timestamp).toISOString(), l.userName, l.userRole, l.action,
        l.tableName, l.recordId, l.summary ?? "", l.ip, l.hash, l.prevHash ?? "",
      ]),
    ];
    const csv = "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Audit trail exported", description: `${logs.length} entries → CSV (regulator-ready).` });
  }, [logs, toast]);

  return (
    <div>
      <PageHeader
        kicker="GOVERNANCE · APPEND-ONLY"
        title="Audit Trail"
        subtitle="Every mutation — user, role, IP, before/after values, SHA-256 chain. Read-only by design; exportable for regulators."
        actions={
          <>
            <ExportMenu type="audit" label="Audit Trail" />
            <Button variant="outline" className="h-9" disabled={logs.length === 0} onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </>
        }
      />

      {/* Integrity banner */}
      <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
        <HudPanel glow className={cn("mb-4 flex flex-wrap items-center gap-3 p-4", chainValid ? "border-[rgba(0,229,138,0.3)]" : "border-[rgba(255,59,59,0.4)]")}>
          <div className="flex items-center gap-3">
            {chainValid ? (
              <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--signal-emerald)]" />
            ) : (
              <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--signal-red)]" />
            )}
            <div>
              <p className={cn("font-mono text-xs font-bold tracking-wider", chainValid ? "text-[var(--signal-emerald)]" : "text-[var(--signal-red)]")}>
                {chainValid ? `HASH CHAIN VERIFIED — ${chainLength} ENTRIES` : "CHAIN BROKEN — INVESTIGATE"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {chainValid
                  ? "Every record's SHA-256 links to its predecessor. Any tampering breaks verification."
                  : "One or more records do not link to their predecessor — treat the ledger as compromised."}
              </p>
            </div>
          </div>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <span className="hud-label hidden sm:inline">HEAD</span>
            <code className="max-w-44 truncate rounded border border-border bg-white/5 px-2 py-1 font-mono text-[10px] text-foreground/80 sm:max-w-64">
              {latestHash ?? "—"}
            </code>
            <Button
              variant="ghost" size="icon" className="h-9 w-9 shrink-0" title="Copy head hash"
              disabled={!latestHash}
              onClick={() => latestHash && copyText(latestHash, "Head hash")}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
        </HudPanel>
      </motion.div>

      {/* Controls */}
      <div className="mb-4 flex flex-wrap items-end gap-2 no-print">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-9 pl-9"
            placeholder="Search user, summary, table, record…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="w-40 space-y-1">
          <Label className="hud-label">ACTION</Label>
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {ACTION_FILTERS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Log table */}
      {loading ? (
        <HudPanel className="overflow-hidden"><TableSkeleton rows={10} cols={7} /></HudPanel>
      ) : logs.length === 0 ? (
        <HudPanel>
          <EmptyState
            icon={<Fingerprint className="h-6 w-6" />}
            title="No audit entries match"
            message="Adjust the search or action filter — every create, update, approval, rejection, reversal, deletion and export in PHINE-ERP lands here with a hash link."
          />
        </HudPanel>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
          <HudPanel className="overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Summary</TableHead>
                    <TableHead className="text-center no-print">Details</TableHead>
                    <TableHead>Hash</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageLogs.map((log) => {
                    const isOpen = expanded.has(log.id);
                    return (
                      <TableRow key={log.id} className="hud-row align-top">
                        <TableCell className="whitespace-nowrap font-mono text-[10.5px] tnum text-muted-foreground">
                          {new Date(log.timestamp).toLocaleString("en-GB", {
                            day: "2-digit", month: "short", year: "2-digit",
                            hour: "2-digit", minute: "2-digit",
                          })}
                        </TableCell>
                        <TableCell>
                          <p className="text-xs font-medium">{log.userName}</p>
                          <p className="font-mono text-[9.5px] uppercase tracking-wide text-muted-foreground">{log.userRole}</p>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={log.action} className={ACTION_TONES[log.action]} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-[10.5px] text-foreground/75">
                          {log.tableName}
                          <span className="text-muted-foreground"> · {log.recordId.slice(0, 10)}{log.recordId.length > 10 ? "…" : ""}</span>
                        </TableCell>
                        <TableCell className="max-w-72">
                          <p
                            className={cn(
                              "cursor-pointer text-[11.5px] leading-relaxed text-foreground/85",
                              !isOpen && "truncate"
                            )}
                            onClick={() => toggleExpand(log.id)}
                            title={isOpen ? "Click to collapse" : "Click to expand"}
                          >
                            {log.summary ?? "—"}
                          </p>
                        </TableCell>
                        <TableCell className="text-center no-print">
                          {(log.beforeJson || log.afterJson) && log.action !== "EXPORT" ? (
                            <Button variant="outline" size="sm" className="h-8" onClick={() => setDetailLog(log)}>
                              Before/After
                            </Button>
                          ) : (
                            <span className="font-mono text-[10px] text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <code className="font-mono text-[10px] text-muted-foreground">{truncateHash(log.hash)}</code>
                            <Button
                              variant="ghost" size="icon" className="h-7 w-7" title="Copy full hash"
                              onClick={() => copyText(log.hash, "Hash")}
                            >
                              <Copy className="h-3 w-3" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 no-print">
              <span className="hud-label">
                {logs.length} ENTRIES · PAGE {page} OF {pageCount} · 50 PER PAGE
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="h-8" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <Button variant="outline" size="sm" className="h-8" disabled={page >= pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))}>
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </HudPanel>
        </motion.div>
      )}

      {/* Before/After dialog */}
      <Dialog open={!!detailLog} onOpenChange={(o) => !o && setDetailLog(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {detailLog?.action} — {detailLog?.tableName}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {detailLog?.userName} ({detailLog?.userRole}) · IP {detailLog?.ip} ·{" "}
              {detailLog && new Date(detailLog.timestamp).toLocaleString("en-GB", {
                day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
              })}
            </DialogDescription>
          </DialogHeader>
          {detailLog?.summary && (
            <p className="rounded-lg border border-border bg-white/[0.03] px-3 py-2 text-[11.5px] leading-relaxed text-foreground/85">
              {detailLog.summary}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <p className="hud-label mb-1.5">BEFORE</p>
              <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-black/30 p-3 font-mono text-[10px] leading-relaxed text-foreground/80">
                {prettyJson(detailLog?.beforeJson)}
              </pre>
            </div>
            <div className="min-w-0">
              <p className="hud-label mb-1.5">AFTER</p>
              <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-black/30 p-3 font-mono text-[10px] leading-relaxed text-foreground/80">
                {prettyJson(detailLog?.afterJson)}
              </pre>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
            <div className="min-w-0 space-y-1">
              <p className="font-mono text-[10px] text-muted-foreground">
                HASH <span className="text-foreground/80">{detailLog?.hash}</span>
              </p>
              <p className="truncate font-mono text-[10px] text-muted-foreground">
                PREV <span className="text-foreground/80">{detailLog?.prevHash ?? "genesis"}</span>
              </p>
            </div>
            <Button
              variant="outline" className="h-9 shrink-0"
              onClick={() => detailLog && copyText(detailLog.hash, "Hash")}
            >
              <Copy className="h-3.5 w-3.5" /> Copy Hash
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
