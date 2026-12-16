"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  Wifi,
  WifiOff,
} from "lucide-react";

/* ============================================================
   PHINE-ERP · V9 — "Alive"
   Samsung-clean split screen: cinematic drive on the left,
   a quiet sign-in on the right, and one living Dynamic Island
   with a pair of dino-robot eyes that dilate, saccade, doze,
   wink and follow your cursor — plus a real accessibility
   drawer (reduce motion · larger text · high contrast).
   ============================================================ */

const VERIFY_STEPS = [
  "Verifying your seal…",
  "Matching the signature…",
  "Brewing your deck…",
];

type IslandState = "idle" | "email" | "password" | "busy" | "error" | "granted";
type EyeMood = "idle" | "curious" | "busy" | "sad" | "happy";
type A11y = { motion: boolean; big: boolean; contrast: boolean };

const DEFAULT_A11Y: A11y = { motion: false, big: false, contrast: false };

const SPRING = { type: "spring" as const, stiffness: 380, damping: 30, mass: 0.9 };

/* blink codes: 0 none · 1 both · 2 left wink · 3 right wink */
const BLINK_NONE = 0;
const BLINK_BOTH = 1;
const BLINK_LEFT = 2;
const BLINK_RIGHT = 3;

/* ------------------------------------------------------------
   THE EYES — glossy dino-robot eyes, V9.
   · LED iris ring glows per mood (emerald / amber / rose)
   · pupils dilate & constrict (curious, sad, pressed, stare)
   · micro-saccades + lazy wander + dozy drift when ignored
   · convergence when the cursor leans in close
   · wink + sparkles on success, squash on blink
   ------------------------------------------------------------ */

const LID_TOP: Record<EyeMood, number> = {
  idle: 0,
  curious: 0.04,
  busy: 0.18,
  sad: 0.52,
  happy: 0,
};
const LID_BOTTOM: Record<EyeMood, number> = {
  idle: 0,
  curious: 0,
  busy: 0.06,
  sad: 0.16,
  happy: 0,
};
/* pupil dilation per mood */
const DILATION: Record<EyeMood, number> = {
  idle: 1,
  curious: 1.26,
  busy: 1.04,
  sad: 0.84,
  happy: 1,
};
/* tracking responsiveness per mood */
const LERP: Record<EyeMood, number> = {
  idle: 0.09,
  curious: 0.16,
  busy: 0.2,
  sad: 0.055,
  happy: 0.12,
};
/* LED iris glow per mood (null = hidden) */
const IRIS: Record<EyeMood, string | null> = {
  idle: "#34d399",
  curious: "#34d399",
  busy: "#ffc72c",
  sad: "#ff6b74",
  happy: null,
};

