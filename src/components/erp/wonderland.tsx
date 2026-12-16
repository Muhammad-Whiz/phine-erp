"use client";

// ============================================================
// PHINE-ERP — WONDERLAND (the World room)
// Kittu api's garden of little joys: mood constellation, time
// capsule, moodboard pinboard, gratitude jar, lofi tape deck,
// herbarium, firefly jar, world clocks, Narnia wardrobe and
// the Paws & Plants garden. Composes the care + arcade wings.
// ============================================================

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flower2, Heart, Image as ImageIcon, Lock, Moon, Quote, Sparkles, Sun, Unlock, X } from "lucide-react";
import { chimeBell, chimePop } from "@/lib/wonder-audio";
import {
  CLOCK_CITIES,
  MOOD_SET,
  SKY_VIBES,
  PIN_COLORS,
  WARDROBE,
  pktDay,
  wlGet,
  wlSet,
  type CapsuleNote,
  type GratitudeNote,
  type HerbariumEntry,
  type MoodStar,
  type PinNote,
} from "@/lib/wonderland";
import { CardTitle, CafeTimer, FirstAidCorner, HydrationGarden, Pillbox, PocketFridge, PulseMonitor, SoundscapeMixer, VibeCheckup } from "@/components/erp/wonderland-care";
import { DoodlePad, FortuneCookie, Gachapon, PaperPlane, QuestBoard } from "@/components/erp/wonderland-arcade";
import { useWonder as useWonderCore } from "@/components/erp/wonderland-core";

const CARD = "wl-card p-5";

// ============================================================
// MOOD CONSTELLATION
// ============================================================

