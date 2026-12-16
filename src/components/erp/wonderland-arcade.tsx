"use client";

// ============================================================
// WONDERLAND — ARCADE WING
// Side-Quest board · Gachapon machine · Chalkboard doodle
// scratchpad · Paper Airplane worry launcher · Fortune cookie.
// ============================================================

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Cookie, Eraser, Gift, Paperclip, Plus, RotateCcw, Stamp, Trash2 } from "lucide-react";
import { chimeCoin, chimeCrack, chimePop, chimeQuest, chimeWhoosh } from "@/lib/wonder-audio";
import {
  FORTUNES,
  GACHA_POOL,
  PROMPTS,
  pktDay,
  rollGacha,
  wlGet,
  wlSet,
  type GachaItem,
  type Quest,
} from "@/lib/wonderland";
import { CardTitle } from "@/components/erp/wonderland-care";
import { useWonder } from "@/components/erp/wonderland-core";
import { loadQuests } from "@/lib/wonderland";

const CARD = "wl-card p-5";

// ============================================================
// QUEST BOARD — main quests + side quests, confetti on done
// ============================================================

export function QuestBoard() {
  const { addCoins, celebrate, coins } = useWonder();
  const [quests, setQuests] = useState<Quest[]>([]);
  const [newSide, setNewSide] = useState("");
  const [justDone, setJustDone] = useState<string | null>(null);
  const day = pktDay();

  useEffect(() => {
    const t = setTimeout(() => setQuests(loadQuests()), 0);
    return () => clearTimeout(t);
  }, []);

  const persist = (q: Quest[]) => {
    setQuests(q);
    wlSet("quests", q);
  };

  const toggle = (id: string) => {
    const q = quests.find((x) => x.id === id);
    if (!q || q.done) return;
    chimeQuest();
    setJustDone(id);
    setTimeout(() => setJustDone(null), 700);
    addCoins(q.kind === "main" ? 2 : 1);
    celebrate(q.kind === "main" ? "confetti" : "stars");
    window.dispatchEvent(new CustomEvent("wl-quest", { detail: { kind: "done" } }));
    persist(quests.map((x) => (x.id === id ? { ...x, done: true, doneOn: day } : x)));
  };

  const addSide = () => {
    const label = newSide.trim();
    if (!label) return;
    chimePop();
    persist([...quests, { id: `q-${Date.now()}`, label, kind: "side", done: false, doneOn: null }]);
    setNewSide("");
  };

  const removeQuest = (id: string) => {
    chimePop();
    persist(quests.filter((q) => q.id !== id));
  };

  const mains = quests.filter((q) => q.kind === "main");
  const sides = quests.filter((q) => q.kind === "side");
  const doneCount = quests.filter((q) => q.done).length;

  const QuestRow = ({ q }: { q: Quest }) => (
    <motion.div
      layout
      className={`group flex items-center gap-2.5 rounded-xl px-3 py-2.5 transition ${q.done ? "bg-emerald-50/80" : "bg-white ring-1 ring-pink-100 hover:bg-pink-50/60"}`}
    >
      <button
        onClick={() => toggle(q.id)}
        disabled={q.done}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition ${q.done ? "quest-check bg-emerald-500 text-white" : "bg-white ring-2 ring-pink-300 hover:bg-pink-100"}`}
        aria-label={q.done ? "Completed" : "Mark done"}
      >
        {q.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </button>
      <span className={`min-w-0 flex-1 text-[12.5px] font-semibold ${q.done ? "text-emerald-700 line-through opacity-70" : "text-[#3f2d63]"}`}>
        {q.kind === "main" && <span className="mr-1.5 text-[10px] font-black text-violet-500">★</span>}
        {q.label}
      </span>
      {justDone === q.id && <span className="text-[11px] font-bold text-amber-500">+{q.kind === "main" ? 2 : 1} 🪙</span>}
      <button onClick={() => removeQuest(q.id)} className="opacity-0 transition group-hover:opacity-100" aria-label="Remove quest">
        <Trash2 className="h-3.5 w-3.5 text-[#c0aee0] hover:text-rose-500" />
      </button>
    </motion.div>
  );

  return (
    <div className={CARD}>
      <CardTitle emoji="🗺️" title="Side-Quest Board" sub={`${doneCount}/${quests.length} done · ${coins} focus coins in the jar`} />
      <div className="space-y-2">
        {mains.map((q) => <QuestRow key={q.id} q={q} />)}
      </div>
      <p className="mb-2 mt-4 font-mono text-[9px] font-bold tracking-[0.2em] text-[#a79ec4]">SIDE-QUESTS — THE FUN LITTLE ONES</p>
      <div className="space-y-2">
        {sides.map((q) => <QuestRow key={q.id} q={q} />)}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          value={newSide}
          onChange={(e) => setNewSide(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addSide()}
          placeholder="Add a tiny side-quest…"
          className="h-9 flex-1 rounded-full bg-white px-4 text-[12px] font-medium text-[#3f2d63] ring-1 ring-pink-200 outline-none placeholder:text-[#c0aee0] focus:ring-2 focus:ring-pink-300"
        />
        <button onClick={addSide} className="kittu-btn flex h-9 w-9 items-center justify-center rounded-full text-white" aria-label="Add side quest">
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// ============================================================
// GACHAPON — coin-op capsule machine
// ============================================================

const RARITY_TINT: Record<GachaItem["rarity"], { ring: string; label: string }> = {
  common: { ring: "ring-sky-200", label: "COMMON" },
  rare: { ring: "ring-violet-300", label: "RARE" },
  epic: { ring: "ring-pink-400", label: "EPIC" },
  legendary: { ring: "ring-amber-400", label: "LEGENDARY ✦" },
};

export function Gachapon() {
  const { coins, spendCoins } = useWonder();
  const [cranking, setCranking] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [last, setLast] = useState<GachaItem | null>(null);
  const [collection, setCollection] = useState<GachaItem[]>([]);
  const [crankKey, setCrankKey] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setCollection(wlGet<GachaItem[]>("gacha", [])), 0);
    return () => clearTimeout(t);
  }, []);

  const turnCrank = () => {
    if (cranking || dropping) return;
    if (!spendCoins(1)) {
      chimePop();
      return;
    }
    setCranking(true);
    setCrankKey((k) => k + 1);
    chimeWhoosh();
    setTimeout(() => {
      setCranking(false);
      setDropping(true);
      setTimeout(() => {
        const item = rollGacha();
        setLast(item);
        const next = [...collection, item];
        setCollection(next);
        wlSet("gacha", next.slice(-40));
        chimeCoin();
        setDropping(false);
      }, 1150);
    }, 900);
  };

  const uniqueKinds = new Set(collection.map((c) => `${c.emoji}${c.name}`)).size;

  return (
    <div className={CARD}>
      <CardTitle emoji="🎰" title="Gachapon Machine" sub="1 focus coin per capsule · finish quests to earn" />
      <div className="flex items-center gap-4">
        {/* the machine */}
        <div className="relative flex h-52 w-36 shrink-0 flex-col items-center overflow-hidden rounded-3xl bg-gradient-to-b from-pink-50 to-violet-50 ring-2 ring-white shadow-inner">
          {/* glass globe of balls */}
          <div className="relative mt-3 h-20 w-24 overflow-hidden rounded-full bg-gradient-to-br from-white/90 to-pink-100/80 ring-2 ring-pink-200/60">
            {GACHA_POOL.slice(0, 9).map((_, i) => (
              <span
                key={i}
                className="absolute rounded-full"
                style={{
                  left: `${8 + ((i * 31) % 72)}%`,
                  top: `${12 + ((i * 23) % 66)}%`,
                  width: 16,
                  height: 16,
                  background: ["#f9a8d4", "#c4b5fd", "#fda4af", "#93c5fd", "#fdba74", "#86efac"][i % 6],
                  boxShadow: "inset 0 -3px 6px rgba(0,0,0,0.12), inset 0 2px 3px rgba(255,255,255,0.7)",
                }}
              />
            ))}
          </div>
          {/* drop tray */}
          <div className="relative mt-2 h-14 w-20 rounded-xl bg-white/90 ring-2 ring-violet-200/70">
            <AnimatePresence>
              {dropping && (
                <motion.span
                  key="ball"
                  initial={{ y: -40, opacity: 0 }}
                  animate={{ y: 6, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 12 }}
                  className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-pink-300 to-violet-300 shadow-md ring-2 ring-white"
                />
              )}
              {last && !dropping && (
                <motion.span
                  key={last.id}
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="gacha-open-anim absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-2xl"
                >
                  {last.emoji}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          {/* coin slot + crank */}
          <div className="mt-2 flex w-full items-center justify-between px-4">
            <span className="h-2 w-6 rounded-full bg-amber-300 shadow-inner" aria-hidden />
            <span key={crankKey} className={`gacha-crank ${cranking ? "turning" : ""} block h-5 w-5 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 shadow-md`} aria-hidden />
          </div>
        </div>
        {/* right: prize + collection */}
        <div className="min-w-0 flex-1">
          {last ? (
            <motion.div key={last.id} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`rounded-2xl bg-white px-3 py-3 text-center ring-2 ${RARITY_TINT[last.rarity].ring}`}>
              <p className="text-[9px] font-black tracking-[0.2em] text-[#a79ec4]">{RARITY_TINT[last.rarity].label}</p>
              <p className="mt-1 text-3xl" aria-hidden>{last.emoji}</p>
              <p className="text-[12.5px] font-bold text-[#3f2d63]">{last.name}</p>
            </motion.div>
          ) : (
            <div className="rounded-2xl bg-white/70 px-3 py-4 text-center ring-1 ring-pink-100">
              <Gift className="mx-auto h-6 w-6 text-pink-300" />
              <p className="mt-1.5 text-[11.5px] font-semibold text-[#6b5f8c]">Turn the crank — every capsule hides a tiny treasure.</p>
            </div>
          )}
          <button
            onClick={turnCrank}
            disabled={cranking || dropping}
            className="kittu-btn mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-full text-[13px] font-semibold text-white disabled:opacity-60"
          >
            🪙 {coins} coins · Turn the crank
          </button>
          <p className="mt-2 text-center font-mono text-[9.5px] font-bold tracking-widest text-[#a79ec4]">
            {uniqueKinds} KINDS COLLECTED
          </p>
        </div>
      </div>
      {/* sticker sheet */}
      {collection.length > 0 && (
        <div className="wl-scroll mt-3 flex max-h-16 flex-wrap gap-1.5 overflow-y-auto">
          {collection.slice(-24).reverse().map((c) => (
            <span key={c.id} className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-base shadow-sm ring-1 ring-pink-100" title={c.name}>
              {c.emoji}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// CHALKBOARD DOODLE SCRATCHPAD
// ============================================================

const CRAYONS = ["#ec4899", "#a855f7", "#34d399", "#fbbf24", "#f87171", "#38bdf8", "#2b2140", "#f9a8d4"];

export function DoodlePad() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [color, setColor] = useState(CRAYONS[0]);
  const [width, setWidth] = useState(5);
  const [stampsOn, setStampsOn] = useState(false);
  const { celebrate } = useWonder();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = 2;
    canvas.width = canvas.offsetWidth * dpr;
    canvas.height = canvas.offsetHeight * dpr;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#fffdf9";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  const pos = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e: React.PointerEvent) => {
    const ctx = canvasRef.current!.getContext("2d")!;
    const p = pos(e);
    if (stampsOn) {
      ctx.font = "20px serif";
      ctx.fillText(["🌸", "⭐", "🐾", "💖", "🍓"][Math.floor(Math.random() * 5)], p.x - 10, p.y + 8);
      chimePop();
      return;
    }
    drawing.current = true;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    chimePop();
  };

  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const ctx = canvasRef.current!.getContext("2d")!;
    const p = pos(e);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };

  const end = () => {
    drawing.current = false;
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas!.getContext("2d")!;
    ctx.fillStyle = "#fffdf9";
    ctx.fillRect(0, 0, canvas!.offsetWidth, canvas!.offsetHeight);
    chimePop();
  };

  const pinToBoard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    chimeCoin();
    celebrate("stars");
    window.dispatchEvent(new CustomEvent("wl-pin-doodle", { detail: { dataUrl: canvas.toDataURL("image/png") } }));
  };

  return (
    <div className={CARD}>
      <CardTitle emoji="🖍️" title="Doodle Scratchpad" sub="Crayons, gel pens, stamps — pin art to the moodboard" />
      <canvas
        ref={canvasRef}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerLeave={end}
        className="chalk-canvas h-44 w-full bg-[#fffdf9]"
        aria-label="Doodle canvas"
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {CRAYONS.map((c) => (
          <button
            key={c}
            onClick={() => { setColor(c); setStampsOn(false); }}
            className={`h-7 w-7 rounded-full transition ${color === c && !stampsOn ? "scale-110 ring-2 ring-[#3f2d63]/40 ring-offset-2" : "ring-1 ring-black/10"}`}
            style={{ background: c }}
            aria-label={`Crayon ${c}`}
          />
        ))}
        <button
          onClick={() => setStampsOn(!stampsOn)}
          className={`flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-bold transition ${stampsOn ? "kittu-btn text-white" : "bg-white text-[#6b5f8c] ring-1 ring-pink-200"}`}
        >
          <Stamp className="h-3.5 w-3.5" /> Stamps
        </button>
        <label className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1.5 ring-1 ring-pink-200" title="Brush size">
          <span className="text-[13px]" aria-hidden>🖌️</span>
          <input type="range" min={2} max={16} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="wl-range w-16" aria-label="Brush size" />
        </label>
        <button onClick={clear} className="flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-[11px] font-bold text-[#6b5f8c] ring-1 ring-pink-200 hover:bg-pink-50" aria-label="Clear canvas">
          <Eraser className="h-3.5 w-3.5" /> Clear
        </button>
        <button onClick={pinToBoard} className="kittu-btn flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold text-white">
          <Paperclip className="h-3.5 w-3.5" /> Pin to board
        </button>
      </div>
    </div>
  );
}

// ============================================================
// PAPER AIRPLANE — worry & wish launcher
// ============================================================

export function PaperPlane() {
  const [text, setText] = useState("");
  const [flying, setFlying] = useState<{ id: number; text: string } | null>(null);
  const [launched, setLaunched] = useState(0);
  const idRef = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setLaunched(wlGet<{ n: number }>("planes", { n: 0 }).n), 0);
    return () => clearTimeout(t);
  }, []);

  const launch = () => {
    const t = text.trim();
    if (!t) return;
    chimeWhoosh();
    setFlying({ id: ++idRef.current, text: t });
    setText("");
    const n = launched + 1;
    setLaunched(n);
    wlSet("planes", { n });
    setTimeout(() => setFlying(null), 3600);
  };

  return (
    <div className={`${CARD} relative overflow-visible`}>
      <CardTitle emoji="✈️" title="Worry & Wish Launcher" sub="Fold it, launch it, let it go" />
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type a stray thought, a wish, or something annoying…"
        rows={2}
        className="w-full resize-none rounded-2xl bg-white px-4 py-3 text-[12.5px] font-medium text-[#3f2d63] ring-1 ring-pink-200 outline-none placeholder:text-[#c0aee0] focus:ring-2 focus:ring-pink-300"
      />
      <button
        onClick={launch}
        disabled={!text.trim()}
        className="kittu-btn mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-full text-[13px] font-semibold text-white disabled:opacity-50"
      >
        Fold &amp; launch ✈️
      </button>
      <p className="mt-2.5 text-center font-mono text-[9.5px] font-bold tracking-widest text-[#a79ec4]">{launched} THOUGHTS SET FREE</p>
      {/* the flying plane overlay */}
      <AnimatePresence>
        {flying && (
          <motion.div
            key={flying.id}
            className="pointer-events-none fixed left-6 top-1/3 z-[85]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="relative">
              <span className="plane-fly block text-3xl drop-shadow-md" aria-hidden>✈️</span>
              <span className="plane-fly absolute -top-7 left-0 max-w-[180px] truncate rounded-lg bg-white px-2 py-1 text-[10px] font-semibold text-[#6b5f8c] shadow-md ring-1 ring-pink-100">
                {flying.text}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ============================================================
// FORTUNE COOKIE — daily crack + random prompt generator
// ============================================================

export function FortuneCookie() {
  const [cracked, setCracked] = useState(false);
  const [cracking, setCracking] = useState(false);
  const [fortune, setFortune] = useState<string>("");
  const [promptCat, setPromptCat] = useState(0);
  const [prompt, setPrompt] = useState<string | null>(null);
  const day = pktDay();

  useEffect(() => {
    const t = setTimeout(() => {
      setCracked(wlGet<string>("fortune-day", "") === day);
      setFortune(wlGet<string>("fortune-day", "") === day ? wlGet<string>("fortune-text", "") : "");
    }, 0);
    return () => clearTimeout(t);
  }, [day]);

  const crack = () => {
    if (cracked || cracking) return;
    setCracking(true);
    chimeCrack();
    setTimeout(() => {
      const f = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
      setFortune(f);
      setCracking(false);
      setCracked(true);
      wlSet("fortune-day", day);
      wlSet("fortune-text", f);
    }, 550);
  };

  const rerollPrompt = () => {
    const cat = PROMPTS[promptCat];
    setPrompt(cat.items[Math.floor(Math.random() * cat.items.length)]);
    chimePop();
  };

  return (
    <div className={CARD}>
      <CardTitle emoji="🥠" title="Daily Fortune Cookie" sub={cracked ? "Come back tomorrow for another" : "One crack per day — make it count"} />
      <div className="flex flex-col items-center">
        <AnimatePresence mode="wait">
          {!cracked ? (
            <motion.button
              key="cookie"
              onClick={crack}
              className={`relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-amber-100 via-amber-200 to-amber-300 text-5xl shadow-[0_14px_30px_-10px_rgba(245,158,11,0.5)] ring-2 ring-amber-200 transition hover:scale-105 ${cracking ? "cookie-crack" : ""}`}
              aria-label="Crack the fortune cookie"
            >
              🥠
              <span className="absolute -right-2 -top-2 rounded-full bg-white px-2 py-0.5 text-[9px] font-bold text-amber-600 shadow ring-1 ring-amber-200">
                fresh
              </span>
            </motion.button>
          ) : (
            <motion.div key="slip" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full">
              <div className="fortune-paper mx-auto max-w-[92%] rounded-xl bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] px-4 py-4 text-center ring-1 ring-amber-200">
                <Cookie className="mx-auto mb-1.5 h-4 w-4 text-amber-500" />
                <p className="text-[12.5px] font-semibold leading-relaxed text-[#78350f]">“{fortune}”</p>
                <p className="mt-2 font-mono text-[8.5px] font-bold tracking-[0.2em] text-amber-500">— FORTUNE No. {day.split("-").join("")}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* random prompt generator */}
      <div className="mt-4 border-t border-dashed border-pink-200 pt-3">
        <div className="flex flex-wrap gap-1.5">
          {PROMPTS.map((c, i) => (
            <button
              key={c.key}
              onClick={() => { setPromptCat(i); setPrompt(null); chimePop(); }}
              className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold transition ${i === promptCat ? "kittu-btn text-white" : "bg-white text-[#8d80b3] ring-1 ring-pink-200 hover:bg-pink-50"}`}
            >
              {c.emoji} {c.label}
            </button>
          ))}
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <div className={`min-h-9 flex-1 rounded-xl px-3 py-2 text-[12px] font-semibold leading-snug ${prompt ? "bg-white text-[#3f2d63] ring-1 ring-violet-200" : "bg-white/60 text-[#c0aee0] ring-1 ring-pink-100"}`}>
            {prompt ?? "Tap for a random micro-prompt…"}
          </div>
          <button onClick={rerollPrompt} className="kittu-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white" aria-label="New prompt">
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