function RobotEyes({
  mood,
  wide,
  reduced,
}: {
  mood: EyeMood;
  wide: boolean;
  reduced: boolean;
}) {
  const pupilA = useRef<HTMLSpanElement>(null);
  const pupilB = useRef<HTMLSpanElement>(null);
  const moodRef = useRef<EyeMood>(mood);
  const [blink, setBlink] = useState(BLINK_NONE);
  const happy = mood === "happy";

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  // ---- pupil tracking loop (no re-renders) ----
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    let alive = true;
    const pos = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    let dil = 1;
    let lastMove = 0;
    let dartUntil = 0;
    let stareUntil = 0;
    let pressUntil = 0;
    let nextJitterAt = 0;
    const dart = { x: 0, y: 0 };
    const jit = { x: 0, y: 0 };
    const mouse = { x: -1, y: -1 };
    const t0 = performance.now();
    const islandEl = () => document.getElementById("erp-island");

    const onMove = (e: PointerEvent) => {
      lastMove = performance.now();
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      const r = islandEl()?.getBoundingClientRect();
      if (!r) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      target.x = Math.max(-1, Math.min(1, dx / 420));
      target.y = Math.max(-1, Math.min(1, dy / 300));
    };
    const onPress = () => {
      pressUntil = performance.now() + 340;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onPress, { passive: true });

    const loop = (t: number) => {
      if (!alive) return;
      const m = moodRef.current;
      let tx = target.x;
      let ty = target.y;

      if (m === "busy") {
        tx = Math.sin((t - t0) / 240) * 0.85;
        ty = -0.3;
      } else if (m === "sad") {
        tx = 0;
        ty = 0.95;
      } else if (m === "idle" && t - lastMove > 4200) {
        // nobody is moving the mouse — look around on our own
        if (t > dartUntil) {
          dartUntil = t + 2100 + Math.random() * 1800;
          if (Math.random() < 0.22) {
            dart.x = 0; // glance straight at you
            dart.y = -0.08;
            stareUntil = t + 950;
          } else {
            dart.x = (Math.random() - 0.5) * 1.7;
            dart.y = (Math.random() - 0.5) * 0.8;
          }
        }
        tx = dart.x;
        ty = dart.y;
      }

      // micro-saccades — tiny biological jitter
      if (t > nextJitterAt) {
        nextJitterAt = t + 380 + Math.random() * 420;
        jit.x = (Math.random() - 0.5) * 0.34;
        jit.y = (Math.random() - 0.5) * 0.2;
      }

      const lerp = t - lastMove > 9000 && m === "idle" ? 0.05 : LERP[m];
      pos.x += (tx + jit.x - pos.x) * lerp;
      pos.y += (ty + jit.y - pos.y) * lerp;

      // dilation: mood base + stare boost − press squint − doze
      let dilT = DILATION[m];
      if (t < stareUntil) dilT = 1.38;
      if (t < pressUntil) dilT -= 0.32;
      if (t - lastMove > 9000 && m === "idle") dilT = Math.min(dilT, 0.9);
      dil += (dilT - dil) * 0.08;

      // convergence — pupils lean toward each other up close
      let conv = 0;
      const r = islandEl()?.getBoundingClientRect();
      if (r && mouse.x >= 0) {
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dist = Math.hypot(mouse.x - cx, mouse.y - cy);
        conv = Math.max(0, 1 - dist / 260) * 0.7;
      }

      const px = (pos.x * 4.6).toFixed(2);
      const py = (pos.y * 2.5).toFixed(2);
      const tfA = `translate3d(calc(${px}px + ${conv.toFixed(2)}px), ${py}px, 0) scale(${dil.toFixed(3)})`;
      const tfB = `translate3d(calc(${px}px - ${conv.toFixed(2)}px), ${py}px, 0) scale(${dil.toFixed(3)})`;
      if (pupilA.current) pupilA.current.style.transform = tfA;
      if (pupilB.current) pupilB.current.style.transform = tfB;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onPress);
    };
  }, [reduced]);

  // ---- lazy blinking (double-blinks sometimes, dozes when ignored) ----
  useEffect(() => {
    if (reduced || happy) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let closer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      if (!alive) return;
      timer = setTimeout(
        () => {
          if (!alive) return;
          setBlink(BLINK_BOTH);
          closer = setTimeout(() => {
            if (!alive) return;
            setBlink(BLINK_NONE);
            if (Math.random() < 0.22) {
              closer = setTimeout(() => {
                if (!alive) return;
                setBlink(BLINK_BOTH);
                closer = setTimeout(() => {
                  if (!alive) return;
                  setBlink(BLINK_NONE);
                  schedule();
                }, 130);
              }, 150);
            } else {
              schedule();
            }
          }, 130);
        },
        2400 + Math.random() * 4200
      );
    };
    schedule();
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(closer);
    };
  }, [happy, reduced]);

  // ---- victory winks while happy (alternating eyes) ----
  useEffect(() => {
    if (reduced || !happy) return;
    let alive = true;
    let opener: ReturnType<typeof setTimeout>;
    let closer: ReturnType<typeof setTimeout>;
    let side = BLINK_LEFT;
    const wink = () => {
      if (!alive) return;
      setBlink(side);
      side = side === BLINK_LEFT ? BLINK_RIGHT : BLINK_LEFT;
      closer = setTimeout(() => {
        if (!alive) return;
        setBlink(BLINK_NONE);
        opener = setTimeout(wink, 1250 + Math.random() * 1400);
      }, 150);
    };
    opener = setTimeout(wink, 420);
    return () => {
      alive = false;
      clearTimeout(opener);
      clearTimeout(closer);
    };
  }, [happy, reduced]);

  const lidTop = blink === BLINK_BOTH ? 0.94 : LID_TOP[mood];
  const lidBottom = blink === BLINK_BOTH ? 0.94 : LID_BOTTOM[mood];

  return (
    <motion.span
      className="relative flex items-center gap-[5px] rounded-full bg-black/45 px-[7px] py-[5px] ring-1 ring-white/10"
      animate={{ scale: wide && !happy ? 1.07 : 1 }}
      transition={SPRING}
      aria-hidden
    >
      {/* happy sparkles — tiny star field around the eyes */}
      {happy && !reduced && (
        <>
          <span className="erp-sparkle left-[-7px] top-[-5px] h-[6px] w-[6px]" style={{ animationDelay: "0s" }} />
          <span className="erp-sparkle right-[-8px] top-[2px] h-[5px] w-[5px]" style={{ animationDelay: "0.45s" }} />
          <span className="erp-sparkle left-[38%] bottom-[-7px] h-[4px] w-[4px]" style={{ animationDelay: "0.9s" }} />
        </>
      )}
      <RobotEye
        pupilRef={pupilA}
        mood={mood}
        wink={blink === BLINK_LEFT}
        lidTop={lidTop}
        lidBottom={lidBottom}
      />
      <RobotEye
        pupilRef={pupilB}
        mood={mood}
        wink={blink === BLINK_RIGHT}
        lidTop={lidTop}
        lidBottom={lidBottom}
      />
    </motion.span>
  );
}