export function Constellation() {
  const [stars, setStars] = useState<MoodStar[]>([]);
  const [hovered, setHovered] = useState<MoodStar | null>(null);
  const [mood, setMood] = useState(MOOD_SET[3]);
  const [energy, setEnergy] = useState<3 | 4 | 5>(4);
  const [note, setNote] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setStars(wlGet<MoodStar[]>("moods", [])), 0);
    return () => clearTimeout(t);
  }, []);

  const save = (list: MoodStar[]) => {
    setStars(list);
    wlSet("moods", list);
  };

  const today = pktDay();
  const alreadyToday = stars.some((s) => s.day === today);
  const monthStars = useMemo(() => {
    const prefix = today.slice(0, 7);
    return stars.filter((s) => s.day.startsWith(prefix));
  }, [stars, today]);

  const addStar = () => {
    if (alreadyToday) return;
    chimeBell();
    save([...stars, { day: today, mood, energy, note: note.trim() }]);
    setNote("");
  };

  const dayNum = (d: string) => Number(d.slice(8, 10));

  return (
    <div className={CARD}>
      <CardTitle emoji="✨" title="Mood Constellation" sub={alreadyToday ? "Tonight's star is already placed" : "Place tonight's star — watch a galaxy form"} />
      {/* the night sky */}
      <div className="relative h-44 overflow-hidden rounded-2xl bg-gradient-to-b from-[#2e2a4f] via-[#3b3366] to-[#4a3f7c]">
        {/* faint background stars */}
        {Array.from({ length: 26 }, (_, i) => (
          <span
            key={`bg-${i}`}
            className="absolute h-[2px] w-[2px] rounded-full bg-white/50"
            style={{ left: `${(i * 3.9 + 2) % 100}%`, top: `${(i * 7.3 + 5) % 100}%` }}
            aria-hidden
          />
        ))}
        {/* constellation lines */}
        {monthStars.length > 1 && (
          <svg className="absolute inset-0 h-full w-full" aria-hidden>
            {monthStars.slice(0, -1).map((s, i) => {
              const next = monthStars[i + 1];
              const x1 = ((dayNum(s.day) - 1) / 30) * 92 + 4;
              const y1 = 100 - s.energy * 15 + 6;
              const x2 = ((dayNum(next.day) - 1) / 30) * 92 + 4;
              const y2 = 100 - next.energy * 15 + 6;
              return <line key={i} className="constel-line" x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`} />;
            })}
          </svg>
        )}
        {/* the month's stars */}
        {monthStars.map((s) => (
          <button
            key={s.day}
            className="constel-star absolute"
            style={{ left: `${((dayNum(s.day) - 1) / 30) * 92 + 4}%`, top: `${100 - s.energy * 15 + 2}%` }}
            onMouseEnter={() => setHovered(s)}
            onMouseLeave={() => setHovered(null)}
            aria-label={`Mood on ${s.day}`}
          >
            <span className="block text-xl drop-shadow-[0_0_6px_rgba(253,224,71,0.8)]">{s.mood}</span>
          </button>
        ))}
        {/* hover polaroid */}
        <AnimatePresence>
          {hovered && (
            <motion.div
              initial={{ opacity: 0, y: 8, rotate: -3 }}
              animate={{ opacity: 1, y: 0, rotate: -2 }}
              exit={{ opacity: 0 }}
              className="absolute bottom-2 left-2 max-w-[190px] rounded-lg bg-white px-2.5 py-1.5 shadow-lg"
            >
              <p className="text-[9px] font-bold text-[#a79ec4]">{hovered.day}</p>
              <p className="text-[11px] font-semibold text-[#3f2d63]">
                {hovered.mood} · energy {hovered.energy}/5{hovered.note ? ` — ${hovered.note}` : ""}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {/* today's placement */}
      {!alreadyToday && (
        <div className="mt-3 rounded-2xl bg-white px-3 py-3 ring-1 ring-violet-100">
          <div className="flex flex-wrap gap-1.5">
            {MOOD_SET.map((m) => (
              <button
                key={m}
                onClick={() => { setMood(m); chimePop(); }}
                className={`h-8 w-8 rounded-full text-lg transition ${mood === m ? "scale-110 bg-violet-100 ring-2 ring-violet-300" : "hover:bg-pink-50"}`}
                aria-label={`Mood ${m}`}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#6b5f8c]">Energy</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => setEnergy(n as 3 | 4 | 5)}
                className={`h-2.5 w-6 rounded-full transition ${n <= energy ? "bg-gradient-to-r from-pink-400 to-violet-400" : "bg-violet-100"}`}
                aria-label={`Energy ${n}`}
              />
            ))}
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addStar()}
              placeholder="one-line memory…"
              className="h-8 flex-1 rounded-full bg-white px-3 text-[11.5px] font-medium text-[#3f2d63] ring-1 ring-pink-200 outline-none placeholder:text-[#c0aee0]"
            />
            <button onClick={addStar} className="kittu-btn flex h-8 items-center rounded-full px-3.5 text-[11.5px] font-bold text-white">
              Place star
            </button>
          </div>
        </div>
      )}
      <p className="mt-2.5 font-mono text-[9px] font-bold tracking-[0.2em] text-[#a79ec4]">{monthStars.length} STARS THIS MONTH</p>
    </div>
  );
}

// ============================================================
// TIME CAPSULE — locked notes for future Kittu
// ============================================================

export function TimeCapsule() {
  const [notes, setNotes] = useState<CapsuleNote[]>([]);
  const [text, setText] = useState("");
  const [months, setMonths] = useState(6);
  const [kind, setKind] = useState<CapsuleNote["kind"]>("note");

  useEffect(() => {
    const t = setTimeout(() => setNotes(wlGet<CapsuleNote[]>("capsule", [])), 0);
    return () => clearTimeout(t);
  }, []);

  const save = (list: CapsuleNote[]) => {
    setNotes(list);
    wlSet("capsule", list);
  };

  const drop = () => {
    const t = text.trim();
    if (!t) return;
    chimeBell();
    const unlock = new Date();
    unlock.setMonth(unlock.getMonth() + months);
    save([{ id: `cap-${Date.now()}`, text: t, kind, createdAt: new Date().toISOString(), unlockOn: unlock.toISOString().slice(0, 10), opened: false }, ...notes]);
    setText("");
  };

  const nowDay = pktDay();
  const locked = notes.filter((n) => n.unlockOn > nowDay);
  const ready = notes.filter((n) => n.unlockOn <= nowDay);

  return (
    <div className={CARD}>
      <CardTitle emoji="🔐" title="Secret Time Capsule" sub="Notes to future Kittu — with unlock dates" />
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Dear future me…"
        rows={2}
        className="w-full resize-none rounded-2xl bg-white px-4 py-3 text-[12.5px] font-medium text-[#3f2d63] ring-1 ring-violet-200 outline-none placeholder:text-[#c0aee0] focus:ring-2 focus:ring-violet-300"
      />
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {(["note", "wish", "memory"] as const).map((k) => (
          <button key={k} onClick={() => setKind(k)} className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${kind === k ? "kittu-btn text-white" : "bg-white text-[#8d80b3] ring-1 ring-pink-200"}`}>
            {k === "note" ? "📝 note" : k === "wish" ? "🌟 wish" : "📷 memory"}
          </button>
        ))}
        <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className="h-8 rounded-full bg-white px-3 text-[11px] font-bold text-[#3f2d63] ring-1 ring-pink-200 outline-none" aria-label="Unlock after months">
          {[1, 3, 6, 12].map((m) => (
            <option key={m} value={m}>unlock in {m} month{m > 1 ? "s" : ""}</option>
          ))}
        </select>
        <button onClick={drop} className="kittu-btn flex h-9 items-center gap-1.5 rounded-full px-4 text-[12px] font-bold text-white">
          <Lock className="h-3.5 w-3.5" /> Seal it
        </button>
      </div>
      <div className="wl-scroll mt-3 max-h-44 space-y-2 overflow-y-auto pr-1">
        {ready.map((n) => (
          <motion.div key={n.id} initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-xl bg-gradient-to-r from-amber-50 to-pink-50 px-3 py-2.5 ring-1 ring-amber-200">
            <p className="flex items-center gap-1.5 text-[9px] font-black tracking-widest text-amber-600"><Unlock className="h-3 w-3" /> UNLOCKED · {n.unlockOn}</p>
            <p className="mt-1 text-[12.5px] font-semibold text-[#3f2d63]">{n.text}</p>
          </motion.div>
        ))}
        {locked.map((n) => (
          <div key={n.id} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-violet-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50"><Lock className="h-3.5 w-3.5 text-violet-400" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold text-[#6b5f8c]">Sealed until {n.unlockOn}</p>
              <p className="text-[9.5px] font-medium text-[#a79ec4]">sealed on {n.createdAt.slice(0, 10)} · {n.kind}</p>
            </div>
            <span className="text-[11px] font-bold text-violet-300">🔒</span>
          </div>
        ))}
        {!notes.length && <p className="py-3 text-center text-[11.5px] font-medium text-[#a79ec4]">No capsules yet — the future is waiting for its first letter.</p>}
      </div>
    </div>
  );
}

