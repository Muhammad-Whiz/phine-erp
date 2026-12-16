"use client";

// ============================================================
// WONDERLAND — CARE WING
// Focus Café timer · ECG pulse monitor · Dr. Kittu's Vibe
// Checkup · pastel Pillbox · Focus Café soundscapes ·
// First-Aid corner · Hydration watering can + garden.
// ============================================================

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bandage, Bell, Coffee, Heart, Pause, Play, Pill, RotateCcw, Stethoscope, Volume2 } from "lucide-react";
import { useWonder } from "@/components/erp/wonderland-core";
import { chimeBell, chimePop, chimeQuest, setSoundscape, stopAllSoundscapes, type Soundscape } from "@/lib/wonder-audio";
import { BANDAGES, FRIDGE_TREATS, PILL_META, RX_MENU, wlGet, wlSet, type PillDay, type PillWeek } from "@/lib/wonderland";

const CARD = "wl-card p-5";

export function CardTitle({ emoji, title, sub }: { emoji: string; title: string; sub?: string }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h3 className="flex items-center gap-2 text-[13.5px] font-bold text-[#3f2d63]">
          <span className="text-base" aria-hidden>{emoji}</span> {title}
        </h3>
        {sub && <p className="mt-0.5 text-[10.5px] font-medium text-[#a79ec4]">{sub}</p>}
      </div>
    </div>
  );
}

// ============================================================
// FOCUS POMODORO — barista order ticket café timer
// ============================================================

export function CafeTimer() {
  const { pomodoro, setPomodoro, addCoins, celebrate } = useWonder();
  const [remaining, setRemaining] = useState(0);
  const [brewed, setBrewed] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      const saved = wlGet<{ brewed: number }>("pomodoro", { brewed: 0 });
      setBrewed(saved.brewed);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!pomodoro.running || !pomodoro.endsAt) {
      const z = setTimeout(() => setRemaining(0), 0);
      return () => clearTimeout(z);
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((pomodoro.endsAt! - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        setPomodoro({ running: false, endsAt: null, label: pomodoro.label });
        chimeBell();
        addCoins(2);
        setBrewed((b) => {
          const nb = b + 1;
          wlSet("pomodoro", { brewed: nb });
          return nb;
        });
        celebrate("confetti");
      }
    };
    tick();
    const i = setInterval(tick, 1000);
    return () => {
      clearInterval(i);
    };
  }, [pomodoro, setPomodoro, addCoins, celebrate]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const total = 25 * 60;
  const progress = remaining > 0 ? 1 - remaining / total : 0;
  const orderRef = `WL-${String(brewed + 1).padStart(2, "0")}`;

  const start = () => {
    chimeQuest();
    setPomodoro({ running: true, endsAt: Date.now() + total * 1000, label: "Focus sprint" });
  };
  const stop = () => setPomodoro({ running: false, endsAt: null, label: "Focus sprint" });

  return (
    <div className={CARD}>
      <CardTitle emoji="☕" title="Focus Café Timer" sub={pomodoro.running ? "Kittu put on her headphones — brewing…" : "A 25-minute barista sprint"} />
      {/* order ticket */}
      <div className="rounded-2xl border border-dashed border-pink-300/70 bg-gradient-to-br from-[#fff8f0] to-[#fff0f6] px-4 py-4">
        <div className="flex items-center justify-between font-mono text-[9px] font-bold tracking-[0.22em] text-pink-500">
          <span>PINE HILLS CAFÉ · ORDER {orderRef}</span>
          <span>{pomodoro.running ? "BREWING" : "READY TO BREW"}</span>
        </div>
        <div className="mt-2 flex items-end justify-between">
          <p className="text-[15px] font-bold text-[#3f2d63]">1× Deep-Work Espresso</p>
          <p className={`money-figure text-2xl font-black ${pomodoro.running ? "text-pink-600" : "text-[#6b5f8c]"}`} suppressHydrationWarning>
            {pomodoro.running ? `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}` : "25:00"}
          </p>
        </div>
        {/* brew progress */}
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/80 shadow-inner">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-amber-300 via-pink-400 to-violet-400"
            animate={{ width: `${Math.round(progress * 100)}%` }}
            transition={{ ease: "linear", duration: 0.9 }}
          />
        </div>
        <div className="mt-1 flex justify-between font-mono text-[8.5px] tracking-widest text-[#a79ec4]">
          <span>BEANS</span>
          <span>CREMA</span>
          <span>SERVED 🛎️</span>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        {pomodoro.running ? (
          <button onClick={stop} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-white text-[13px] font-semibold text-[#3f2d63] shadow-sm ring-1 ring-pink-200 transition hover:bg-pink-50">
            <Pause className="h-4 w-4" /> Pause the brew
          </button>
        ) : (
          <button onClick={start} className="kittu-btn flex h-10 flex-1 items-center justify-center gap-2 rounded-full text-[13px] font-semibold text-white">
            <Play className="h-4 w-4" /> Start brewing
          </button>
        )}
        <span className="flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200" title="Cups brewed">
          <Coffee className="h-3.5 w-3.5" /> {brewed}
        </span>
      </div>
      {pomodoro.running && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-[11px] font-semibold text-violet-600">
          <span className="relative flex h-2 w-2"><span className="absolute h-full w-full animate-ping rounded-full bg-violet-400 opacity-70" /><span className="relative h-2 w-2 rounded-full bg-violet-500" /></span>
          Kittu is wearing her headphones until the bell rings — the ECG below knows.
        </div>
      )}
    </div>
  );
}