function RobotEye({
  pupilRef,
  mood,
  wink,
  lidTop,
  lidBottom,
}: {
  pupilRef: React.RefObject<HTMLSpanElement | null>;
  mood: EyeMood;
  wink: boolean;
  lidTop: number;
  lidBottom: number;
}) {
  const happy = mood === "happy";
  const iris = IRIS[mood];
  const squint = wink || blinkActive(lidTop);

  return (
    <motion.span
      className="relative block h-[21px] w-[28px] overflow-hidden rounded-[10.5px] bg-[radial-gradient(120%_120%_at_50%_20%,#fffdf7_0%,#f4f1e8_58%,#e8e4d8_100%)] shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.2),inset_0_-1px_2px_rgba(0,0,0,0.06)] ring-1 ring-black/15"
      animate={
        happy
          ? { y: [0, -1.6, 0] }
          : squint
            ? { scaleY: 0.9, scaleX: 1.045 }
            : { scaleY: 1, scaleX: 1, y: 0 }
      }
      transition={
        happy
          ? { duration: 0.7, repeat: Infinity, ease: "easeInOut" }
          : squint
            ? { duration: 0.09 }
            : SPRING
      }
    >
      {/* pupil — hidden when happy */}
      <motion.span
        animate={{ opacity: happy ? 0 : 1 }}
        transition={{ duration: 0.18 }}
        className="absolute left-1/2 top-1/2 -ml-[5.75px] -mt-[5.75px] block h-[11.5px] w-[11.5px]"
      >
        <span ref={pupilRef} className="absolute inset-0 block will-change-transform">
          {/* LED iris halo */}
          {iris && (
            <span
              className="absolute inset-[-2px] rounded-full"
              style={{
                boxShadow: `0 0 5px ${iris}66, 0 0 1.5px ${iris}99`,
                background: `radial-gradient(circle, transparent 52%, ${iris}55 66%, transparent 78%)`,
              }}
            />
          )}
          <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_38%_32%,#2c2c38_0%,#0b0b10_62%)] ring-[1.5px] ring-black/25" />
          <span className="absolute left-[2px] top-[1.5px] block h-[3.6px] w-[3.6px] rounded-full bg-white/95" />
          <span className="absolute left-[6.2px] top-[2.6px] block h-[1.5px] w-[1.5px] rounded-full bg-white/60" />
          <span className="absolute bottom-[1.5px] right-[2px] block h-[1.8px] w-[1.8px] rounded-full bg-white/70" />
        </span>
      </motion.span>

      {/* happy arc — the dino grin-eyes */}
      <motion.svg
        viewBox="0 0 28 21"
        className="absolute inset-0"
        animate={{ opacity: happy ? 1 : 0, scale: happy ? 1 : 0.6 }}
        transition={{ duration: 0.2 }}
        aria-hidden
      >
        <path
          d="M6 13.5 Q 14 5 22 13.5"
          fill="none"
          stroke="#0b0b10"
          strokeWidth="3.1"
          strokeLinecap="round"
        />
      </motion.svg>

      {/* lids */}
      <motion.span
        className="absolute inset-x-0 top-0 block origin-top bg-[#0a0a0c]"
        style={{ height: "62%" }}
        animate={{ scaleY: wink ? 0.94 : lidTop }}
        transition={wink || lidTop > 0.5 ? { duration: 0.09 } : SPRING}
      />
      <motion.span
        className="absolute inset-x-0 bottom-0 block origin-bottom bg-[#0a0a0c]"
        style={{ height: "34%" }}
        animate={{ scaleY: lidBottom }}
        transition={SPRING}
      />
    </motion.span>
  );
}

function blinkActive(lidTop: number) {
  return lidTop > 0.5;
}

/* ------------------------------------------------------------
   THE DYNAMIC ISLAND — one living pill, V9.
   Compact clock when idle; breathes open on hover; narrates
   focus, verification, rejection and welcome. Click / Enter
   opens a quick-settings drawer: greeting, network + server
   status, and real accessibility switches. Leans toward the
   cursor like a magnetic object.
   ------------------------------------------------------------ */

