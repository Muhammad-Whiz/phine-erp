"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, ExternalLink, Loader2, Sparkles, X } from "lucide-react";
import type { ThemeTokens } from "@/lib/erp";

interface Source {
  title: string;
  url: string;
  snippet: string;
  host: string;
  date: string;
  favicon: string;
}

type Phase = "idle" | "searching" | "reading" | "done" | "error";

const SAMPLES = [
  "USD to PKR exchange rate today",
  "Latest nursing education news in Pakistan",
  "KMU nursing exam updates",
];

const SEARCH_STEPS = ["Scanning the web…", "Reading the best sources…", "Writing your answer…"];

/* split an answer into text + [n] citation tokens */
function tokenizeAnswer(answer: string): { text: string; cite?: number }[] {
  const parts = answer.split(/\[(\d+)\]/g);
  const out: { text: string; cite?: number }[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      if (parts[i]) out.push({ text: parts[i] });
    } else {
      out.push({ text: "", cite: parseInt(parts[i], 10) });
    }
  }
  return out;
}

export function AskPanel({
  open,
  onClose,
  t,
}: {
  open: boolean;
  onClose: () => void;
  t: ThemeTokens;
}) {
  const [q, setQ] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [answer, setAnswer] = useState("");
  const [typed, setTyped] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const typeTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stepTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // reset on open
  useEffect(() => {
    if (open) {
      setQ("");
      setPhase("idle");
      setAnswer("");
      setTyped("");
      setSources([]);
      setError(null);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
    return () => {
      if (typeTimer.current) clearInterval(typeTimer.current);
      if (stepTimer.current) clearInterval(stepTimer.current);
    };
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

  // cycling status while working
  useEffect(() => {
    if (phase === "searching" || phase === "reading") {
      stepTimer.current = setInterval(
        () => setStepIdx((i) => (i + 1) % SEARCH_STEPS.length),
        1150
      );
      return () => {
        if (stepTimer.current) clearInterval(stepTimer.current);
      };
    }
  }, [phase]);

  const submit = async (e?: React.FormEvent, preset?: string) => {
    e?.preventDefault();
    const needle = (preset ?? q).trim();
    if (!needle || phase === "searching" || phase === "reading") return;
    setQ(needle);
    setPhase("searching");
    setError(null);
    setAnswer("");
    setTyped("");
    setSources([]);
    setStepIdx(0);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ q: needle }),
      });
      const data = (await res.json()) as { answer?: string; sources?: Source[]; error?: string };
      if (!res.ok) throw new Error(data.error || "The answer engine stumbled. Try again.");

      setSources(data.sources ?? []);
      setPhase("reading");
      // sources visible first, then the typewriter answer
      setTimeout(() => {
        setPhase("done");
        const full = data.answer ?? "";
        setAnswer(full);
        let i = 0;
        if (typeTimer.current) clearInterval(typeTimer.current);
        typeTimer.current = setInterval(() => {
          i = Math.min(full.length, i + 3);
          setTyped(full.slice(0, i));
          if (i >= full.length && typeTimer.current) {
            clearInterval(typeTimer.current);
            setTyped(full);
          }
        }, 14);
      }, 750);
    } catch (err) {
      setPhase("error");
      setError(err instanceof Error ? err.message : "The answer engine stumbled. Try again.");
    }
  };

  const working = phase === "searching" || phase === "reading";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[89] flex items-start justify-center px-4 pt-[8vh] sm:pt-[10vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Ask the web"
        >
          <button aria-label="Close ask panel" onClick={onClose} className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[6px]" />

          <motion.div
            initial={{ opacity: 0, y: -18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className={`relative flex max-h-[82vh] w-full max-w-[640px] flex-col overflow-hidden rounded-3xl ${
              t.dark
                ? "border border-amber-500/25 bg-[#12100a]/97 shadow-[0_40px_120px_rgba(0,0,0,0.8),0_0_70px_rgba(240,165,0,0.07)]"
                : "border border-black/[0.06] bg-white shadow-[0_40px_120px_rgba(120,8,28,0.3)]"
            }`}
            onKeyDown={(e) => e.key === "Escape" && onClose()}
          >
            {/* header */}
            <div className={`flex items-center gap-3 border-b px-5 py-3.5 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl border ${t.dark ? "border-amber-500/30 bg-amber-500/10 text-amber-300" : "border-[#e4002b]/20 bg-[#e4002b]/[0.07] text-[#c40024]"}`}>
                <Sparkles className="h-4.5 w-4.5 h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className={`font-display text-[15.5px] font-bold ${t.textMain}`}>Ask the web</h3>
                <p className={`text-[10.5px] ${t.textFaint}`}>Real answers with receipts — Perplexity style.</p>
              </div>
              <button onClick={onClose} aria-label="Close" className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${t.iconGhostBtn}`}>
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* scroll body */}
            <div className={`flex-1 space-y-4 overflow-y-auto px-5 py-5 ${t.scrollbar}`}>
              {phase === "idle" && (
                <>
                  <div>
                    <p className={`mb-2 text-[9.5px] font-bold uppercase tracking-[0.24em] ${t.textFaint}`}>Try asking</p>
                    <div className="flex flex-wrap gap-2">
                      {SAMPLES.map((s) => (
                        <button
                          key={s}
                          onClick={(e) => submit(e, s)}
                          className={`rounded-full border px-3.5 py-2 text-[12px] font-medium transition hover:-translate-y-0.5 ${
                            t.dark
                              ? "border-amber-500/25 bg-amber-500/[0.06] text-amber-200 hover:bg-amber-500/[0.14]"
                              : "border-black/[0.07] bg-white text-[#3d3d42] shadow-sm hover:border-[#e4002b]/30 hover:bg-[#fff2f4]"
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={`rounded-2xl border border-dashed p-4 ${t.dark ? "border-amber-500/20" : "border-black/[0.1]"}`}>
                    <p className={`text-[12px] leading-relaxed ${t.textSub}`}>
                      Search anything on the open web — exchange rates, news, nursing boards, research.
                      The engine reads live sources and answers with <strong>citations you can click</strong>.
                    </p>
                  </div>
                </>
              )}

              {(phase !== "idle") && (
                <p className={`text-[12px] ${t.textFaint}`}>
                  <span className={`font-semibold ${t.textMain}`}>“{q}”</span>
                </p>
              )}

              {/* working state */}
              {working && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <Loader2 className={`h-4 w-4 animate-spin ${t.dark ? "text-amber-300" : "text-[#c40024]"}`} />
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={stepIdx}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className={`text-[12.5px] font-medium ${t.textSub}`}
                      >
                        {SEARCH_STEPS[stepIdx]}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                  <div className="space-y-2">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className={`shimmer h-12 rounded-xl ${t.dark ? "bg-white/[0.04]" : "bg-black/[0.04]"}`} style={{ animationDelay: `${i * 0.18}s` }} />
                    ))}
                  </div>
                </motion.div>
              )}

              {/* error */}
              {phase === "error" && error && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`rounded-2xl border px-4 py-3 text-[12.5px] ${
                    t.dark ? "border-amber-500/25 bg-amber-500/[0.06] text-amber-200" : "border-[#e4002b]/20 bg-[#fff2f3] text-[#a6001f]"
                  }`}
                >
                  {error}
                </motion.div>
              )}

              {/* sources */}
              {(phase === "done" || phase === "reading") && sources.length > 0 && (
                <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <p className={`mb-2 text-[9.5px] font-bold uppercase tracking-[0.24em] ${t.textFaint}`}>
                    {sources.length} sources · live web
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-1.5" style={{ scrollbarWidth: "thin" }}>
                    {sources.map((s, i) => (
                      <motion.a
                        key={s.url + i}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.07 }}
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className={`group flex w-[190px] shrink-0 flex-col gap-1 rounded-xl border p-2.5 transition hover:-translate-y-0.5 ${
                          t.dark
                            ? "border-amber-500/20 bg-white/[0.03] hover:border-amber-500/45"
                            : "border-black/[0.06] bg-[#f7f7f9] hover:border-[#e4002b]/25 hover:bg-[#fff2f4]"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className={`flex h-4.5 w-4.5 h-[18px] w-[18px] items-center justify-center rounded text-[9px] font-bold ${
                            t.dark ? "bg-amber-500/15 text-amber-300" : "bg-[#e4002b]/10 text-[#c40024]"
                          }`}>
                            {i + 1}
                          </span>
                          <span className={`truncate text-[9.5px] font-semibold uppercase tracking-wider ${t.textFaint}`}>{s.host}</span>
                          <ExternalLink className={`ml-auto h-3 w-3 opacity-0 transition group-hover:opacity-60 ${t.textFaint}`} />
                        </span>
                        <span className={`line-clamp-2 text-[11px] font-semibold leading-snug ${t.textMain}`}>{s.title}</span>
                      </motion.a>
                    ))}
                  </div>
                </motion.section>
              )}

              {/* answer with typewriter + citation chips */}
              {phase === "done" && typed && (
                <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-1">
                  <p className={`mb-1.5 text-[9.5px] font-bold uppercase tracking-[0.24em] ${t.textFaint}`}>Answer</p>
                  <div className={`whitespace-pre-wrap text-[13.5px] leading-relaxed ${t.textMain}`}>
                    {tokenizeAnswer(typed).map((part, i) =>
                      part.cite ? (
                        <a
                          key={i}
                          href={sources[part.cite - 1]?.url ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          title={sources[part.cite - 1]?.title}
                          className={`mx-0.5 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-md align-super px-1 text-[9px] font-bold transition hover:scale-110 ${
                            t.dark ? "bg-amber-500/20 text-amber-300 hover:bg-amber-500/35" : "bg-[#e4002b]/10 text-[#c40024] hover:bg-[#e4002b]/20"
                          }`}
                        >
                          {part.cite}
                        </a>
                      ) : (
                        <span key={`t${i}`}>{part.text}</span>
                      )
                    )}
                    {typed.length < answer.length && (
                      <span className={`ml-0.5 inline-block h-4 w-[2px] animate-pulse align-middle ${t.dark ? "bg-amber-300" : "bg-[#c40024]"}`} />
                    )}
                  </div>
                </motion.section>
              )}
            </div>

            {/* ask bar */}
            <form onSubmit={submit} className={`flex items-center gap-2.5 border-t px-4 py-3.5 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
              <div className={`flex h-11 flex-1 items-center gap-2.5 rounded-2xl border px-4 ${t.input}`}>
                <Sparkles className="h-4 w-4 shrink-0 opacity-50" aria-hidden />
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Ask the open web anything…"
                  aria-label="Your question"
                  disabled={working}
                  className={`h-full w-full bg-transparent text-[13.5px] font-medium outline-none ${t.textMain} disabled:opacity-60`}
                />
              </div>
              <button
                type="submit"
                disabled={working || !q.trim()}
                aria-label="Ask"
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition disabled:opacity-40 ${t.accentBtn}`}
              >
                {working ? <Loader2 className="h-4.5 w-4.5 h-[18px] w-[18px] animate-spin" /> : <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.4} />}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