// ============================================================
// ECG PULSE — mood wave monitor
// ============================================================

export function PulseMonitor() {
  const { focusMode, pomodoro } = useWonder();
  const [hearts, setHearts] = useState<{ id: number; left: number }[]>([]);
  const idRef = useRef(0);

  // hearts float out faster during focus
  useEffect(() => {
    if (!focusMode) {
      const z = setTimeout(() => setHearts([]), 0);
      return () => clearTimeout(z);
    }
    const i = setInterval(() => {
      const id = ++idRef.current;
      setHearts((h) => [...h.slice(-6), { id, left: 12 + Math.random() * 76 }]);
    }, 700);
    return () => clearInterval(i);
  }, [focusMode]);

  const bpm = focusMode ? 118 : 64;
  const restSecs = pomodoro.running ? "brewing" : "resting";

  return (
    <div className={CARD}>
      <CardTitle emoji="💗" title="Pulse Monitor" sub={focusMode ? "Focus mode — heart racing happily" : "Calm, sleepy wave"} />
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#fff5f8] to-[#fdf4ff] px-3 py-4 ring-1 ring-pink-100">
        {/* grid backdrop */}
        <div
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "linear-gradient(rgba(244,114,182,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(244,114,182,0.07) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
          aria-hidden
        />
        <svg viewBox="0 0 320 80" className="relative h-[76px] w-full" aria-hidden>
          <path
            className={`ecg-path ${focusMode ? "ecg-fast" : ""}`}
            d="M0,40 L48,40 L58,40 L64,26 L70,54 L76,14 L82,58 L88,40 L96,40 L150,40 L160,40 L166,26 L172,54 L178,14 L184,58 L190,40 L198,40 L252,40 L262,40 L268,26 L274,54 L280,14 L286,58 L292,40 L320,40"
            fill="none"
            stroke={focusMode ? "#ec4899" : "#c4b5fd"}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        <span className="ecg-heart absolute left-3 top-3" aria-hidden>
          <Heart className={`h-5 w-5 fill-pink-500 text-pink-500 ${focusMode ? "" : "opacity-70"}`} />
        </span>
        <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 font-mono text-[9.5px] font-bold tracking-widest text-pink-600 ring-1 ring-pink-200">
          {bpm} BPM · {restSecs.toUpperCase()}
        </span>
        {/* floating hearts during focus */}
        {hearts.map((h) => (
          <span key={h.id} className="float-heart absolute bottom-2 text-sm" style={{ left: `${h.left}%` }} aria-hidden>
            💗
          </span>
        ))}
      </div>
      <p className="mt-3 text-[10.5px] font-medium text-[#a79ec4]">
        {focusMode
          ? "The little heart bounces faster while the café timer brews — tiny hearts float out with it."
          : "Start the Focus Café timer and watch the wave wake up."}
      </p>
    </div>
  );
}

// ============================================================
// DR. KITTU'S VIBE CHECKUP — prescription slip
// ============================================================

interface RxSlip {
  id: number;
  tired: number;
  stressed: number;
  drink: string;
  music: string;
  rest: string;
  treat: string;
  vetNote: string;
}