// ============================================================
// MOODBOARD PINBOARD — draggable corkboard
// ============================================================

export function Moodboard() {
  const [pins, setPins] = useState<PinNote[]>([]);
  const [draft, setDraft] = useState("");
  const [color, setColor] = useState(PIN_COLORS[0]);
  const boardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setPins(wlGet<PinNote[]>("pins", [])), 0);
    const onDoodle = (e: Event) => {
      const dataUrl = (e as CustomEvent).detail?.dataUrl as string | undefined;
      if (!dataUrl) return;
      chimePop();
      setPins((prev) => {
        const next: PinNote[] = [...prev, { id: `pin-${Date.now()}`, text: "", color: "#fff", emoji: "🎨", x: 8 + Math.random() * 60, y: 12 + Math.random() * 45, rot: Math.random() * 8 - 4, dataUrl }];
        wlSet("pins", next);
        return next;
      });
    };
    window.addEventListener("wl-pin-doodle", onDoodle);
    return () => {
      clearTimeout(t);
      window.removeEventListener("wl-pin-doodle", onDoodle);
    };
  }, []);

  const save = (list: PinNote[]) => {
    setPins(list);
    wlSet("pins", list);
  };

  const addPin = () => {
    const t = draft.trim();
    if (!t) return;
    chimePop();
    save([...pins, { id: `pin-${Date.now()}`, text: t, color, emoji: ["📌", "🌸", "⭐", "💭", "🎀"][Math.floor(Math.random() * 5)], x: 10 + Math.random() * 62, y: 10 + Math.random() * 55, rot: Math.random() * 7 - 3.5 }]);
    setDraft("");
  };

  const onPointerDown = (e: React.PointerEvent, pin: PinNote) => {
    const rect = boardRef.current!.getBoundingClientRect();
    dragRef.current = { id: pin.id, dx: e.clientX - rect.left - pin.x, dy: e.clientY - rect.top - pin.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = Math.max(2, Math.min(e.clientX - rect.left - d.dx, rect.width - 90));
    const y = Math.max(2, Math.min(e.clientY - rect.top - d.dy, rect.height - 60));
    setPins((prev) => {
      const next = prev.map((p) => (p.id === d.id ? { ...p, x, y } : p));
      wlSet("pins", next);
      return next;
    });
  };

  const removePin = (id: string) => {
    chimePop();
    save(pins.filter((p) => p.id !== id));
  };

  return (
    <div className={CARD}>
      <CardTitle emoji="📌" title="Moodboard Pinboard" sub="Drag everything around — it remembers" />
      <div
        ref={boardRef}
        onPointerMove={onPointerMove}
        onPointerUp={() => (dragRef.current = null)}
        className="relative h-56 overflow-hidden rounded-2xl ring-1 ring-amber-200/70"
        style={{
          background:
            "radial-gradient(rgba(120,72,20,0.14) 1.4px, transparent 1.4px) 0 0/14px 14px, linear-gradient(160deg, #f7e8d2, #f0dbb8)",
        }}
      >
        {pins.map((p) => (
          <div
            key={p.id}
            className="pin-note"
            style={{ left: p.x, top: p.y, transform: `rotate(${p.rot}deg)`, maxWidth: 96 }}
            onPointerDown={(e) => onPointerDown(e, p)}
          >
            <div className="rounded-lg px-2.5 py-2 shadow-[0_6px_14px_-4px_rgba(80,50,10,0.4)]" style={{ background: p.color }}>
              <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-[11px]" aria-hidden>📍</span>
              {p.dataUrl ? (
                <img src={p.dataUrl} alt="pinned doodle" className="block h-14 w-20 rounded object-cover" />
              ) : (
                <p className="text-[10.5px] font-semibold leading-snug text-[#4a3315]">{p.emoji} {p.text}</p>
              )}
            </div>
            <button
              onClick={() => removePin(p.id)}
              className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[8px] shadow ring-1 ring-black/10"
              aria-label="Remove pin"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </div>
        ))}
        {!pins.length && (
          <p className="absolute inset-0 flex items-center justify-center text-[11.5px] font-semibold text-[#a08b5f]">A corkboard waiting for its first pin…</p>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addPin()}
          placeholder="Pin an idea, a palette, a spark…"
          className="h-9 flex-1 rounded-full bg-white px-4 text-[12px] font-medium text-[#3f2d63] ring-1 ring-pink-200 outline-none placeholder:text-[#c0aee0]"
        />
        <div className="flex items-center gap-1">
          {PIN_COLORS.slice(0, 4).map((c) => (
            <button key={c} onClick={() => setColor(c)} className={`h-6 w-6 rounded-full transition ${color === c ? "ring-2 ring-[#3f2d63]/40 ring-offset-1" : ""}`} style={{ background: c }} aria-label={`Pin color ${c}`} />
          ))}
        </div>
        <button onClick={addPin} className="kittu-btn flex h-9 items-center gap-1.5 rounded-full px-4 text-[12px] font-bold text-white">
          📌 Pin
        </button>
      </div>
    </div>
  );
}

// ============================================================
// GRATITUDE JAR
// ============================================================

export function GratitudeJar() {
  const [notes, setNotes] = useState<GratitudeNote[]>([]);
  const [text, setText] = useState("");
  const [dropping, setDropping] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setNotes(wlGet<GratitudeNote[]>("gratitude", [])), 0);
    return () => clearTimeout(t);
  }, []);

  const save = (list: GratitudeNote[]) => {
    setNotes(list);
    wlSet("gratitude", list);
  };

  const drop = () => {
    const t = text.trim();
    if (!t) return;
    chimeBell();
    const id = `gr-${Date.now()}`;
    save([{ id, text: t, day: pktDay() }, ...notes]);
    setDropping(id);
    setTimeout(() => setDropping(null), 700);
    setText("");
  };

  const thisMonth = notes.filter((n) => n.day.startsWith(pktDay().slice(0, 7)));

  return (
    <div className={CARD}>
      <CardTitle emoji="🫙" title="Daily Gratitude Jar" sub={`${thisMonth.length} little thanks this month`} />
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && drop()}
          placeholder="One thing you're grateful for…"
          className="h-9 flex-1 rounded-full bg-white px-4 text-[12px] font-medium text-[#3f2d63] ring-1 ring-pink-200 outline-none placeholder:text-[#c0aee0]"
        />
        <button onClick={drop} className="kittu-btn flex h-9 items-center gap-1.5 rounded-full px-4 text-[12px] font-bold text-white">
          Drop it in
        </button>
      </div>
      {/* the jar */}
      <div className="relative mx-auto mt-4 h-44 w-52 overflow-hidden rounded-b-[38px] rounded-t-2xl bg-gradient-to-b from-white/70 to-violet-100/60 ring-2 ring-white shadow-inner">
        <span className="absolute inset-x-4 top-0 h-3 rounded-b-xl bg-white/80" aria-hidden />
        <div className="absolute inset-x-3 bottom-2 top-4">
          <div className="wl-scroll flex h-full flex-col-reverse flex-wrap content-start gap-1 overflow-y-auto p-1">
            {thisMonth.map((n, i) => (
              <span
                key={n.id}
                className="gratitude-drop rounded-md bg-gradient-to-br from-pink-50 to-violet-100 px-2 py-1 text-[9.5px] font-semibold text-[#4c3d78] shadow-sm"
                style={{ transform: `rotate(${(i % 3) * 2 - 2}deg)`, maxWidth: "46%" }}
                title={n.text}
              >
                {n.text.length > 26 ? n.text.slice(0, 26) + "…" : n.text}
              </span>
            ))}
            {!thisMonth.length && <span className="m-auto text-[11px] font-semibold text-[#b7a8dd]">an empty jar of lovely things…</span>}
          </div>
        </div>
      </div>
      {thisMonth.length >= 5 && (
        <button
          onClick={() => chimeBell()}
          className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-full bg-white text-[12px] font-bold text-[#6b5f8c] ring-1 ring-pink-200 hover:bg-pink-50"
        >
          <Heart className="h-3.5 w-3.5 text-pink-400" /> Read the month's cascade
        </button>
      )}
    </div>
  );
}

