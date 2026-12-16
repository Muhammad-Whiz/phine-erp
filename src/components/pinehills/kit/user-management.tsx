"use client";

// ============================================================
// USER MANAGEMENT — authorized-admin account administration.
// • Creates department accounts via one-time invite links (default)
//   or a direct admin-typed password (MD / Institute Admin).
// • Grants per-MODULE × per-ACTION permissions in a matrix UI
//   (view / create / edit / delete / approve / export / print).
// • Role-creation rules are enforced server-side (CREATOR_RULES):
//   MD → any role · Institute Admin → department heads · Accounts
//   Head → Accountant. Nobody creates an MD. Ever.
// • Reset password (forces change at next login), enable/disable.
// Every mutation is audited server-side with before/after.
// ============================================================

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Loader2, ShieldCheck, UserPlus, Users, Copy, Check, KeyRound, Ban,
  PlayCircle, MailQuestion, Crown, RotateCcw, X,
} from "lucide-react";
import { HudPanel, EmptyState, Skeleton, StatusBadge } from "@/components/pinehills/kit/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { toast } from "@/hooks/use-toast";
import { usePineHills } from "@/lib/store";
import { cn } from "@/lib/utils";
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
  DEPARTMENTS,
  MODULES,
  MODULE_LABELS,
  ACTIONS,
  ACTION_LABELS,
  ASSIGNABLE_ROLES,
  ROLE_LABELS,
  ROLE_DESCRIPTIONS,
  canAction,
  canCreateRole,
  effectiveActions,
  type Action,
  type ModuleKey,
} from "@/lib/permissions";

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  department?: string | null;
  permissions?: Record<string, string | string[]> | null;
  isActive: boolean;
  status: string; // ACTIVE | PENDING_INVITE | DISABLED
  lastLogin?: string | null;
  totpEnabled?: boolean;
  invitedBy?: string | null;
  mustChangePassword?: boolean;
}

type Grants = Partial<Record<ModuleKey, Action[]>>;

const ACTION_COLUMN: { key: Action; short: string }[] = [
  { key: "VIEW", short: "V" },
  { key: "CREATE", short: "C" },
  { key: "EDIT", short: "E" },
  { key: "DELETE", short: "D" },
  { key: "APPROVE", short: "A" },
  { key: "EXPORT", short: "X" },
  { key: "PRINT", short: "P" },
];

function roleDefaultGrants(role: string): Grants {
  const g: Grants = {};
  for (const m of MODULES) {
    const actions = [...effectiveActions(role, null, m)];
    if (actions.length > 0) g[m] = actions;
  }
  return g;
}

const PRESETS: { key: string; label: string; build: (role: string) => Grants }[] = [
  { key: "role", label: "Role default", build: (r) => roleDefaultGrants(r) },
  {
    key: "read",
    label: "Read only",
    build: (r) => {
      const out: Grants = {};
      for (const m of MODULES) {
        if (canAction(r, null, m, "VIEW")) out[m] = ["VIEW", "EXPORT", "PRINT"];
      }
      return out;
    },
  },
  {
    key: "accounts",
    label: "Accounts only",
    build: () => {
      const out: Grants = {};
      const full: ModuleKey[] = ["fees", "vouchers", "expenses", "deposits", "accounts", "bankrec", "reports", "compliance"];
      for (const m of full) out[m] = ["VIEW", "CREATE", "EDIT", "APPROVE", "EXPORT", "PRINT"];
      out.students = ["VIEW", "EXPORT"];
      return out;
    },
  },
  {
    key: "payroll",
    label: "Payroll only",
    build: () => {
      const out: Grants = {};
      out.payroll = ["VIEW", "CREATE", "EDIT", "EXPORT", "PRINT"];
      out.students = ["VIEW"];
      out.deposits = ["VIEW", "EXPORT"];
      out.reports = ["VIEW", "EXPORT"];
      return out;
    },
  },
];

