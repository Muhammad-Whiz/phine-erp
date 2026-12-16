"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/* ---------------- AnimatedNumber — count-up, tabular ---------------- */

export function AnimatedNumber({
  value,
  format,
  className,
  duration = 1.1,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
  duration?: number;
}) {
  const mv = useMotionValue(0);
  const spring = useSpring(mv, { duration: duration * 1000, bounce: 0 });
  const [display, setDisplay] = useState("0");
  const fmt = format ?? ((n: number) => Math.round(n).toLocaleString("en-PK"));

  useEffect(() => {
    mv.set(value);
    const unsub = spring.on("change", (v) => setDisplay(fmt(v)));
    return () => unsub();
  }, [value]);

  return (
    <span className={cn("tnum font-mono", className)} suppressHydrationWarning>
      {display}
    </span>
  );
}

/* ---------------- Money — PKR formatted ---------------- */

export function formatPKR(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "Rs 0";
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString("en-PK", {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${n < 0 ? "-" : ""}Rs ${formatted}`;
}

export function formatPKRCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "Rs 0";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}Rs ${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}Rs ${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 100_000) return `${sign}Rs ${(abs / 100_000).toFixed(1)} lac`;
  if (abs >= 1_000) return `${sign}Rs ${(abs / 1_000).toFixed(1)}K`;
  return `${sign}Rs ${abs.toLocaleString("en-PK")}`;
}

/* ---------------- HudPanel — glass card ---------------- */

export function HudPanel({
  children,
  className,
  glow,
  ...props
}: {
  children: ReactNode;
  className?: string;
  glow?: boolean;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("hud-panel", glow && "hud-panel-glow", className)} {...props}>
      {children}
    </div>
  );
}

/* ---------------- StatCard — telemetry style ---------------- */

export function StatCard({
  label,
  value,
  sub,
  tone = "default",
  icon,
  money,
  compact,
  unit,
  delay = 0,
  onClick,
}: {
  label: string;
  value: number;
  sub?: string;
  tone?: "default" | "gold" | "emerald" | "red" | "cyan" | "amber";
  icon?: ReactNode;
  money?: boolean;
  compact?: boolean;
  unit?: string;
  delay?: number;
  onClick?: () => void;
}) {
  const toneMap = {
    default: "text-foreground",
    gold: "text-[var(--gold)]",
    emerald: "text-[var(--signal-emerald)]",
    red: "text-[var(--signal-red)]",
    cyan: "text-[var(--signal-cyan)]",
    amber: "text-[var(--signal-amber)]",
  } as const;
  const glowMap = {
    default: "from-white/5",
    gold: "from-[rgba(240,165,0,0.10)]",
    emerald: "from-[rgba(0,229,138,0.08)]",
    red: "from-[rgba(255,59,59,0.08)]",
    cyan: "from-[rgba(0,229,255,0.08)]",
    amber: "from-[rgba(255,176,32,0.08)]",
  } as const;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      onClick={onClick}
      className={cn(
        "hud-panel hud-panel-glow relative overflow-hidden p-4 sm:p-5",
        onClick && "hud-panel-clickable cursor-pointer hover:-translate-y-0.5 active:translate-y-0"
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b to-transparent opacity-70",
          glowMap[tone]
        )}
      />
      <div className="relative flex items-start justify-between gap-2">
        <span className="hud-label">{label}</span>
        {icon && <span className="text-muted-foreground/70">{icon}</span>}
      </div>
      <div className="relative mt-2">
        {money ? (
          <span className={cn("font-mono text-xl sm:text-2xl font-semibold tracking-tight tnum", toneMap[tone])}>
            {compact ? (
              <AnimatedNumber value={value} format={formatPKRCompact} />
            ) : (
              <AnimatedNumber value={value} format={formatPKR} />
            )}
          </span>
        ) : (
          <span className={cn("font-mono text-xl sm:text-2xl font-semibold tracking-tight tnum", toneMap[tone])}>
            <AnimatedNumber value={value} />
            {unit && <span className="ml-0.5 text-sm font-medium text-muted-foreground">{unit}</span>}
          </span>
        )}
      </div>
      {sub && <p className="relative mt-1 text-xs text-muted-foreground">{sub}</p>}
      {onClick && (
        <ArrowUpRight
          aria-hidden
          className="stat-hint pointer-events-none absolute bottom-3 right-3 h-3.5 w-3.5 text-[var(--gold)] opacity-0 transition-all duration-300 group-hover:opacity-100"
        />
      )}
    </motion.div>
  );
}

/* ---------------- StatusBadge ---------------- */

const STATUS_TONES: Record<string, string> = {
  APPROVED: "bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)] border-[rgba(0,229,138,0.3)]",
  POSTED: "bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)] border-[rgba(0,229,138,0.3)]",
  PAID: "bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)] border-[rgba(0,229,138,0.3)]",
  ACTIVE: "bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)] border-[rgba(0,229,138,0.3)]",
  HELD: "bg-[rgba(0,229,255,0.1)] text-[var(--signal-cyan)] border-[rgba(0,229,255,0.3)]",
  PENDING_APPROVAL: "bg-[rgba(255,176,32,0.12)] text-[var(--signal-amber)] border-[rgba(255,176,32,0.35)]",
  REFUND_PENDING: "bg-[rgba(255,176,32,0.12)] text-[var(--signal-amber)] border-[rgba(255,176,32,0.35)]",
  DRAFT: "bg-white/5 text-muted-foreground border-white/10",
  PARTIAL: "bg-[rgba(255,176,32,0.12)] text-[var(--signal-amber)] border-[rgba(255,176,32,0.35)]",
  PARTIALLY_REFUNDED: "bg-[rgba(255,176,32,0.12)] text-[var(--signal-amber)] border-[rgba(255,176,32,0.35)]",
  UNPAID: "bg-white/5 text-muted-foreground border-white/10",
  REJECTED: "bg-[rgba(255,59,59,0.12)] text-[var(--signal-red)] border-[rgba(255,59,59,0.35)]",
  OVERDUE: "bg-[rgba(255,59,59,0.12)] text-[var(--signal-red)] border-[rgba(255,59,59,0.35)]",
  FORFEITED: "bg-[rgba(255,59,59,0.12)] text-[var(--signal-red)] border-[rgba(255,59,59,0.35)]",
  CRITICAL: "bg-[rgba(255,59,59,0.14)] text-[var(--signal-red)] border-[rgba(255,59,59,0.4)]",
  HIGH: "bg-[rgba(255,107,107,0.12)] text-[#ff6b6b] border-[rgba(255,107,107,0.35)]",
  MEDIUM: "bg-[rgba(255,176,32,0.12)] text-[var(--signal-amber)] border-[rgba(255,176,32,0.35)]",
  LOW: "bg-white/5 text-muted-foreground border-white/10",
  OPEN: "bg-[rgba(0,229,255,0.1)] text-[var(--signal-cyan)] border-[rgba(0,229,255,0.3)]",
  MATCHED: "bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)] border-[rgba(0,229,138,0.3)]",
  UNMATCHED: "bg-[rgba(255,176,32,0.12)] text-[var(--signal-amber)] border-[rgba(255,176,32,0.35)]",
  IGNORED: "bg-white/5 text-muted-foreground border-white/10",
  CLOSED: "bg-[rgba(255,59,59,0.10)] text-[var(--signal-red)] border-[rgba(255,59,59,0.3)]",
};

/* Pending statuses breathe — a live pulse dot signals "awaiting a human". */
const PULSE_STATUSES = new Set(["PENDING_APPROVAL", "REFUND_PENDING", "UNMATCHED"]);

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = STATUS_TONES[status] ?? "bg-white/5 text-muted-foreground border-white/10";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-wider uppercase",
        tone,
        className
      )}
    >
      {PULSE_STATUSES.has(status) && (
        <span
          className="pulse-dot"
          data-tone={status === "UNMATCHED" ? "gold" : undefined}
          aria-hidden
        />
      )}
      {status.replace(/_/g, " ")}
    </span>
  );
}

/* ---------------- EmptyState — designed, with CTA ---------------- */

export function EmptyState({
  title,
  message,
  icon,
  action,
  className,
}: {
  title: string;
  message: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      <div className="relative mb-5">
        <div className="absolute inset-0 rounded-full bg-[rgba(240,165,0,0.08)] blur-2xl" />
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-[rgba(240,165,0,0.25)] bg-[rgba(240,165,0,0.06)] text-[var(--gold)]">
          {icon ?? (
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M3 10h18M9 4v16" />
            </svg>
          )}
        </div>
      </div>
      <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">{message}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ---------------- Skeleton shimmer ---------------- */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("shimmer rounded-md", className)} />;
}

export function TableSkeleton({ rows = 6, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-3">
          {Array.from({ length: cols }).map((_, j) => (
            <Skeleton key={j} className="h-9 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------------- PageHeader ---------------- */

export function PageHeader({
  title,
  subtitle,
  actions,
  kicker,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  kicker?: string;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {kicker && <p className="hud-label mb-1.5">{kicker}</p>}
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-[13px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div>}
    </div>
  );
}

/* ---------------- Magnetic button wrapper ---------------- */

export function Magnetic({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 350, damping: 22 });
  const sy = useSpring(y, { stiffness: 350, damping: 22 });
  const tx = useTransform(sx, (v) => `${v}px`);
  const ty = useTransform(sy, (v) => `${v}px`);

  return (
    <motion.div
      ref={ref}
      style={{ x: tx, y: ty }}
      className={cn("inline-block", className)}
      onMouseMove={(e) => {
        const rect = ref.current?.getBoundingClientRect();
        if (!rect) return;
        x.set(((e.clientX - rect.left) / rect.width - 0.5) * 6);
        y.set(((e.clientY - rect.top) / rect.height - 0.5) * 4);
      }}
      onMouseLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}
