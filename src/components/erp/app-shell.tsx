"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownRight,
  Cat,
  Clapperboard,
  CloudUpload,
  Crown,
  DatabaseBackup,
  Eye,
  FileLock2,
  Globe,
  LayoutDashboard,
  LogOut,
  ReceiptText,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import {
  api,
  fmtPKR,
  themeFor,
  vaultSeal,
  type PlayingVideo,
  type Role,
  type SessionUser,
  type Stats,
} from "@/lib/erp";
import { pktHour } from "@/lib/wonderland";
import { chimeCoin } from "@/lib/wonder-audio";
import { WonderProvider, useWonder } from "@/components/erp/wonderland-core";
import { DashboardView } from "@/components/erp/dashboard-view";
import { IncomeView } from "@/components/erp/income-view";
import { OutgoingView } from "@/components/erp/outgoing-view";
import { KittyCorner } from "@/components/erp/kitty-corner";
import { FloatingPlayer, MediaPanel } from "@/components/erp/media-player";
import { RequestsPanel } from "@/components/erp/edit-requests";
import { BrowserView } from "@/components/erp/browser-view";
import { useHotkeys } from "@/hooks/use-hotkeys";

export type ViewKey = "dashboard" | "income" | "outgoing" | "browser" | "corner";

// Kittu's companion — a living mascot that stays with the honoured
// observer everywhere. Contextual expressions (sleeping at night,
// headphones in focus mode, reading glasses on the books, celebrating
// a new token), clickable daily insights, dismissible.

export type CompanionMood = "default" | "sleeping" | "celebrate" | "reading" | "focus";

const COMPANION_POSE: Record<CompanionMood, { src: string; alt: string }> = {
  default: { src: "/kittu/kittu-companion.png", alt: "Kittu, your observatory mascot" },
  sleeping: { src: "/kittu/kittu-sleeping.png", alt: "Kittu napping peacefully with her nightcap" },
  celebrate: { src: "/kittu/kittu-celebrate.png", alt: "Kittu celebrating with confetti" },
  reading: { src: "/kittu/kittu-reading.png", alt: "Kittu wearing reading glasses, studying the books" },
  focus: { src: "/kittu/kittu-chef.png", alt: "Kittu brewing coffee with her headphones on" },
};

