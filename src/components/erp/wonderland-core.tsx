"use client";

// ============================================================
// PHINE-ERP — WONDERLAND CORE
// The shared magic that spans the whole observatory for the
// honoured observer: mood themes (Narnia wardrobe), sky vibes,
// the sun-catcher prism, celebration bursts, focus coins and
// the pomodoro heartbeat. Lives in AppShell when she is logged
// in; widgets read it through useWonder().
// ============================================================

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { pktDay, wlGet, wlSet, type SkyVibe, type WonderTheme } from "@/lib/wonderland";

export interface PomodoroState {
  running: boolean;
  endsAt: number | null;
  label: string;
}

interface WonderCtx {
  theme: WonderTheme;
  setTheme: (t: WonderTheme) => void;
  vibe: SkyVibe;
  setVibe: (v: SkyVibe) => void;
  pomodoro: PomodoroState;
  setPomodoro: (p: PomodoroState) => void;
  coins: number;
  addCoins: (n: number) => void;
  spendCoins: (n: number) => boolean;
  celebrate: (flavor?: "confetti" | "hearts" | "stars") => void;
  focusMode: boolean; // true while the café timer brews
}

const Ctx = createContext<WonderCtx | null>(null);

export function useWonder(): WonderCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWonder outside provider");
  return v;
}

const BURST_COLORS = ["#ec4899", "#a855f7", "#fbbf24", "#34d399", "#f9a8d4", "#c4b5fd", "#fdba74", "#93c5fd"];

