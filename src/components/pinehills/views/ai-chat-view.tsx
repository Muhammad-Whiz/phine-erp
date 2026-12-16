"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BellRing,
  RotateCcw,
  SendHorizontal,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { usePineHills } from "@/lib/store";
import { formatPKRCompact } from "@/components/pinehills/kit/core";
import { cn } from "@/lib/utils";

/* ================================================================== */
/* Types                                                               */
/* ================================================================== */

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  provider?: "openrouter" | "builtin";
  ms?: number;
  error?: boolean;
}

interface ErpContext {
  activeStudents: number;
  activeStaff: number;
  approvedVoucherCount: number;
  feeChallans: { count: number; billed: number; collected: number };
  bills: { title: string; vendor?: string; amount: number; status: string }[];
  accounts: { name: string; type: string; netDebit: number; netCredit: number }[];
}

const QUICK_PROMPTS = [
  "Summarise our fee collection",
  "Which expense head is growing fastest?",
  "Any unpaid bills?",
  "How many active students?",
  "Flag anomalies in the ledger",
  "What can you do?",
];

const MAX_CHARS = 500;
let seq = 0;
const nextId = () => `m${Date.now()}-${seq++}`;

/* ================================================================== */
/* Typing indicator — animated 3-dot shimmer (never a spinner)         */
/* ================================================================== */