function KittuCompanion({ mood, insight }: { mood: CompanionMood; insight: string }) {
  const [hidden, setHidden] = useState(false);
  const [hop, setHop] = useState(false);

  useEffect(() => {
    // deferred sessionStorage read — passes set-state-in-effect lint rule
    const t = setTimeout(() => {
      if (sessionStorage.getItem("kittu-companion-off") === "1") setHidden(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const tap = () => {
    setHop(true);
    setTimeout(() => setHop(false), 650);
    window.dispatchEvent(new CustomEvent("ph-kitty-insight"));
  };

  if (hidden) return null;
  return (
    <div
      className="print-hide pointer-events-none fixed bottom-24 left-3 z-[60] flex items-end gap-2 md:bottom-6 md:left-4"
      role="complementary"
      aria-label="Kittu api observatory mascot"
    >
      <AnimatePresence mode="wait">
        <motion.button
          key={insight}
          initial={{ opacity: 0, y: 10, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.95 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          onClick={tap}
          className="kittu-companion-bubble pointer-events-auto mb-2 max-w-[230px] rounded-2xl rounded-bl-sm border border-[#e8d9ff] bg-white/95 px-3.5 py-2.5 text-left shadow-[0_10px_30px_-12px_rgba(168,85,247,0.4)] backdrop-blur-md"
          title="Tap for a fresh thought"
        >
          <p className="text-[11.5px] font-semibold leading-snug text-[#4c3d78]">{insight}</p>
          <p className="mt-1 font-mono text-[7.5px] font-bold tracking-[0.2em] text-[#c0aee0]">TAP ME FOR MORE ♥</p>
        </motion.button>
      </AnimatePresence>
      <button
        onClick={() => {
          setHidden(true);
          sessionStorage.setItem("kittu-companion-off", "1");
        }}
        className="pointer-events-auto relative shrink-0"
        aria-label="Hide the Kittu mascot"
      >
        <motion.img
          src={COMPANION_POSE[mood].src}
          alt={COMPANION_POSE[mood].alt}
          animate={hop ? { y: [0, -14, 0], rotate: [0, -4, 0] } : { y: 0, rotate: 0 }}
          transition={hop ? { duration: 0.6, ease: "easeOut" } : { duration: 0.3 }}
          className={`h-14 w-14 rounded-full border-2 border-white object-cover shadow-[0_12px_30px_-10px_rgba(168,85,247,0.5)] md:h-16 md:w-16 ${mood === "sleeping" ? "" : "kittu-float"}`}
        />
        <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#9b8ec4] shadow ring-1 ring-[#e8d9ff]">
          <X className="h-3 w-3" aria-hidden />
        </span>
      </button>
    </div>
  );
}

const NAV: { key: ViewKey; label: string; mLabel: string; icon: typeof LayoutDashboard }[] = [
  { key: "dashboard", label: "Dashboard", mLabel: "Deck", icon: LayoutDashboard },
  { key: "income", label: "Income", mLabel: "In", icon: TrendingUp },
  { key: "outgoing", label: "Out-Going", mLabel: "Out", icon: ArrowDownRight },
];

// everything falls from the sky and locks into place
const fall = (delay: number) => ({
  initial: { y: -120, opacity: 0, rotate: -1.5 },
  animate: { y: 0, opacity: 1, rotate: 0 },
  transition: { type: "spring" as const, stiffness: 105, damping: 13, mass: 0.9, delay },
});

// permanent vault seal toast — announces that an entry now lives forever
function SealToast() {
  const [seal, setSeal] = useState<{ id: number; msg: string } | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onSeal = (e: Event) => {
      const msg = (e as CustomEvent).detail?.msg as string | undefined;
      if (!msg) return;
      setSeal({ id: Date.now(), msg });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setSeal(null), 3400);
    };
    window.addEventListener("ph-vault-seal", onSeal);
    return () => {
      window.removeEventListener("ph-vault-seal", onSeal);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <div className="print-hide pointer-events-none fixed bottom-20 right-4 z-[70] md:bottom-6" aria-live="polite">
      <AnimatePresence>
        {seal && (
          <motion.div
            key={seal.id}
            initial={{ opacity: 0, y: 26, scale: 0.94, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 240, damping: 20 }}
            className="pointer-events-auto flex max-w-[320px] items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-[#07130d]/95 px-4 py-3 shadow-[0_18px_50px_rgba(0,0,0,0.45)] backdrop-blur-xl"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[9px] font-bold tracking-[0.2em] text-emerald-400">SEALED · ETERNAL VAULT</p>
              <p className="mt-0.5 truncate text-[12px] text-emerald-100/90">{seal.msg}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// live wall clock — ticks every second, PKT labelled
function LiveClock({ dark }: { dark: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const t0 = setTimeout(() => setNow(new Date()), 0);
    const i = setInterval(() => setNow(new Date()), 1000);
    return () => {
      clearTimeout(t0);
      clearInterval(i);
    };
  }, []);
  return (
    <span
      className={`clock-chip hidden items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-[9.5px] font-bold tracking-[0.14em] xl:flex ${
        dark
          ? "border-amber-500/25 bg-amber-500/[0.05] text-amber-200/90"
          : "border-black/[0.06] bg-white text-[#6e6e73] shadow-sm"
      }`}
      aria-label="Local time"
      suppressHydrationWarning
    >
      <span className={`blink-dot inline-block h-1.5 w-1.5 rounded-full ${dark ? "bg-amber-400" : "bg-[#e4002b]"}`} />
      {now
        ? now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
        : "--:--:--"}
      <span className="opacity-50">PKT</span>
    </span>
  );
}

export function AppShell({ user }: { user: SessionUser }) {
  const isPrincipal = user.role === "PRINCIPAL";
  return (
    <WonderProvider decorations={isPrincipal}>
      <AppShellInner user={user} />
    </WonderProvider>
  );
}

function AppShellInner({ user }: { user: SessionUser }) {
  const router = useRouter();
  const wonder = useWonder();
  const [view, setView] = useState<ViewKey>("dashboard");
  const [stats, setStats] = useState<Stats | null>(null);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [mediaMinimized, setMediaMinimized] = useState(false);
  // media = one state object: the current video, the up-next queue, the history
  const [media, setMedia] = useState<{ video: PlayingVideo | null; queue: PlayingVideo[]; history: PlayingVideo[] }>({
    video: null,
    queue: [],
    history: [],
  });
  const video = media.video;
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [reqCount, setReqCount] = useState(0);
  const t = themeFor(user.role);
  const isMD = user.role === "MD";
  const isPrincipal = user.role === "PRINCIPAL";
  const isAO = user.role === "ACCOUNT_OFFICE";

  const loadStats = useCallback(() => {
    api<Stats>("/api/stats")
      .then(setStats)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadStats();
    const i = setInterval(loadStats, 10_000); // everyone sees changes immediately — silently
    return () => clearInterval(i);
  }, [loadStats]);

  // ---------- Kittu's living companion: mood + insights ----------
  const isPrincipalLocal = user.role === "PRINCIPAL";
  const [insightIdx, setInsightIdx] = useState(0);
  const [celebrateUntil, setCelebrateUntil] = useState(0);
  const lastIncomeCount = useRef<number | null>(null);
  const [tokenAlert, setTokenAlert] = useState<string | null>(null);

  useEffect(() => {
    if (!isPrincipalLocal || !stats) return;
    if (lastIncomeCount.current === null) {
      lastIncomeCount.current = stats.incomeCount;
      return;
    }
    if (stats.incomeCount > lastIncomeCount.current) {
      const fresh = stats.incomeCount - lastIncomeCount.current;
      lastIncomeCount.current = stats.incomeCount;
      const name = stats.recentIncome[0]?.studentName ?? "someone lovely";
      setTokenAlert(`\u{1F389} ${fresh} new fee token${fresh > 1 ? "s" : ""} just landed \u2014 ${name} is on the books!`);
      setCelebrateUntil(Date.now() + 9000);
      wonder.celebrate("confetti");
      chimeCoin();
    } else if (stats.incomeCount < lastIncomeCount.current) {
      lastIncomeCount.current = stats.incomeCount;
    }
  }, [stats, isPrincipalLocal, wonder]);

  const night = pktHour() >= 22 || pktHour() < 6;
  const companionMood: CompanionMood = useMemo(() => {
    if (Date.now() < celebrateUntil) return "celebrate";
    if (wonder.focusMode) return "focus";
    if (night) return "sleeping";
    if (view === "income" || view === "outgoing") return "reading";
    return "default";
  }, [celebrateUntil, wonder.focusMode, night, view]);

  const companionInsight = useMemo(() => {
    if (tokenAlert && Date.now() < celebrateUntil) return tokenAlert;
    if (wonder.focusMode) return "Headphones on, brewing in progress. I'm studying the beans \u2615";
    if (night) return "Shh\u2026 the vault is dreaming. I'm on night watch in my nightcap.";
    const n = stats?.incomeCount ?? 0;
    const monthIn = stats?.incomeMonth ?? 0;
    const net = stats?.net ?? 0;
    const pool = [
      `${n} fee tokens sealed in the vault \u2014 every rupee remembered, I checked twice.`,
      `This month already has ${fmtPKR(monthIn)} of new treasure. Sparkling!`,
      `Net position ${fmtPKR(net)} \u2014 the books look beautiful today.`,
      "No pens needed here. Only smiles and sparkles.",
      "Eyes on the numbers, heart with the team.",
      "Tap the sky vibes and the whole observatory changes mood. Try the stars!",
    ];
    return pool[insightIdx % pool.length];
  }, [tokenAlert, celebrateUntil, wonder.focusMode, night, stats, insightIdx]);

  // companion bubble tap → next thought
  useEffect(() => {
    if (!isPrincipalLocal) return;
    const onNext = () => setInsightIdx((i) => i + 1);
    window.addEventListener("ph-kitty-insight", onNext);
    return () => window.removeEventListener("ph-kitty-insight", onNext);
  }, [isPrincipalLocal]);

  // compact clock text for the merged status cluster
  const [clockText, setClockText] = useState("--:--:--");
  useEffect(() => {
    const tick = () => setClockText(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }));
    const t0 = setTimeout(tick, 0);
    const i = setInterval(tick, 1000);
    return () => {
      clearTimeout(t0);
      clearInterval(i);
    };
  }, []);

  // MD watches the permission inbox; Account Office watches its own requests.
  // The Principal observes the vault — the permission bridge is not theirs.
  useEffect(() => {
    if (!isMD && !isAO) return;
    let alive = true;
    const loadReq = () =>
      api<{ pending: number }>("/api/edit-requests")
        .then((d) => {
          if (alive) setReqCount(d.pending);
        })
        .catch(() => {});
    loadReq();
    const i = setInterval(loadReq, 10_000);
    return () => {
      alive = false;
      clearInterval(i);
    };
  }, [isMD, isAO, requestsOpen]);

  // ---------- media queue transitions (pure, single state object) ----------
  const playVideo = useCallback((v: PlayingVideo) => {
    setMedia((m) => ({
      video: v,
      queue: m.queue.filter((x) => !(x.id === v.id && x.list === v.list)),
      history: m.video ? [...m.history.slice(-20), m.video] : m.history,
    }));
    setMediaMinimized(false);
  }, []);

  const queueVideo = useCallback((v: PlayingVideo) => {
    setMedia((m) =>
      m.queue.some((x) => x.id === v.id && x.list === v.list) || (m.video?.id === v.id && m.video?.list === v.list)
        ? m
        : { ...m, queue: [...m.queue, v] }
    );
    vaultSeal(`Queued — ${v.title}`);
  }, []);

  const nextTrack = useCallback(() => {
    setMedia((m) => {
      if (m.queue.length === 0) return m;
      const [head, ...rest] = m.queue;
      return {
        video: head,
        queue: rest,
        history: m.video ? [...m.history.slice(-20), m.video] : m.history,
      };
    });
    setMediaMinimized(false);
  }, []);

  const prevTrack = useCallback(() => {
    setMedia((m) => {
      if (m.history.length === 0) return m;
      const prev = m.history[m.history.length - 1];
      return {
        video: prev,
        queue: m.video ? [m.video, ...m.queue] : m.queue,
        history: m.history.slice(0, -1),
      };
    });
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }, [router]);

  // MD-only: pull a verbatim mirror of everything ever recorded
  const downloadBackup = useCallback(async () => {
    try {
      const res = await fetch("/api/backup");
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || "Vault backup refused.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pinehills-vault-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      vaultSeal("Vault mirror downloaded — keep it off-device");
    } catch (e) {
      vaultSeal(e instanceof Error ? e.message : "Vault backup failed.");
    }
  }, []);

  // ---------- keyboard command system ----------
  const navigate = useCallback((v: ViewKey) => setView(v), []);

  const quickEntry = useCallback((type: "income" | "expense") => {
    if (isPrincipal) return; // observer clearance — no pens, no quick entry
    setView(type === "income" ? "income" : "outgoing");
    // let the view mount, then fire its create modal
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent("ph-quick-entry", { detail: { type } }));
    }, 480);
  }, [isPrincipal]);

  useHotkeys({
    onMedia: () => setMediaOpen(true),
    onNavigate: navigate,
    onNewIncome: () => quickEntry("income"),
    onNewExpense: () => quickEntry("expense"),
    suspended: mediaOpen || requestsOpen,
  });

  const roleBadge = isMD
    ? { label: "SUPREME COMMAND", cls: "border-amber-500/40 bg-amber-500/10 text-amber-300", icon: Crown }
    : isPrincipal
      ? {
          label: "HONOURED OBSERVER · VIEW ONLY",
          cls: "border-[#c4b5fd]/60 bg-gradient-to-r from-[#a855f7]/10 to-[#ec4899]/10 text-[#7c3aed]",
          icon: Sparkles,
        }
      : { label: "ACCOUNT OFFICE", cls: "border-emerald-600/25 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300", icon: ReceiptText };

  return (
    <div className={`relative min-h-screen ${t.page}`}>
      <div className="print-root mx-auto flex w-full max-w-[1500px]">
        {/* ===== sidebar (desktop) ===== */}
        <motion.aside
          {...fall(0.05)}
          className={`sticky top-0 hidden h-screen w-[250px] shrink-0 flex-col border-r px-4 py-6 md:flex ${
            t.dark ? "border-amber-500/12 bg-black/40 backdrop-blur-xl" : "border-black/[0.06] bg-white"
          }`}
        >
          {/* brand — crest in a warm cream/gold badge so the yellow feels intentional */}
          <div className="mb-8 flex items-center gap-3 px-2">
            <span className="crest-badge flex h-12 w-12 items-center justify-center rounded-2xl">
              <img src="/brand/logo.png" alt="Pine Hills INAHS crest" className="h-10 w-10 object-contain" />
            </span>
            <div>
              <p className={`font-mono text-[15px] font-bold tracking-[0.18em] ${t.textMain}`}>PHINE-ERP</p>
              <p className={`font-mono text-[8.5px] tracking-[0.22em] ${t.textFaint}`}>
                PINE HILLS · ABBOTTABAD
              </p>
            </div>
          </div>

          {/* nav */}
          <nav className="space-y-1.5" aria-label="Main navigation">
            {NAV.map((item, i) => {
              const active = view === item.key;
              return (
                <motion.button
                  key={item.key}
                  {...fall(0.12 + i * 0.08)}
                  onClick={() => setView(item.key)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-sm transition ${
                    active ? t.navActive : t.navIdle
                  }`}
                >
                  <item.icon className={`h-[18px] w-[18px] ${active ? "" : "opacity-70"}`} />
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="nav-dot"
                      className={`ml-auto h-1.5 w-1.5 rounded-full ${t.dark ? "bg-amber-400" : "bg-emerald-600"}`}
                    />
                  )}
                </motion.button>
              );
            })}
          </nav>

          {/* music corner — the pop-up media player */}
          <motion.button
            {...fall(0.3)}
            onClick={() => setMediaOpen(true)}
            className={`mt-5 flex items-center gap-3 rounded-xl border border-dashed px-3.5 py-3 text-left transition hover:-translate-y-0.5 ${
              t.dark ? "border-amber-500/25 hover:bg-amber-500/[0.06]" : "border-black/[0.12] hover:bg-black/[0.03]"
            }`}
            aria-label="Open media player"
          >
            <Clapperboard className={`h-[18px] w-[18px] shrink-0 ${t.dark ? "text-amber-300" : "text-[#c40024]"}`} />
            <span className="min-w-0">
              <span className={`block text-[12.5px] font-semibold ${t.textMain}`}>Music corner</span>
              <span className={`block font-mono text-[8.5px] tracking-[0.16em] ${t.textFaint}`}>
                SONGS · QUEUE · POP-UP
              </span>
            </span>
            {video && !mediaMinimized ? (
              <span className="ml-auto flex h-5 items-end gap-[3px]" aria-hidden>
                {[0.9, 0.6, 1.1, 0.75, 0.5].map((d, i) => (
                  <span key={i} className="eq-bar h-4" style={{ animationDuration: `${d}s`, animationDelay: `${i * 0.12}s` }} />
                ))}
              </span>
            ) : (
              <span className="ml-auto h-1.5 w-1.5" />
            )}
          </motion.button>

          {/* browser — the MD's window to the web */}
          {isMD && (
            <motion.button
              {...fall(0.34)}
              onClick={() => setView("browser")}
              className={`mt-3 flex items-center gap-3 rounded-xl border border-dashed px-3.5 py-3 text-left transition hover:-translate-y-0.5 ${
                view === "browser"
                  ? t.navActive
                  : t.dark
                    ? "border-amber-500/25 hover:bg-amber-500/[0.06]"
                    : "border-black/[0.12] hover:bg-black/[0.03]"
              }`}
              aria-label="Open the built-in browser"
              aria-current={view === "browser" ? "page" : undefined}
            >
              <Globe className={`h-[18px] w-[18px] shrink-0 ${t.dark ? "text-amber-300" : "text-[#c40024]"}`} />
              <span className="min-w-0">
                <span className={`block text-[12.5px] font-semibold ${t.textMain}`}>Browser</span>
                <span className={`block font-mono text-[8.5px] tracking-[0.16em] ${t.textFaint}`}>
                  SEARCH · SITES · READER
                </span>
              </span>
            </motion.button>
          )}

          {/* Kittu api Corner — her happy place */}
          {isPrincipal && (
            <motion.button
              {...fall(0.34)}
              onClick={() => setView("corner")}
              className={`mt-3 flex items-center gap-3 rounded-xl border border-dashed px-3.5 py-3 text-left transition hover:-translate-y-0.5 ${
                view === "corner"
                  ? "border-[#ec4899]/40 bg-gradient-to-r from-[#a855f7]/[0.12] to-[#ec4899]/[0.10]"
                  : "border-[#f9d5e5] hover:bg-[#fff5fa]"
              }`}
              aria-label="Open the Kittu api corner"
              aria-current={view === "corner" ? "page" : undefined}
            >
              <Cat className={`h-[18px] w-[18px] shrink-0 ${view === "corner" ? "text-pink-500" : "text-pink-400"}`} />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-semibold text-[#2b2140]">Kittu api Corner</span>
                <span className="block font-mono text-[8.5px] tracking-[0.16em] text-[#a79ec4]">
                  MUSIC · AI · DIARY · PET · WORLD
                </span>
              </span>
            </motion.button>
          )}

          {/* edit-permission requests — Account Office tracker */}
          {isAO && (
            <motion.button
              {...fall(0.34)}
              onClick={() => setRequestsOpen(true)}
              className={`mt-3 flex items-center gap-3 rounded-xl border border-dashed px-3.5 py-3 text-left transition hover:-translate-y-0.5 ${
                t.dark ? "border-amber-500/25 hover:bg-amber-500/[0.06]" : "border-black/[0.12] hover:bg-black/[0.03]"
              }`}
              aria-label="My edit requests"
            >
              <FileLock2 className={`h-[18px] w-[18px] shrink-0 ${t.dark ? "text-amber-300" : "text-[#c40024]"}`} />
              <span className="min-w-0">
                <span className={`block text-[12.5px] font-semibold ${t.textMain}`}>Edit requests</span>
                <span className={`block font-mono text-[8.5px] tracking-[0.16em] ${t.textFaint}`}>
                  PERMISSION · ASK THE MD
                </span>
              </span>
              {reqCount > 0 && (
                <span className={`ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[9.5px] font-bold ${t.dark ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-700"}`}>
                  {reqCount}
                </span>
              )}
            </motion.button>
          )}

          {/* mini balance */}
          {stats && (
            <motion.div {...fall(0.4)} className={`mt-4 rounded-xl border p-3.5 ${t.dark ? "border-amber-500/15 bg-amber-500/[0.04]" : "border-black/[0.05] bg-[#f5f5f7]"}`}>
              <p className={`text-[9px] font-semibold uppercase tracking-[0.2em] ${t.textFaint}`}>Net Position</p>
              <p className={`mt-1 text-lg font-bold tnum ${t.dark ? "gold-text" : "text-emerald-700"}`}>
                {fmtPKR(stats.net)}
              </p>
            </motion.div>
          )}

          {/* user */}
          <div className="mt-auto space-y-3">
            {isMD && (
              <motion.button
                {...fall(0.46)}
                onClick={downloadBackup}
                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${t.dark ? "border-emerald-500/20 bg-emerald-500/[0.05] hover:bg-emerald-500/[0.12]" : "border-emerald-600/15 bg-emerald-50 hover:bg-emerald-100"}`}
              >
                <DatabaseBackup className={`h-[18px] w-[18px] shrink-0 ${t.dark ? "text-emerald-300" : "text-emerald-700"}`} />
                <span className="min-w-0">
                  <span className={`block text-[12.5px] font-semibold ${t.textMain}`}>Vault Backup</span>
                  <span className={`block font-mono text-[8.5px] tracking-[0.16em] ${t.textFaint}`}>
                    EVERY RECORD · OFF-DEVICE MIRROR
                  </span>
                </span>
              </motion.button>
            )}
            <div className={`flex items-center gap-3 rounded-xl border p-3 ${t.dark ? "border-amber-500/15 bg-white/[0.02]" : "border-black/[0.05] bg-[#f5f5f7]"}`}>
              {isPrincipal ? (
                <span className="ava-frame flex h-10 w-10 items-center justify-center overflow-hidden rounded-full">
                  <img src="/kittu/kittu-companion.png" alt="Kittu api avatar" className="h-9 w-9 rounded-full object-cover" />
                </span>
              ) : (
                <div className={`flex h-9 w-9 items-center justify-center rounded-full text-[13px] font-bold ${t.dark ? "bg-amber-500/15 text-amber-300" : "bg-emerald-600/10 text-emerald-700"}`}>
                  {user.name.slice(0, 1)}
                </div>
              )}
              <div className="min-w-0">
                <p className={`truncate text-[13px] font-semibold ${t.textMain}`}>{user.name}</p>
                <p className={`truncate font-mono text-[9px] tracking-widest ${t.textFaint}`}>{user.email}</p>
              </div>
            </div>
            <button
              onClick={logout}
              className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-medium transition ${t.subtleBtn}`}
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </motion.aside>

        {/* ===== main ===== */}
        <div className="min-w-0 flex-1">
          {/* topbar */}
          <motion.header
            {...fall(0.1)}
            className={`sticky top-0 z-30 border-b px-4 py-3.5 backdrop-blur-xl sm:px-7 ${
              t.dark ? "border-amber-500/12 bg-[#0a0b0d]/75" : "border-black/[0.06] bg-[#f5f5f7]/85"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img src="/brand/logo.png" alt="Pine Hills INAHS crest" className="h-9 w-9 object-contain md:hidden" />
                <div className="min-w-0">
                  <h1 className={`truncate text-[17px] font-bold tracking-tight sm:text-xl ${t.textMain}`}>
                    {view === "browser" ? "Browser" : view === "corner" ? "Kittu api Corner" : NAV.find((n) => n.key === view)?.label}
                  </h1>
                  <p className={`hidden font-mono text-[9px] tracking-[0.2em] sm:block ${t.textFaint}`}>
                    PINE HILLS INSTITUTE OF NURSING &amp; ALLIED HEALTH SCIENCES
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!isPrincipal && <LiveClock dark={t.dark} />}

                {/* browser — MD only */}
                {isMD && (
                  <button
                    onClick={() => setView("browser")}
                    title="Built-in browser — search the web, open sites (MD)"
                    aria-label="Open the built-in browser"
                    className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition hover:-translate-y-0.5 ${
                      view === "browser"
                        ? t.navActive
                        : t.dark
                          ? "border-amber-500/30 bg-amber-500/[0.07] text-amber-200 hover:bg-amber-500/[0.16]"
                          : "border-black/[0.08] bg-white text-[#3d3d42] shadow-sm hover:border-[#e4002b]/30 hover:bg-[#fff2f4]"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">Browser</span>
                  </button>
                )}

                {/* media player */}
                <button
                  onClick={() => setMediaOpen(true)}
                  title="Media player — YouTube pop-up (v)"
                  aria-label="Open media player"
                  className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition hover:-translate-y-0.5 ${
                    t.dark
                      ? "border-amber-500/30 bg-amber-500/[0.07] text-amber-200 hover:bg-amber-500/[0.16]"
                      : "border-black/[0.08] bg-white text-[#3d3d42] shadow-sm hover:border-[#e4002b]/30 hover:bg-[#fff2f4]"
                  }`}
                >
                  <Clapperboard className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Media</span>
                  {video && !mediaMinimized && (
                    <motion.span layoutId="media-live" className="h-1.5 w-1.5 rounded-full bg-red-500" />
                  )}
                </button>

                {isMD && (
                  <button
                    onClick={() => setRequestsOpen(true)}
                    aria-label={`Edit permission requests — ${reqCount} pending`}
                    title="Edit permission requests from Account Office"
                    className={`relative flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition hover:-translate-y-0.5 ${
                      reqCount > 0
                        ? t.dark
                          ? "border-amber-400/60 bg-amber-500/[0.14] text-amber-200"
                          : "border-amber-400/70 bg-amber-50 text-amber-700"
                        : t.dark
                          ? "border-amber-500/25 bg-amber-500/[0.06] text-amber-200/80"
                          : "border-black/[0.08] bg-white text-[#3d3d42] shadow-sm"
                    }`}
                  >
                    <FileLock2 className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">Requests</span>
                    {reqCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e4002b] px-1 font-mono text-[8.5px] font-bold text-white">
                        {reqCount}
                      </span>
                    )}
                  </button>
                )}

                {isPrincipal ? (
                  /* ONE sleek status cluster — clock, live, vault, observer */
                  <span
                    className="flex items-center gap-2 rounded-full border border-[#f3d9ea] bg-white/85 px-3.5 py-1.5 font-mono text-[9px] font-bold tracking-[0.14em] text-[#6b5f8c] shadow-sm backdrop-blur-md"
                    title="Live vault connection · every record eternal · you see everything and can change nothing"
                  >
                    <span className="blink-dot inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span suppressHydrationWarning>{clockText}</span>
                    <span className="text-[#e0d3f2]">·</span> VAULT·ETERNAL
                    <span className="text-[#e0d3f2]">·</span>
                    <span className="inline-flex items-center gap-1 text-[#7c3aed]"><Sparkles className="h-3 w-3" /> OBSERVER</span>
                  </span>
                ) : (
                  <>
                    <span
                      className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[9px] font-bold tracking-[0.18em] lg:flex ${roleBadge.cls}`}
                    >
                      <roleBadge.icon className="h-3 w-3" /> {roleBadge.label}
                    </span>
                    <span
                      className={`vault-chip hidden items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[9px] tracking-[0.14em] sm:inline-flex ${
                        t.dark ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-300" : "border-emerald-600/20 bg-emerald-50 text-emerald-700"
                      }`}
                      title="Every entry is stamped permanently on the server vault — surviving any device loss or reset"
                    >
                      <CloudUpload className="h-3 w-3" />
                      VAULT · ETERNAL
                    </span>
                    <span
                      className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[9px] tracking-[0.14em] md:inline-flex ${
                        t.dark ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-300" : "border-emerald-600/20 bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      <span className="blink-dot inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      LIVE
                    </span>
                  </>
                )}
                {isMD && (
                  <button
                    onClick={downloadBackup}
                    aria-label="Download full vault backup (MD only)"
                    title="Download full vault backup — every record ever stamped"
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${t.dark ? "border-amber-500/25 bg-amber-500/[0.06] text-amber-300 hover:bg-amber-500/[0.16]" : "border-black/[0.06] bg-white text-emerald-700 shadow-sm hover:bg-emerald-50"}`}
                  >
                    <DatabaseBackup className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </motion.header>

          {/* content */}
          <main className="px-4 pb-28 pt-5 sm:px-7 md:pb-10">
            <AnimatePresence mode="wait">
              <motion.div
                key={view}
                initial={{ opacity: 0, y: -52, scale: 0.982, filter: "blur(12px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: 20, scale: 0.99, filter: "blur(7px)" }}
                transition={{ type: "spring", stiffness: 125, damping: 15.5 }}
              >
                {view === "dashboard" && <DashboardView user={user} stats={stats} t={t} onNavigate={setView} />}
                {view === "income" && <IncomeView user={user} t={t} onChanged={loadStats} />}
                {view === "outgoing" && <OutgoingView user={user} t={t} stats={stats} onChanged={loadStats} />}
                {view === "browser" && isMD && <BrowserView t={t} />}
                {view === "corner" && isPrincipal && (
                  <KittyCorner
                    user={user}
                    t={t}
                    playVideo={playVideo}
                    queueVideo={queueVideo}
                    currentVideo={video}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      <SealToast />

      {/* Kittu's mascot companion — honoured observer only */}
      {isPrincipal && <KittuCompanion mood={companionMood} insight={companionInsight} />}

      {/* ===== media overlay suite ===== */}
      <MediaPanel
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
        onPlay={playVideo}
        onQueue={queueVideo}
        t={t}
      />
      {video && (
        <FloatingPlayer
          video={video}
          queue={media.queue}
          minimized={mediaMinimized}
          onMinimize={() => setMediaMinimized((m) => !m)}
          onClose={() => {
            setMedia({ video: null, queue: [], history: [] });
            setMediaMinimized(false);
          }}
          onNext={nextTrack}
          onPrev={prevTrack}
          hasPrev={media.history.length > 0 || !!video.list}
          t={t}
          observer={isPrincipal}
        />
      )}

      {/* ===== edit-permission requests ===== */}
      {!isPrincipal && (
        <RequestsPanel
          open={requestsOpen}
          onClose={() => setRequestsOpen(false)}
          role={user.role}
          t={t}
          onChanged={loadStats}
        />
      )}

      {/* ===== mobile bottom nav ===== */}
      <nav
        className={`fixed inset-x-0 bottom-0 z-40 flex border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden ${
          t.dark ? "border-amber-500/12 bg-[#0a0b0d]/90" : "border-black/[0.06] bg-white/92"
        }`}
        aria-label="Mobile navigation"
      >
        {NAV.map((item) => {
          const active = view === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setView(item.key)}
              aria-current={active ? "page" : undefined}
              className="relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1"
            >
              <item.icon className={`h-5 w-5 ${active ? (t.dark ? "text-amber-300" : "text-emerald-600") : t.textFaint}`} />
              <span className={`text-[10px] font-medium ${active ? t.textMain : t.textFaint}`}>{item.mLabel}</span>
              {active && (
                <motion.span
                  layoutId="mobile-nav"
                  className={`absolute top-0 h-0.5 w-10 rounded-full ${t.dark ? "bg-amber-400" : "bg-emerald-600"}`}
                />
              )}
            </button>
          );
        })}
        {isMD && (
          <button
            onClick={() => setView("browser")}
            className="relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1"
            aria-label="Open the built-in browser"
            aria-current={view === "browser" ? "page" : undefined}
          >
            <Globe className={`h-5 w-5 ${view === "browser" ? (t.dark ? "text-amber-300" : "text-emerald-600") : t.textFaint}`} />
            <span className={`text-[10px] font-medium ${view === "browser" ? t.textMain : t.textFaint}`}>Web</span>
            {view === "browser" && (
              <motion.span
                layoutId="mobile-nav"
                className={`absolute top-0 h-0.5 w-10 rounded-full ${t.dark ? "bg-amber-400" : "bg-emerald-600"}`}
              />
            )}
          </button>
        )}
        {isPrincipal && (
          <button
            onClick={() => setView("corner")}
            className="relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1"
            aria-label="Open the Kittu api corner"
            aria-current={view === "corner" ? "page" : undefined}
          >
            <Cat className={`h-5 w-5 ${view === "corner" ? "text-pink-500" : t.textFaint}`} />
            <span className={`text-[10px] font-medium ${view === "corner" ? "text-pink-600" : t.textFaint}`}>Corner</span>
            {view === "corner" && (
              <motion.span
                layoutId="mobile-nav"
                className="absolute top-0 h-0.5 w-10 rounded-full bg-pink-500"
              />
            )}
          </button>
        )}
        <button
          onClick={() => setMediaOpen(true)}
          className="relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1"
          aria-label="Open media player"
        >
          <Clapperboard className={`h-5 w-5 ${video ? (t.dark ? "text-amber-300" : "text-[#c40024]") : t.textFaint}`} />
          <span className={`text-[10px] font-medium ${video ? t.textMain : t.textFaint}`}>Media</span>
          {video && !mediaMinimized && (
            <motion.span layoutId="media-live-mobile" className="absolute right-[22%] top-2 h-1.5 w-1.5 rounded-full bg-red-500" />
          )}
        </button>
        <button
          onClick={logout}
          className="relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1"
          aria-label="Sign out"
        >
          <LogOut className={`h-5 w-5 ${t.textFaint}`} />
          <span className={`text-[10px] font-medium ${t.textFaint}`}>Exit</span>
        </button>
      </nav>
    </div>
  );
}