// ============================================================
// LOFI TAPE DECK — skeuomorphic cassette
// ============================================================

export function TapeDeck({ playing, title }: { playing: boolean; title: string | null }) {
  const [ejecting, setEjecting] = useState(false);

  const eject = () => {
    setEjecting(true);
    chimePop();
    setTimeout(() => setEjecting(false), 600);
  };

  return (
    <div className={CARD}>
      <CardTitle emoji="📼" title="Lofi Tape Deck" sub={playing ? "Spinning while the music plays" : "Load a song from Music corner"} />
      <div className={`tape-cassette relative mx-auto w-full max-w-[290px] rounded-xl bg-gradient-to-b from-[#fdf2f8] to-[#f3e8ff] p-3 shadow-[0_10px_30px_-12px_rgba(168,85,247,0.4)] ring-2 ring-white ${ejecting ? "ejecting" : ""}`}>
        {/* label */}
        <div className="rounded-lg border border-pink-200 bg-white/90 px-3 py-2 text-center">
          <p className="truncate text-[11.5px] font-bold text-[#3f2d63]">{title ?? "MIXTAPE — KITTU'S CALM HOURS"}</p>
          <p className="font-mono text-[8px] tracking-[0.25em] text-[#a79ec4]">SIDE A · PASTEL STUDIO · 90 MIN</p>
        </div>
        {/* reels window */}
        <div className="mt-2.5 flex items-center justify-center gap-6 rounded-lg bg-gradient-to-b from-[#4a3f7c]/90 to-[#2e2a4f]/90 py-3">
          {[0, 1].map((r) => (
            <span key={r} className={`tape-reel relative flex h-10 w-10 items-center justify-center rounded-full border-4 border-[#f9a8d4]/70 bg-[#1e1b38] ${playing && !ejecting ? "spinning" : ""}`} style={{ animationDelay: `${r * 0.2}s` }}>
              <span className="absolute h-3.5 w-3.5 rounded-full border-2 border-[#f9a8d4]/60" aria-hidden />
              <span className="absolute top-0 h-2 w-px bg-[#f9a8d4]/70" aria-hidden />
              <span className="absolute bottom-0 h-2 w-px bg-[#f9a8d4]/70" aria-hidden />
            </span>
          ))}
          <span className={`h-4 w-8 rounded-sm ${playing ? "bg-emerald-400/80" : "bg-white/20"}`} aria-hidden />
        </div>
        {/* controls */}
        <div className="mt-2.5 flex items-center justify-between px-1">
          <span className="font-mono text-[8.5px] font-bold tracking-[0.25em] text-[#a79ec4]">PASTEL-DOLBY™</span>
          <div className="flex gap-2">
            <span className={`h-2 w-2 rounded-full ${playing ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" : "bg-white/30"}`} aria-hidden />
            <button onClick={eject} className="rounded-full bg-white px-3 py-1 text-[9.5px] font-black tracking-widest text-pink-500 shadow-sm ring-1 ring-pink-200 transition hover:bg-pink-50" aria-label="Eject tape">
              EJECT
            </button>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[10.5px] font-medium text-[#a79ec4]">Press EJECT for the tactile satisfaction. You know you want to.</p>
    </div>
  );
}

// ============================================================
// HERBARIUM — pressed-flower scrapbook
// ============================================================

export function Herbarium() {
  const [entries, setEntries] = useState<HerbariumEntry[]>([]);
  const [page, setPage] = useState(0);
  const [quote, setQuote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setEntries(wlGet<HerbariumEntry[]>("herbarium", [])), 0);
    return () => clearTimeout(t);
  }, []);

  const save = (list: HerbariumEntry[]) => {
    setEntries(list);
    wlSet("herbarium", list);
  };

  const addQuote = () => {
    const q = quote.trim();
    if (!q) return;
    chimeBell();
    save([{ id: `hb-${Date.now()}`, kind: "quote", text: q, title: "A saved line", createdAt: new Date().toISOString() }, ...entries]);
    setQuote("");
  };

  const onPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      chimeBell();
      save([{ id: `hb-${Date.now()}`, kind: "photo", dataUrl: String(reader.result), title: file.name.slice(0, 24), createdAt: new Date().toISOString() }, ...entries]);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const perPage = 2;
  const pages = Math.max(1, Math.ceil(entries.length / perPage));
  const shown = entries.slice(page * perPage, page * perPage + perPage);

  return (
    <div className={CARD}>
      <CardTitle emoji="🌸" title="Pressed-Flower Herbarium" sub="Photos and quotes, taped into pages" />
      <div className="relative h-52 overflow-hidden rounded-2xl bg-gradient-to-br from-[#fffbeb] via-[#fefce8] to-[#fdf6e3] ring-1 ring-amber-200" style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(180,140,60,0.04) 0 2px, transparent 2px 4px)" }}>
        {/* washi corners */}
        <span className="washi -left-5 top-2 rotate-45" aria-hidden />
        <span className="washi -right-5 top-2 -rotate-45" aria-hidden />
        <AnimatePresence mode="wait">
          <motion.div
            key={page}
            initial={{ opacity: 0, rotateY: -12 }}
            animate={{ opacity: 1, rotateY: 0 }}
            exit={{ opacity: 0, rotateY: 10 }}
            transition={{ duration: 0.4 }}
            className="wl-scroll absolute inset-0 flex flex-col gap-3 overflow-y-auto p-5"
          >
            {shown.length ? (
              shown.map((en) => (
                <div key={en.id} className="relative rounded-xl bg-white/90 px-3.5 py-3 shadow-[0_8px_20px_-8px_rgba(180,140,60,0.3)]">
                  <span className="washi -left-4 -top-2 -rotate-12" style={{ opacity: 0.55 }} aria-hidden />
                  {en.kind === "photo" && en.dataUrl ? (
                    <img src={en.dataUrl} alt={en.title} className="h-24 w-full rounded-lg object-cover" />
                  ) : (
                    <p className="flex gap-2 text-[12.5px] font-semibold italic leading-relaxed text-[#4a3315]">
                      <Quote className="h-3.5 w-3.5 shrink-0 text-amber-400" /> {en.text}
                    </p>
                  )}
                  <p className="mt-1 font-mono text-[8px] tracking-widest text-amber-400">{en.createdAt.slice(0, 10).toUpperCase()} · PRESSED</p>
                  <span className="absolute -bottom-1 right-3 text-base" aria-hidden>{["🌸", "🌼", "🌷", "🍃"][entries.indexOf(en) % 4]}</span>
                </div>
              ))
            ) : (
              <div className="m-auto text-center">
                <Flower2 className="mx-auto h-7 w-7 text-amber-300" />
                <p className="mt-2 text-[11.5px] font-semibold text-[#a08b5f]">Empty pages, ready for pressed memories.</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
        {pages > 1 && (
          <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
            {Array.from({ length: pages }, (_, i) => (
              <button key={i} onClick={() => { setPage(i); chimePop(); }} className={`h-1.5 w-5 rounded-full transition ${i === page ? "bg-amber-400" : "bg-amber-200"}`} aria-label={`Page ${i + 1}`} />
            ))}
          </div>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          value={quote}
          onChange={(e) => setQuote(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addQuote()}
          placeholder="Save a line you loved…"
          className="h-9 flex-1 rounded-full bg-white px-4 text-[12px] font-medium text-[#3f2d63] ring-1 ring-amber-200 outline-none placeholder:text-[#c0aee0]"
        />
        <button onClick={addQuote} className="kittu-btn flex h-9 items-center gap-1.5 rounded-full px-4 text-[12px] font-bold text-white">
          <Quote className="h-3.5 w-3.5" /> Tape it
        </button>
        <button onClick={() => fileRef.current?.click()} className="flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[12px] font-bold text-[#6b5f8c] ring-1 ring-amber-200 hover:bg-amber-50" aria-label="Add photo">
          <ImageIcon className="h-3.5 w-3.5" /> Photo
        </button>
        <input ref={fileRef} type="file" accept="image/*" onChange={onPhoto} className="hidden" aria-hidden />
      </div>
    </div>
  );
}

// ============================================================
// FIREFLY JAR — shake to swirl
// ============================================================

export function FireflyJar() {
  const [swirl] = useState(0);
  const jarRef = useRef<HTMLDivElement>(null);
  const fireflies = useMemo(
    () => Array.from({ length: 9 }, (_, i) => ({ left: 12 + ((i * 37) % 68), top: 22 + ((i * 23) % 55), dur: `${3.6 + (i % 4) * 0.7}s`, delay: `${(i % 5) * 0.4}s` })),
    []
  );

  useEffect(() => {
    const el = jarRef.current;
    if (!el) return;
    let impulse = 0;
    let raf = 0;
    const decay = () => {
      impulse *= 0.94;
      el.style.transform = `translate(${(Math.random() - 0.5) * impulse}px, ${(Math.random() - 0.5) * impulse}px)`;
      if (impulse > 0.3) raf = requestAnimationFrame(decay);
      else el.style.transform = "translate(0,0)";
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const near = e.clientX > r.left - 60 && e.clientX < r.right + 60 && e.clientY > r.top - 60 && e.clientY < r.bottom + 60;
      if (near && impulse < 2) {
        impulse += 9;
        if (!raf) raf = requestAnimationFrame(decay);
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [swirl]);

  return (
    <div className={CARD}>
      <CardTitle emoji="🫐" title="Firefly Jar" sub="Move your cursor near — they swirl for you" />
      <div className="relative mx-auto h-44 w-44 overflow-hidden rounded-b-[44px] rounded-t-3xl bg-gradient-to-b from-[#312e5e] via-[#3b3568] to-[#4a4180] ring-4 ring-white/70 shadow-[0_16px_36px_-14px_rgba(49,46,94,0.6)]">
        <span className="absolute inset-x-3 top-1 h-2.5 rounded-full bg-white/40" aria-hidden />
        <div ref={jarRef} className="absolute inset-0 transition-transform">
          {fireflies.map((f, i) => (
            <span key={i} className="firefly" style={{ left: f.left, top: f.top, animationDuration: f.dur, animationDelay: f.delay }} aria-hidden />
          ))}
        </div>
        <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[8px] font-bold tracking-[0.25em] text-amber-200/90">
          CATCH THE LIGHT
        </span>
      </div>
    </div>
  );
}

// ============================================================
// NARNIA WARDROBE — theme switcher
// ============================================================

export function NarniaWardrobe() {
  const { theme, setTheme, celebrate } = useWonderCore();

  return (
    <div className={CARD}>
      <CardTitle emoji="🚪" title="Narnia Wardrobe" sub="Step through — redress the whole observatory" />
      <div className="grid grid-cols-2 gap-2.5">
        {WARDROBE.map((w) => (
          <button
            key={w.key}
            onClick={() => { setTheme(w.key); celebrate("stars"); chimeBell(); }}
            className={`group relative overflow-hidden rounded-2xl p-3.5 text-left transition hover:-translate-y-0.5 ${theme === w.key ? "ring-2 ring-pink-400" : "ring-1 ring-pink-200/70"}`}
            style={{ background: "linear-gradient(135deg, #ffffff, #fdf4ff)" }}
            aria-pressed={theme === w.key}
          >
            {/* wardrobe doors */}
            <span className="pointer-events-none absolute inset-y-1.5 left-1.5 w-1/2 rounded-lg border border-[#e9d5ff]/70 bg-gradient-to-r from-white/70 to-transparent" aria-hidden />
            <div className="flex items-center gap-2">
              <span className="text-xl" aria-hidden>{w.emoji}</span>
              <span className="text-[12.5px] font-bold text-[#3f2d63]">{w.label}</span>
            </div>
            <p className="mt-1 text-[9.5px] font-medium leading-snug text-[#a79ec4]">{w.desc}</p>
            <div className="mt-2 flex gap-1">
              {w.swatch.map((c) => (
                <span key={c} className="h-3 w-3 rounded-full ring-1 ring-white" style={{ background: c }} aria-hidden />
              ))}
            </div>
            {theme === w.key && (
              <span className="absolute right-2 top-2 rounded-full bg-pink-500 px-2 py-0.5 text-[8.5px] font-black tracking-widest text-white">ON</span>
            )}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[10.5px] font-medium text-[#a79ec4]">The whole dashboard repaints itself — even at midnight.</p>
    </div>
  );
}

// ============================================================
// SKY WINDOW — ambient mood for the whole dashboard
// ============================================================

export function SkyWindow() {
  const { vibe, setVibe, celebrate } = useWonderCore();

  return (
    <div className={CARD}>
      <CardTitle emoji="🌤️" title="Sky Window" sub="Shift the whole observatory's weather" />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {SKY_VIBES.map((v) => (
          <button
            key={v.key}
            onClick={() => { setVibe(v.key); chimePop(); if (v.key !== "none") celebrate("stars"); }}
            className={`group relative overflow-hidden rounded-2xl px-2 py-3 text-center transition hover:-translate-y-0.5 ${vibe === v.key ? "ring-2 ring-pink-400" : "ring-1 ring-pink-200/70"}`}
            style={{
              background:
                v.key === "rain"
                  ? "linear-gradient(160deg, #dbeafe, #e0e7ff)"
                  : v.key === "sunset"
                    ? "linear-gradient(160deg, #fde68a, #fbcfe8)"
                    : v.key === "night"
                      ? "linear-gradient(160deg, #312e81, #6d28d9)"
                      : v.key === "snow"
                        ? "linear-gradient(160deg, #f0f9ff, #e0f2fe)"
                        : "linear-gradient(160deg, #fef9c3, #fef3c7)",
            }}
            aria-pressed={vibe === v.key}
          >
            <span className="block text-2xl" aria-hidden>{v.emoji}</span>
            <span className={`mt-1 block text-[10px] font-bold ${v.key === "night" ? "text-violet-100" : "text-[#4a3315]"}`}>{v.label}</span>
            <span className={`block text-[8.5px] font-medium ${v.key === "night" ? "text-violet-200/80" : "text-[#8a6d3b]"}`}>{v.desc}</span>
            {vibe === v.key && <span className="absolute right-1.5 top-1.5 rounded-full bg-pink-500 px-1.5 py-0.5 text-[7.5px] font-black text-white">ON</span>}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[10.5px] font-medium text-[#a79ec4]">
        {vibe === "rain" && "Soft rain is falling across the whole dashboard — cozy, isn't it?"}
        {vibe === "sunset" && "Golden hour light washes over every card. Petals drift by."}
        {vibe === "night" && "Stars twinkle across the observatory — perfect for late-night reading."}
        {vibe === "snow" && "Snow drifts gently past your window. Stay warm in here."}
        {vibe === "none" && "Pick a weather — it paints the entire observatory, not just this card."}
      </p>
    </div>
  );
}

// ============================================================
// WORLD CLOCKS — loved ones grid
// ============================================================

export function WorldClocks() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setNow(new Date()), 0);
    const i = setInterval(() => setNow(new Date()), 1000);
    return () => {
      clearTimeout(t);
      clearInterval(i);
    };
  }, []);

  const hourIn = (tz: string) => {
    if (!now) return 12;
    return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: tz }).format(now));
  };

  return (
    <div className={CARD}>
      <CardTitle emoji="🌍" title="Loved-Ones Clocks" sub="Who's awake, who's dreaming" />
      <div className="grid grid-cols-2 gap-2.5">
        {CLOCK_CITIES.map((c) => {
          const h = hourIn(c.tz);
          const awake = h >= 7 && h < 23;
          const mins = now ? new Intl.DateTimeFormat("en-GB", { minute: "2-digit", timeZone: c.tz }).format(now).padStart(2, "0") : "--";
          return (
            <div key={c.name} className="rounded-2xl bg-white px-3 py-3 ring-1 ring-pink-100">
              <div className="flex items-center justify-between">
                <span className="text-lg" aria-hidden>{c.flag}</span>
                <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[8.5px] font-black tracking-widest ${awake ? "bg-amber-50 text-amber-600" : "bg-indigo-50 text-indigo-400"}`}>
                  {awake ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
                  {awake ? "AWAKE" : "DREAMING"}
                </span>
              </div>
              <p className="money-figure mt-1.5 text-xl font-black text-[#3f2d63]" suppressHydrationWarning>
                {now ? `${String(h).padStart(2, "0")}:${mins}` : "--:--"}
              </p>
              <p className="text-[10px] font-bold text-[#6b5f8c]">{c.name}</p>
              {c.who && <p className="text-[9px] font-medium text-[#a79ec4]">{c.who}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================
// PAWS & PLANTS — the living garden that grows with her day
// ============================================================

export function PawsGarden() {
  const { coins } = useWonderCore();
  const [questsDone, setQuestsDone] = useState(0);
  const [waters, setWaters] = useState(0);
  const [treats, setTreats] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuestsDone(wlGet<{ n: number }>("garden-quests", { n: 0 }).n);
      setWaters(wlGet<{ n: number }>("water", { n: 0 }).n);
      setTreats(wlGet<{ n: number }>("treats", { n: 0 }).n);
    }, 0);
    const onQuest = () => {
      const n = wlGet<{ n: number }>("garden-quests", { n: 0 }).n + 1;
      wlSet("garden-quests", { n });
      setQuestsDone(n);
    };
    window.addEventListener("wl-quest", onQuest);
    return () => {
      clearTimeout(t);
      window.removeEventListener("wl-quest", onQuest);
    };
  }, []);

  const growth = Math.min(3, Math.floor((questsDone + Math.floor(waters / 4) + Math.floor(treats / 6)) / 3));
  const stageImgs = ["/kittu/pet/stage-egg.png", "/kittu/pet/stage-baby.png", "/kittu/pet/stage-teen.png", "/kittu/pet/stage-royal.png"];

  return (
    <div className={CARD}>
      <CardTitle emoji="🌱" title="Paws & Plants Garden" sub="Grows as your day grows — quests, water, treats" />
      <div className="relative flex h-48 items-end justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#fdf2f8] via-[#f0fdf4] to-[#dcfce7]">
        {/* greenhouse frame */}
        <div className="pointer-events-none absolute inset-3 rounded-xl border-2 border-white/70" style={{ borderStyle: "dashed" }} aria-hidden />
        {/* plant */}
        <motion.div animate={{ scale: [1, 1.04, 1] }} transition={{ duration: 3.4, repeat: Infinity }} className="relative z-[1] pb-6">
          <img src={stageImgs[growth]} alt="Garden sprout growing with your day" className="h-24 w-24 rounded-3xl object-cover shadow-[0_14px_30px_-12px_rgba(34,197,94,0.4)] ring-4 ring-white" />
        </motion.div>
        {/* mascot gardener */}
        <img src="/kittu/kittu-garden.png" alt="Kittu watering the garden" className="kittu-float absolute bottom-2 right-3 h-16 w-16 rounded-2xl object-cover shadow-md ring-2 ring-white" />
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 font-mono text-[9px] font-bold tracking-widest text-emerald-600 ring-1 ring-emerald-200">
          STAGE {growth + 1}/4
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          { label: "quests", value: questsDone, emoji: "🗺️" },
          { label: "glasses", value: waters, emoji: "💧" },
          { label: "treats", value: treats, emoji: "🧋" },
        ].map((s) => (
          <div key={s.label} className="rounded-xl bg-white px-2 py-2 ring-1 ring-emerald-100">
            <p className="text-[13px] font-black text-emerald-600">{s.emoji} {s.value}</p>
            <p className="text-[8.5px] font-bold tracking-widest text-[#a79ec4]">{s.label.toUpperCase()}</p>
          </div>
        ))}
      </div>
      <p className="mt-2.5 flex items-center gap-1.5 text-[10.5px] font-medium text-[#a79ec4]">
        <Sparkles className="h-3.5 w-3.5 text-amber-400" /> {coins} focus coins sparkle in the jar — feed the gachapon for surprises.
      </p>
    </div>
  );
}

// ============================================================
// THE WONDERLAND VIEW — full world room
// ============================================================

export function WonderlandView({ currentVideo }: { currentVideo: { id: string; title: string } | null }) {
  return (
    <div className="space-y-5">
      {/* banner */}
      <motion.section
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 110, damping: 14 }}
        className="wl-card relative overflow-hidden p-5"
      >
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <span className="kittu-blob -left-6 -top-10 h-40 w-40" style={{ background: "rgba(249,168,212,0.4)" }} />
          <span className="kittu-blob -right-8 top-4 h-44 w-44" style={{ background: "rgba(196,181,253,0.35)", animationDelay: "-6s" }} />
        </div>
        <div className="relative flex flex-wrap items-center gap-4">
          <img src="/kittu/kittu-hero.png" alt="Kittu welcoming you to Wonderland" className="kittu-wag h-16 w-16 rounded-2xl object-cover shadow-md ring-2 ring-white sm:h-20 sm:w-20" />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[9.5px] font-bold tracking-[0.24em] text-pink-500">KITTU API — WONDERLAND · THE WORLD ROOM</p>
            <h2 className="mt-1 font-display text-xl font-bold text-[#2b2140] sm:text-2xl">
              Every little joy, in one happy garden
            </h2>
            <p className="mt-1 text-[12.5px] font-medium text-[#6b5f8c]">
              Toys, care, quests and magic — all yours, all playful, none of it touching the vault.
            </p>
          </div>
        </div>
      </motion.section>

      {/* quick actions */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        {[
          { anchor: "quests", emoji: "🗺️", label: "Quests" },
          { anchor: "gacha", emoji: "🎰", label: "Gachapon" },
          { anchor: "cafe", emoji: "☕", label: "Focus timer" },
          { anchor: "checkup", emoji: "🩺", label: "Checkup" },
          { anchor: "wardrobe", emoji: "🚪", label: "Wardrobe" },
        ].map((q) => (
          <a
            key={q.anchor}
            href={`#wl-${q.anchor}`}
            className="wl-card flex items-center justify-center gap-2 px-3 py-3 text-[12.5px] font-bold text-[#3f2d63]"
          >
            <span className="text-base" aria-hidden>{q.emoji}</span> {q.label}
          </a>
        ))}
      </motion.div>

      {/* the garden grid */}
      <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
        <div id="wl-quests" className="scroll-mt-24"><QuestBoard /></div>
        <div id="wl-gacha" className="scroll-mt-24"><Gachapon /></div>
        <div id="wl-cafe" className="scroll-mt-24"><CafeTimer /></div>
        <div><PulseMonitor /></div>
        <div id="wl-checkup" className="scroll-mt-24"><VibeCheckup /></div>
        <div><Pillbox /></div>
        <div><SoundscapeMixer /></div>
        <div><FirstAidCorner /></div>
        <div><PocketFridge /></div>
        <div><HydrationGarden /></div>
        <div><PawsGarden /></div>
        <div><Constellation /></div>
        <div><FortuneCookie /></div>
        <div><PaperPlane /></div>
        <div><DoodlePad /></div>
        <div><Moodboard /></div>
        <div><GratitudeJar /></div>
        <div><TimeCapsule /></div>
        <div><Herbarium /></div>
        <div><TapeDeck playing={!!currentVideo} title={currentVideo?.title ?? null} /></div>
        <div><FireflyJar /></div>
        <div><WorldClocks /></div>
        <div><SkyWindow /></div>
        <div id="wl-wardrobe" className="scroll-mt-24"><NarniaWardrobe /></div>
      </div>
    </div>
  );
}