export function WonderProvider({ children, decorations = false }: { children: React.ReactNode; decorations?: boolean }) {
  const [theme, setThemeState] = useState<WonderTheme>("default");
  const [vibe, setVibeState] = useState<SkyVibe>("none");
  const [pomodoro, setPomodoroState] = useState<PomodoroState>({ running: false, endsAt: null, label: "Focus sprint" });
  const [coins, setCoins] = useState(0);
  const [bursts, setBursts] = useState<{ id: number; flavor: "confetti" | "hearts" | "stars" }[]>([]);
  const burstId = useRef(0);

  // hydrate from localStorage after mount
  useEffect(() => {
    const t = setTimeout(() => {
      setThemeState(wlGet<WonderTheme>("theme", "default"));
      setVibeState(wlGet<SkyVibe>("vibe", "none"));
      setCoins(wlGet<{ coins: number }>("coins", { coins: 0 }).coins);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // theme → canvas attribute (the whole kittu canvas repaints — shell
  // AND the welcome overlay, both carry the canvas class)
  useEffect(() => {
    const apply = () => {
      document.querySelectorAll(".kittu-canvas").forEach((root) => {
        if (theme === "default") root.removeAttribute("data-wonder");
        else root.setAttribute("data-wonder", theme === "lavender-clinic" ? "lavender-clinic" : theme);
      });
    };
    apply();
    // re-apply shortly after mount — the welcome overlay may not exist yet
    const t = setTimeout(apply, 60);
    return () => clearTimeout(t);
  }, [theme]);

  const setTheme = useCallback((t: WonderTheme) => {
    setThemeState(t);
    wlSet("theme", t);
  }, []);

  const setVibe = useCallback((v: SkyVibe) => {
    setVibeState(v);
    wlSet("vibe", v);
  }, []);

  const setPomodoro = useCallback((p: PomodoroState) => setPomodoroState(p), []);

  const addCoins = useCallback((n: number) => {
    setCoins((c) => {
      const next = c + n;
      wlSet("coins", { coins: next, earnedOn: pktDay(), spentTotal: 0 });
      return next;
    });
  }, []);

  const spendCoins = useCallback((n: number) => {
    let ok = false;
    setCoins((c) => {
      if (c < n) return c;
      ok = true;
      const next = c - n;
      wlSet("coins", { coins: next, earnedOn: pktDay(), spentTotal: 0 });
      return next;
    });
    return ok;
  }, []);

  const celebrate = useCallback((flavor: "confetti" | "hearts" | "stars" = "confetti") => {
    const id = ++burstId.current;
    setBursts((b) => [...b, { id, flavor }]);
    setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 2400);
  }, []);

  const focusMode = pomodoro.running && !!pomodoro.endsAt && pomodoro.endsAt > Date.now();

  const value = useMemo(
    () => ({ theme, setTheme, vibe, setVibe, pomodoro, setPomodoro, coins, addCoins, spendCoins, celebrate, focusMode }),
    [theme, setTheme, vibe, setVibe, pomodoro, setPomodoro, coins, addCoins, spendCoins, celebrate, focusMode]
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {decorations && (
        <>
          <SkyLayer vibe={vibe} />
          <Prism />
        </>
      )}
      <Bursts bursts={bursts} />
    </Ctx.Provider>
  );
}

// ---------------- ambient sky across the whole dashboard ----------------

function SkyLayer({ vibe }: { vibe: SkyVibe }) {
  type Drop =
    | { kind: "rain"; left: string; dur: string; delay: string; h: string }
    | { kind: "snow"; left: string; dur: string; delay: string; size: string }
    | { kind: "star"; top: string; left: string; dur: string; delay: string; size: string }
    | { kind: "petal"; left: string; dur: string; delay: string };

  const drops = useMemo<Drop[]>(() => {
    if (vibe === "rain") return Array.from({ length: 46 }, (_, i): Drop => ({ kind: "rain", left: `${(i * 2.17 + (i % 5) * 1.3) % 100}%`, dur: `${0.9 + ((i * 7) % 10) / 14}s`, delay: `${((i * 13) % 20) / 9}s`, h: `${52 + ((i * 11) % 30)}px` }));
    if (vibe === "snow") return Array.from({ length: 38 }, (_, i): Drop => ({ kind: "snow", left: `${(i * 2.63 + (i % 7) * 1.1) % 100}%`, dur: `${7 + ((i * 13) % 40) / 6}s`, delay: `${((i * 17) % 30) / 4}s`, size: `${4 + ((i * 5) % 5)}px` }));
    if (vibe === "night") return Array.from({ length: 60 }, (_, i): Drop => ({ kind: "star", top: `${(i * 1.61) % 100}%`, left: `${(i * 2.31 + 3) % 100}%`, dur: `${2.2 + ((i * 7) % 18) / 5}s`, delay: `${((i * 11) % 30) / 5}s`, size: `${2 + ((i * 3) % 3)}px` }));
    if (vibe === "sunset") return Array.from({ length: 14 }, (_, i): Drop => ({ kind: "petal", left: `${(i * 7.3 + 2) % 100}%`, dur: `${9 + ((i * 7) % 12) / 3}s`, delay: `${((i * 13) % 20) / 3}s` }));
    return [];
  }, [vibe]);

  if (vibe === "none") return null;

  return (
    <div className="sky-layer" aria-hidden>
      {vibe === "sunset" && (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 46% at 50% 104%, rgba(253,186,116,0.24), transparent 70%), radial-gradient(ellipse 60% 40% at 78% 92%, rgba(244,114,182,0.14), transparent 66%)",
          }}
        />
      )}
      {drops.map((d, i) => {
        if (d.kind === "star")
          return <span key={i} className="sky-star" style={{ top: d.top, left: d.left, width: d.size, height: d.size, animationDuration: d.dur, animationDelay: d.delay }} />;
        if (d.kind === "rain")
          return <span key={i} className="sky-raindrop" style={{ left: d.left, height: d.h, animationDuration: d.dur, animationDelay: d.delay }} />;
        if (d.kind === "snow")
          return <span key={i} className="sky-snow" style={{ left: d.left, width: d.size, height: d.size, animationDuration: d.dur, animationDelay: d.delay }} />;
        return (
          <span key={i} className="sky-petal" style={{ left: d.left, animationDuration: d.dur, animationDelay: d.delay }}>
            <span className="block h-3 w-2.5 rounded-[70%_30%_70%_30%] bg-orange-200/70" />
          </span>
        );
      })}
    </div>
  );
}

// ---------------- sun-catcher prism — rainbow beams follow the cursor ----------------

