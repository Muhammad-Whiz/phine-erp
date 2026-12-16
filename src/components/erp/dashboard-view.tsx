"use client";

import { motion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowRight,
  Banknote,
  BedDouble,
  BookOpen,
  Bus,
  CalendarDays,
  ClipboardCheck,
  Coffee,
  Coins,
  Eye,
  FilePlus2,
  FileText,
  FlaskConical,
  Fuel,
  GraduationCap,
  Heart,
  Map as MapIcon,
  Plus,
  ReceiptText,
  Shirt,
  Shapes,
  Sparkles,
  TrendingUp,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  CATEGORIES,
  categoryMeta,
  fmtPKR,
  fmtStamp,
  type SessionUser,
  type Stats,
  type ThemeTokens,
} from "@/lib/erp";
import { CountUp } from "@/components/erp/count-up";
import type { ViewKey } from "@/components/erp/app-shell";

const fall = (delay: number) => ({
  initial: { y: -110, opacity: 0 },
  animate: { y: 0, opacity: 1 },
  transition: { type: "spring" as const, stiffness: 100, damping: 13, delay },
});

export function DashboardView({
  user,
  stats,
  t,
  onNavigate,
}: {
  user: SessionUser;
  stats: Stats | null;
  t: ThemeTokens;
  onNavigate: (v: ViewKey) => void;
}) {
  const isMD = user.role === "MD";
  const isPrincipal = user.role === "PRINCIPAL";

  // ---- the money map: income by fee type + out-going by head ----
  const feeRows = stats?.incomeByFeeItem ?? [];
  const maxFee = feeRows.length > 0 ? Math.max(1, ...feeRows.map((r) => r.total)) : 1;
  const maxHead =
    stats && stats.byCategory.length > 0 ? Math.max(1, ...stats.byCategory.map((c) => c.total)) : 1;

  // semantic KPI personalities for the honoured observer's pastel canvas
  const kpiSkin = (
    key: "income" | "expense" | "net" | "month",
    dark: boolean
  ): { card: string; text: string; icon: string; series: number[] } => {
    if (dark) {
      const d = {
        income: { card: "", text: "text-amber-300", icon: "text-amber-300 bg-amber-500/10 border-amber-500/25", series: stats?.incomeSeries ?? [] },
        expense: { card: "", text: "text-rose-300", icon: "text-rose-300 bg-rose-500/10 border-rose-500/25", series: stats?.expenseSeries ?? [] },
        net: { card: "", text: "text-violet-300", icon: "text-violet-300 bg-violet-500/10 border-violet-500/25", series: (stats?.incomeSeries ?? []).map((v, i) => v - (stats?.expenseSeries?.[i] ?? 0)) },
        month: { card: "", text: "text-cyan-300", icon: "text-cyan-300 bg-cyan-500/10 border-cyan-500/25", series: stats?.incomeSeries ?? [] },
      };
      return d[key];
    }
    const p = {
      income: { card: "kpi-income", text: "text-emerald-700", icon: "text-emerald-600 bg-emerald-50 border-emerald-200", series: stats?.incomeSeries ?? [] },
      expense: { card: "kpi-expense", text: "text-[#e11d48]", icon: "text-rose-500 bg-orange-50 border-orange-200", series: stats?.expenseSeries ?? [] },
      net: { card: "kpi-net", text: "kittu-gradient-text", icon: "text-violet-600 bg-violet-50 border-violet-200", series: (stats?.incomeSeries ?? []).map((v, i) => v - (stats?.expenseSeries?.[i] ?? 0)) },
      month: { card: "kpi-month", text: "text-sky-700", icon: "text-sky-600 bg-sky-50 border-sky-200", series: stats?.incomeSeries ?? [] },
    };
    return p[key];
  };

  const cards = stats
    ? [
        {
          label: "Total Income",
          num: stats.incomeTotal,
          prefix: "",
          sub: `${stats.incomeCount} fee tokens issued`,
          icon: TrendingUp,
          skin: kpiSkin("income", t.dark),
        },
        {
          label: "Total Out-Going",
          num: stats.expenseTotal,
          prefix: "",
          sub: `${stats.expenseCount} expenses recorded`,
          icon: ArrowDownRight,
          skin: kpiSkin("expense", t.dark),
        },
        {
          label: "Net Position",
          num: stats.net,
          prefix: "",
          sub: stats.net >= 0 ? "surplus in hand" : "deficit — attention needed",
          icon: Wallet,
          skin: kpiSkin("net", t.dark),
        },
        {
          label: "This Month",
          num: stats.incomeMonth,
          prefix: "+",
          sub: `out-going ${fmtPKR(stats.expenseMonth)}`,
          icon: CalendarDays,
          skin: kpiSkin("month", t.dark),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* greeting */}
      <motion.div {...fall(0.02)} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className={`font-mono text-[10px] tracking-[0.28em] uppercase ${t.textFaint}`}>
            {isMD
              ? "Command Deck — Full Authority"
              : isPrincipal
                ? "Kittu api — Observatory · Eyes on the Vault"
                : "Account Office — Fee & Out-Going Desk"}
          </p>
          <h2 className={`mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl ${t.textMain}`}>
            {isMD ? (
              <>
                Welcome, <span className="gold-text">{user.name}</span>
              </>
            ) : isPrincipal ? (
              <>
                Welcome, <span className="kittu-gradient-text">{user.name}</span>
                <Heart className="ml-1.5 mb-1 inline h-5 w-5 fill-pink-400 text-pink-400" aria-hidden />
              </>
            ) : (
              <>Welcome back, <span className="text-[#c40024]">{user.name}</span></>
            )}
          </h2>
          <div
            className={`mt-3 h-[3px] w-24 rounded-full ${isPrincipal ? "kittu-stripe" : "gucci-stripe"}`}
            aria-hidden
          />
        </div>
        {isPrincipal ? (
          <span
            className="flex items-center gap-2 rounded-full border border-[#c4b5fd]/70 bg-gradient-to-r from-[#a855f7]/[0.12] to-[#ec4899]/[0.10] px-4 py-2.5 text-[12px] font-semibold tracking-[0.1em] text-[#7c3aed] shadow-[0_10px_28px_-12px_rgba(168,85,247,0.45)]"
            title="The honoured observer sees every record — and can change none"
          >
            <Sparkles className="h-4 w-4" /> HONOURED OBSERVER · VIEW ONLY
          </span>
        ) : (
          <>
            <button
              onClick={() => onNavigate("income")}
              className={`flex items-center gap-2 px-4 py-2.5 text-[13px] transition ${t.accentBtn} ${t.dark ? "rounded-lg" : ""}`}
            >
              <Plus className="h-4 w-4" /> New Fee Entry
            </button>
            <button
              onClick={() => onNavigate("outgoing")}
              className={`flex items-center gap-2 px-4 py-2.5 text-[13px] transition ${t.subtleBtn}`}
            >
              <Plus className="h-4 w-4" /> Add Expense
            </button>
          </>
        )}
      </motion.div>

      {/* Kittu's observatory banner — her own joyful window card */}
      {isPrincipal && (
        <motion.section
          {...fall(0.05)}
          className="kittu-canvas relative overflow-hidden rounded-[1.6rem] border border-[#e8d9ff] p-5 shadow-[0_18px_44px_-22px_rgba(217,70,239,0.30)]"
        >
          <Sparkles className="kittu-twinkle absolute right-7 top-4 h-5 w-5 text-violet-400/70" aria-hidden />
          <Sparkles
            className="kittu-twinkle absolute bottom-4 right-24 h-4 w-4 text-pink-400/60"
            style={{ animationDelay: "0.9s" }}
            aria-hidden
          />
          <div className="relative flex items-center gap-4">
            <img
              src="/kittu/kittu-companion.png"
              alt="Kittu mascot holding a magnifying glass"
              className="kittu-float h-16 w-16 shrink-0 rounded-2xl border-2 border-white object-cover shadow-[0_12px_30px_-10px_rgba(168,85,247,0.45)] sm:h-20 sm:w-20"
            />
            <div className="min-w-0">
              <p className="font-mono text-[9.5px] font-bold tracking-[0.24em] text-pink-500">
                KITTU API — WINDOW TO THE VAULT
              </p>
              <p className="mt-1 text-[13px] font-medium leading-relaxed text-[#4c3d78] sm:text-[14px]">
                Every rupee visible, every record eternal, nothing changeable.
                Enjoy the view — the books are beautiful today.
              </p>
            </div>
            <Heart
              className="kittu-twinkle ml-auto hidden h-6 w-6 shrink-0 fill-pink-300/70 text-pink-300 sm:block"
              style={{ animationDelay: "0.5s" }}
              aria-hidden
            />
          </div>
          {/* quick rooms — straight into the Kittu api Corner */}
          <div className="relative mt-4 flex flex-wrap gap-1.5">
            {[
              { tab: "music", label: "Music", emoji: "\u{1F3B5}" },
              { tab: "ai", label: "AI Chat", emoji: "\u2728" },
              { tab: "diary", label: "Diary", emoji: "\u{1F4D6}" },
              { tab: "calendar", label: "Calendar", emoji: "\u{1F5D3}\uFE0F" },
              { tab: "pet", label: "Pet", emoji: "\u{1F43E}" },
              { tab: "world", label: "Wonderland", emoji: "\u{1F3AA}" },
            ].map((room) => (
              <button
                key={room.tab}
                onClick={() => {
                  // hand off via sessionStorage — the corner may not be mounted yet
                  sessionStorage.setItem("ph-kitty-tab", room.tab);
                  window.dispatchEvent(new CustomEvent("ph-kitty-tab", { detail: { tab: room.tab } }));
                  onNavigate("corner");
                }}
                className="flex items-center gap-1.5 rounded-full border border-pink-200/80 bg-white/85 px-3 py-1.5 text-[11.5px] font-semibold text-pink-600 shadow-sm transition hover:-translate-y-0.5 hover:bg-pink-50 hover:shadow-[0_10px_24px_-10px_rgba(236,72,153,0.45)]"
              >
                <span aria-hidden>{room.emoji}</span>
                {room.label}
              </button>
            ))}
          </div>
        </motion.section>
      )}

      {/* stat cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {cards.map((c, i) => (
          <motion.div
            key={c.label}
            {...fall(0.08 + i * 0.07)}
            whileHover={{ y: -5, transition: { type: "spring", stiffness: 320, damping: 18 } }}
            className={`p-4 sm:p-5 ${isPrincipal ? c.skin.card : t.card} ${t.hoverCard} transition`}
          >
            <div className="flex items-center justify-between">
              <p className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${t.textFaint}`}>{c.label}</p>
              <motion.span
                className={`flex h-8 w-8 items-center justify-center rounded-lg border ${c.skin.icon}`}
                whileHover={{ rotate: 8, scale: 1.1 }}
                transition={{ type: "spring", stiffness: 300, damping: 14 }}
              >
                <c.icon className="h-4 w-4" />
              </motion.span>
            </div>
            <p className={`mt-3 text-xl sm:text-2xl ${isPrincipal ? c.skin.text : t.statValue}`}>
              <Money value={c.num} prefix={c.prefix} plain={!isPrincipal} />
            </p>
            <p className={`mt-1 text-[11px] ${t.textSub}`}>{c.sub}</p>
            {/* sparkline — 14 days, area + line */}
            <Sparkline series={c.skin.series} tone={isPrincipal ? (c.label === "Total Out-Going" ? "coral" : c.label === "Net Position" ? "violet" : c.label === "This Month" ? "sky" : "mint") : (t.dark ? "gold" : "mint")} />
          </motion.div>
        ))}
        {!stats &&
          [0, 1, 2, 3].map((i) => (
            <motion.div key={i} {...fall(0.08 + i * 0.07)} className={`shimmer h-[104px] ${t.card}`} />
          ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* recent income */}
        <motion.section {...fall(0.36)} className={`p-5 ${t.card}`}>
          <header className="mb-3 flex items-center justify-between">
            <h3 className={`flex items-center gap-2 text-sm font-bold ${t.textMain}`}>
              <Coins className="h-4 w-4 opacity-60" /> Latest Fee Tokens
            </h3>
            <button onClick={() => onNavigate("income")} className={`flex items-center gap-1 text-[11px] font-medium transition ${t.dark ? "text-amber-300 hover:text-amber-200" : "text-emerald-700 hover:text-emerald-600"}`}>
              All income <ArrowRight className="h-3 w-3" />
            </button>
          </header>
          <div className={`space-y-2 ${t.scrollbar} max-h-[300px] overflow-y-auto pr-1`}>
            {stats && stats.recentIncome.length > 0
              ? stats.recentIncome.map((e, ri) => (
                  <motion.div
                    key={e.id}
                    initial={{ opacity: 0, x: -18 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4, delay: 0.4 + ri * 0.07, ease: [0.22, 1, 0.36, 1] }}
                    className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition ${t.dark ? "bg-white/[0.03] hover:bg-white/[0.05]" : "bg-[#f5f5f7] hover:bg-[#ececf0]"}`}
                  >
                    {isPrincipal && <InitialAvatar name={e.studentName} />}
                    <div className="min-w-0">
                      <p className={`truncate text-[13px] font-semibold ${t.textMain}`}>{e.studentName}</p>
                      <p className={`truncate font-mono text-[10px] tracking-wider ${t.textFaint}`}>
                        {e.tokenNo} · {e.program} · {e.semester}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`text-[13px] font-bold tnum ${t.dark ? "text-amber-300" : "text-emerald-700"}`}>
                        {fmtPKR(e.totalAmount)}
                      </p>
                      <p className={`text-[9.5px] ${t.textFaint}`}>{fmtStamp(e.stampedAt)}</p>
                    </div>
                  </motion.div>
                ))
              : stats && stats.recentIncome.length === 0
                ? <Empty t={t} text="No fee tokens yet — create the first fee entry." onCta={() => onNavigate("income")} cta="Go to Income" />
                : <LoadingRows t={t} />}
          </div>
        </motion.section>

        {/* recent expenses */}
        <motion.section {...fall(0.44)} className={`p-5 ${t.card}`}>
          <header className="mb-3 flex items-center justify-between">
            <h3 className={`flex items-center gap-2 text-sm font-bold ${t.textMain}`}>
              <ReceiptText className="h-4 w-4 opacity-60" /> Latest Out-Going
            </h3>
            <button onClick={() => onNavigate("outgoing")} className={`flex items-center gap-1 text-[11px] font-medium transition ${t.dark ? "text-amber-300 hover:text-amber-200" : "text-emerald-700 hover:text-emerald-600"}`}>
              All expenses <ArrowRight className="h-3 w-3" />
            </button>
          </header>
          <div className={`space-y-2 ${t.scrollbar} max-h-[300px] overflow-y-auto pr-1`}>
            {stats && stats.recentExpense.length > 0
              ? stats.recentExpense.map((e, ri) => {
                  return (
                    <motion.div
                      key={e.id}
                      initial={{ opacity: 0, x: -18 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.4, delay: 0.48 + ri * 0.07, ease: [0.22, 1, 0.36, 1] }}
                      className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 transition ${t.dark ? "bg-white/[0.03] hover:bg-white/[0.05]" : "bg-[#f5f5f7] hover:bg-[#ececf0]"}`}
                    >
                      {isPrincipal && <InitialAvatar name={e.itemName} />}
                      <div className="min-w-0">
                        <p className={`truncate text-[13px] font-semibold ${t.textMain}`}>{e.itemName}</p>
                        <p className={`mt-0.5 flex items-center gap-1.5 truncate text-[10px] ${t.textFaint}`}>
                          <CategoryPill category={e.category} />
                          {e.createdBy ? <span>· by {e.createdBy}</span> : null}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className={`text-[13px] font-bold tnum ${t.dark ? "text-rose-300" : "text-rose-600"}`}>
                          −{fmtPKR(e.amount)}
                        </p>
                        <p className={`text-[9.5px] ${t.textFaint}`}>{fmtStamp(e.stampedAt)}</p>
                      </div>
                    </motion.div>
                  );
                })
              : stats && stats.recentExpense.length === 0
                ? <Empty t={t} text="No expenses yet — record the first out-going." onCta={() => onNavigate("outgoing")} cta="Go to Out-Going" />
                : <LoadingRows t={t} />}
          </div>
        </motion.section>
      </div>

      {/* the money map — total, fee types, heads: exactly which things are there */}
      <motion.section {...fall(0.52)} className={`p-5 ${t.card}`}>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className={`flex items-center gap-2 text-sm font-bold ${t.textMain}`}>
            <MapIcon className="h-4 w-4 opacity-60" /> The Money Map
          </h3>
          <p className={`text-[10.5px] tracking-wide ${t.textFaint}`}>every rupee, sorted by what it is</p>
        </header>

        {/* flow equation — total in, total out, what stays */}
        {stats ? (
          <div
            className={`mb-6 flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-2xl px-4 py-3 ${
              t.dark ? "border border-amber-500/[0.12] bg-white/[0.03]" : "bg-[#f5f5f7]"
            }`}
          >
            <EquationChip t={t} tone="in" label="Total Income" value={stats.incomeTotal} />
            <span className={`text-base font-bold ${t.textFaint}`} aria-hidden>−</span>
            <EquationChip t={t} tone="out" label="Out-Going" value={stats.expenseTotal} />
            <span className={`text-base font-bold ${t.textFaint}`} aria-hidden>=</span>
            <EquationChip t={t} tone="net" label={stats.net >= 0 ? "In Hand" : "Deficit"} value={stats.net} />
          </div>
        ) : (
          <div className={`shimmer mb-6 h-[46px] rounded-2xl ${t.dark ? "bg-white/[0.04]" : "bg-black/[0.05]"}`} />
        )}

        <div className="grid gap-x-8 gap-y-7 lg:grid-cols-2">
          {/* IN — income by fee type */}
          <div>
            <div
              className="mb-3.5 flex items-center justify-between border-b pb-2.5"
              style={{ borderColor: t.dark ? "rgba(240,165,0,0.12)" : "rgba(0,0,0,0.06)" }}
            >
              <p className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.22em] ${t.textSub}`}>
                <TrendingUp className="h-3.5 w-3.5" /> In — Fee Types
              </p>
              {stats && (
                <p className={`text-[12.5px] font-bold tnum ${t.dark ? "text-amber-300" : "text-emerald-700"}`}>
                  {fmtPKR(stats.incomeTotal)}
                </p>
              )}
            </div>
            <div className={`${t.scrollbar} space-y-3.5 overflow-y-auto pr-1 max-h-[340px]`}>
              {stats && feeRows.length > 0
                ? feeRows.map((r, i) => (
                    <MapRow
                      key={r.label}
                      t={t}
                      side="in"
                      icon={feeIconFor(r.label)}
                      label={r.label}
                      count={r.count}
                      unit={r.count === 1 ? "token" : "tokens"}
                      total={r.total}
                      share={stats.incomeTotal > 0 ? Math.round((r.total / stats.incomeTotal) * 100) : 0}
                      max={maxFee}
                      delay={0.6 + i * 0.06}
                    />
                  ))
                : stats
                  ? <MapEmpty t={t} text="Fee types will light up as soon as the first token is issued." />
                  : <LoadingRows t={t} />}
            </div>
          </div>

          {/* OUT — out-going by head */}
          <div>
            <div
              className="mb-3.5 flex items-center justify-between border-b pb-2.5"
              style={{ borderColor: t.dark ? "rgba(240,165,0,0.12)" : "rgba(0,0,0,0.06)" }}
            >
              <p className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.22em] ${t.textSub}`}>
                <ArrowDownRight className="h-3.5 w-3.5" /> Out — Heads
              </p>
              {stats && (
                <p className={`text-[12.5px] font-bold tnum ${t.dark ? "text-rose-300" : "text-rose-600"}`}>
                  {fmtPKR(stats.expenseTotal)}
                </p>
              )}
            </div>
            <div className={`${t.scrollbar} space-y-3.5 overflow-y-auto pr-1 max-h-[340px]`}>
              {stats
                ? CATEGORIES.map((meta, i) => {
                    const row = stats.byCategory.find((c) => c.category === meta.key);
                    const total = row?.total ?? 0;
                    const count = row?.count ?? 0;
                    return (
                      <MapRow
                        key={meta.key}
                        t={t}
                        side="out"
                        icon={HEAD_ICON[meta.key] ?? ReceiptText}
                        label={meta.label}
                        count={count}
                        unit={count === 1 ? "entry" : "entries"}
                        total={total}
                        share={stats.expenseTotal > 0 ? Math.round((total / stats.expenseTotal) * 100) : 0}
                        max={maxHead}
                        delay={0.6 + i * 0.06}
                      />
                    );
                  })
                : <LoadingRows t={t} />}
            </div>
          </div>
        </div>
      </motion.section>
    </div>
  );
}