function greetingFor(h: number) {
  if (h < 5) return "Working late";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function IslandSwitch({
  on,
  onToggle,
  label,
}: {
  on: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className="flex h-10 w-full items-center justify-between rounded-xl px-3 text-left transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc72c]/80"
    >
      <span className="text-[11.5px] font-semibold text-white/85">{label}</span>
      <span
        className={`relative h-[18px] w-[32px] shrink-0 rounded-full transition-colors duration-200 ${
          on ? "bg-[#ffc72c]" : "bg-white/15"
        }`}
        aria-hidden
      >
        <motion.span
          className="absolute left-[2.5px] top-[2.5px] block h-[13px] w-[13px] rounded-full"
          animate={{ x: on ? 14 : 0, backgroundColor: on ? "#0a0a0c" : "#ffffff" }}
          transition={SPRING}
        />
      </span>
    </button>
  );
}

function DynamicIsland({
  state,
  errorMsg,
  userName,
  busyLine,
  capsLock,
  a11y,
  onA11y,
  reduced,
}: {
  state: IslandState;
  errorMsg: string | null;
  userName: string | null;
  busyLine: string;
  capsLock: boolean;
  a11y: A11y;
  onA11y: (next: A11y) => void;
  reduced: boolean;
}) {
  const [hover, setHover] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pop, setPop] = useState(false);
  const [clock, setClock] = useState<string | null>(null);
  const [dateLine, setDateLine] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [serverOk, setServerOk] = useState<boolean | null>(null);
  const [greeting, setGreeting] = useState("Good evening");
  const magnetRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const reducedRef = useRef(reduced);

  useEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);

  // clock + greeting
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClock(
        d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
      );
      setDateLine(
        d
          .toLocaleDateString("en-GB", {
            weekday: "short",
            day: "2-digit",
            month: "short",
          })
          .toUpperCase()
      );
      setGreeting(greetingFor(d.getHours()));
    };
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);

  // network watch
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    const first = setTimeout(() => setOnline(navigator.onLine), 0);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      clearTimeout(first);
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  // state change → tiny pop
  useEffect(() => {
    if (reducedRef.current) return;
    const a = setTimeout(() => setPop(true), 0);
    const b = setTimeout(() => setPop(false), 200);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [state]);

  // server probe when first expanded
  useEffect(() => {
    if (!expanded || serverOk !== null) return;
    const ctrl = new AbortController();
    fetch("/api/auth/me", { signal: ctrl.signal })
      .then(() => setServerOk(true))
      .catch(() => setServerOk(false));
    return () => ctrl.abort();
  }, [expanded, serverOk]);

  // escape + outside click close
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExpanded(false);
        toggleRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node))
        setExpanded(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [expanded]);

  // magnetic lean toward the cursor (softer while expanded)
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    let alive = true;
    const cur = { x: 0, y: 0 };
    const tgt = { x: 0, y: 0 };
    let soft = 1;
    const onMove = (e: PointerEvent) => {
      tgt.x = (e.clientX / window.innerWidth - 0.5) * 16;
      tgt.y = (e.clientY / window.innerHeight - 0.5) * 9;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    const loop = () => {
      if (!alive) return;
      soft += ((expanded ? 0.35 : 1) - soft) * 0.1;
      cur.x += (tgt.x * soft - cur.x) * 0.075;
      cur.y += (tgt.y * soft - cur.y) * 0.075;
      if (magnetRef.current)
        magnetRef.current.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${cur.y.toFixed(2)}px, 0)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, [reduced, expanded]);

  const mood: EyeMood =
    state === "busy"
      ? "busy"
      : state === "error"
        ? "sad"
        : state === "granted"
          ? "happy"
          : hover || expanded
            ? "curious"
            : "idle";

  const open = expanded || hover;
  const compactish = state === "idle" || state === "email" || state === "password";

  const content = (() => {
    if (state === "busy")
      return { title: busyLine, sub: "hold still — the seal is working" };
    if (state === "error")
      return {
        title: "Access denied",
        sub: (errorMsg || "those credentials were rejected").slice(0, 72),
      };
    if (state === "granted")
      return {
        title: "Seal matched",
        sub: userName ? `welcome back, ${userName}` : "brewing your command deck…",
      };
    if (state === "email")
      return { title: "Operator ID", sub: "who is commanding the books?" };
    if (state === "password")
      return { title: "Passcode", sub: "the seal is checking you…" };
    return {
      title: "PHINE-ERP · Command",
      sub: dateLine ? `${dateLine} — all systems nominal` : "all systems nominal",
    };
  })();

  const toggleExpand = useCallback(() => {
    setExpanded((v) => !v);
  }, []);

  const setA11yKey = (key: keyof A11y) => () =>
    onA11y({ ...a11y, [key]: !a11y[key] });

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3.5 z-50 flex justify-center px-4">
      <div ref={magnetRef} className="pointer-events-auto will-change-transform">
        <motion.div
          ref={rootRef}
          id="erp-island"
          layout
          transition={SPRING}
          animate={{ scale: pop ? 1.028 : 1 }}
          className={`erp-island-shadow bg-[#0a0a0c] text-white ring-1 ring-white/12 ${
            expanded ? "rounded-[26px]" : "rounded-full"
          }`}
        >
          {/* sr narration — always announces state */}
          <span role="status" aria-live="polite" className="sr-only">
            {`System status: ${content.title}. ${content.sub}`}
          </span>

          {/* header row — eyes + narrated content, doubles as expand toggle */}
          <motion.button
            ref={toggleRef}
            type="button"
            layout
            transition={SPRING}
            onClick={toggleExpand}
            onPointerEnter={() => setHover(true)}
            onPointerLeave={() => setHover(false)}
            aria-expanded={expanded}
            aria-label={`Pine Hills system island — ${content.title}. Opens quick settings and accessibility controls.`}
            className={`flex items-center gap-2.5 px-3 py-[5px] text-left outline-none focus-visible:ring-2 focus-visible:ring-[#ffc72c]/85 ${
              expanded ? "rounded-t-[26px]" : "rounded-full"
            }`}
          >
            <RobotEyes mood={mood} wide={open || state === "busy"} reduced={reduced} />

            <AnimatePresence mode="popLayout" initial={false}>
              {expanded ? (
                <motion.span
                  key="exp-head"
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.16 }}
                  className="flex items-center gap-2.5 py-1 pr-1"
                >
                  <span className="h-[5px] w-[5px] shrink-0 rounded-full bg-[#ffc72c] shadow-[0_0_8px_rgba(255,199,44,0.9)]" />
                  <span className="whitespace-nowrap text-[11.5px] font-bold tracking-[0.01em]">
                    {greeting}
                  </span>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-white/60">
                    {clock ?? "--:--"}
                  </span>
                </motion.span>
              ) : !open && compactish ? (
                <motion.span
                  key="compact"
                  layout
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.16 }}
                  className="flex items-center gap-2 py-1"
                >
                  {state === "idle" ? (
                    <>
                      <span
                        className={`h-[5px] w-[5px] rounded-full shadow-[0_0_8px_rgba(255,199,44,0.9)] ${
                          online ? "bg-[#ffc72c]" : "bg-[#ff6b74] shadow-[0_0_8px_rgba(255,107,116,0.9)]"
                        }`}
                      />
                      <span className="font-mono text-[11.5px] font-semibold tracking-[0.08em] tabular-nums">
                        {clock ?? "--:--"}
                      </span>
                    </>
                  ) : (
                    <span className="pl-0.5 pr-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/85">
                      {state === "email" ? "Operator ID" : "Passcode"}
                    </span>
                  )}
                </motion.span>
              ) : (
                <motion.span
                  key={`open-${state}`}
                  layout
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="flex min-w-0 items-center gap-2.5 py-[3px] pr-1"
                >
                  {state === "busy" ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#ffc72c]" aria-hidden />
                  ) : state === "error" ? (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#ff6b74]" aria-hidden />
                  ) : state === "granted" ? (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#4ade80]" aria-hidden />
                  ) : (
                    <span className="ml-0.5 h-[5px] w-[5px] shrink-0 rounded-full bg-[#ffc72c] shadow-[0_0_8px_rgba(255,199,44,0.9)]" />
                  )}
                  <span className="min-w-0 leading-tight">
                    <span
                      className={`block truncate text-[12px] font-bold tracking-[0.01em] ${
                        state === "error"
                          ? "text-[#ff9298]"
                          : state === "granted"
                            ? "text-[#86efac]"
                            : ""
                      }`}
                    >
                      {state === "password" && capsLock ? "Passcode — Caps Lock on" : content.title}
                    </span>
                    <span className="block truncate text-[10.5px] font-medium text-white/55">
                      {content.sub}
                    </span>
                  </span>
                  {!expanded && (
                    <ChevronDown
                      className="h-3 w-3 shrink-0 text-white/40"
                      aria-hidden
                    />
                  )}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>

          {/* quick-settings drawer */}
          <AnimatePresence initial={false}>
            {expanded && (
              <motion.div
                key="drawer"
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <div className="w-[248px] space-y-1 px-2 pb-2.5 sm:w-[264px]">
                  <div className="flex items-center justify-between rounded-xl bg-white/[0.045] px-3 py-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">
                      {dateLine ?? "—"}
                    </span>
                    <span className="flex items-center gap-3 text-[10px] font-semibold">
                      <span className="inline-flex items-center gap-1 text-white/70">
                        {online ? (
                          <Wifi className="h-3 w-3 text-[#4ade80]" aria-hidden />
                        ) : (
                          <WifiOff className="h-3 w-3 text-[#ff6b74]" aria-hidden />
                        )}
                        {online ? "Online" : "Offline"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-white/70">
                        <span
                          className={`h-[5px] w-[5px] rounded-full ${
                            serverOk === false
                              ? "bg-[#ff6b74]"
                              : serverOk
                                ? "bg-[#4ade80]"
                                : "bg-white/30"
                          }`}
                          aria-hidden
                        />
                        {serverOk === false ? "Server down" : serverOk ? "Nominal" : "…"}
                      </span>
                    </span>
                  </div>

                  <IslandSwitch
                    on={a11y.motion}
                    onToggle={setA11yKey("motion")}
                    label="Reduce motion"
                  />
                  <IslandSwitch
                    on={a11y.big}
                    onToggle={setA11yKey("big")}
                    label="Larger text"
                  />
                  <IslandSwitch
                    on={a11y.contrast}
                    onToggle={setA11yKey("contrast")}
                    label="High contrast"
                  />

                  <p className="px-3 pt-1 pb-0.5 font-mono text-[9px] tracking-[0.04em] text-white/30">
                    tab · navigate&ensp;⏎ · toggle&ensp;esc · close
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------
   THE PAGE — cinematic drive | quiet sign-in
   ------------------------------------------------------------ */

export default function LoginPage() {
  const router = useRouter();
  const sysReduced = useReducedMotion();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyIdx, setBusyIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [granted, setGranted] = useState(false);
  const [userName, setUserName] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<"email" | "password" | null>(null);
  const [videoOn, setVideoOn] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [a11y, setA11y] = useState<A11y>(DEFAULT_A11Y);
  const emailRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reduced = Boolean(sysReduced) || a11y.motion;

  // restore accessibility preferences (deferred — avoids sync setState in effect)
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      try {
        const raw = localStorage.getItem("erp-a11y");
        if (raw) setA11y({ ...DEFAULT_A11Y, ...(JSON.parse(raw) as Partial<A11y>) });
      } catch {
        /* private mode — ignore */
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, []);

  // persist accessibility preferences
  useEffect(() => {
    try {
      localStorage.setItem("erp-a11y", JSON.stringify(a11y));
    } catch {
      /* ignore */
    }
  }, [a11y]);

  // already authenticated? glide straight in
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => {
        if (r.ok) router.replace("/");
      })
      .catch(() => {});
  }, [router]);

  // honor the motion switch — freeze or resume the drive
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (reduced) v.pause();
    else v.play().catch(() => {});
  }, [reduced, videoOn]);

  useEffect(() => {
    return () => {
      if (errorTimer.current) clearTimeout(errorTimer.current);
    };
  }, []);

  const onSubmit = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (busy || granted) return;
      setBusy(true);
      setError(null);
      setBusyIdx(0);

      const stepTimer = setInterval(
        () => setBusyIdx((i) => (i + 1) % VERIFY_STEPS.length),
        620
      );
      const minDelay = new Promise((res) => setTimeout(res, 1150));

      try {
        const [res] = await Promise.all([
          fetch("/api/auth/login", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email, password }),
          }),
          minDelay,
        ]);
        clearInterval(stepTimer);

        if (res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            user?: { name?: string };
          };
          setUserName(data.user?.name ?? null);
          setGranted(true);
          setTimeout(() => router.replace("/"), 1900);
        } else {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setError(data.error || "Those credentials were rejected. Try again.");
          setBusy(false);
          // hand focus back to the first field that needs attention —
          // wait a tick so React re-enables the inputs (disabled inputs
          // silently swallow .focus())
          const target = () => (!email.trim() ? emailRef : pwRef).current;
          setTimeout(() => target()?.focus(), 60);
          setTimeout(() => target()?.focus(), 160);
          if (errorTimer.current) clearTimeout(errorTimer.current);
          errorTimer.current = setTimeout(() => setError(null), 5200);
        }
      } catch {
        clearInterval(stepTimer);
        setError("Signal lost — secure channel failure. Please retry.");
        setBusy(false);
      }
    },
    [busy, granted, email, password, router]
  );

  const capsKeys = (e: React.KeyboardEvent) =>
    setCapsLock(e.getModifierState?.("CapsLock") ?? false);

  const islandState: IslandState = granted
    ? "granted"
    : busy
      ? "busy"
      : error
        ? "error"
        : focusedField
          ? focusedField
          : "idle";

  return (
    <div
      className={`relative flex min-h-dvh flex-col bg-[#060608] ${
        a11y.motion ? "erp-motion-off" : ""
      }`}
    >
      <DynamicIsland
        state={islandState}
        errorMsg={error}
        userName={userName}
        busyLine={VERIFY_STEPS[busyIdx]}
        capsLock={capsLock && focusedField === "password"}
        a11y={a11y}
        onA11y={setA11y}
        reduced={reduced}
      />

      {/* skip link — first tab stop */}
      <a
        href="#login-email"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-[12px] focus:font-bold focus:text-neutral-900 focus:shadow-xl"
      >
        Skip to sign-in form
      </a>

      {/* mobile ambient backdrop — the poster still, quietly glowing */}
      <div className="fixed inset-0 lg:hidden" aria-hidden>
        <img
          src="/brand/video/car-poster.jpg"
          alt=""
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050507]/78 via-[#050507]/45 to-[#050507]/88" />
        <div className="stage-grain absolute -inset-[4%]" />
      </div>

      <main className="relative z-10 flex flex-1 flex-col lg:grid lg:grid-cols-[1.18fr_1fr]">
        {/* ============ LEFT — THE DRIVE (cinematic car video) ============ */}
        <section className="relative hidden overflow-hidden lg:block" aria-hidden>
          <motion.video
            ref={videoRef}
            initial={{ opacity: 0, scale: 1.045 }}
            animate={
              videoOn && !reduced
                ? { opacity: 1, scale: 1 }
                : { opacity: 0, scale: 1.045 }
            }
            transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 h-full w-full object-cover"
            autoPlay={!reduced}
            muted
            loop
            playsInline
            preload="auto"
            poster="/brand/video/car-poster.jpg"
            src="/brand/video/car-dusk.mp4"
            onCanPlay={() => setVideoOn(true)}
          />
          {/* poster remains under the video until it can play */}
          <img
            src="/brand/video/car-poster.jpg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          {/* cinematic grade — bottom anchor, soft top, edge vignette */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#050507]/88 via-[#050507]/18 to-[#050507]/42" />
          <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_40%,transparent_55%,rgba(5,5,7,0.5)_100%)]" />
          <div className="stage-grain absolute -inset-[5%]" />

          {/* crest + wordmark — top left, whisper-quiet */}
          <div className="absolute left-8 top-8 flex items-center gap-3 xl:left-10">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.07] ring-1 ring-white/15 backdrop-blur-md">
              <img
                src="/brand/logo.png"
                alt="Pine Hills INAHS crest"
                className="h-8 w-8 object-contain"
              />
            </span>
            <div className="leading-tight">
              <p className="font-display text-[15px] font-bold tracking-[0.02em] text-white">
                PHINE-ERP
              </p>
              <p className="text-[9px] font-semibold uppercase tracking-[0.32em] text-white/55">
                Pine Hills INAHS
              </p>
            </div>
          </div>

          {/* the one line — bottom left */}
          <div className="absolute bottom-10 left-8 max-w-md xl:left-10">
            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="font-lux text-[30px] italic leading-tight text-white xl:text-[36px]"
            >
              Command the books.
            </motion.p>
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="mt-2.5 text-[11px] font-semibold uppercase tracking-[0.3em] text-white/60"
            >
              Every rupee remembers · Est. 2021 · Abbottabad
            </motion.p>
          </div>
        </section>

        {/* ============ RIGHT — THE QUIET PANEL (Samsung-clean) ============ */}
        <section
          id="signin-panel"
          className={`relative flex flex-1 flex-col px-4 py-9 sm:px-10 lg:bg-[#f6f6f4] lg:px-12 xl:px-16 ${
            a11y.contrast ? "erp-hc" : ""
          }`}
          style={a11y.big ? { zoom: 1.12 } : undefined}
        >
          <div className="flex flex-1 items-center justify-center">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[400px]"
            >
              {/* floating card on mobile-cinematic; flat on the light desktop panel */}
              <div className="rounded-[30px] bg-white/95 p-6 shadow-[0_36px_90px_-32px_rgba(0,0,0,0.7)] backdrop-blur-md sm:p-8 lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-none">
              <AnimatePresence mode="wait">
                {granted ? (
                  /* ---------- granted — quiet success ---------- */
                  <motion.div
                    key="granted"
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col items-center py-14 text-center"
                    role="status"
                  >
                    <motion.span
                      initial={{ scale: 0, rotate: -40 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 260, damping: 16 }}
                      className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-900"
                    >
                      <ShieldCheck className="h-8 w-8 text-[#ffc72c]" strokeWidth={2.1} />
                    </motion.span>
                    <h2 className="font-display mt-6 text-[24px] font-bold tracking-tight text-neutral-900">
                      Seal matched.
                    </h2>
                    <p className="font-lux mt-1 text-[15px] italic text-neutral-500 lg-sub">
                      {userName ? `welcome back, ${userName}.` : "brewing your command deck…"}
                    </p>
                    <div className="mt-5 h-[3px] w-40 overflow-hidden rounded-full bg-neutral-900/10">
                      <motion.i
                        className="block h-full w-full rounded-full bg-neutral-900"
                        initial={{ x: "-100%" }}
                        animate={{ x: "100%" }}
                        transition={{ duration: 1.05, repeat: Infinity, ease: "easeInOut" }}
                      />
                    </div>
                  </motion.div>
                ) : (
                  /* ---------- the form ---------- */
                  <motion.div
                    key="form"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.28 }}
                  >
                    {/* crest */}
                    <div className="mb-8 flex items-center gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-[0_8px_24px_-12px_rgba(0,0,0,0.25)] ring-1 ring-neutral-900/8 lg:bg-transparent lg:shadow-none lg:ring-0">
                        <img
                          src="/brand/logo.png"
                          alt="Pine Hills INAHS crest"
                          className="h-9 w-9 object-contain"
                        />
                      </span>
                      <div className="leading-tight">
                        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-neutral-400 lg-rank">
                          Pine Hills INAHS
                        </p>
                        <p className="font-display text-[13px] font-bold tracking-[0.01em] text-neutral-800">
                          Financial Command System
                        </p>
                      </div>
                    </div>

                    <h1 className="font-display text-[32px] font-bold leading-none tracking-[-0.02em] text-neutral-900 sm:text-[36px]">
                      Sign in
                    </h1>
                    <p className="lg-hint mt-2.5 text-[13.5px] leading-relaxed text-neutral-500">
                      The books are exactly where you left them.
                    </p>

                    <form
                      onSubmit={onSubmit}
                      className="mt-8 space-y-3.5"
                      noValidate
                      onFocusCapture={(e) => {
                        const id = (e.target as HTMLElement).id;
                        if (id === "login-email") setFocusedField("email");
                        if (id === "login-password") setFocusedField("password");
                        // note: the error intentionally survives focus — it
                        // clears on EDIT instead, so our post-failure
                        // auto-refocus never wipes the message
                      }}
                      onBlurCapture={(e) => {
                        // only clear when focus truly left the form
                        if (!e.currentTarget.contains(e.relatedTarget as Node))
                          setFocusedField(null);
                      }}
                    >
                      {/* operator id */}
                      <div>
                        <label
                          htmlFor="login-email"
                          className="lg-label mb-1.5 block pl-1 text-[11px] font-semibold tracking-[0.02em] text-neutral-600"
                        >
                          Operator ID
                        </label>
                        <div
                          className={`lg-field group flex h-[54px] items-center gap-3 rounded-[18px] bg-[#ececea] px-4 transition-all duration-200 focus-within:bg-white focus-within:ring-2 focus-within:ring-neutral-900/85 ${
                            error && !email.trim()
                              ? "ring-2 ring-rose-500/60 focus-within:ring-rose-600"
                              : ""
                          }`}
                        >
                          <Mail
                            className="h-[17px] w-[17px] shrink-0 text-neutral-400 transition-colors group-focus-within:text-neutral-800"
                            aria-hidden
                          />
                          <input
                            ref={emailRef}
                            id="login-email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            autoFocus
                            placeholder="you@pinehills.com"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (error) setError(null);
                            }}
                            disabled={busy}
                            aria-required="true"
                            aria-invalid={Boolean(error && !email.trim())}
                            aria-describedby={error ? "login-error" : undefined}
                            className="h-full w-full bg-transparent text-[14.5px] font-medium text-neutral-900 outline-none placeholder:font-normal placeholder:text-neutral-400"
                          />
                        </div>
                      </div>

                      {/* passcode */}
                      <div>
                        <label
                          htmlFor="login-password"
                          className="lg-label mb-1.5 block pl-1 text-[11px] font-semibold tracking-[0.02em] text-neutral-600"
                        >
                          Passcode
                        </label>
                        <div
                          className={`lg-field group flex h-[54px] items-center gap-1.5 rounded-[18px] bg-[#ececea] pl-4 pr-1.5 transition-all duration-200 focus-within:bg-white focus-within:ring-2 focus-within:ring-neutral-900/85 ${
                            error && email.trim()
                              ? "ring-2 ring-rose-500/60 focus-within:ring-rose-600"
                              : ""
                          }`}
                        >
                          <Lock
                            className="h-[17px] w-[17px] shrink-0 text-neutral-400 transition-colors group-focus-within:text-neutral-800"
                            aria-hidden
                          />
                          <input
                            ref={pwRef}
                            id="login-password"
                            name="password"
                            type={showPw ? "text" : "password"}
                            autoComplete="current-password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              if (error) setError(null);
                            }}
                            onKeyDown={capsKeys}
                            onKeyUp={capsKeys}
                            onBlur={() => setCapsLock(false)}
                            disabled={busy}
                            aria-required="true"
                            aria-invalid={Boolean(error && email.trim())}
                            aria-describedby={
                              error || (capsLock && focusedField === "password")
                                ? error
                                  ? "login-error"
                                  : "login-caps"
                                : undefined
                            }
                            className="h-full w-full bg-transparent text-[14.5px] font-medium text-neutral-900 outline-none placeholder:text-neutral-400"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPw((v) => !v)}
                            aria-pressed={showPw}
                            aria-label={showPw ? "Hide passcode" : "Show passcode"}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-900/5 hover:text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                          >
                            {showPw ? (
                              <EyeOff className="h-[17px] w-[17px]" />
                            ) : (
                              <Eye className="h-[17px] w-[17px]" />
                            )}
                          </button>
                        </div>
                        {/* caps lock — quiet amber warning */}
                        <AnimatePresence>
                          {capsLock && focusedField === "password" && (
                            <motion.p
                              id="login-caps"
                              role="status"
                              aria-live="polite"
                              initial={{ opacity: 0, y: -4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.2 }}
                              className="lg-caps mt-1.5 flex items-center gap-1.5 px-1 text-[11.5px] font-semibold text-amber-600"
                            >
                              <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
                              Caps Lock is on
                            </motion.p>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* error — quiet inline line */}
                      <AnimatePresence>
                        {error && (
                          <motion.p
                            id="login-error"
                            role="alert"
                            aria-live="polite"
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.25 }}
                            className="lg-error flex items-start gap-2 px-1 pt-0.5 text-[12.5px] font-medium leading-snug text-rose-600"
                          >
                            <ShieldAlert className="mt-[1.5px] h-3.5 w-3.5 shrink-0" />
                            {error}
                          </motion.p>
                        )}
                      </AnimatePresence>

                      {/* submit — the one black button */}
                      <button
                        type="submit"
                        disabled={busy}
                        aria-busy={busy}
                        className="group mt-2 flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[18px] bg-neutral-900 text-[15px] font-semibold tracking-[0.01em] text-white shadow-[0_14px_34px_-14px_rgba(0,0,0,0.55)] transition-all duration-200 hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-90"
                      >
                        {busy ? (
                          <>
                            <Loader2
                              className="h-[18px] w-[18px] animate-spin"
                              aria-hidden
                            />
                            <AnimatePresence mode="wait">
                              <motion.span
                                key={busyIdx}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: 0.16 }}
                                className="text-[13.5px] font-semibold"
                              >
                                {VERIFY_STEPS[busyIdx]}
                              </motion.span>
                            </AnimatePresence>
                          </>
                        ) : (
                          <>
                            Sign in
                            <ArrowRight
                              className="h-[17px] w-[17px] transition-transform duration-300 group-hover:translate-x-1"
                              aria-hidden
                            />
                          </>
                        )}
                      </button>
                    </form>

                    {/* ranks — one whisper line */}
                    <div className="mt-7 flex items-center justify-center gap-3 sm:gap-5">
                      {[
                        { dot: "bg-neutral-900", label: "MD · Supreme" },
                        { dot: "bg-emerald-600", label: "AO · Accounts" },
                        { dot: "bg-violet-500", label: "PR · View only" },
                      ].map((r) => (
                        <span
                          key={r.label}
                          className="lg-rank inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[0.12em] text-neutral-400 sm:text-[10px] sm:tracking-[0.14em]"
                        >
                          <span className={`h-[5px] w-[5px] rounded-full ${r.dot}`} />
                          {r.label}
                        </span>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              </div>
            </motion.div>
          </div>

          {/* Pine Hills software suite — crest + name cross-links (Task: suite visible on every login) */}
          <div className="mt-auto pt-6">
            <p className="lg-rank mb-2.5 text-[9.5px] font-bold uppercase tracking-[0.28em] text-white/40 lg:text-neutral-400">
              Pine Hills software suite
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href="https://pinehills-cms-2026.vercel.app"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open Pine Hills CMS 2026 — campus management system — in a new tab"
                className="group flex items-center gap-2.5 rounded-2xl border border-white/12 bg-white/6 px-3.5 py-2.5 backdrop-blur transition-colors hover:border-white/25 hover:bg-white/10 lg:border-neutral-900/8 lg:bg-white lg:shadow-[0_8px_24px_-14px_rgba(0,0,0,0.25)] lg:hover:border-neutral-900/20"
              >
                <span className="relative shrink-0">
                  <img src="/brand/logo.png" alt="" className="h-7 w-7 rounded-md object-contain ring-1 ring-neutral-900/10" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white bg-emerald-400" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-bold leading-tight text-white/90 lg:text-neutral-800">Pine Hills CMS</span>
                  <span className="block text-[10px] leading-tight text-white/45 lg:text-neutral-400">Campus Management 2026</span>
                </span>
                <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-white/60 lg:bg-neutral-100 lg:text-neutral-500">Live</span>
              </a>
              <div
                role="note"
                aria-label="School ERP — rolling out"
                className="flex items-center gap-2.5 rounded-2xl border border-white/12 bg-white/5 px-3.5 py-2.5 lg:border-neutral-900/8 lg:bg-neutral-100/70"
              >
                <span className="relative shrink-0">
                  <img src="/brand/logo.png" alt="" className="h-7 w-7 rounded-md object-contain opacity-70 ring-1 ring-neutral-900/10" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white bg-neutral-400" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-bold leading-tight text-white/90 lg:text-neutral-700">School ERP</span>
                  <span className="block text-[10px] leading-tight text-white/45 lg:text-neutral-400">Schools &amp; branches</span>
                </span>
                <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-white/60 lg:bg-neutral-200/70 lg:text-neutral-500">Soon</span>
              </div>
            </div>
          </div>

          {/* footer — mt-auto keeps it pinned; light-on-dark on mobile, quiet on desktop */}
          <footer className="mt-auto pt-8">
            <div className="flex flex-col items-center justify-between gap-1.5 border-t border-white/12 pt-4 text-[10.5px] font-medium text-white/55 sm:flex-row lg:border-neutral-900/8 lg:text-neutral-400">
              <p>© {new Date().getFullYear()} Pine Hills INAHS · Abbottabad</p>
              <p className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.22em]">
                PHINE-ERP
                <span className="h-1 w-1 rounded-full bg-[#f0a500]" aria-hidden />
                Minimal
              </p>
            </div>
          </footer>
        </section>
      </main>
    </div>
  );
}