function Prism() {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const raf = useRef(0);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(() => setPos({ x: e.clientX, y: e.clientY }));
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf.current);
    };
  }, []);

  // the crystal hangs from the top bar; beams fan out from it toward the cursor
  const hx = typeof window === "undefined" ? 260 : Math.max(180, Math.min(window.innerWidth - 40, 300));
  const hy = 56;
  const dx = pos ? pos.x - hx : 240;
  const dy = pos ? Math.max(120, pos.y - hy) : 380;
  const baseAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const length = Math.min(Math.hypot(dx, dy), 560) + 120;
  const beams = [
    { a: baseAngle - 9, w: 120, c: "linear-gradient(90deg, rgba(244,114,182,0.5), transparent)" },
    { a: baseAngle - 3, w: 160, c: "linear-gradient(90deg, rgba(253,186,116,0.5), transparent)" },
    { a: baseAngle + 3, w: 150, c: "linear-gradient(90deg, rgba(196,181,253,0.55), transparent)" },
    { a: baseAngle + 9, w: 110, c: "linear-gradient(90deg, rgba(134,239,172,0.4), transparent)" },
  ];

  return (
    <>
      <div
        className="pointer-events-none fixed z-[65] hidden md:block"
        style={{ left: hx, top: 0 }}
        aria-hidden
      >
        {/* the chain */}
        <div className="mx-auto h-6 w-px bg-gradient-to-b from-pink-200 to-violet-300" />
        {/* the crystal */}
        <motion.div
          animate={{ rotate: [-2.5, 2.5, -2.5] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          className="relative -ml-[13px] h-[26px] w-[26px]"
          style={{
            clipPath: "polygon(50% 0%, 100% 38%, 78% 100%, 22% 100%, 0% 38%)",
            background: "linear-gradient(160deg, #fbcfe8 0%, #e9d5ff 40%, #bfdbfe 100%)",
            boxShadow: "0 4px 14px rgba(168,85,247,0.35), inset 0 1px 0 rgba(255,255,255,0.8)",
          }}
        />
      </div>
      {/* refracted beams (desktop, pointer-driven) */}
      {pos &&
        beams.map((b, i) => (
          <span
            key={i}
            className="prism-beam hidden md:block"
            style={{
              left: hx,
              top: hy,
              width: length,
              background: b.c,
              transform: `rotate(${b.a}deg)`,
            }}
          />
        ))}
    </>
  );
}

// ---------------- celebration bursts ----------------

function Bursts({ bursts }: { bursts: { id: number; flavor: "confetti" | "hearts" | "stars" }[] }) {
  return (
    <AnimatePresence>
      {bursts.map((b) => (
        <BurstPieces key={b.id} flavor={b.flavor} />
      ))}
    </AnimatePresence>
  );
}

function BurstPieces({ flavor }: { flavor: "confetti" | "hearts" | "stars" }) {
  const pieces = useMemo(() => {
    const n = flavor === "confetti" ? 34 : 22;
    return Array.from({ length: n }, (_, i) => {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const dist = 120 + Math.random() * 210;
      return {
        bx: `${Math.cos(ang) * dist}px`,
        by: `${Math.sin(ang) * dist - 90}px`,
        br: `${Math.random() * 720 - 360}deg`,
        left: `${28 + Math.random() * 44}%`,
        top: `${30 + Math.random() * 26}%`,
        w: 7 + Math.random() * 7,
        h: 9 + Math.random() * 9,
        c: BURST_COLORS[i % BURST_COLORS.length],
        dur: `${1.5 + Math.random() * 0.9}s`,
        emoji: flavor === "hearts" ? (i % 2 ? "💗" : "💖") : flavor === "stars" ? (i % 2 ? "✨" : "⭐") : null,
      };
    });
  }, [flavor]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[80] overflow-hidden" aria-hidden>
      {pieces.map((p, i) =>
        p.emoji ? (
          <span
            key={i}
            className="burst-piece"
            style={{
              left: p.left,
              top: p.top,
              fontSize: p.w + 8,
              "--bx": p.bx,
              "--by": p.by,
              "--br": p.br,
              animation: `burst-fly ${p.dur} cubic-bezier(0.2, 0.7, 0.4, 1) forwards`,
            } as React.CSSProperties}
          >
            {p.emoji}
          </span>
        ) : (
          <span
            key={i}
            className="burst-piece"
            style={{
              left: p.left,
              top: p.top,
              width: p.w,
              height: p.h,
              background: p.c,
              "--bx": p.bx,
              "--by": p.by,
              "--br": p.br,
              animation: `burst-fly ${p.dur} cubic-bezier(0.2, 0.7, 0.4, 1) forwards`,
            } as React.CSSProperties}
          />
        )
      )}
    </div>
  );
}
