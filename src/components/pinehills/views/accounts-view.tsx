"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Banknote,
  Building2,
  ChevronRight,
  Landmark,
  Lock,
  LockOpen,
  Plus,
  ScrollText,
  Search,
  ShieldCheck,
  Trash2,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePineHills } from "@/lib/store";
import { canAction } from "@/lib/permissions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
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
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

/* ---------------- API payload contracts ---------------- */

type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";

interface AccountDto {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  subtype: string | null;
  head: string | null;
  isBank: boolean;
  isCash: boolean;
  isLocked: boolean;
  isActive: boolean;
  parentId: string | null;
  description: string | null;
  _count: { lines: number; children: number };
}

interface AccountsResponse {
  accounts: AccountDto[];
}

interface AccountNode {
  account: AccountDto;
  children: AccountNode[];
}

interface AccountFormState {
  code: string;
  name: string;
  type: AccountType;
  parentId: string;
  subtype: string;
  head: string;
  isBank: boolean;
  isCash: boolean;
  description: string;
}

const EMPTY_FORM: AccountFormState = {
  code: "",
  name: "",
  type: "EXPENSE",
  parentId: "NONE",
  subtype: "",
  head: "",
  isBank: false,
  isCash: false,
  description: "",
};

const TYPE_META: Record<AccountType, { label: string; badge: string }> = {
  ASSET: {
    label: "Asset",
    badge: "bg-[rgba(0,229,255,0.1)] text-[var(--signal-cyan)] border-[rgba(0,229,255,0.3)]",
  },
  LIABILITY: {
    label: "Liability",
    badge: "bg-[rgba(255,176,32,0.12)] text-[var(--signal-amber)] border-[rgba(255,176,32,0.35)]",
  },
  EQUITY: {
    label: "Equity",
    badge: "bg-[rgba(185,138,255,0.12)] text-[#b98aff] border-[rgba(185,138,255,0.35)]",
  },
  INCOME: {
    label: "Income",
    badge: "bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)] border-[rgba(0,229,138,0.3)]",
  },
  EXPENSE: {
    label: "Expense",
    badge: "bg-[rgba(255,59,59,0.1)] text-[#ff6b6b] border-[rgba(255,59,59,0.3)]",
  },
};

const TYPE_TABS: { value: "ALL" | AccountType; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ASSET", label: "Assets" },
  { value: "LIABILITY", label: "Liabilities" },
  { value: "EQUITY", label: "Equity" },
  { value: "INCOME", label: "Income" },
  { value: "EXPENSE", label: "Expenses" },
];

function buildTree(accounts: AccountDto[]): AccountNode[] {
  const byId = new Map<string, AccountNode>();
  for (const a of accounts) byId.set(a.id, { account: a, children: [] });
  const roots: AccountNode[] = [];
  for (const node of byId.values()) {
    const parent = node.account.parentId ? byId.get(node.account.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const sortRec = (nodes: AccountNode[]) => {
    nodes.sort((x, y) => x.account.code.localeCompare(y.account.code));
    for (const n of nodes) sortRec(n.children);
  };
  sortRec(roots);
  return roots;
}

function TypeBadge({ type }: { type: AccountType }) {
  const meta = TYPE_META[type] ?? { label: type, badge: "bg-white/5 text-muted-foreground border-white/10" };
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider uppercase",
        meta.badge
      )}
    >
      {meta.label}
    </span>
  );
}

function Chip({ children, tone }: { children: ReactNode; tone: "cyan" | "emerald" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-1.5 py-px font-mono text-[9px] tracking-wider uppercase",
        tone === "cyan"
          ? "border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] text-[var(--signal-cyan)]"
          : "border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.08)] text-[var(--signal-emerald)]"
      )}
    >
      {children}
    </span>
  );
}

/* ---------------- Recursive tree row ---------------- */