function PulsingDots() {
  return (
    <span className="flex items-center gap-1" aria-hidden>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-amber-400"
          animate={{ opacity: [0.15, 1, 0.15], y: [0, -3, 0] }}
          transition={{ duration: 1.05, repeat: Infinity, delay: i * 0.18, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

function TypingDots() {
  return (
    <div className="flex items-center gap-1.5 py-1" aria-label="AI is thinking">
      <PulsingDots />
      <span className="hud-label ml-1.5">ANALYSING LEDGER</span>
    </div>
  );
}

/* ================================================================== */
/* Message bubble + meta chip                                          */
/* ================================================================== */

function MetaChip({ msg }: { msg: ChatMsg }) {
  if (msg.role !== "assistant" || !msg.provider) return null;
  return (
    <div className="mt-1 flex items-center gap-1.5">
      <span
        className={cn(
          "hud-label rounded-sm border px-1.5 py-px text-[8px]",
          msg.provider === "openrouter"
            ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
            : "border-white/15 bg-white/5 text-muted-foreground"
        )}
        title={
          msg.provider === "openrouter"
            ? "Answered via OpenRouter"
            : "Answered via built-in engine (OpenRouter fallback)"
        }
      >
        {msg.provider.toUpperCase()}
      </span>
      {typeof msg.ms === "number" && (
        <span className="hud-label text-[8px] tabular-nums">{msg.ms} MS</span>
      )}
    </div>
  );
}

/* ================================================================== */
/* Shared chat panel — full (view) or compact (launcher drawer)        */
/* ================================================================== */

function ChatPanel({ compact = false }: { compact?: boolean }) {
  const { toast } = useToast();
  const setView = usePineHills((s) => s.setView);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [ctx, setCtx] = useState<ErpContext | null>(null);
  const [ctxLoading, setCtxLoading] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  /* ---------- live ERP context ---------- */
  const loadContext = useCallback(async () => {
    setCtxLoading(true);
    try {
      const res = await fetch("/api/ai/context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
      });
      if (res.ok) setCtx((await res.json()) as ErpContext);
    } catch {
      /* silent — rail is supplementary */
    } finally {
      setCtxLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  /* ---------- autoscroll ---------- */
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  /* ---------- autosize textarea ---------- */
  const autosize = useCallback(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, compact ? 96 : 132)}px`;
  }, [compact]);

  /* ---------- send ---------- */
  const send = useCallback(
    async (raw?: string) => {
      const text = (raw ?? input).trim().slice(0, MAX_CHARS);
      if (!text || pending) return;
      const userMsg: ChatMsg = { id: nextId(), role: "user", content: text };
      const history = messages
        .filter((m) => !m.error)
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));
      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setPending(true);
      requestAnimationFrame(autosize);
      const t0 = performance.now();
      try {
        const res = await fetch("/api/ai/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ question: text, history }),
        });
        if (res.status === 401) {
          setMessages((prev) => [
            ...prev,
            { id: nextId(), role: "assistant", content: "Session expired — sign in again.", error: true },
          ]);
          toast({ title: "Session expired", description: "Sign in again to keep using Command AI.", variant: "destructive" });
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          answer?: string;
          provider?: "openrouter" | "builtin";
          error?: string;
        };
        if (!res.ok || !data.answer) {
          setMessages((prev) => [
            ...prev,
            {
              id: nextId(),
              role: "assistant",
              content: data.error ? `AI is unavailable right now (${data.error}). Try again.` : "AI is unavailable right now — try again.",
              error: true,
            },
          ]);
          return;
        }
        const answer: string = data.answer;
        const provider = data.provider;
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: "assistant",
            content: answer,
            provider,
            ms: Math.round(performance.now() - t0),
          },
        ]);
      } catch {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: "assistant", content: "Network error — the command channel is down. Try again.", error: true },
        ]);
      } finally {
        setPending(false);
      }
    },
    [input, messages, pending, toast, autosize]
  );

  /* ---------- DO THINGS actions (real endpoints only) ---------- */
  const runFeeSweep = useCallback(async () => {
    if (sweeping) return;
    setSweeping(true);
    try {
      const res = await fetch("/api/fees/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ channel: "TEXT" }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.status === 401 || res.status === 403) {
        toast({
          title: res.status === 401 ? "Session expired" : "Not permitted",
          description:
            res.status === 401
              ? "Sign in again to run the reminder cycle."
              : "Your role lacks FEES · EDIT — ask the Accounts Head or MD.",
          variant: "destructive",
        });
        return;
      }
      if (!res.ok) {
        toast({ title: "Reminder sweep failed", description: String(data.error ?? "Try again."), variant: "destructive" });
        return;
      }
      const sent = Number(data.sent ?? data.count ?? 0) || 0;
      toast({ title: "Fee reminder cycle complete", description: `Sweep finished — ${sent} reminder log entr${sent === 1 ? "y" : "ies"} written.` });
      void loadContext();
    } catch {
      toast({ title: "Reminder sweep failed", description: "Network error — try again.", variant: "destructive" });
    } finally {
      setSweeping(false);
    }
  }, [sweeping, toast, loadContext]);

  const refreshDashboard = useCallback(() => {
    window.dispatchEvent(new CustomEvent("pinehills:refresh-dashboard"));
    toast({ title: "Dashboard refresh signal sent", description: "Live tiles will re-pull their data." });
    void loadContext();
  }, [toast, loadContext]);

  const openPayroll = useCallback(() => {
    setView("payroll");
    toast({ title: "Opening Payroll", description: "Navigated to the payroll run view." });
  }, [setView, toast]);

  /* ---------- derived context numbers ---------- */
  const collectionPct =
    ctx && ctx.feeChallans.billed > 0
      ? Math.min(100, Math.round((ctx.feeChallans.collected / ctx.feeChallans.billed) * 1000) / 10)
      : 0;
  const topExpenses =
    ctx
      ? ctx.accounts
          .filter((a) => a.type === "EXPENSE" && a.netDebit > 0)
          .sort((a, b) => b.netDebit - a.netDebit)
          .slice(0, 5)
      : [];
  const pendingBills =
    ctx ? ctx.bills.filter((b) => b.status !== "PAID" && b.status !== "CANCELLED").length : 0;

  const rail = (
    <div className="flex h-full flex-col gap-4">
      {/* LIVE ERP CONTEXT */}
      <section aria-label="Live ERP context" className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="hud-label">LIVE ERP CONTEXT</p>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-muted-foreground hover:text-amber-400"
            onClick={() => void loadContext()}
            aria-label="Refresh live context"
            disabled={ctxLoading}
          >
            <RotateCcw className={cn("h-3 w-3", ctxLoading && "animate-spin")} />
          </Button>
        </div>
        {!ctx ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-4 animate-pulse rounded bg-white/5" />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded border border-white/10 bg-black/20 p-2">
                <p className="hud-label text-[8px]">ACTIVE STUDENTS</p>
                <p className="font-mono text-base font-semibold tnum text-foreground">{ctx.activeStudents}</p>
              </div>
              <div className="rounded border border-white/10 bg-black/20 p-2">
                <p className="hud-label text-[8px]">ACTIVE STAFF</p>
                <p className="font-mono text-base font-semibold tnum text-foreground">{ctx.activeStaff}</p>
              </div>
              <div className="rounded border border-white/10 bg-black/20 p-2">
                <p className="hud-label text-[8px]">APPROVED VOUCHERS</p>
                <p className="font-mono text-base font-semibold tnum text-foreground">{ctx.approvedVoucherCount}</p>
              </div>
              <div className="rounded border border-white/10 bg-black/20 p-2">
                <p className="hud-label text-[8px]">PENDING BILLS</p>
                <p className={cn("font-mono text-base font-semibold tnum", pendingBills > 0 ? "text-amber-400" : "text-foreground")}>
                  {pendingBills}
                </p>
              </div>
            </div>
            <div>
              <div className="flex items-baseline justify-between">
                <p className="hud-label text-[8px]">FEE COLLECTION</p>
                <p className="font-mono text-xs font-semibold tnum text-amber-400">{collectionPct}%</p>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 to-yellow-600"
                  initial={{ width: 0 }}
                  animate={{ width: `${collectionPct}%` }}
                  transition={{ duration: 0.7, ease: "easeOut" }}
                />
              </div>
              <div className="mt-1 flex justify-between font-mono text-[10px] tnum text-muted-foreground">
                <span>BILLED {formatPKRCompact(ctx.feeChallans.billed)}</span>
                <span>GOT {formatPKRCompact(ctx.feeChallans.collected)}</span>
              </div>
            </div>
            <div>
              <p className="hud-label mb-1.5 text-[8px]">TOP 5 EXPENSE HEADS</p>
              {topExpenses.length === 0 ? (
                <p className="font-mono text-[10px] text-muted-foreground">No approved expenses yet.</p>
              ) : (
                <ul className="space-y-1">
                  {topExpenses.map((a) => (
                    <li key={a.name} className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-mono text-[10px] text-foreground/80">{a.name}</span>
                      <span className="font-mono text-[10px] font-semibold tnum text-amber-400/90">
                        {formatPKRCompact(a.netDebit)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* DO THINGS */}
      <section aria-label="Do things" className="rounded-lg border border-amber-500/20 bg-amber-500/[0.04] p-4">
        <p className="hud-label mb-3 text-amber-400/80">DO THINGS</p>
        <div className="space-y-2">
          <button
            onClick={() => void runFeeSweep()}
            disabled={sweeping}
            className="hud-row flex w-full items-center gap-2.5 rounded border border-white/10 bg-black/20 p-2.5 text-left disabled:opacity-50"
          >
            <BellRing className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="min-w-0">
              <span className="block font-mono text-[11px] font-semibold text-foreground">Run fee reminder cycle</span>
              <span className="block font-mono text-[9px] text-muted-foreground">POST /api/fees/reminders</span>
            </span>
            {sweeping && <PulsingDots />}
          </button>
          <button
            onClick={refreshDashboard}
            className="hud-row flex w-full items-center gap-2.5 rounded border border-white/10 bg-black/20 p-2.5 text-left"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="min-w-0">
              <span className="block font-mono text-[11px] font-semibold text-foreground">Refresh dashboard</span>
              <span className="block font-mono text-[9px] text-muted-foreground">broadcast refresh event</span>
            </span>
          </button>
          <button
            onClick={openPayroll}
            className="hud-row flex w-full items-center gap-2.5 rounded border border-white/10 bg-black/20 p-2.5 text-left"
          >
            <Wallet className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="min-w-0">
              <span className="block font-mono text-[11px] font-semibold text-foreground">Open payroll</span>
              <span className="block font-mono text-[9px] text-muted-foreground">jump to payroll run</span>
            </span>
          </button>
        </div>
      </section>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 gap-4">
      {/* ---------- main thread ---------- */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-lg border border-white/10 bg-white/[0.02]">
        {/* header */}
        <div className={cn("flex items-center justify-between border-b border-white/10 px-4 py-3", compact && "px-3 py-2.5")}>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-foreground">
                PHINE<span className="gold-gradient-text">-ERP</span> COMMAND AI
              </p>
              <p className="hud-label mt-0.5 text-[8px]">PINE HILLS INAHS ABBOTTABAD · ANSWERS FROM THE APPROVED LEDGER</p>
            </div>
          </div>
          {messages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 font-mono text-[10px] tracking-widest text-muted-foreground hover:text-amber-400"
              onClick={() => setMessages([])}
            >
              CLEAR
            </Button>
          )}
        </div>

        {/* thread */}
        <div
          ref={scrollRef}
          className={cn("min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4", compact && "px-3 py-3")}
        >
          {messages.length === 0 && !pending ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 py-6">
              <div className="rounded-full border border-amber-500/30 bg-amber-500/10 p-3">
                <Sparkles className="h-5 w-5 text-amber-400" />
              </div>
              <p className="max-w-xs text-center font-mono text-[11px] leading-relaxed text-muted-foreground">
                Ask anything about fees, expenses, vouchers, students or staff — answers come from your live approved ledger, never guesses.
              </p>
              <div className="grid w-full max-w-md grid-cols-1 gap-1.5 sm:grid-cols-2">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => void send(p)}
                    className="hud-row rounded border border-white/10 bg-white/[0.03] px-3 py-2 text-left font-mono text-[10px] text-foreground/80 hover:border-amber-500/40 hover:text-amber-300"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "max-w-[85%] rounded-lg px-3.5 py-2.5",
                      m.role === "user"
                        ? "border border-amber-500/30 bg-amber-500/10 text-foreground"
                        : m.error
                          ? "border border-rose-500/30 bg-rose-500/10 text-rose-200"
                          : "border border-white/10 bg-white/[0.04] text-foreground/90"
                    )}
                  >
                    <p className="whitespace-pre-wrap font-mono text-[12px] leading-relaxed">{m.content}</p>
                    <MetaChip msg={m} />
                  </div>
                </motion.div>
              ))}
              {pending && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-start">
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3.5 py-2">
                    <TypingDots />
                  </div>
                </motion.div>
              )}
            </>
          )}
        </div>

        {/* input row */}
        <div className={cn("border-t border-white/10 p-3", compact && "p-2.5")}>
          <div className="flex items-end gap-2">
            <div className="relative flex-1">
              <textarea
                ref={taRef}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value.slice(0, MAX_CHARS));
                  autosize();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                rows={1}
                maxLength={MAX_CHARS}
                placeholder="Ask the ERP… (Enter to send, Shift+Enter for newline)"
                aria-label="Message Command AI"
                disabled={pending}
                className="w-full resize-none rounded-md border border-white/10 bg-black/30 px-3 py-2.5 pr-12 font-mono text-[12px] text-foreground placeholder:text-muted-foreground/60 focus:border-amber-500/50 focus:outline-none disabled:opacity-50"
              />
              <span
                className={cn(
                  "pointer-events-none absolute bottom-2 right-3 font-mono text-[9px] tnum",
                  input.length >= MAX_CHARS ? "text-rose-400" : "text-muted-foreground/50"
                )}
              >
                {input.length}/{MAX_CHARS}
              </span>
            </div>
            <Button
              onClick={() => void send()}
              disabled={pending || !input.trim()}
              size="icon"
              className="h-10 w-10 shrink-0 rounded-md bg-gradient-to-br from-amber-300 to-yellow-600 text-black hover:from-amber-200 hover:to-yellow-500 disabled:opacity-40"
              aria-label="Send message"
            >
              <SendHorizontal className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* ---------- right rail (desktop only in full mode) ---------- */}
      {!compact && <aside className="hidden w-72 shrink-0 overflow-y-auto lg:block">{rail}</aside>}
    </div>
  );
}

/* ================================================================== */
/* Full view                                                           */
/* ================================================================== */

export default function AiChatView() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col">
        <ChatPanel />
      </div>
    </div>
  );
}

/* ================================================================== */
/* Floating launcher + compact drawer                                  */
/* ================================================================== */

export function AiChatLauncher() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="ai-drawer"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed bottom-20 right-4 z-50 flex h-[min(70vh,560px)] w-[min(92vw,400px)] flex-col rounded-xl border border-amber-500/20 bg-[#0a0a0c]/95 p-3 shadow-2xl shadow-black/60 backdrop-blur-xl sm:right-6"
            role="dialog"
            aria-label="AI command chat drawer"
          >
            <div className="min-h-0 flex-1">
              <ChatPanel compact />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close AI command chat" : "Open AI command chat"}
        className="fixed bottom-5 right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full sm:right-6"
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
      >
        <motion.span
          className="absolute inset-0 rounded-full bg-gradient-to-br from-amber-300 via-amber-500 to-yellow-600 shadow-lg shadow-amber-500/30"
          animate={{ scale: [1, 1.12, 1], opacity: [0.55, 0.15, 0.55] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden
        />
        <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-yellow-600 text-black shadow-lg shadow-amber-600/40">
          {open ? <X className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
        </span>
      </motion.button>
    </>
  );
}
