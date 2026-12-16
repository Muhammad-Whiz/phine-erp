"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  LayoutDashboard, BookOpenCheck, FileText, GraduationCap, Banknote,
  ShieldCheck, Users, UserSquare2, Wallet, Building2, BarChart3,
  ScrollText, Scale, Settings, PanelLeftClose, PanelLeft, X, Landmark,
  Crown, Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePineHills, type ViewKey } from "@/lib/store";
import { canAction, type ModuleKey } from "@/lib/permissions";

const NAV: { section: string; items: { key: ViewKey; module?: ModuleKey; mdOnly?: boolean; label: string; icon: React.ElementType; hint: string }[] }[] = [
  {
    section: "Command",
    items: [
      { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, hint: "Telemetry & alerts" },
      { key: "ai-chat", label: "AI Command", icon: Sparkles, hint: "Chat with your ERP" },
      { key: "console", module: "users", mdOnly: true, label: "MD Console", icon: Crown, hint: "The one above all" },
      { key: "accounts", module: "accounts", label: "Chart of Accounts", icon: BookOpenCheck, hint: "Ledger tree" },
      { key: "vouchers", module: "vouchers", label: "Vouchers", icon: FileText, hint: "Double-entry engine" },
      { key: "bank", module: "bankrec", label: "Bank Reconciliation", icon: Landmark, hint: "Statement matching" },
    ],
  },
  {
    section: "Income",
    items: [
      { key: "fees", module: "fees", label: "Fee Challans", icon: GraduationCap, hint: "Tuition & heads" },
      { key: "deposits", module: "deposits", label: "Security Deposits", icon: ShieldCheck, hint: "Liability register" },
    ],
  },
  {
    section: "Expenditure",
    items: [
      { key: "expenses", module: "expenses", label: "Bills & Renewals", icon: Banknote, hint: "Vendors, meters, OCR" },
      { key: "payroll", module: "payroll", label: "Payroll", icon: Wallet, hint: "u/s 149 tax engine" },
      { key: "assets", module: "assets", label: "Fixed Assets", icon: Building2, hint: "Depreciation SLM/WDV" },
    ],
  },
  {
    section: "Registry",
    items: [
      { key: "students", module: "students", label: "Students", icon: Users, hint: "360° profiles" },
      { key: "staff", module: "payroll", label: "Staff", icon: UserSquare2, hint: "360° profiles" },
    ],
  },
  {
    section: "Oversight",
    items: [
      { key: "reports", module: "reports", label: "Reports", icon: BarChart3, hint: "TB, P&L, BS, exports" },
      { key: "audit", module: "audit", label: "Audit Trail", icon: ScrollText, hint: "Immutable log" },
      { key: "compliance", module: "compliance", label: "Compliance", icon: Scale, hint: "FBR / EOBI / PESSI" },
      { key: "settings", module: "settings", label: "Settings", icon: Settings, hint: "Institute profile" },
    ],
  },
];

/* Lightweight operational badges: amber = attention (approvals/payables),
   red = money at risk (overdue receivables). One dashboard call, cached
   for the sidebar's lifetime. */