function TreeRow({
  node,
  depth,
  expanded,
  onToggle,
  busyId,
  onLock,
  onDelete,
  onLedger,
}: {
  node: AccountNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  busyId: string | null;
  onLock: (a: AccountDto) => void;
  onDelete: (a: AccountDto) => void;
  onLedger: (a: AccountDto) => void;
}) {
  const a = node.account;
  const hasChildren = node.children.length > 0;
  const isOpen = expanded.has(a.id);
  const deletable = a._count.lines === 0 && a._count.children === 0;
  const busy = busyId === a.id;

  return (
    <div>
      <div
        className="hud-row group relative flex items-center gap-2.5 rounded-md border border-transparent px-2 py-2 hover:border-border"
        style={{ paddingLeft: depth * 18 + 8 }}
      >
        {/* expand / indent spacer */}
        {hasChildren ? (
          <button
            onClick={() => onToggle(a.id)}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
            aria-label={isOpen ? "Collapse" : "Expand"}
          >
            <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-90")} />
          </button>
        ) : (
          <span className="w-5 shrink-0" />
        )}

        <span className="w-16 shrink-0 font-mono text-xs font-semibold text-[var(--gold)] tnum sm:w-20">
          {a.code}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className={cn("truncate text-[13px] font-medium", !a.isActive && "opacity-50")}>{a.name}</p>
            {a.isLocked && <Lock className="h-3 w-3 shrink-0 text-[var(--signal-amber)]" />}
            {a.isBank && (
              <Chip tone="cyan">
                <Landmark className="h-2.5 w-2.5" /> Bank
              </Chip>
            )}
            {a.isCash && (
              <Chip tone="emerald">
                <Banknote className="h-2.5 w-2.5" /> Cash
              </Chip>
            )}
          </div>
          <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground tnum">
            {a._count.lines} DR/CR {a._count.lines === 1 ? "line" : "lines"}
            {" · "}
            {a._count.children} child {a._count.children === 1 ? "account" : "accounts"}
            {a.subtype ? ` · ${a.subtype.replace(/_/g, " ").toLowerCase()}` : ""}
            {a.head ? ` · head: ${a.head.toLowerCase()}` : ""}
          </p>
        </div>

        <TypeBadge type={a.type} />

        {/* ledger drill-down — every number traceable */}
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-[var(--gold)]"
          onClick={() => onLedger(a)}
          aria-label={`Open ledger for ${a.name}`}
        >
          <ScrollText className="h-3.5 w-3.5" />
        </Button>

        {/* lock / unlock with confirm */}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              disabled={busy}
              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-[var(--signal-amber)]"
              aria-label={a.isLocked ? "Unlock account" : "Lock account"}
            >
              {a.isLocked ? <LockOpen className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{a.isLocked ? "Unlock account?" : "Lock account?"}</AlertDialogTitle>
              <AlertDialogDescription>
                {a.isLocked
                  ? `${a.code} — ${a.name} will accept new voucher lines again. Locked accounts are protected from accidental postings.`
                  : `${a.code} — ${a.name} will be locked against new voucher lines. Existing ledger history is preserved and the action is stamped into the audit chain.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-9">Cancel</AlertDialogCancel>
              <AlertDialogAction
                className={cn(
                  "h-9",
                  a.isLocked ? "bg-primary text-primary-foreground" : "bg-[var(--signal-amber)] text-black"
                )}
                onClick={() => onLock(a)}
              >
                {a.isLocked ? "Unlock" : "Lock account"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* delete — only when the account has no ledger activity and no children */}
        {deletable ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                disabled={busy}
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-[var(--signal-red)]"
                aria-label="Delete account"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete account?</AlertDialogTitle>
                <AlertDialogDescription>
                  {a.code} — {a.name} has no ledger activity and no child accounts. This permanently removes it from
                  the chart of accounts.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-9">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="h-9 bg-[var(--signal-red)] text-white hover:bg-[var(--signal-red)]/90"
                  onClick={() => onDelete(a)}
                >
                  Delete permanently
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  disabled
                  className="h-7 w-7 text-muted-foreground/40"
                  aria-label="Delete unavailable"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              <span className="font-mono text-[10px] tracking-wider">HAS LEDGER ACTIVITY</span>
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {isOpen && hasChildren && (
        <div className="ml-6 border-l border-border/70 pl-1">
          {node.children.map((c) => (
            <TreeRow
              key={c.account.id}
              node={c}
              depth={depth + 1}
              expanded={expanded}
              onToggle={onToggle}
              busyId={busyId}
              onLock={onLock}
              onDelete={onDelete}
              onLedger={onLedger}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- View ---------------- */

export function AccountsView() {
  const { toast } = useToast();
  const actingUser = usePineHills((s) => s.actingUser);
  const canCreateAccount = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "accounts", "CREATE");
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | AccountType>("ALL");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<AccountFormState>(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [ledgerTarget, setLedgerTarget] = useState<AccountDto | null>(null);
  const didInitExpand = useRef(false);

  const load = useCallback(async () => {
    if (!didInitExpand.current) setLoading(true);
    try {
      const d = await api<AccountsResponse>("/api/accounts");
      setAccounts(d.accounts);
      setLoadError(false);
      if (!didInitExpand.current) {
        didInitExpand.current = true;
        setExpanded(new Set(d.accounts.filter((a) => a.parentId === null).map((a) => a.id)));
      }
    } catch (e) {
      setLoadError(true);
      toast({ title: "Failed to load accounts", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const q = query.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      accounts.filter(
        (a) =>
          (typeFilter === "ALL" || a.type === typeFilter) &&
          (q === "" || a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
      ),
    [accounts, typeFilter, q]
  );

  const searching = q !== "";
  const tree = useMemo(() => buildTree(filtered), [filtered]);
  const flat = useMemo(
    () =>
      searching
        ? [...filtered].sort((x, y) => x.code.localeCompare(y.code)).map((a) => ({ account: a, children: [] as AccountNode[] }))
        : [],
    [searching, filtered]
  );

  const toggle = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  async function toggleLock(a: AccountDto) {
    setBusyId(a.id);
    try {
      await api(`/api/accounts/${a.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isLocked: !a.isLocked }),
      });
      toast({
        title: a.isLocked ? "Account unlocked" : "Account locked",
        description: `${a.code} — ${a.name} · stamped into the audit chain`,
      });
      await load();
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  async function removeAccount(a: AccountDto) {
    setBusyId(a.id);
    try {
      await api(`/api/accounts/${a.id}`, { method: "DELETE" });
      toast({ title: "Account deleted", description: `${a.code} — ${a.name} removed from the ledger structure` });
      await load();
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  async function createAccount() {
    if (!form.code.trim() || !form.name.trim()) {
      toast({ title: "Code and name are required", variant: "destructive" });
      return;
    }
    setCreating(true);
    try {
      await api("/api/accounts", {
        method: "POST",
        body: JSON.stringify({
          code: form.code.trim(),
          name: form.name.trim(),
          type: form.type,
          parentId: form.parentId === "NONE" ? null : form.parentId,
          subtype: form.subtype.trim() || null,
          head: form.head.trim() || null,
          isBank: form.isBank,
          isCash: form.isCash,
          description: form.description.trim() || null,
        }),
      });
      toast({ title: "Account created", description: `${form.code} — ${form.name} added to the chart of accounts` });
      setDialogOpen(false);
      setForm(EMPTY_FORM);
      await load();
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  }

  const parentOptions = useMemo(
    () => accounts.filter((a) => a.type === form.type),
    [accounts, form.type]
  );

  const stats = useMemo(
    () => ({
      total: accounts.length,
      bank: accounts.filter((a) => a.isBank).length,
      cash: accounts.filter((a) => a.isCash).length,
      locked: accounts.filter((a) => a.isLocked).length,
    }),
    [accounts]
  );

  const openDialog = () => {
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  return (
    <div>
      <PageHeader
        kicker="LEDGER STRUCTURE"
        title="Chart of Accounts"
        subtitle="FBR-grade classification of every account in the books — assets, liabilities, equity, income and expense — arranged as a code-ordered tree that feeds the double-entry ledger."
        actions={
          <>
            <ExportMenu type="accounts" label="Chart of Accounts" />
            <Button onClick={openDialog} className="h-9 bg-primary text-primary-foreground">
              <Plus className="h-3.5 w-3.5" /> Add Account
            </Button>
          </>
        }
      />

      {loading ? (
        <HudPanel className="overflow-hidden">
          <TableSkeleton rows={8} cols={4} />
        </HudPanel>
      ) : loadError ? (
        <HudPanel>
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6" />}
            title="Ledger structure unreachable"
            message="The chart of accounts could not be loaded. Check the connection and retry."
            action={
              <Button variant="outline" className="h-9" onClick={() => void load()}>
                Retry
              </Button>
            }
          />
        </HudPanel>
      ) : accounts.length === 0 ? (
        <HudPanel>
          <EmptyState
            icon={<Landmark className="h-6 w-6" />}
            title="No accounts defined yet"
            message="The ledger needs its structure before any voucher can be posted. Start with the five root classes — assets, liabilities, equity, income and expense — then branch sub-accounts under them."
            action={
              canCreateAccount ? (
                <Button onClick={openDialog} className="h-9 bg-primary text-primary-foreground">
                  <Plus className="h-3.5 w-3.5" /> Add First Account
                </Button>
              ) : undefined
            }
          />
        </HudPanel>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          {/* Stats row */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total Accounts" value={stats.total} tone="gold" icon={<Landmark className="h-4 w-4" />} sub="Across all five classes" delay={0} />
            <StatCard label="Bank Accounts" value={stats.bank} tone="cyan" icon={<Wallet className="h-4 w-4" />} sub="Reconciliation-ready" delay={0.05} />
            <StatCard label="Cash Accounts" value={stats.cash} tone="emerald" icon={<Banknote className="h-4 w-4" />} sub="Physical cash books" delay={0.1} />
            <StatCard label="Locked" value={stats.locked} tone="amber" icon={<Lock className="h-4 w-4" />} sub="Protected from new postings" delay={0.15} />
          </div>

          <HudPanel className="mt-4 overflow-hidden">
            {/* Toolbar */}
            <div className="flex flex-col gap-3 border-b border-border px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-xs">
                <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by code or name"
                  className="h-9 pl-8 font-mono text-xs"
                />
              </div>
              <Tabs value={typeFilter} onValueChange={(v) => setTypeFilter(v as "ALL" | AccountType)}>
                <TabsList className="h-9 flex-wrap">
                  {TYPE_TABS.map((t) => (
                    <TabsTrigger key={t.value} value={t.value} className="text-[11px]">
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>

            <div className="flex items-center justify-between px-4 pt-3">
              <p className="hud-label">
                {searching ? "SEARCH RESULTS · FLAT" : "ACCOUNT TREE · CODE ORDER"}
              </p>
              <p className="font-mono text-[10px] text-muted-foreground tnum">
                {filtered.length} / {accounts.length} accounts
              </p>
            </div>

            {/* Tree / flat rows */}
            <div className="p-2">
              {(searching ? flat : tree).length === 0 ? (
                <p className="px-3 py-10 text-center text-xs text-muted-foreground">
                  No accounts match the current filters.
                </p>
              ) : (
                (searching ? flat : tree).map((node) => (
                  <TreeRow
                    key={node.account.id}
                    node={node}
                    depth={0}
                    expanded={expanded}
                    onToggle={toggle}
                    busyId={busyId}
                    onLock={(a) => void toggleLock(a)}
                    onDelete={(a) => void removeAccount(a)}
                    onLedger={(a) => setLedgerTarget(a)}
                  />
                ))
              )}
            </div>
          </HudPanel>

          <p className="mt-3 flex items-center gap-2 px-1 text-[11px] text-muted-foreground">
            <Building2 className="h-3.5 w-3.5" />
            Accounts with ledger activity or child accounts cannot be deleted — lock them instead to freeze new
            postings while preserving history.
          </p>
        </motion.div>
      )}

      {/* Add Account dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg border-border bg-popover max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Account</DialogTitle>
            <DialogDescription>
              Registers a node in the chart of accounts. The code determines sort order; the parent must belong to
              the same class.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="acc-code" className="text-xs">Code</Label>
                <Input
                  id="acc-code"
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="e.g. 1020"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(v) => setForm((f) => ({ ...f, type: v as AccountType, parentId: "NONE" }))}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(TYPE_META) as AccountType[]).map((t) => (
                      <SelectItem key={t} value={t} className="text-xs">
                        {TYPE_META[t].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="acc-name" className="text-xs">Account name</Label>
              <Input
                id="acc-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Meezan Bank — Current Account"
                className="h-9 text-xs"
              />
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs">Parent account (optional)</Label>
              <Select value={form.parentId} onValueChange={(v) => setForm((f) => ({ ...f, parentId: v }))}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Top-level node" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE" className="text-xs">
                    None — top-level node
                  </SelectItem>
                  {parentOptions.map((a) => (
                    <SelectItem key={a.id} value={a.id} className="text-xs">
                      {a.code} — {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="acc-subtype" className="text-xs">Subtype</Label>
                <Input
                  id="acc-subtype"
                  value={form.subtype}
                  onChange={(e) => setForm((f) => ({ ...f, subtype: e.target.value }))}
                  placeholder="e.g. CURRENT_ASSET"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="acc-head" className="text-xs">Semantic head</Label>
                <Input
                  id="acc-head"
                  value={form.head}
                  onChange={(e) => setForm((f) => ({ ...f, head: e.target.value }))}
                  placeholder="e.g. TUITION"
                  className="h-9 font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex items-center gap-6 rounded-md border border-border bg-white/[0.02] px-3 py-2.5">
              <label className="flex flex-1 items-center justify-between gap-2 text-xs">
                Bank account
                <Switch
                  checked={form.isBank}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, isBank: v }))}
                />
              </label>
              <label className="flex flex-1 items-center justify-between gap-2 text-xs">
                Cash account
                <Switch
                  checked={form.isCash}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, isCash: v }))}
                />
              </label>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="acc-desc" className="text-xs">Description</Label>
              <Textarea
                id="acc-desc"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="What posts into this account, and any policy notes for auditors."
                className="min-h-20 resize-none text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className="h-9" onClick={() => setDialogOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button onClick={() => void createAccount()} disabled={creating} className="h-9 bg-primary text-primary-foreground">
              <Plus className="h-3.5 w-3.5" /> Create Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AccountLedgerSheet target={ledgerTarget} onOpenChange={(o) => !o && setLedgerTarget(null)} />
    </div>
  );
}

/* ---------------- Ledger drill-down — every number traceable ---------------- */

interface LedgerEntry {
  id: string;
  date: string;
  voucherId: string;
  voucherNo: string;
  type: string;
  narration: string;
  partyName: string | null;
  paymentMode: string;
  debit: number;
  credit: number;
  balance: number;
  status: string;
}

interface LedgerResponse {
  account: { id: string; code: string; name: string; type: string; isBank: boolean; isCash: boolean };
  opening: number;
  closing: number;
  totals: { debit: number; credit: number };
  entries: LedgerEntry[];
}

function AccountLedgerSheet({
  target,
  onOpenChange,
}: {
  target: AccountDto | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={!!target} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto border-border bg-popover p-0 sm:max-w-xl">
        {!target && <SheetTitle className="sr-only">Account ledger</SheetTitle>}
        {target && <AccountLedgerBody account={target} />}
      </SheetContent>
    </Sheet>
  );
}

function AccountLedgerBody({ account }: { account: AccountDto }) {
  const [data, setData] = useState<LedgerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => setLoading(true), 0);
    api<LedgerResponse>(`/api/accounts/${account.id}/ledger`)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError((e as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [account.id]);

  return (
    <div className="p-5">
      <SheetHeader className="p-0 text-left">
        <SheetTitle className="flex items-center gap-2">
          <ScrollText className="h-4 w-4 text-[var(--gold)]" />
          Ledger — {account.code} {account.name}
        </SheetTitle>
      </SheetHeader>
      <p className="hud-label mt-1">APPROVED VOUCHERS ONLY · RUNNING BALANCE</p>

            {loading && (
              <div className="mt-4 space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="shimmer h-10 rounded-md" />
                ))}
              </div>
            )}
            {error && (
              <p className="mt-4 text-xs text-[var(--signal-red)]">{error}</p>
            )}
            {data && (
              <>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-border p-3">
                    <p className="hud-label">Opening</p>
                    <p className="mt-1 font-mono text-sm tnum">{formatPKR(data.opening)}</p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="hud-label">Period DR / CR</p>
                    <p className="mt-1 font-mono text-sm tnum">
                      {formatPKR(data.totals.debit)} / {formatPKR(data.totals.credit)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[rgba(240,165,0,0.35)] bg-[rgba(240,165,0,0.06)] p-3">
                    <p className="hud-label text-[var(--gold)]">Closing</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-[var(--gold)] tnum">{formatPKR(data.closing)}</p>
                  </div>
                </div>

                <div className="mt-4 overflow-hidden rounded-lg border border-border">
                  {data.entries.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                      No approved activity on this account yet.
                    </p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border bg-muted/30 text-left">
                          <th className="hud-label px-3 py-2 font-normal">Date / Voucher</th>
                          <th className="hud-label px-3 py-2 font-normal">Narration</th>
                          <th className="hud-label px-3 py-2 text-right font-normal">Debit</th>
                          <th className="hud-label px-3 py-2 text-right font-normal">Credit</th>
                          <th className="hud-label px-3 py-2 text-right font-normal">Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.entries.map((e) => (
                          <tr key={e.id} className="border-b border-border/50 last:border-0">
                            <td className="px-3 py-2.5">
                              <p className="font-mono text-[11px] font-medium">{e.voucherNo}</p>
                              <p className="font-mono text-[9.5px] text-muted-foreground tnum">
                                {new Date(e.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" })}
                              </p>
                            </td>
                            <td className="max-w-[180px] px-3 py-2.5">
                              <p className="truncate">{e.partyName ?? e.narration}</p>
                              <p className="mt-0.5 flex items-center gap-1.5">
                                <StatusBadge status={e.type} />
                                <span className="font-mono text-[9px] text-muted-foreground">{e.paymentMode}</span>
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tnum">{e.debit ? formatPKR(e.debit) : "—"}</td>
                            <td className="px-3 py-2.5 text-right font-mono tnum">{e.credit ? formatPKR(e.credit) : "—"}</td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold tnum">{formatPKR(e.balance)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
    </div>
  );
}
