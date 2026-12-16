"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownRight,
  Clapperboard,
  CornerDownLeft,
  Crown,
  DatabaseBackup,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Plus,
  ReceiptText,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { SessionUser, ThemeTokens } from "@/lib/erp";

export type ViewKey = "dashboard" | "income" | "outgoing";

export interface PaletteActions {
  onNavigate: (v: ViewKey) => void;
  onNewIncome: () => void;
  onNewExpense: () => void;
  onMedia: () => void;
  onAsk: () => void;
  onHelp: () => void;
  onBackup: () => void;
  onLogout: () => void;
}

interface Item {
  id: string;
  label: string;
  hint: string;
  kbd?: string;
  icon: typeof Search;
  group: string;
  keywords: string;
  run: () => void;
}

function Kbd({ children, dark }: { children: React.ReactNode; dark: boolean }) {
  return (
    <kbd
      className={`rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold leading-none ${
        dark
          ? "border-amber-500/30 bg-black/60 text-amber-200"
          : "border-black/10 bg-[#f5f5f7] text-[#5f5f66]"
      }`}
    >
      {children}
    </kbd>
  );
}

/* =================== ⌘K COMMAND PALETTE =================== */

export function CommandPalette({
  open,
  onClose,
  actions,
  user,
  t,
}: {
  open: boolean;
  onClose: () => void;
  actions: PaletteActions;
  user: SessionUser;
  t: ThemeTokens;
}) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isMD = user.role === "MD";

  const items = useMemo<Item[]>(() => {
    const list: Item[] = [
      {
        id: "nav-dashboard",
        label: "Go to Dashboard",
        hint: "Command deck overview",
        kbd: "g d",
        icon: LayoutDashboard,
        group: "Navigate",
        keywords: "home overview deck dashboard",
        run: () => actions.onNavigate("dashboard"),
      },
      {
        id: "nav-income",
        label: "Go to Income",
        hint: "Fee tokens ledger",
        kbd: "g i",
        icon: TrendingUp,
        group: "Navigate",
        keywords: "income fees tokens money in",
        run: () => actions.onNavigate("income"),
      },
      {
        id: "nav-outgoing",
        label: "Go to Out-Going",
        hint: "Expense heads ledger",
        kbd: "g o",
        icon: ArrowDownRight,
        group: "Navigate",
        keywords: "expenses outgoing heads spending",
        run: () => actions.onNavigate("outgoing"),
      },
      {
        id: "act-income",
        label: "New Fee Entry",
        hint: "Stamp a fresh income token",
        kbd: "n",
        icon: Plus,
        group: "Create",
        keywords: "new fee entry create income token add student",
        run: actions.onNewIncome,
      },
      {
        id: "act-expense",
        label: "Add Expense",
        hint: "File an out-going head",
        kbd: "e",
        icon: ReceiptText,
        group: "Create",
        keywords: "add expense outgoing spend record",
        run: actions.onNewExpense,
      },
      {
        id: "int-ask",
        label: "Ask the Web",
        hint: "Perplexity-style answers with sources",
        kbd: "a",
        icon: Sparkles,
        group: "Intelligence",
        keywords: "ask ai search web perplexity question answer research",
        run: actions.onAsk,
      },
      {
        id: "int-media",
        label: "Open Media Player",
        hint: "YouTube popup — songs, meow, lo-fi",
        kbd: "v",
        icon: Clapperboard,
        group: "Intelligence",
        keywords: "video youtube media player music song meow lofi watch",
        run: actions.onMedia,
      },
      {
        id: "sys-help",
        label: "Keyboard Shortcuts",
        hint: "Every key that moves fast",
        kbd: "?",
        icon: Keyboard,
        group: "System",
        keywords: "shortcuts keyboard help keys hotkeys",
        run: actions.onHelp,
      },
      {
        id: "sys-logout",
        label: "Sign out",
        hint: "Lock the deck",
        icon: LogOut,
        group: "System",
        keywords: "logout sign out exit leave",
        run: actions.onLogout,
      },
    ];
    if (isMD) {
      list.splice(8, 0, {
        id: "sys-backup",
        label: "Download Vault Backup",
        hint: "MD only — full eternal mirror",
        icon: DatabaseBackup,
        group: "System",
        keywords: "backup vault download mirror export records",
        run: actions.onBackup,
      });
    }
    return list;
  }, [actions, isMD]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(needle) ||
        it.keywords.includes(needle) ||
        it.hint.toLowerCase().includes(needle)
    );
  }, [q, items]);

  const grouped = useMemo(() => {
    const map = new Map<string, Item[]>();
    filtered.forEach((it) => {
      const arr = map.get(it.group) ?? [];
      arr.push(it);
      map.set(it.group, arr);
    });
    return [...map.entries()];
  }, [filtered]);

  // reset + focus on open
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => {
        setQ("");
        setIdx(0);
        inputRef.current?.focus();
      }, 0);
      return () => clearTimeout(t);
    }
  }, [open]);

  // window-level escape — closes even when focus is outside the panel
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // scroll selection into view
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-idx="${idx}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [idx]);

  const closeAndRun = (it: Item) => {
    onClose();
    setTimeout(() => it.run(), 120);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const it = filtered[idx];
      if (it) closeAndRun(it);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh] sm:pt-[16vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          {/* backdrop */}
          <button
            aria-label="Close command palette"
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[6px]"
          />

          <motion.div
            initial={{ opacity: 0, y: -18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className={`relative w-full max-w-[560px] overflow-hidden rounded-2xl ${
              t.dark
                ? "border border-amber-500/25 bg-[#12100a]/97 shadow-[0_40px_120px_rgba(0,0,0,0.8),0_0_60px_rgba(240,165,0,0.08)]"
                : "border border-black/[0.06] bg-white shadow-[0_40px_120px_rgba(120,8,28,0.3)]"
            }`}
            onKeyDown={onKeyDown}
          >
            {/* input row */}
            <div className={`flex items-center gap-3 border-b px-4 py-3.5 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
              <Search className={`h-[18px] w-[18px] shrink-0 ${t.textFaint}`} aria-hidden />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setIdx(0);
                }}
                placeholder="Type a command, or search anything…"
                aria-label="Search commands"
                className={`h-7 w-full bg-transparent text-[14.5px] font-medium outline-none ${t.textMain} ${
                  t.dark ? "placeholder:text-amber-100/25" : "placeholder:text-[#aeaeb2]"
                }`}
              />
              <Kbd dark={t.dark}>esc</Kbd>
            </div>

            {/* results */}
            <div ref={listRef} className={`max-h-[46vh] overflow-y-auto p-2 ${t.scrollbar}`}>
              {grouped.length === 0 && (
                <p className={`px-4 py-8 text-center text-[13px] ${t.textFaint}`}>
                  Nothing matches “{q}” — try “income”, “video” or “backup”.
                </p>
              )}
              {grouped.map(([group, groupItems]) => (
                <div key={group} className="mb-1.5">
                  <p
                    className={`px-3 pb-1 pt-2 text-[9px] font-bold uppercase tracking-[0.24em] ${t.textFaint}`}
                  >
                    {group}
                  </p>
                  {groupItems.map((it) => {
                    const globalIdx = filtered.indexOf(it);
                    const active = globalIdx === idx;
                    return (
                      <button
                        key={it.id}
                        data-idx={globalIdx}
                        onMouseEnter={() => setIdx(globalIdx)}
                        onClick={() => closeAndRun(it)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                          active
                            ? t.dark
                              ? "bg-amber-500/[0.13] ring-1 ring-amber-500/30"
                              : "bg-[#e4002b]/[0.06] ring-1 ring-[#e4002b]/15"
                            : ""
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                            active
                              ? t.dark
                                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                : "border-[#e4002b]/25 bg-[#e4002b]/[0.08] text-[#c40024]"
                              : t.dark
                                ? "border-amber-500/15 bg-white/[0.03] text-amber-100/60"
                                : "border-black/[0.06] bg-[#f5f5f7] text-[#86868b]"
                          }`}
                        >
                          <it.icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[13.5px] font-semibold ${active ? t.textMain : t.textSub}`}>
                            {it.label}
                          </span>
                          <span className={`block truncate text-[11px] ${t.textFaint}`}>{it.hint}</span>
                        </span>
                        {it.kbd ? (
                          <Kbd dark={t.dark}>{it.kbd}</Kbd>
                        ) : active ? (
                          <CornerDownLeft className={`h-3.5 w-3.5 ${t.textFaint}`} />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* footer */}
            <div
              className={`flex items-center justify-between gap-3 border-t px-4 py-2.5 text-[10px] font-medium ${
                t.dark ? "border-amber-500/12 text-amber-100/40" : "border-black/[0.05] text-[#a3a3ab]"
              }`}
            >
              <span className="flex items-center gap-2">
                <Kbd dark={t.dark}>↑</Kbd>
                <Kbd dark={t.dark}>↓</Kbd>
                to move
                <Kbd dark={t.dark}>
                  <CornerDownLeft className="h-2.5 w-2.5" />
                </Kbd>
                to run
              </span>
              <span className={`flex items-center gap-1.5 font-mono tracking-[0.14em] ${t.textFaint}`}>
                {isMD ? <Crown className="h-3 w-3" /> : <ReceiptText className="h-3 w-3" />}
                {user.name.toUpperCase()}
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* =================== ? SHORTCUTS HELP =================== */

const SHORTCUT_ROWS: { keys: string[]; label: string }[] = [
  { keys: ["⌘", "K"], label: "Open the command palette" },
  { keys: ["g", "d"], label: "Go to Dashboard" },
  { keys: ["g", "i"], label: "Go to Income" },
  { keys: ["g", "o"], label: "Go to Out-Going" },
  { keys: ["n"], label: "New fee entry" },
  { keys: ["e"], label: "Add expense" },
  { keys: ["a"], label: "Ask the web (AI answers)" },
  { keys: ["v"], label: "Open the media player" },
  { keys: ["?"], label: "This cheat sheet" },
  { keys: ["esc"], label: "Close any overlay" },
];

export function ShortcutsHelp({
  open,
  onClose,
  t,
}: {
  open: boolean;
  onClose: () => void;
  t: ThemeTokens;
}) {
  // window-level escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[92] flex items-center justify-center px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
        >
          <button
            aria-label="Close shortcuts"
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[6px]"
          />
          <motion.div
            initial={{ opacity: 0, y: 22, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 300, damping: 24 }}
            onKeyDown={(e) => e.key === "Escape" && onClose()}
            className={`relative w-full max-w-[440px] rounded-3xl p-6 ${
              t.dark
                ? "border border-amber-500/25 bg-[#12100a]/97 shadow-[0_40px_120px_rgba(0,0,0,0.8)]"
                : "border border-black/[0.06] bg-white shadow-[0_40px_120px_rgba(120,8,28,0.3)]"
            }`}
          >
            <div className="mb-5 flex items-center gap-3">
              <span
                className={`flex h-11 w-11 items-center justify-center rounded-2xl border ${
                  t.dark ? "border-amber-500/30 bg-amber-500/10 text-amber-300" : "border-[#e4002b]/20 bg-[#e4002b]/[0.07] text-[#c40024]"
                }`}
              >
                <Keyboard className="h-5 w-5" />
              </span>
              <div>
                <h3 className={`font-display text-lg font-bold ${t.textMain}`}>Keyboard shortcuts</h3>
                <p className={`text-[11.5px] ${t.textFaint}`}>Move at the speed of thought.</p>
              </div>
            </div>

            <div className={`grid gap-1 ${t.scrollbar} max-h-[52vh] overflow-y-auto pr-1`}>
              {SHORTCUT_ROWS.map((row) => (
                <div
                  key={row.label}
                  className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 ${
                    t.dark ? "odd:bg-white/[0.03]" : "odd:bg-[#f7f7f9]"
                  }`}
                >
                  <span className={`text-[13px] font-medium ${t.textSub}`}>{row.label}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {row.keys.map((k) => (
                      <Kbd key={k} dark={t.dark}>
                        {k}
                      </Kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>

            <p className={`mt-4 text-center text-[10.5px] ${t.textFaint}`}>
              press <Kbd dark={t.dark}>esc</Kbd> or click outside to close
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