function Empty({ t, text, onCta, cta }: { t: ThemeTokens; text: string; onCta: () => void; cta: string }) {
  return (
    <div className="flex flex-col items-center gap-2.5 rounded-xl border border-dashed py-8 px-4 text-center"
      style={{ borderColor: t.dark ? "rgba(240,165,0,0.2)" : "rgba(0,0,0,0.1)" }}
    >
      <p className={`text-[12.5px] ${t.textSub}`}>{text}</p>
      <button onClick={onCta} className={`px-3.5 py-2 text-[12px] transition ${t.subtleBtn}`}>
        {cta}
      </button>
    </div>
  );
}

function LoadingRows({ t }: { t: ThemeTokens }) {
  return (
    <div className="space-y-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`shimmer h-12 rounded-xl ${t.dark ? "bg-white/[0.04]" : "bg-black/[0.05]"}`} style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </div>
  );
}

// ---------------- the money map ----------------

/** icon language for freeform fee labels — tuition leads, everything reads at a glance */
function feeIconFor(label: string): LucideIcon {
  const l = label.toLowerCase();
  if (l.includes("tuition")) return GraduationCap;
  if (l.includes("admission")) return FilePlus2;
  if (l.includes("registr")) return ClipboardCheck;
  if (l.includes("exam")) return FileText;
  if (l.includes("librar")) return BookOpen;
  if (l.includes("lab")) return FlaskConical;
  if (l.includes("transport")) return Bus;
  if (l.includes("hostel")) return BedDouble;
  if (l.includes("annual") || l.includes("charge")) return CalendarDays;
  if (l.includes("uniform")) return Shirt;
  return Coins;
}