function useNavAlerts(): Partial<Record<ViewKey, { count: number; tone: "amber" | "red" }>> {
  const [alerts, setAlerts] = useState<Partial<Record<ViewKey, { count: number; tone: "amber" | "red" }>>>({});
  useEffect(() => {
    let alive = true;
    fetch("/api/dashboard")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("dashboard unavailable"))))
      .then((d: { pendingApprovals: number; fee: { overdueCount: number; outstanding: number }; overdueBillsCount: number }) => {
        if (!alive) return;
        const next: Partial<Record<ViewKey, { count: number; tone: "amber" | "red" }>> = {};
        if (d.pendingApprovals > 0) next.vouchers = { count: d.pendingApprovals, tone: "amber" };
        if (d.fee.overdueCount > 0) next.fees = { count: d.fee.overdueCount, tone: "red" };
        if (d.overdueBillsCount > 0) next.expenses = { count: d.overdueBillsCount, tone: "red" };
        setAlerts(next);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return alerts;
}

function AlertDot({ alert }: { alert?: { count: number; tone: "amber" | "red" } }) {
  if (!alert) return null;
  return (
    <span
      title={`${alert.count} needing attention`}
      className={cn(
        "ml-auto grid h-[15px] min-w-[15px] place-items-center rounded-full px-1 font-mono text-[8.5px] font-bold leading-none",
        alert.tone === "red"
          ? "bg-[rgba(255,59,59,0.18)] text-[var(--signal-red)]"
          : "bg-[rgba(255,176,32,0.18)] text-[var(--signal-amber)]"
      )}
    >
      {alert.count > 9 ? "9+" : alert.count}
    </span>
  );
}

export function Sidebar() {
  const { view, setView, sidebarCollapsed, toggleSidebar, actingUser } = usePineHills();
  const alerts = useNavAlerts();

  // Permission-driven navigation: a module the user cannot VIEW simply
  // does not exist for them. Hidden — never disabled.
  const role = actingUser?.role ?? "";
  const permissions = actingUser?.permissions ?? null;
  const visibleNav = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.mdOnly) return role === "MD";
      if (!item.module) return true;
      return canAction(role, permissions, item.module, "VIEW");
    }),
  })).filter((group) => group.items.length > 0);

  return (
    <motion.aside
      initial={false}
      animate={{ width: sidebarCollapsed ? 68 : 244 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-20 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar/80 backdrop-blur-xl md:flex no-print"
    >
      {/* Brand */}
      <div className="flex h-16 items-center gap-2.5 border-b border-sidebar-border px-4">
        <span className="sidebar-brand-mark relative block h-9 w-9 shrink-0 overflow-hidden rounded-lg p-0.5 ring-1 ring-[rgba(240,165,0,0.25)]">
          <img src="/brand/pinehills-logo.png" alt="PHINE-ERP mark" className="h-full w-full object-contain" />
        </span>
        {!sidebarCollapsed && (
          <div className="min-w-0 leading-none">
            <p className="truncate text-[15px] font-bold tracking-tight">
              PHINE<span className="text-[var(--gold)]">-</span>ERP
            </p>
            <p className="hud-label mt-1 truncate">Financial Command</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3" aria-label="Primary">
        {visibleNav.map((group) => (
          <div key={group.section} className="mb-3">
            {!sidebarCollapsed && (
              <p className="hud-label mb-1.5 px-2.5 pt-1.5">{group.section}</p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = view === item.key;
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    onClick={() => setView(item.key)}
                    aria-current={active ? "page" : undefined}
                    title={sidebarCollapsed ? `${item.label} — ${item.hint}` : undefined}
                    className={cn(
                      "group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-all duration-200",
                      active
                        ? "bg-[rgba(240,165,0,0.10)] text-[var(--gold)]"
                        : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active"
                        className="absolute left-0 top-1/2 h-5 w-[2.5px] -translate-y-1/2 rounded-full bg-[var(--gold)] shadow-[0_0_8px_rgba(240,165,0,0.8)]"
                        transition={{ type: "spring", stiffness: 500, damping: 35 }}
                      />
                    )}
                    <Icon className={cn("h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110", active && "text-[var(--gold)]")} />
                    {!sidebarCollapsed && (
                      <span className="truncate">{item.label}</span>
                    )}
                    {!sidebarCollapsed && <AlertDot alert={alerts[item.key]} />}
                    {sidebarCollapsed && (
                      <span className="pointer-events-none absolute left-[calc(100%+10px)] z-50 hidden whitespace-nowrap rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-xl group-hover:block">
                        {item.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Collapse toggle */}
      <div className="border-t border-sidebar-border p-2.5">
        <button
          onClick={toggleSidebar}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {sidebarCollapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          {!sidebarCollapsed && <span>Collapse</span>}
        </button>
      </div>
    </motion.aside>
  );
}

/* Mobile nav sheet */
export function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { view, setView, actingUser } = usePineHills();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 md:hidden no-print" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ x: -280 }}
        animate={{ x: 0 }}
        className="absolute inset-y-0 left-0 flex w-64 flex-col border-r border-sidebar-border bg-sidebar"
      >
        <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
          <div className="flex items-center gap-2.5">
            <span className="relative block h-8 w-8 overflow-hidden rounded-lg p-0.5 ring-1 ring-[rgba(240,165,0,0.25)]">
              <img src="/brand/pinehills-logo.png" alt="PHINE-ERP mark" className="h-full w-full object-contain" />
            </span>
            <p className="text-sm font-bold">PHINE-ERP</p>
          </div>
          <button onClick={onClose} aria-label="Close menu" className="rounded-md p-1.5 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3" aria-label="Mobile">
          {NAV.filter((g) => g.items.some((i) => !i.mdOnly && (!i.module || canAction(actingUser?.role ?? "", actingUser?.permissions ?? null, i.module, "VIEW")))).map((group) => (
            <div key={group.section} className="mb-3">
              <p className="hud-label mb-1.5 px-2">{group.section}</p>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    onClick={() => { setView(item.key); onClose(); }}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px]",
                      view === item.key ? "bg-[rgba(240,165,0,0.1)] text-[var(--gold)]" : "text-muted-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </motion.div>
    </div>
  );
}