function PresetMatrix({
  role, grants, onChange, disabled,
}: {
  role: string;
  grants: Grants;
  onChange: (g: Grants) => void;
  disabled?: boolean;
}) {
  const toggle = (m: ModuleKey, a: Action) => {
    if (disabled) return;
    const current = new Set(grants[m] ?? []);
    if (current.has(a)) {
      current.delete(a);
      if (a === "VIEW") {
        // Losing VIEW strips everything else — visibility is the root grant.
        current.clear();
      }
    } else {
      current.add(a);
      if (a !== "VIEW") current.add("VIEW");
    }
    const next: Grants = { ...grants };
    if (current.size === 0) delete next[m];
    else next[m] = ACTIONS.filter((x) => current.has(x));
    onChange(next);
  };

  const grantedCount = Object.values(grants).reduce((s, arr) => s + (arr?.length ?? 0), 0);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="hud-label">PERMISSION MATRIX — {grantedCount} GRANTS</p>
        <p className="font-mono text-[10px] text-muted-foreground">V view · C create · E edit · D delete · A approve · X export · P print</p>
      </div>
      <div className="max-h-72 overflow-y-auto rounded-lg border border-border hud-scroll">
        <table className="w-full text-[11.5px]">
          <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">Module</th>
              {ACTION_COLUMN.map((c) => (
                <th key={c.key} className="px-1 py-2 text-center font-mono text-[10px] font-bold text-muted-foreground" title={ACTION_LABELS[c.key]}>
                  {c.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m, i) => {
              const actions = new Set(grants[m] ?? []);
              return (
                <tr key={m} className={cn("border-t border-border/60", i % 2 === 1 && "bg-muted/20")}>
                  <td className="px-3 py-1.5 font-medium">{MODULE_LABELS[m]}</td>
                  {ACTION_COLUMN.map((c) => {
                    const checked = actions.has(c.key);
                    return (
                      <td key={c.key} className="px-1 py-1.5 text-center">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => toggle(m, c.key)}
                          aria-label={`${ACTION_LABELS[c.key]} ${MODULE_LABELS[m]}`}
                          aria-pressed={checked}
                          className={cn(
                            "grid h-5 w-5 place-items-center rounded border transition-all",
                            checked
                              ? "border-[var(--gold)] bg-[rgba(240,165,0,0.16)] text-[var(--gold)]"
                              : "border-border/70 text-transparent hover:border-[rgba(240,165,0,0.4)]",
                            disabled && "cursor-not-allowed opacity-60"
                          )}
                        >
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground">
        Tick <strong>View</strong> first for a module — every other action depends on it. The MD's own account bypasses every gate by design.
      </p>
    </div>
  );
}

export function UserManagementPanel({ onRosterChange }: { onRosterChange?: () => void }) {
  const { actingUser } = usePineHills();
  const actorRole = actingUser?.role ?? "";
  const isMD = actorRole === "MD";
  const canCreate = canAction(actorRole, actingUser?.permissions ?? null, "users", "CREATE") && !actingUser?.impersonated;
  const canEdit = canAction(actorRole, actingUser?.permissions ?? null, "users", "EDIT") && !actingUser?.impersonated;

  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Create dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cRole, setCRole] = useState<string>("ACCOUNTANT");
  const [cDept, setCDept] = useState<string>("FINANCE");
  const [cMode, setCMode] = useState<"invite" | "password">("invite");
  const [cPassword, setCPassword] = useState("");
  const [cUseGrants, setCUseGrants] = useState(false);
  const [cGrants, setCGrants] = useState<Grants>({});
  const [cPreset, setCPreset] = useState("role");
  const [saving, setSaving] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Access-edit dialog state
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [eUseGrants, setEUseGrants] = useState(false);
  const [eGrants, setEGrants] = useState<Grants>({});
  const [eSaving, setESaving] = useState(false);

  // Reset password dialog
  const [resetUser, setResetUser] = useState<UserRow | null>(null);
  const [rPassword, setRPassword] = useState("");
  const [rSaving, setRSaving] = useState(false);

  const creatableRoles = useMemo(
    () => (ASSIGNABLE_ROLES as readonly string[]).filter((r) => canCreateRole(actorRole, r)),
    [actorRole]
  );

  const load = async () => {
    try {
      const d = await api<{ users: UserRow[] }>("/api/users");
      setUsers(d.users);
    } catch {
      /* non-MD viewers see the read-only roster they can load */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setCName(""); setCEmail(""); setCPassword(""); setInviteLink(null);
    setCMode("invite");
    setCRole(creatableRoles[0] ?? "ACCOUNTANT");
    setCUseGrants(false);
    setCPreset("role");
    setCGrants(roleDefaultGrants(creatableRoles[0] ?? "ACCOUNTANT"));
    setCreateOpen(true);
  };

  const applyPreset = (key: string) => {
    setCPreset(key);
    const preset = PRESETS.find((p) => p.key === key);
    if (preset) setCGrants(preset.build(cRole));
    else setCGrants({});
  };

  const submitCreate = async () => {
    setSaving(true);
    try {
      const res = await api<{ invite?: { url: string } }>("/api/users", {
        method: "POST",
        body: JSON.stringify({
          name: cName,
          email: cEmail,
          role: cRole,
          department: cDept,
          mode: cMode,
          password: cMode === "password" ? cPassword : undefined,
          permissions: cUseGrants ? cGrants : undefined,
        }),
      });
      toast({
        title: cMode === "invite" ? "Invite created" : "Account created",
        description: cMode === "invite"
          ? "Hand the invite link to the new member — they set their own password."
          : "Share the password privately; a change is forced at first login.",
      });
      if (res.invite?.url) {
        setInviteLink(res.invite.url);
      } else {
        setCreateOpen(false);
      }
      await load();
      onRosterChange?.();
    } catch (e) {
      toast({ title: "Could not create the account", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const openAccess = (u: UserRow) => {
    setEditUser(u);
    const hasCustom = u.permissions && Object.keys(u.permissions).length > 0;
    setEUseGrants(!!hasCustom);
    setEGrants((hasCustom ? normalizeGrants(u.permissions) : null) ?? roleDefaultGrants(u.role));
  };

  const submitAccess = async () => {
    if (!editUser) return;
    setESaving(true);
    try {
      await api("/api/users", {
        method: "PATCH",
        body: JSON.stringify({ id: editUser.id, permissions: eUseGrants ? eGrants : null }),
      });
      toast({ title: "Access updated", description: `${editUser.name}'s grants were saved and audited.` });
      setEditUser(null);
      await load();
      onRosterChange?.();
    } catch (e) {
      toast({ title: "Update failed", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    } finally {
      setESaving(false);
    }
  };

  const toggleActive = async (u: UserRow) => {
    try {
      await api("/api/users", {
        method: "PATCH",
        body: JSON.stringify({ id: u.id, isActive: !u.isActive }),
      });
      toast({ title: u.isActive ? "Account disabled" : "Account enabled", description: `${u.name} — audited.` });
      await load();
      onRosterChange?.();
    } catch (e) {
      toast({ title: "Update failed", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    }
  };

  const submitReset = async () => {
    if (!resetUser) return;
    setRSaving(true);
    try {
      await api("/api/users", {
        method: "PATCH",
        body: JSON.stringify({ id: resetUser.id, action: "reset_password", password: rPassword }),
      });
      toast({ title: "Password reset", description: `${resetUser.name} must change it at next login.` });
      setResetUser(null);
      setRPassword("");
      await load();
    } catch (e) {
      toast({ title: "Reset failed", description: e instanceof Error ? e.message : "Try again.", variant: "destructive" });
    } finally {
      setRSaving(false);
    }
  };

  const copyInvite = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${inviteLink}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Copy failed", description: "Select the link text and copy manually.", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="hud-label">DIRECTORY — {users.length} ACCOUNT{users.length === 1 ? "" : "S"}</p>
        {canCreate && (
          <Button size="sm" onClick={openCreate} className="gap-1.5">
            <UserPlus className="h-3.5 w-3.5" /> Create account
          </Button>
        )}
      </div>

      <HudPanel className="overflow-hidden">
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            icon={<Users className="h-7 w-7" />}
            title="No accounts yet"
            message="Create the first department account — an invite link lets them set their own password."
            action={canCreate ? (
              <Button size="sm" onClick={openCreate} className="gap-1.5">
                <UserPlus className="h-3.5 w-3.5" /> Create the first account
              </Button>
            ) : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="px-4 py-2.5 font-semibold">Account</th>
                  <th className="px-3 py-2.5 font-semibold">Role</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="hidden px-3 py-2.5 font-semibold md:table-cell">Last login</th>
                  <th className="hidden px-3 py-2.5 font-semibold lg:table-cell">2FA</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u, i) => (
                  <motion.tr
                    key={u.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.03, 0.3) }}
                    className="border-b border-border/50 transition-colors last:border-0 hover:-translate-y-px hover:bg-muted/30"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className={cn(
                          "grid h-8 w-8 shrink-0 place-items-center rounded-lg font-mono text-[10px] font-bold",
                          u.role === "MD" ? "md-badge bg-[rgba(240,165,0,0.14)] text-[var(--gold)]" : "bg-muted"
                        )}>
                          {u.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate font-medium">
                            {u.name}
                            {u.role === "MD" && <Crown className="h-3 w-3 text-[var(--gold)]" />}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {u.email}
                            {u.department ? ` · ${u.department}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="text-[12px]">{ROLE_LABELS[u.role] ?? u.role}</span>
                      {u.invitedBy && <p className="text-[10px] text-muted-foreground">invited by {u.invitedBy}</p>}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge
                        status={
                          u.status === "ACTIVE" ? "ACTIVE"
                          : u.status === "PENDING_INVITE" ? "PENDING"
                          : "DISABLED"
                        }
                      />
                    </td>
                    <td className="hidden px-3 py-2.5 md:table-cell">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {u.lastLogin ? new Date(u.lastLogin).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "—"}
                      </span>
                    </td>
                    <td className="hidden px-3 py-2.5 lg:table-cell">
                      {u.totpEnabled
                        ? <span className="font-mono text-[10px] font-bold text-[var(--signal-emerald)]">ON</span>
                        : <span className="font-mono text-[10px] text-muted-foreground">off</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        {u.role !== "MD" && canEdit && (
                          <>
                            <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={() => openAccess(u)}>
                              <ShieldCheck className="h-3 w-3" /> Access
                            </Button>
                            {(isMD || actorRole === "INSTITUTE_ADMIN") && (
                              <>
                                {u.status !== "PENDING_INVITE" && (
                                  <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={() => setResetUser(u)}>
                                    <KeyRound className="h-3 w-3" /> Reset
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 gap-1 px-2 text-[11px]"
                                  onClick={() => toggleActive(u)}
                                  title={u.isActive ? "Deactivate" : "Activate"}
                                >
                                  {u.isActive ? <Ban className="h-3 w-3" /> : <PlayCircle className="h-3 w-3" />}
                                </Button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </HudPanel>

      {/* ---------- Create account dialog ---------- */}
      <Dialog open={createOpen} onOpenChange={(open) => { if (!open) setCreateOpen(false); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto hud-scroll sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <UserPlus className="h-4.5 w-4.5 text-[var(--gold)]" /> Create a department account
            </DialogTitle>
            <DialogDescription>
              {isMD
                ? "You are the MD — you may create any role with any permission set."
                : `As ${ROLE_LABELS[actorRole] ?? actorRole} you may create: ${creatableRoles.map((r) => ROLE_LABELS[r] ?? r).join(", ") || "no roles"}.`}
            </DialogDescription>
          </DialogHeader>

          {inviteLink ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-[rgba(0,229,138,0.35)] bg-[rgba(0,229,138,0.07)] p-4">
                <MailQuestion className="mt-0.5 h-5 w-5 shrink-0 text-[var(--signal-emerald)]" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--signal-emerald)]">One-time invite link ready</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Hand this to the new member (email / WhatsApp / print). It expires in 72 hours, works once, and lets them set their own password. Nobody sees the password but them.
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-muted/60 px-2.5 py-2 font-mono text-[11px]">
                      {`${typeof window !== "undefined" ? window.location.origin : ""}${inviteLink}`}
                    </code>
                    <Button size="sm" onClick={copyInvite} className="shrink-0 gap-1.5">
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </Button>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={() => setCreateOpen(false)}>Done</Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="hud-label">Full name</Label>
                  <Input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Real name — no placeholders" className="mt-1.5" />
                </div>
                <div>
                  <Label className="hud-label">Email</Label>
                  <Input type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="name@institute.edu.pk" className="mt-1.5" />
                </div>
                <div>
                  <Label className="hud-label">Role</Label>
                  <Select value={cRole} onValueChange={(v) => { setCRole(v); setCGrants(roleDefaultGrants(v)); setCPreset("role"); }}>
                    <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {creatableRoles.map((r) => (
                        <SelectItem key={r} value={r}>{ROLE_LABELS[r] ?? r}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">{ROLE_DESCRIPTIONS[cRole]}</p>
                </div>
                <div>
                  <Label className="hud-label">Department</Label>
                  <Select value={cDept} onValueChange={setCDept}>
                    <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DEPARTMENTS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Credential mode */}
              <div className="rounded-xl border border-border bg-muted/20 p-3.5">
                <p className="hud-label mb-2.5">CREDENTIALS</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setCMode("invite")}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-all",
                      cMode === "invite" ? "border-[rgba(240,165,0,0.5)] bg-[rgba(240,165,0,0.07)]" : "border-border hover:border-[rgba(240,165,0,0.3)]"
                    )}
                  >
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold"><MailQuestion className="h-3.5 w-3.5" /> Invite link</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">They open a one-time link and set their own password. Safest.</p>
                  </button>
                  <button
                    type="button"
                    disabled={!isMD && actorRole !== "INSTITUTE_ADMIN"}
                    onClick={() => setCMode("password")}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50",
                      cMode === "password" ? "border-[rgba(240,165,0,0.5)] bg-[rgba(240,165,0,0.07)]" : "border-border hover:border-[rgba(240,165,0,0.3)]"
                    )}
                  >
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold"><KeyRound className="h-3.5 w-3.5" /> Set password now</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">You type an initial password; change is forced at first login.</p>
                  </button>
                </div>
                {cMode === "password" && (
                  <div className="mt-3">
                    <Input type="password" value={cPassword} onChange={(e) => setCPassword(e.target.value)} placeholder="Initial password — min 12 chars, mixed case, number, symbol" className="font-mono text-[12px]" />
                  </div>
                )}
              </div>

              {/* Permission grants */}
              <div className="rounded-xl border border-border bg-muted/20 p-3.5">
                <div className="flex items-center justify-between">
                  <p className="hud-label">ACCESS GRANTS</p>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">Custom matrix</span>
                    <Switch checked={cUseGrants} onCheckedChange={(v) => { setCUseGrants(v); if (v && cPreset === "role") setCGrants(roleDefaultGrants(cRole)); }} />
                  </div>
                </div>
                {!cUseGrants ? (
                  <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
                    Role defaults apply — a {ROLE_LABELS[cRole] ?? cRole} gets exactly what the role is meant to have. Switch on <em>Custom matrix</em> to override any module and action.
                  </p>
                ) : (
                  <div className="mt-3">
                    <div className="mb-2.5 flex flex-wrap gap-1.5">
                      {PRESETS.map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => applyPreset(p.key)}
                          className={cn(
                            "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all",
                            cPreset === p.key ? "border-[var(--gold)] bg-[rgba(240,165,0,0.12)] text-[var(--gold)]" : "border-border text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <PresetMatrix role={cRole} grants={cGrants} onChange={(g) => { setCGrants(g); setCPreset("custom"); }} />
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                <Button
                  onClick={submitCreate}
                  disabled={saving || !cName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cEmail) || (cMode === "password" && cPassword.length < 12)}
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  {cMode === "invite" ? "Create & issue invite" : "Create with password"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ---------- Access matrix dialog ---------- */}
      <Dialog open={!!editUser} onOpenChange={(open) => { if (!open) setEditUser(null); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto hud-scroll sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck className="h-4.5 w-4.5 text-[var(--gold)]" /> Access — {editUser?.name}
            </DialogTitle>
            <DialogDescription>
              {editUser ? `${ROLE_LABELS[editUser.role] ?? editUser.role} · ${editUser.email}` : ""} — every grant change is written to the audit trail.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3.5 py-2.5">
              <div>
                <p className="text-[13px] font-semibold">Custom grants</p>
                <p className="text-[11px] text-muted-foreground">Off = pure role defaults. On = the matrix below is the law.</p>
              </div>
              <Switch checked={eUseGrants} onCheckedChange={(v) => { setEUseGrants(v); if (v && editUser) setEGrants(normalizeGrants(editUser.permissions) ?? roleDefaultGrants(editUser.role)); }} />
            </div>
            {eUseGrants && editUser && (
              <PresetMatrix role={editUser.role} grants={eGrants} onChange={setEGrants} />
            )}
            {editUser && (
              <div className="flex items-center justify-between rounded-lg border border-border px-3.5 py-2.5">
                <p className="text-[11.5px] text-muted-foreground">Restore the exact default grants for {ROLE_LABELS[editUser.role] ?? editUser.role}.</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => { setEUseGrants(false); setEGrants(roleDefaultGrants(editUser.role)); }}
                >
                  <RotateCcw className="h-3 w-3" /> Role defaults
                </Button>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditUser(null)}>Cancel</Button>
            <Button onClick={submitAccess} disabled={eSaving}>
              {eSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save grants
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------- Password reset dialog ---------- */}
      <Dialog open={!!resetUser} onOpenChange={(open) => { if (!open) setResetUser(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <KeyRound className="h-4.5 w-4.5 text-[var(--signal-amber)]" /> Reset password — {resetUser?.name}
            </DialogTitle>
            <DialogDescription>
              Type a temporary password. They must change it at next login. Never send it over the same channel as this screen.
            </DialogDescription>
          </DialogHeader>
          <Input type="password" value={rPassword} onChange={(e) => setRPassword(e.target.value)} placeholder="Min 12 chars · upper · lower · number · symbol" className="font-mono text-[12px]" />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setResetUser(null)}>Cancel</Button>
            <Button onClick={submitReset} disabled={rSaving || rPassword.length < 12} className="gap-1.5">
              {rSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function normalizeGrants(raw: Record<string, string | string[]> | null | undefined): Grants | null {
  if (!raw) return null;
  const out: Grants = {};
  for (const m of MODULES) {
    const v = raw[m];
    if (Array.isArray(v)) {
      const actions = v.filter((a): a is Action => (ACTIONS as readonly string[]).includes(a));
      if (actions.length > 0) out[m] = actions;
    } else if (v === "WRITE") out[m] = ["VIEW", "CREATE", "EDIT", "EXPORT", "PRINT"];
    else if (v === "READ") out[m] = ["VIEW", "EXPORT", "PRINT"];
    else if (v === "ALL") out[m] = [...ACTIONS];
  }
  return Object.keys(out).length > 0 ? out : null;
}