export function VibeCheckup() {
  const { celebrate } = useWonder();
  const [stage, setStage] = useState<"idle" | "quiz" | "result">("idle");
  const [tired, setTired] = useState(2);
  const [stressed, setStressed] = useState(2);
  const [slip, setSlip] = useState<RxSlip | null>(null);

  const pick = (arr: string[], seed: number) => arr[seed % arr.length];
  const vetNote = tired >= 4 && stressed >= 4
    ? "Diagnosis: full cup, full mind. Prescribed: the coziest corner of the house."
    : tired >= 4
      ? "Diagnosis: battery at 12%. Prescribed: soft blanket protocol."
      : stressed >= 4
        ? "Diagnosis: too many tabs open in the mind. Prescribed: one-tab living."
        : "Diagnosis: sparkling, with a mild case of cuteness overload.";

  const startQuiz = () => {
    chimePop();
    setStage("quiz");
  };

  const printRx = () => {
    chimeBell();
    setSlip({
      id: Date.now(),
      tired,
      stressed,
      drink: pick(RX_MENU.drink, tired * 2 + stressed),
      music: pick(RX_MENU.music, stressed + tired),
      rest: pick(RX_MENU.rest, tired + stressed * 2),
      treat: pick(RX_MENU.treat, tired * 3 + stressed),
      vetNote,
    });
    setStage("result");
    celebrate("hearts");
  };

  const scale = (label: string, value: number, set: (n: number) => void) => (
    <div className="mb-4">
      <p className="mb-2 text-[12px] font-bold text-[#3f2d63]">{label}</p>
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            onClick={() => { chimePop(); set(n); }}
            className={`h-9 flex-1 rounded-full text-[12px] font-bold transition ${n === value ? "kittu-btn text-white" : "bg-white text-[#8d80b3] ring-1 ring-pink-200 hover:bg-pink-50"}`}
            aria-pressed={n === value}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className={CARD}>
      <CardTitle emoji="🩺" title="Dr. Kittu's Vibe Checkup" sub="A tiny clinic for tired hearts" />
      <AnimatePresence mode="wait">
        {stage === "idle" && (
          <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
            <img src="/kittu/kittu-doctor.png" alt="Dr. Kittu with stethoscope and head mirror" className="kittu-float h-28 w-28 rounded-3xl object-cover shadow-[0_16px_36px_-12px_rgba(236,72,153,0.45)]" />
            <p className="mt-3 text-center text-[12px] font-medium text-[#6b5f8c]">Say ahhh — tell the doctor how today feels.</p>
            <button onClick={startQuiz} className="kittu-btn mt-3 flex h-10 items-center gap-2 rounded-full px-6 text-[13px] font-semibold text-white">
              <Stethoscope className="h-4 w-4" /> Start checkup
            </button>
          </motion.div>
        )}
        {stage === "quiz" && (
          <motion.div key="quiz" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            {scale("How tired? 🥱", tired, setTired)}
            {scale("How stressed? 😖", stressed, setStressed)}
            <button onClick={printRx} className="kittu-btn mt-1 flex h-10 w-full items-center justify-center gap-2 rounded-full text-[13px] font-semibold text-white">
              <Bell className="h-4 w-4" /> Print prescription
            </button>
          </motion.div>
        )}
        {stage === "result" && slip && (
          <motion.div key={`rx-${slip.id}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="rx-slip rounded-2xl border border-pink-200 bg-gradient-to-br from-white to-[#fff7fb] px-4 py-4 shadow-inner">
              <div className="flex items-center justify-between border-b border-dashed border-pink-200 pb-2">
                <p className="font-mono text-[9px] font-bold tracking-[0.2em] text-pink-500">PINE HILLS CUTIE CLINIC · Rx</p>
                <p className="font-mono text-[9px] text-[#a79ec4]">{new Date(slip.id).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
              </div>
              <p className="mt-2 text-[11.5px] font-semibold italic text-[#6b5f8c]">{slip.vetNote}</p>
              <ul className="mt-2.5 space-y-1.5">
                {[
                  ["☕", slip.drink],
                  ["🎧", slip.music],
                  ["🛋️", slip.rest],
                  ["🍬", slip.treat],
                ].map(([e, line]) => (
                  <li key={line} className="flex items-center gap-2 text-[12.5px] font-semibold text-[#3f2d63]">
                    <span aria-hidden>{e}</span>
                    <span className="font-mono text-[10px] text-pink-400">Rx:</span> {line}
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-dashed border-pink-200 pt-2 text-right font-mono text-[10px] font-bold text-pink-500">
                — Dr. Kittu 🩺 purr-stamped
              </p>
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={() => setStage("idle")} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-[12px] font-semibold text-[#6b5f8c] ring-1 ring-pink-200 transition hover:bg-pink-50">
                <RotateCcw className="h-3.5 w-3.5" /> Check again
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ============================================================
// PILLBOX — 7-day rainbow habit dispenser
// ============================================================

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function weekKey(): string {
  const d = new Date(Date.now() + 5 * 3600_000);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  const monday = new Date(d.getTime() - day * 86400000);
  return monday.toISOString().slice(0, 10);
}

export function Pillbox() {
  const [week, setWeek] = useState<PillWeek>({});
  const [openDay, setOpenDay] = useState<number | null>(null);
  const todayIdx = ((new Date(Date.now() + 5 * 3600_000).getUTCDay() + 6) % 7);
  const key = weekKey();

  useEffect(() => {
    const t = setTimeout(() => setWeek(wlGet<PillWeek>("pillweek", {})), 0);
    return () => clearTimeout(t);
  }, []);

  const save = (w: PillWeek) => {
    setWeek(w);
    wlSet("pillweek", w);
  };

  const today = week[key] ?? { water: false, vitamin: false, eyes: false, stretch: false };

  const takePill = (slot: keyof PillDay) => {
    if (today[slot]) return;
    chimePop();
    save({ ...week, [key]: { ...today, [slot]: true } });
  };

  return (
    <div className={CARD}>
      <CardTitle emoji="💊" title="Pastel Pillbox" sub="Water · vitamins · eye breaks · stretches" />
      <div className="rounded-2xl bg-gradient-to-br from-white to-[#fdf2f8] p-3 ring-1 ring-pink-100">
        {/* 7-day rainbow tray */}
        <div className="flex overflow-hidden rounded-xl shadow-inner">
          {DAYS.map((d, i) => {
            const isToday = i === todayIdx;
            return (
              <button
                key={d}
                onClick={() => { setOpenDay(openDay === i ? null : i); chimePop(); }}
                className={`pillbox-day flex flex-1 flex-col items-center gap-1 px-1 py-2 ${openDay === i ? "active" : ""}`}
                style={{ background: `hsl(${190 + i * 22} 90% ${isToday ? 88 : 94}%)`, borderRight: i < 6 ? "1px solid rgba(255,255,255,0.9)" : "none" }}
                aria-label={`${d}${isToday ? " (today)" : ""}`}
              >
                <span className="text-[8.5px] font-bold tracking-wide text-[#3f2d63]/70">{d}</span>
                <span className={`h-1.5 w-1.5 rounded-full ${isToday ? "bg-pink-500" : "bg-white/80"}`} />
              </button>
            );
          })}
        </div>
        {/* today's capsules */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {PILL_META.map((m) => {
            const taken = today[m.key as keyof PillDay];
            return (
              <button
                key={m.key}
                onClick={() => takePill(m.key as keyof PillDay)}
                className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left transition ${taken ? "bg-emerald-50 ring-1 ring-emerald-200" : "bg-white ring-1 ring-pink-200 hover:bg-pink-50"}`}
                aria-pressed={taken}
              >
                <span
                  className="capsule"
                  style={taken ? { opacity: 0.35 } : undefined}
                  aria-hidden
                >
                  <span className="capsule-half-l" style={{ background: m.color }} />
                  <span className="capsule-half-r" style={{ background: "rgba(255,255,255,0.9)" }} />
                </span>
                <span className="min-w-0">
                  <span className={`block truncate text-[11.5px] font-bold ${taken ? "text-emerald-700" : "text-[#3f2d63]"}`}>{m.label}</span>
                  <span className="block text-[9px] font-medium text-[#a79ec4]">{taken ? "taken today ✓" : "tap to take"}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[10.5px] font-medium text-[#a79ec4]">
        <Pill className="h-3.5 w-3.5" /> Candy capsules, zero medicine. The lids click.
      </p>
    </div>
  );
}

// ============================================================
// FOCUS CAFÉ SOUNDSCAPES — ambient mixer
// ============================================================

const SCENES: { key: Soundscape; label: string; emoji: string; hint: string }[] = [
  { key: "rain", label: "Soft rain", emoji: "🌧️", hint: "on greenhouse glass" },
  { key: "cafe", label: "Café murmur", emoji: "☕", hint: "cozy coffee chatter" },
  { key: "vinyl", label: "Vinyl crackle", emoji: "🎚️", hint: "gentle record warmth" },
  { key: "thunder", label: "Distant thunder", emoji: "⛈️", hint: "far away, safe inside" },
];

export function SoundscapeMixer() {
  const [vols, setVols] = useState<Record<Soundscape, number>>({ rain: 0, cafe: 0, vinyl: 0, thunder: 0 });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setVols(wlGet<Record<Soundscape, number>>("mixer", { rain: 0, cafe: 0, vinyl: 0, thunder: 0 }));
      setHydrated(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const setVol = (k: Soundscape, v: number) => {
    const next = { ...vols, [k]: v };
    setVols(next);
    wlSet("mixer", next);
    setSoundscape(k, v);
  };

  const anyOn = Object.values(vols).some((v) => v > 0);
  const totalActive = Object.values(vols).filter((v) => v > 0).length;

  return (
    <div className={CARD}>
      <CardTitle emoji="🎚️" title="Focus Café Soundscapes" sub={totalActive > 0 ? `${totalActive} scene${totalActive > 1 ? "s" : ""} mixing` : "Mix your flow atmosphere"} />
      <div className="space-y-3">
        {SCENES.map((s) => (
          <div key={s.key} className="flex items-center gap-3">
            <span className="text-lg" aria-hidden>{s.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold text-[#3f2d63]">{s.label}</p>
              <p className="text-[9.5px] font-medium text-[#a79ec4]">{s.hint}</p>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              value={hydrated ? vols[s.key] : 0}
              onChange={(e) => setVol(s.key, Number(e.target.value))}
              className="wl-range w-28"
              aria-label={`${s.label} volume`}
            />
            <span className="w-8 text-right font-mono text-[9px] font-bold text-[#8d80b3]">{vols[s.key]}</span>
          </div>
        ))}
      </div>
      {anyOn && (
        <button
          onClick={() => {
            stopAllSoundscapes();
            const next = { rain: 0, cafe: 0, vinyl: 0, thunder: 0 };
            setVols(next);
            wlSet("mixer", next);
          }}
          className="mt-4 flex h-9 w-full items-center justify-center gap-2 rounded-full bg-white text-[12px] font-semibold text-[#6b5f8c] ring-1 ring-pink-200 transition hover:bg-pink-50"
        >
          <Volume2 className="h-3.5 w-3.5" /> Silence the café
        </button>
      )}
      <p className="mt-3 text-[10.5px] font-medium text-[#a79ec4]">Every sound is synthesized live — no files, pure atmosphere.</p>
    </div>
  );
}

// ============================================================
// FIRST-AID STRESS RELIEF — band-aids + bubble wrap
// ============================================================

export function FirstAidCorner() {
  const [stuck, setStuck] = useState<{ id: number; x: number; y: number; emoji: string; tint: string; rot: number }[]>([]);
  const [popped, setPopped] = useState<Set<number>>(new Set());
  const [relief, setRelief] = useState(0);
  const idRef = useRef(0);

  const bubbles = useMemo(() => Array.from({ length: 48 }, (_, i) => ({ id: i, size: 26 + ((i * 7) % 12) })), []);

  const pop = (id: number) => {
    if (popped.has(id)) return;
    chimePop();
    const next = new Set(popped);
    next.add(id);
    setPopped(next);
    setRelief((r) => Math.min(100, Math.round((next.size / bubbles.length) * 100)));
  };

  const stickBandage = (emoji: string, tint: string) => {
    chimePop();
    setStuck((s) => [...s, { id: ++idRef.current, x: 18 + Math.random() * 58, y: 16 + Math.random() * 52, emoji, tint, rot: Math.random() * 70 - 35 }]);
    setRelief((r) => Math.min(100, r + 8));
  };

  const reset = () => {
    setPopped(new Set());
    setStuck([]);
    setRelief(0);
    chimeQuest();
  };

  return (
    <div className={CARD}>
      <CardTitle emoji="🩹" title="First-Aid Stress Corner" sub="For rough days — stick plasters, pop bubbles" />
      {/* the little patient */}
      <div className="relative mx-auto h-36 w-36">
        <img src="/kittu/kittu-companion.png" alt="Little Kittu waiting for plasters" className="kittu-float h-32 w-32 rounded-full object-cover ring-4 ring-white shadow-[0_14px_30px_-12px_rgba(236,72,153,0.4)]" />
        {stuck.map((b) => (
          <span
            key={b.id}
            className="absolute flex h-7 w-11 items-center justify-center rounded-md text-[13px] shadow-md"
            style={{ left: `${b.x}%`, top: `${b.y}%`, background: b.tint, transform: `rotate(${b.rot}deg)` }}
          >
            {b.emoji}
          </span>
        ))}
      </div>
      {/* bandage picker */}
      <div className="mt-3 flex justify-center gap-2">
        {BANDAGES.map((b) => (
          <button key={b.name} onClick={() => stickBandage(b.emoji, b.tint)} className="flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[11px] font-bold text-[#3f2d63] ring-1 ring-pink-200 transition hover:-translate-y-0.5 hover:bg-pink-50" aria-label={`Stick ${b.name}`}>
            <Bandage className="h-3.5 w-3.5 text-pink-400" /> {b.emoji}
          </button>
        ))}
      </div>
      {/* bubble wrap */}
      <div className="mt-3 grid grid-cols-8 gap-1.5 rounded-2xl bg-gradient-to-br from-[#fdf4ff] to-[#eff6ff] p-3">
        {bubbles.map((b) => (
          <button
            key={b.id}
            onClick={() => pop(b.id)}
            className="relative rounded-full transition"
            style={{
              height: b.size,
              background: popped.has(b.id)
                ? "radial-gradient(circle at 35% 35%, #f8fafc, #e2e8f0)"
                : "radial-gradient(circle at 35% 30%, #ffffff 0%, #fbcfe8 45%, #f9a8d4 100%)",
              boxShadow: popped.has(b.id) ? "inset 0 2px 5px rgba(100,116,139,0.3)" : "0 2px 5px rgba(236,72,153,0.3), inset 0 1px 2px rgba(255,255,255,0.9)",
            }}
            aria-label={popped.has(b.id) ? "popped" : "pop bubble"}
          />
        ))}
      </div>
      {/* relief meter */}
      <div className="mt-3 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-pink-100">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-pink-400 to-violet-400" animate={{ width: `${relief}%` }} />
        </div>
        <span className="font-mono text-[10px] font-bold text-pink-600">{relief}% RELIEF</span>
        <button onClick={reset} className="rounded-full bg-white px-3 py-1.5 text-[10.5px] font-bold text-[#6b5f8c] ring-1 ring-pink-200 hover:bg-pink-50">
          New wrap
        </button>
      </div>
    </div>
  );
}

// ============================================================
// POCKET FRIDGE — snack bar (pure joy feeding)
// ============================================================

export function PocketFridge() {
  const [open, setOpen] = useState(false);
  const [munch, setMunch] = useState<string | null>(null);
  const [treatsGiven, setTreatsGiven] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setTreatsGiven(wlGet<{ n: number }>("treats", { n: 0 }).n), 0);
    return () => clearTimeout(t);
  }, []);

  const feed = (t: { emoji: string; name: string }) => {
    chimePop();
    setMunch(t.emoji);
    setTimeout(() => setMunch(null), 900);
    const n = treatsGiven + 1;
    setTreatsGiven(n);
    wlSet("treats", { n });
  };

  return (
    <div className={CARD}>
      <CardTitle emoji="🧊" title="Pocket Fridge" sub="Tiny treats for a very good cat" />
      <div className={`relative mx-auto flex h-44 w-40 flex-col items-center justify-end overflow-hidden rounded-2xl bg-gradient-to-b from-[#e0f2fe] to-[#f0f9ff] ring-2 ring-white shadow-inner ${open ? "fridge-open" : ""}`}>
        {/* interior shelf */}
        <div className="relative z-0 grid w-full grid-cols-4 gap-1.5 px-3 pb-3">
          {FRIDGE_TREATS.map((t) => (
            <button
              key={t.name}
              onClick={() => open && feed(t)}
              className="flex h-8 items-center justify-center rounded-lg bg-white/80 text-lg transition hover:scale-110 hover:bg-white"
              title={t.name}
              aria-label={`Feed ${t.name}`}
            >
              {t.emoji}
            </button>
          ))}
        </div>
        {/* the pet */}
        <div className="relative z-0 pb-2">
          <img src="/kittu/pet/stage-baby.png" alt="Mochi waiting for treats" className={`h-16 w-16 rounded-2xl object-cover ${munch ? "munching" : ""}`} />
          {munch && (
            <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: -6 }} className="absolute -top-5 left-1/2 -translate-x-1/2 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-pink-600 shadow">
              nom nom {munch}
            </motion.span>
          )}
        </div>
        {/* the door */}
        <button
          onClick={() => { setOpen(!open); chimePop(); }}
          className="fridge-door absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl bg-gradient-to-b from-white to-[#f0f9ff] ring-2 ring-sky-100"
          style={{ boxShadow: open ? "6px 0 16px rgba(148,163,184,0.4)" : "0 8px 22px rgba(148,163,184,0.35)" }}
          aria-expanded={open}
          aria-label="Open or close the fridge"
        >
          <span className="absolute right-2 top-1/2 h-8 w-1.5 -translate-y-1/2 rounded-full bg-gradient-to-b from-pink-300 to-pink-400 shadow" aria-hidden />
          <span className="text-3xl" aria-hidden>🧊</span>
          <span className="mt-1 text-[10.5px] font-bold tracking-widest text-[#6b5f8c]">{open ? "CLOSING…" : "TAP TO OPEN"}</span>
          <span className="mt-1 rounded-full bg-pink-50 px-2 py-0.5 font-mono text-[8.5px] font-bold text-pink-500">{treatsGiven} TREATS SERVED</span>
        </button>
      </div>
      <p className="mt-3 text-center text-[10.5px] font-medium text-[#a79ec4]">Open the fridge, tap a treat, watch the munch.</p>
    </div>
  );
}

// ============================================================
// WATERING CAN — hydration garden
// ============================================================

export function HydrationGarden() {
  const [glasses, setGlasses] = useState(0);
  const [pouring, setPouring] = useState(false);
  const goal = 8;
  const blooms = Math.floor(glasses / 2);

  useEffect(() => {
    const t = setTimeout(() => setGlasses(wlGet<{ n: number }>("water", { n: 0 }).n), 0);
    return () => clearTimeout(t);
  }, []);

  const pour = () => {
    if (glasses >= goal || pouring) return;
    chimePop();
    setPouring(true);
    setTimeout(() => setPouring(false), 700);
    const n = glasses + 1;
    setGlasses(n);
    wlSet("water", { n });
    if (n === goal) {
      setTimeout(() => chimeBell(), 400);
    }
  };

  return (
    <div className={CARD}>
      <CardTitle emoji="🚿" title="Watering Can" sub={`${glasses}/${goal} glasses — every glass greens the garden`} />
      <div className="relative flex h-40 items-end justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#f0fdf4] to-[#ecfdf5] ring-1 ring-emerald-100">
        {/* garden patch */}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-center gap-3 pb-3">
          {Array.from({ length: goal / 2 }, (_, i) => (
            <div key={i} className="flex flex-col items-center">
              <motion.span
                animate={blooms > i ? { scale: 1, opacity: 1 } : { scale: 0.5, opacity: 0.3 }}
                className="text-2xl"
                aria-hidden
              >
                {blooms > i ? ["🌸", "🌷", "🌼", "🌺"][i % 4] : "🌱"}
              </motion.span>
              <span className="h-3 w-3 rounded-full bg-emerald-700/20" aria-hidden />
            </div>
          ))}
        </div>
        {/* the can + pour */}
        <button
          onClick={pour}
          className="kittu-float-slow absolute left-4 top-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-2xl shadow-md ring-1 ring-emerald-200 transition hover:scale-105"
          aria-label="Pour a glass of water"
        >
          🚿
        </button>
        {pouring && (
          <div className="absolute left-14 top-10" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span key={i} className="water-drop absolute block h-4 w-1 rounded-full bg-sky-300" style={{ left: i * 5, animationDelay: `${i * 0.1}s` }} />
            ))}
          </div>
        )}
        <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 font-mono text-[9.5px] font-bold tracking-widest text-emerald-700 ring-1 ring-emerald-200">
          {blooms}/{goal / 2} BLOOMS
        </span>
      </div>
      <p className="mt-3 text-[10.5px] font-medium text-[#a79ec4]">
        {glasses === 0
          ? "Tap the can — the garden grows greener with every glass."
          : glasses >= goal
            ? "Fully watered! The flowers are showing off for you. 🌸"
            : `${goal - glasses} more glass${goal - glasses > 1 ? "es" : ""} until the garden fully blooms.`}
      </p>
    </div>
  );
}