const HEAD_ICON: Record<string, LucideIcon> = {
  FOOD_TEA: Coffee,
  MISCELLANEOUS: Shapes,
  FUEL: Fuel,
  MAINTENANCE: Wrench,
  SALARY: Banknote,
  BILLS: ReceiptText,
};

/** one rupee-line of the map: icon + label + count chip · animated bar + amount + share */
function MapRow({
  t,
  side,
  icon: Icon,
  label,
  count,
  unit,
  total,
  share,
  max,
  delay,
}: {
  t: ThemeTokens;
  side: "in" | "out";
  icon: LucideIcon;
  label: string;
  count: number;
  unit: string;
  total: number;
  share: number;
  max: number;
  delay: number;
}) {
  const iconTint =
    side === "in"
      ? t.dark
        ? "bg-amber-500/10 text-amber-300 border-amber-500/25"
        : "bg-emerald-50 text-emerald-700 border-emerald-100"
      : t.dark
        ? "bg-rose-500/10 text-rose-300 border-rose-500/25"
        : "bg-rose-50 text-rose-600 border-rose-100";
  const amountTint =
    side === "in" ? (t.dark ? "text-amber-300" : "text-emerald-700") : t.dark ? "text-rose-300" : "text-rose-600";
  const barTint =
    side === "in"
      ? t.dark
        ? "bg-gradient-to-r from-amber-600 to-amber-400"
        : "bg-gradient-to-r from-emerald-600 to-emerald-400"
      : t.dark
        ? "bg-gradient-to-r from-rose-600 to-rose-400"
        : "bg-gradient-to-r from-rose-500 to-rose-400";

  return (
    <motion.div
      initial={{ opacity: 0, x: -14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className={total === 0 ? "opacity-50" : ""}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${iconTint}`}>
            <Icon className="h-3 w-3" />
          </span>
          <span className={`truncate text-[12.5px] font-medium ${t.textMain}`}>{label}</span>
          <span
            className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] ${
              t.dark ? "bg-white/[0.06] text-amber-100/50" : "bg-black/[0.05] text-[#86868b]"
            }`}
          >
            {count} {unit}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`text-[12.5px] font-bold tnum ${amountTint}`}>{fmtPKR(total)}</span>
          <span className={`ml-2.5 inline-block min-w-[32px] text-right text-[10px] tnum ${t.textFaint}`}>{share}%</span>
        </span>
      </div>
      <div className={`mt-1.5 h-1.5 overflow-hidden rounded-full ${t.dark ? "bg-white/[0.05]" : "bg-black/[0.06]"}`}>
        <motion.div
          className={`h-full rounded-full ${barTint}`}
          initial={{ width: 0 }}
          animate={{ width: `${max > 0 ? Math.min(100, (total / max) * 100) : 0}%` }}
          transition={{ duration: 0.9, delay: delay + 0.08, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
    </motion.div>
  );
}

/** IN − OUT = NET chip in the flow equation strip */
function EquationChip({ t, tone, label, value }: { t: ThemeTokens; tone: "in" | "out" | "net"; label: string; value: number }) {
  const tint = t.dark
    ? tone === "in"
      ? "border-amber-500/25 bg-amber-500/10 text-amber-300"
      : tone === "out"
        ? "border-rose-500/25 bg-rose-500/10 text-rose-300"
        : "border-violet-500/25 bg-violet-500/10 text-violet-300"
    : tone === "in"
      ? "border-emerald-100 bg-emerald-50 text-emerald-700"
      : tone === "out"
        ? "border-rose-100 bg-rose-50 text-rose-600"
        : "border-violet-100 bg-violet-50 text-violet-600";
  return (
    <span className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 ${tint}`}>
      <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] opacity-75">{label}</span>
      <span className="text-[13px] font-bold tnum">{fmtPKR(value)}</span>
    </span>
  );
}

function MapEmpty({ t, text }: { t: ThemeTokens; text: string }) {
  return (
    <div
      className="flex items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center"
      style={{ borderColor: t.dark ? "rgba(240,165,0,0.2)" : "rgba(0,0,0,0.1)" }}
    >
      <p className={`text-[12.5px] ${t.textSub}`}>{text}</p>
    </div>
  );
}

/** high-end fintech money figure — light "Rs" prefix, bold tabular digits */
function Money({ value, prefix = "", plain = false }: { value: number; prefix?: string; plain?: boolean }) {
  const rounded = Math.round(value);
  const digits = Math.abs(rounded).toLocaleString("en-PK");
  if (plain) {
    return (
      <span className="money-figure">
        {prefix}
        <CountUp value={value} format={fmtPKR} />
      </span>
    );
  }
  return (
    <span className="money-figure" suppressHydrationWarning>
      {prefix}
      <span className="money-cur">Rs</span>
      <span className="font-black">{rounded < 0 ? "\u2212" : ""}{digits}</span>
    </span>
  );
}

/** tiny smooth area sparkline for the KPI cards */
function Sparkline({ series, tone }: { series: number[]; tone: "mint" | "coral" | "violet" | "sky" | "gold" }) {
  const colors = {
    mint: "#10b981",
    coral: "#fb7185",
    violet: "#a855f7",
    sky: "#0ea5e9",
    gold: "#f0a500",
  };
  const color = colors[tone];
  const pts = series.length ? series : [0, 0, 0, 0, 0, 0];
  const w = 120;
  const h = 30;
  const max = Math.max(1, ...pts);
  const step = pts.length > 1 ? w / (pts.length - 1) : w;
  const d = pts
    .map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${(h - (v / max) * (h - 6) - 3).toFixed(1)}`)
    .join(" ");
  const area = `${d} L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="spark-line mt-2.5 h-[30px] w-full" aria-hidden preserveAspectRatio="none">
      <motion.path
        d={area}
        fill={color}
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.12 }}
        transition={{ duration: 1, delay: 0.5 }}
      />
      <motion.path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.2, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

/** pastel initial avatar for student rows — deterministic hue by name */
function InitialAvatar({ name }: { name: string }) {
  const HUES = ["#fecdd3", "#c4b5fd", "#fde68a", "#bbf7d0", "#bae6fd", "#fda4af", "#d8b4fe", "#fbcfe8"];
  const TEXTS = ["#9f1239", "#4c1d95", "#92400e", "#166534", "#0c4a6e", "#881337", "#581c87", "#831843"];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const idx = hash % HUES.length;
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      className="init-ava h-8 w-8 text-[11px]"
      style={{ background: HUES[idx], color: TEXTS[idx] }}
      aria-hidden
    >
      {initials || "?"}
    </span>
  );
}

/** soft color-coded pill for expense heads — scannable at a glance */
const PILL_TINT: Record<string, { bg: string; text: string; dot: string }> = {
  BILLS: { bg: "#FEF3C7", text: "#92400e", dot: "#f59e0b" },
  MISCELLANEOUS: { bg: "#E0E7FF", text: "#3730a3", dot: "#818cf8" },
  FOOD_TEA: { bg: "#FFEDD5", text: "#9a3412", dot: "#f97316" },
  FUEL: { bg: "#FFE4E6", text: "#9f1239", dot: "#fb7185" },
  MAINTENANCE: { bg: "#CFFAFE", text: "#155e75", dot: "#06b6d4" },
  SALARY: { bg: "#D1FAE5", text: "#065f46", dot: "#10b981" },
};

function CategoryPill({ category }: { category: string }) {
  const tint = PILL_TINT[category] ?? PILL_TINT.MISCELLANEOUS;
  return (
    <span className="cat-pill" style={{ background: tint.bg, color: tint.text }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: tint.dot }} aria-hidden />
      {categoryMeta(category).short}
    </span>
  );
}
