"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Heart,
  ListPlus,
  Loader2,
  Music,
  NotebookPen,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { api, type PlayingVideo, type SessionUser, type ThemeTokens } from "@/lib/erp";
import { WonderlandView } from "@/components/erp/wonderland";

// ============================================================
// KITTU API CORNER — her happy place inside the observatory.
// Five rooms: Music (real YouTube search), AI Chat (a warm
// web-connected friend), Diary (writing pad with emojis),
// Calendar (month view with diary dots) and Pet (feed, play,
// watch her grow). Everything here belongs to Kittu api.
// ============================================================

type TabKey = "music" | "ai" | "diary" | "calendar" | "pet" | "world";

const TABS: { key: TabKey; label: string; emoji: string; icon: typeof Music }[] = [
  { key: "music", label: "Music", emoji: "\u{1F3B5}", icon: Music },
  { key: "ai", label: "AI Chat", emoji: "\u2728", icon: Wand2 },
  { key: "diary", label: "Diary", emoji: "\u{1F4D6}", icon: NotebookPen },
  { key: "calendar", label: "Calendar", emoji: "\u{1F5D3}\uFE0F", icon: CalendarDays },
  { key: "pet", label: "Pet", emoji: "\u{1F43E}", icon: Heart },
  { key: "world", label: "Wonderland", emoji: "\u{1F3AA}", icon: Sparkles },
];

const PET_IMAGES: Record<number, string> = {
  1: "/kittu/pet/stage-egg.png",
  2: "/kittu/pet/stage-baby.png",
  3: "/kittu/pet/stage-teen.png",
  4: "/kittu/pet/stage-royal.png",
};

const MOODS = ["\u{1FA77}", "\u{1F60D}", "\u{1F970}", "\u{1F60C}", "\u{1F973}", "\u{1F972}", "\u{1F634}", "\u{1F31F}"];
const QUICK_EMOJIS = ["\u{1F497}", "\u{1F338}", "\u2728", "\u{1F382}", "\u{1F380}", "\u{1F319}", "\u2600\uFE0F", "\u2615", "\u{1F4DA}", "\u{1F3B6}", "\u{1F423}", "\u{1F490}", "\u{1F43E}", "\u{1FAF6}", "\u{1F9F8}", "\u2764\uFE0F"];
const MUSIC_PRESETS = ["lofi study beats", "beautiful naat shareef", "peaceful nasheed", "nusrat fateh ali khan qawwali", "relaxing piano", "cute happy songs"];

interface NoteRow {
  id: string;
  title: string;
  body: string;
  mood: string;
  note_date: string;
  created_at: string;
  updated_at: string;
}

interface PetState {
  name: string;
  xp: number;
  level: number;
  stage: 1 | 2 | 3 | 4;
  levelName: string;
  xpIntoLevel: number;
  xpForLevel: number;
  hunger: number;
  fedTotal: number;
  playTotal: number;
  streakDays: number;
  lastFedAt: string | null;
  lastFedDay: string | null;
  lastPlayAt: string | null;
  adoptedAt: string;
  canFeedInSec: number;
  canPlayInSec: number;
}

interface VideoHit {
  id: string;
  title: string;
  url: string;
  host: string;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  sources?: { title: string; url: string; host: string }[];
}

interface AiSource {
  title: string;
  url: string;
  host: string;
}

const todayPKT = (): string => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const fall = (delay: number) => ({
  initial: { y: -70, opacity: 0 },
  animate: { y: 0, opacity: 1 },
  transition: { type: "spring" as const, stiffness: 110, damping: 14, delay },
});

export function KittyCorner({
  user,
  t,
  playVideo,
  queueVideo,
  currentVideo,
}: {
  user: SessionUser;
  t: ThemeTokens;
  playVideo: (v: PlayingVideo) => void;
  queueVideo: (v: PlayingVideo) => void;
  currentVideo: PlayingVideo | null;
}) {
  const [tab, setTab] = useState<TabKey>("music");
  const [notes, setNotes] = useState<NoteRow[] | null>(null);
  const [pet, setPet] = useState<PetState | null>(null);
  const [petMsg, setPetMsg] = useState<string | null>(null);

  // dashboard pills can steer the corner to a room — via the live
  // event when already mounted, or the sessionStorage handoff on mount
  useEffect(() => {
    const onTab = (e: Event) => {
      const k = (e as CustomEvent).detail?.tab as TabKey | undefined;
      if (k && TABS.some((x) => x.key === k)) setTab(k);
    };
    window.addEventListener("ph-kitty-tab", onTab);
    const handoff = setTimeout(() => {
      const pending = sessionStorage.getItem("ph-kitty-tab") as TabKey | null;
      if (pending && TABS.some((x) => x.key === pending)) {
        setTab(pending);
        sessionStorage.removeItem("ph-kitty-tab");
      }
    }, 0);
    return () => {
      window.removeEventListener("ph-kitty-tab", onTab);
      clearTimeout(handoff);
    };
  }, []);

  const loadNotes = useCallback(() => {
    api<{ notes: NoteRow[] }>("/api/kitty/notes")
      .then((d) => setNotes(d.notes))
      .catch(() => setNotes([]));
  }, []);

  const loadPet = useCallback(() => {
    api<{ pet: PetState }>("/api/kitty/pet")
      .then((d) => setPet(d.pet))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadNotes();
    loadPet();
  }, [loadNotes, loadPet]);

  return (
    <div className="space-y-5">
      {/* header */}
      <motion.div {...fall(0.02)} className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <img
            src="/kittu/kittu-companion.png"
            alt="Kittu api mascot"
            className="kittu-float h-14 w-14 rounded-2xl border-2 border-white object-cover shadow-[0_12px_30px_-10px_rgba(236,72,153,0.45)] sm:h-16 sm:w-16"
          />
          <div>
            <p className="font-mono text-[10px] tracking-[0.28em] uppercase text-pink-500/80">
              Kittu api Corner — her happy place
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#2b2140] sm:text-3xl">
              Welcome to the <span className="kittu-gradient-text">Corner</span>
              <Heart className="ml-1.5 mb-1 inline h-5 w-5 fill-pink-400 text-pink-400" aria-hidden />
            </h2>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.8, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="kittu-stripe mt-2 h-[3px] w-24 rounded-full"
            />
          </div>
        </div>
        <span className="flex items-center gap-2 rounded-full border border-pink-200/70 bg-gradient-to-r from-pink-500/[0.12] to-violet-500/[0.10] px-4 py-2.5 text-[12px] font-semibold tracking-[0.1em] text-pink-600 shadow-[0_10px_28px_-12px_rgba(236,72,153,0.45)]">
          <Sparkles className="h-4 w-4" /> MUSIC · AI · DIARY · CALENDAR · PET · WORLD
        </span>
      </motion.div>

      {/* room pills */}
      <motion.div {...fall(0.06)} className="flex flex-wrap gap-2" role="tablist" aria-label="Kittu api corner rooms">
        {TABS.map((x) => {
          const active = tab === x.key;
          return (
            <button
              key={x.key}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(x.key)}
              className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold transition ${
                active
                  ? "kittu-btn text-white shadow-[0_10px_28px_-10px_rgba(236,72,153,0.55)]"
                  : "bg-white/85 text-[#4c3d78] border border-[#f9d5e5] hover:bg-pink-50 hover:border-pink-300/70 shadow-sm"
              }`}
            >
              <span aria-hidden>{x.emoji}</span>
              {x.label}
            </button>
          );
        })}
      </motion.div>

      {/* rooms */}
      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 16, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.99 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          {tab === "music" && (
            <MusicTab t={t} playVideo={playVideo} queueVideo={queueVideo} currentVideo={currentVideo} />
          )}
          {tab === "ai" && <AiTab t={t} />}
          {tab === "diary" && (
            <DiaryTab
              t={t}
              notes={notes}
              reload={loadNotes}
              pet={pet}
              onPetMsg={setPetMsg}
            />
          )}
          {tab === "calendar" && <CalendarTab t={t} notes={notes} onWriteDay={(d) => {
            window.dispatchEvent(new CustomEvent("ph-kitty-diary-date", { detail: { date: d } }));
            setTab("diary");
          }} />}
          {tab === "pet" && (
            <PetTab
              t={t}
              pet={pet}
              reload={loadPet}
              onMsg={setPetMsg}
            />
          )}
          {tab === "world" && <WonderlandView currentVideo={currentVideo ? { id: currentVideo.id, title: currentVideo.title } : null} />}
        </motion.div>
      </AnimatePresence>

      {/* whisper toast */}
      <AnimatePresence>
        {petMsg && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed bottom-24 left-1/2 z-[70] -translate-x-1/2 rounded-full border border-pink-200/70 bg-white/95 px-5 py-2.5 shadow-[0_14px_40px_-12px_rgba(236,72,153,0.5)] backdrop-blur-md md:bottom-6"
            role="status"
          >
            <p className="text-[12.5px] font-semibold text-[#4c3d78]">{petMsg}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ================= MUSIC — real YouTube search =================

function MusicTab({
  t,
  playVideo,
  queueVideo,
  currentVideo,
}: {
  t: ThemeTokens;
  playVideo: (v: PlayingVideo) => void;
  queueVideo: (v: PlayingVideo) => void;
  currentVideo: PlayingVideo | null;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<VideoHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback(async (query: string) => {
    const term = query.trim();
    if (!term) return;
    setBusy(true);
    setError(null);
    try {
      const d = await api<{ videos: VideoHit[] }>(`/api/kitty/youtube?q=${encodeURIComponent(term)}`);
      setResults(d.videos);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The search cloud hiccuped.");
      setResults([]);
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <div className="space-y-4">
      <motion.div {...fall(0.08)} className={`rounded-[1.6rem] border border-[#f9d5e5] bg-white/85 p-5 shadow-[0_14px_40px_-20px_rgba(236,72,153,0.3)] backdrop-blur-md`}>
        <label htmlFor="kitty-yt-q" className="text-[10px] font-bold uppercase tracking-[0.22em] text-pink-500/90">
          Search YouTube — any song, any time
        </label>
        <form
          className="mt-2.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            search(q);
          }}
        >
          <input
            id="kitty-yt-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="type a song, an artist, a mood…"
            className="min-w-0 flex-1 rounded-2xl border border-[#f9d5e5] bg-white px-4 py-3 text-[14px] text-[#2b2140] shadow-sm placeholder:text-[#c0aee0] focus:border-pink-400/70 focus:ring-4 focus:ring-pink-300/20 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="kittu-btn flex h-[46px] shrink-0 items-center gap-2 rounded-2xl px-5 text-[13.5px] font-bold text-white disabled:opacity-70"
            aria-label="Search YouTube"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span className="hidden sm:inline">{busy ? "Searching" : "Search"}</span>
          </button>
        </form>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {MUSIC_PRESETS.map((p) => (
            <button
              key={p}
              onClick={() => {
                setQ(p);
                search(p);
              }}
              className="rounded-full border border-pink-200/80 bg-pink-50/70 px-3 py-1.5 text-[11px] font-medium text-pink-600 transition hover:bg-pink-100"
            >
              {p}
            </button>
          ))}
        </div>
        {currentVideo && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-pink-50 px-3.5 py-2.5 text-[12px] font-medium text-pink-700">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pink-400 opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-pink-500" />
            </span>
            Now playing in the pop-up: <span className="truncate font-bold">{currentVideo.title}</span>
          </p>
        )}
        {error && <p className="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-600">{error}</p>}
      </motion.div>

      {results && (
        <div className={`space-y-2 rounded-[1.6rem] border border-[#f9d5e5] bg-white/85 p-4 shadow-[0_14px_40px_-20px_rgba(236,72,153,0.25)] backdrop-blur-md`}>
          {results.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-[#6b5f8c]">
              No songs found for that — try different words.
            </p>
          ) : (
            results.map((v, i) => (
              <motion.div
                key={v.id}
                initial={{ opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35, delay: i * 0.05 }}
                className="flex items-center gap-3 rounded-2xl p-2 transition hover:bg-pink-50/80"
              >
                <img
                  src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`}
                  alt=""
                  className="h-12 w-[84px] shrink-0 rounded-xl object-cover shadow-sm"
                  loading="lazy"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[#2b2140]">{v.title}</p>
                  <p className="font-mono text-[9px] tracking-widest text-[#a79ec4]">youtube · {v.host}</p>
                </div>
                <button
                  onClick={() => playVideo({ id: v.id, title: v.title })}
                  className="kittu-btn flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold text-white"
                  aria-label={`Play ${v.title}`}
                >
                  <Play className="h-3.5 w-3.5" /> Play
                </button>
                <button
                  onClick={() => queueVideo({ id: v.id, title: v.title })}
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#f9d5e5] bg-white px-3 text-[12px] font-semibold text-[#4c3d78] transition hover:bg-pink-50"
                  aria-label={`Queue ${v.title}`}
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Queue</span>
                </button>
              </motion.div>
            ))
          )}
        </div>
      )}
      {!results && !busy && (
        <p className="py-6 text-center text-[12.5px] text-[#a79ec4]">
          Search above, or tap one of the mood chips — results play in the little pop-up theatre.
        </p>
      )}
    </div>
  );
}

// ================= AI CHAT — her web-connected friend =================

const AI_SUGGESTIONS = [
  "What is happening in the world today?",
  "Best study tips for nursing students",
  "Tell me a cute cat fact",
  "Ideas for a school event",
  "How was the weather in Abbottabad today?",
];

function AiTab({ t }: { t: ThemeTokens }) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const send = useCallback(
    async (text?: string) => {
      const content = (text ?? input).trim();
      if (!content || busy) return;
      setInput("");
      const next: ChatMsg[] = [...messages, { role: "user", content }];
      setMessages(next);
      setBusy(true);
      try {
        const d = await api<{ answer: string; sources: AiSource[] }>("/api/kitty/chat", {
          method: "POST",
          body: JSON.stringify({ messages: next.map((m) => ({ role: m.role, content: m.content })) }),
        });
        setMessages([...next, { role: "assistant", content: d.answer, sources: d.sources }]);
      } catch (e) {
        setMessages([
          ...next,
          { role: "assistant", content: e instanceof Error ? e.message : "My thinking cloud hiccuped — try again." },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [busy, input, messages]
  );

  return (
    <div className={`flex flex-col rounded-[1.6rem] border border-[#f9d5e5] bg-white/85 shadow-[0_14px_40px_-20px_rgba(236,72,153,0.3)] backdrop-blur-md`}>
      <div className="flex items-center justify-between border-b border-pink-100 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <img src="/kittu/kittu-companion.png" alt="" className="kittu-float h-9 w-9 rounded-full border border-pink-200 object-cover" />
          <div>
            <p className="text-[13.5px] font-bold text-[#2b2140]">Kittu api AI friend</p>
            <p className="font-mono text-[8.5px] tracking-[0.2em] text-[#a79ec4]">SEARCHES THE WEB · CITED · KIND</p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            onClick={() => setMessages([])}
            className="flex items-center gap-1.5 rounded-full border border-[#f9d5e5] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#4c3d78] transition hover:bg-pink-50"
          >
            <RefreshCw className="h-3 w-3" /> New chat
          </button>
        )}
      </div>

      <div ref={scrollRef} className={`${t.scrollbar} max-h-[440px] min-h-[260px] space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5`}>
        {messages.length === 0 && (
          <div className="py-6 text-center">
            <img src="/kittu/kittu-hero.png" alt="" className="kittu-float mx-auto h-20 w-20 rounded-3xl object-cover" />
            <p className="mt-3 text-[14px] font-bold text-[#2b2140]">Ask me anything, Kittu api</p>
            <p className="mt-1 text-[12px] text-[#a79ec4]">I search the web and answer with sources.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2 px-2">
              {AI_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-full border border-pink-200/80 bg-pink-50/70 px-3.5 py-2 text-[11.5px] font-medium text-pink-600 transition hover:bg-pink-100"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {m.role === "assistant" && (
              <img src="/kittu/kittu-companion.png" alt="" className="mr-2.5 h-8 w-8 shrink-0 self-end rounded-full border border-pink-200 object-cover" />
            )}
            <div className={`max-w-[85%] sm:max-w-[78%]`}>
              <div
                className={`rounded-2xl px-4 py-3 text-[13px] leading-relaxed ${
                  m.role === "user"
                    ? "kittu-btn rounded-br-sm font-medium text-white"
                    : "rounded-bl-sm border border-[#f9d5e5] bg-white text-[#2b2140] shadow-sm whitespace-pre-wrap"
                }`}
              >
                {m.content}
              </div>
              {m.sources && m.sources.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {m.sources.map((s, si) => (
                    <a
                      key={si}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="max-w-[180px] truncate rounded-full border border-[#f9d5e5] bg-pink-50/60 px-2.5 py-1 text-[10px] font-medium text-pink-600 transition hover:bg-pink-100"
                      title={s.title}
                    >
                      [{si + 1}] {s.host}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        ))}
        {busy && (
          <div className="flex justify-start">
            <img src="/kittu/kittu-companion.png" alt="" className="kittu-wag mr-2.5 h-8 w-8 shrink-0 self-end rounded-full border border-pink-200 object-cover" />
            <div className="rounded-2xl rounded-bl-sm border border-[#f9d5e5] bg-white px-4 py-3 shadow-sm">
              <p className="flex items-center gap-2 text-[12.5px] font-medium text-[#6b5f8c]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-pink-500" />
                thinking, searching the world…
              </p>
            </div>
          </div>
        )}
      </div>

      <form
        className="flex gap-2 border-t border-pink-100 p-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="ask, wonder, discover…"
          aria-label="Message the AI friend"
          className="min-w-0 flex-1 rounded-2xl border border-[#f9d5e5] bg-white px-4 py-3 text-[13.5px] text-[#2b2140] shadow-sm placeholder:text-[#c0aee0] focus:border-pink-400/70 focus:ring-4 focus:ring-pink-300/20 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="kittu-btn flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-2xl text-white disabled:opacity-50"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

// ================= DIARY — writing pad with emojis =================

function DiaryTab({
  t,
  notes,
  reload,
}: {
  t: ThemeTokens;
  notes: NoteRow[] | null;
  reload: () => void;
  pet: PetState | null;
  onPetMsg: (m: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [noteDate, setNoteDate] = useState(todayPKT());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [mood, setMood] = useState(MOODS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const onDate = (e: Event) => {
      const d = (e as CustomEvent).detail?.date as string | undefined;
      if (d) {
        setNoteDate(d);
        setEditingId(null);
        setTitle("");
        setBody("");
      }
    };
    window.addEventListener("ph-kitty-diary-date", onDate);
    return () => window.removeEventListener("ph-kitty-diary-date", onDate);
  }, []);

  const insertEmoji = (em: string) => {
    const el = bodyRef.current;
    if (!el) {
      setBody((b) => b + em);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    setBody(body.slice(0, start) + em + body.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + em.length;
    });
  };

  const reset = () => {
    setEditingId(null);
    setTitle("");
    setBody("");
    setMood(MOODS[0]);
    setError(null);
    setConfirmId(null);
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (editingId) {
        await api("/api/kitty/notes", {
          method: "PATCH",
          body: JSON.stringify({ id: editingId, title, body, mood, note_date: noteDate }),
        });
      } else {
        await api("/api/kitty/notes", {
          method: "POST",
          body: JSON.stringify({ title, body, mood, note_date: noteDate }),
        });
      }
      reload();
      reset();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The diary refused that page.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    try {
      await api(`/api/kitty/notes?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      reload();
      if (editingId === id) reset();
    } catch {
      setError("Could not delete that page.");
    }
    setConfirmId(null);
  };

  const edit = (n: NoteRow) => {
    setEditingId(n.id);
    setNoteDate(n.note_date);
    setTitle(n.title);
    setBody(n.body);
    setMood(n.mood);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-4">
      {/* composer — the writing pad */}
      <motion.div {...fall(0.08)} className={`rounded-[1.6rem] border border-[#f9d5e5] bg-white/85 p-5 shadow-[0_14px_40px_-20px_rgba(236,72,153,0.3)] backdrop-blur-md`}>
        <div className="flex items-center justify-between">
          <label className="text-[10px] font-bold uppercase tracking-[0.22em] text-pink-500/90">
            {editingId ? "Editing a diary page" : "A fresh diary page"}
          </label>
          {editingId && (
            <button onClick={reset} className="flex items-center gap-1 rounded-full border border-[#f9d5e5] bg-white px-3 py-1 text-[11px] font-semibold text-[#4c3d78] hover:bg-pink-50">
              <X className="h-3 w-3" /> Cancel
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={noteDate}
            onChange={(e) => setNoteDate(e.target.value)}
            aria-label="Diary date"
            className="rounded-xl border border-[#f9d5e5] bg-white px-3 py-2 text-[12.5px] font-medium text-[#4c3d78] shadow-sm focus:border-pink-400/70 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1" role="group" aria-label="Mood">
            {MOODS.map((m) => (
              <button
                key={m}
                onClick={() => setMood(m)}
                aria-pressed={mood === m}
                className={`flex h-9 w-9 items-center justify-center rounded-xl text-[17px] transition ${
                  mood === m ? "kittu-btn shadow-[0_8px_20px_-8px_rgba(236,72,153,0.6)]" : "bg-white border border-[#f9d5e5] hover:bg-pink-50"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="a little title (optional)"
          className="mt-3 w-full rounded-2xl border border-[#f9d5e5] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#2b2140] shadow-sm placeholder:text-[#c0aee0] placeholder:font-normal focus:border-pink-400/70 focus:ring-4 focus:ring-pink-300/20 focus:outline-none"
        />
        <textarea
          ref={bodyRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="dear diary…"
          rows={5}
          className="font-candy mt-2.5 w-full resize-y rounded-2xl border border-[#f9d5e5] bg-gradient-to-b from-pink-50/60 to-white px-4 py-3.5 text-[15px] leading-relaxed text-[#2b2140] shadow-sm placeholder:text-[#d0b8e8] focus:border-pink-400/70 focus:ring-4 focus:ring-pink-300/20 focus:outline-none"
        />
        <div className="mt-2 flex flex-wrap items-center gap-1" role="group" aria-label="Quick emojis">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              onClick={() => insertEmoji(em)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[15px] transition hover:bg-pink-100 hover:scale-110"
              aria-label={`Insert ${em}`}
            >
              {em}
            </button>
          ))}
          <span className="ml-auto font-mono text-[10px] text-[#a79ec4]">{body.length} chars</span>
        </div>
        {error && <p className="mt-2 rounded-xl bg-rose-50 px-3.5 py-2 text-[12px] font-medium text-rose-600">{error}</p>}
        <button
          onClick={save}
          disabled={busy || !body.trim()}
          className="kittu-btn mt-3 flex h-[46px] w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-white disabled:opacity-60 sm:w-auto sm:px-8"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {editingId ? "Save the edit" : "Seal this page"}
        </button>
      </motion.div>

      {/* pages */}
      {notes === null ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="shimmer h-20 rounded-2xl bg-white/70" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </div>
      ) : notes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-pink-200 py-8 text-center text-[13px] text-[#a79ec4]">
          No pages yet — write the first one above. The diary keeps everything forever.
        </p>
      ) : (
        <div className="space-y-2.5">
          {notes.map((n, i) => (
            <motion.div
              key={n.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(i * 0.04, 0.4) }}
              className="group rounded-[1.4rem] border border-[#f9d5e5] bg-white/90 p-4 shadow-sm transition hover:shadow-[0_14px_36px_-18px_rgba(236,72,153,0.35)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pink-100 to-violet-100 text-[19px]">
                    {n.mood}
                  </span>
                  <div className="min-w-0">
                    {n.title && <p className="truncate text-[14px] font-bold text-[#2b2140]">{n.title}</p>}
                    <p className="font-mono text-[9.5px] tracking-widest text-[#a79ec4]">
                      {n.note_date} · saved forever
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    onClick={() => edit(n)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#f9d5e5] bg-white text-[#6b5f8c] transition hover:bg-pink-50 hover:text-pink-600"
                    aria-label="Edit this page"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => remove(n.id)}
                    className={`flex h-8 items-center justify-center rounded-full border px-2.5 text-[10.5px] font-bold transition ${
                      confirmId === n.id
                        ? "kittu-btn border-transparent text-white"
                        : "border-[#f9d5e5] bg-white text-[#6b5f8c] hover:bg-rose-50 hover:text-rose-600"
                    }`}
                    aria-label={confirmId === n.id ? "Tap again to delete" : "Delete this page"}
                  >
                    {confirmId === n.id ? "Sure?" : <Trash2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <p className={`font-candy mt-2.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#4c3d78] ${n.body.length > 320 ? "line-clamp-6" : ""}`}>
                {n.body}
              </p>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

// ================= CALENDAR — month with diary dots =================

function CalendarTab({
  t,
  notes,
  onWriteDay,
}: {
  t: ThemeTokens;
  notes: NoteRow[] | null;
  onWriteDay: (date: string) => void;
}) {
  const nowPKT = new Date(Date.now() + 5 * 3600_000);
  const [cursor, setCursor] = useState({ y: nowPKT.getUTCFullYear(), m: nowPKT.getUTCMonth() });
  const [selected, setSelected] = useState(todayPKT());

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(cursor.y, cursor.m, 1));
    const offset = first.getUTCDay(); // 0 = Sunday
    const daysInMonth = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate();
    const arr: (string | null)[] = [];
    for (let i = 0; i < offset; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      arr.push(`${cursor.y}-${String(cursor.m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
    return arr;
  }, [cursor]);

  const byDay = useMemo(() => {
    const map = new Map<string, NoteRow[]>();
    for (const n of notes || []) {
      const arr = map.get(n.note_date) || [];
      arr.push(n);
      map.set(n.note_date, arr);
    }
    return map;
  }, [notes]);

  const selectedNotes = byDay.get(selected) || [];

  const shift = (delta: number) => {
    const d = new Date(Date.UTC(cursor.y, cursor.m + delta, 1));
    setCursor({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <motion.div {...fall(0.08)} className={`rounded-[1.6rem] border border-[#f9d5e5] bg-white/85 p-5 shadow-[0_14px_40px_-20px_rgba(236,72,153,0.3)] backdrop-blur-md lg:col-span-3`}>
        <div className="flex items-center justify-between">
          <button onClick={() => shift(-1)} className="flex h-9 w-9 items-center justify-center rounded-full border border-[#f9d5e5] bg-white text-[#4c3d78] transition hover:bg-pink-50" aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-center">
            <p className="font-display text-[17px] font-bold text-[#2b2140]">
              {MONTHS[cursor.m]} {cursor.y}
            </p>
            <button
              onClick={() => {
                const d = new Date(Date.now() + 5 * 3600_000);
                setCursor({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
                setSelected(todayPKT());
              }}
              className="mt-0.5 text-[11px] font-semibold text-pink-500 hover:text-pink-600"
            >
              jump to today
            </button>
          </div>
          <button onClick={() => shift(1)} className="flex h-9 w-9 items-center justify-center rounded-full border border-[#f9d5e5] bg-white text-[#4c3d78] transition hover:bg-pink-50" aria-label="Next month">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="pb-1.5 font-mono text-[9.5px] font-bold tracking-widest text-[#a79ec4]">
              {w}
            </span>
          ))}
          {cells.map((d, i) => {
            if (!d) return <span key={`e${i}`} />;
            const dayNum = Number(d.slice(8));
            const isToday = d === todayPKT();
            const isSel = d === selected;
            const dayNotes = byDay.get(d) || [];
            return (
              <button
                key={d}
                onClick={() => setSelected(d)}
                aria-pressed={isSel}
                aria-label={`${d}${dayNotes.length ? `, ${dayNotes.length} diary pages` : ""}`}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-[13px] font-semibold transition ${
                  isSel
                    ? "kittu-btn text-white shadow-[0_8px_22px_-8px_rgba(236,72,153,0.6)]"
                    : isToday
                      ? "border-2 border-pink-400 bg-pink-50 text-pink-600"
                      : "text-[#4c3d78] hover:bg-pink-50"
                }`}
              >
                {dayNum}
                {dayNotes.length > 0 && (
                  <span className={`mt-0.5 flex gap-0.5 ${isSel ? "" : ""}`}>
                    {dayNotes.slice(0, 3).map((n, ni) => (
                      <span key={ni} className="text-[8px] leading-none" aria-hidden>
                        {n.mood}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* selected day */}
      <motion.div {...fall(0.14)} className={`rounded-[1.6rem] border border-[#f9d5e5] bg-white/85 p-5 shadow-[0_14px_40px_-20px_rgba(236,72,153,0.25)] backdrop-blur-md lg:col-span-2`}>
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-pink-500/90">Diary for the day</p>
        <p className="mt-1 font-display text-[18px] font-bold text-[#2b2140]">{selected}</p>
        <button
          onClick={() => onWriteDay(selected)}
          className="kittu-btn mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-2xl text-[12.5px] font-bold text-white"
        >
          <NotebookPen className="h-3.5 w-3.5" /> Write for this day
        </button>
        <div className={`${t.scrollbar} mt-3 max-h-[280px] space-y-2 overflow-y-auto pr-1`}>
          {selectedNotes.length === 0 ? (
            <p className="py-4 text-center text-[12px] text-[#a79ec4]">No pages for this day yet.</p>
          ) : (
            selectedNotes.map((n) => (
              <div key={n.id} className="rounded-xl border border-[#f9d5e5] bg-white p-3">
                <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#2b2140]">
                  <span>{n.mood}</span>
                  <span className="truncate">{n.title || "A quiet page"}</span>
                </p>
                <p className="font-candy mt-1 line-clamp-3 whitespace-pre-wrap text-[12px] text-[#6b5f8c]">{n.body}</p>
              </div>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
}

// ================= PET — feed, play, watch her grow =================

function PetTab({
  t,
  pet,
  reload,
  onMsg,
}: {
  t: ThemeTokens;
  pet: PetState | null;
  reload: () => void;
  onMsg: (m: string) => void;
}) {
  const [hearts, setHearts] = useState<number[]>([]);
  const [levelUp, setLevelUp] = useState(false);
  const [feedReadyAt, setFeedReadyAt] = useState<number>(0);
  const [playReadyAt, setPlayReadyAt] = useState<number>(0);
  const [, setTick] = useState(0);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState("");

  useEffect(() => {
    if (pet) {
      setFeedReadyAt(Date.now() + pet.canFeedInSec * 1000);
      setPlayReadyAt(Date.now() + pet.canPlayInSec * 1000);
    }
  }, [pet]);

  // 1s heartbeat for the cooldown countdowns
  useEffect(() => {
    const i = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(i);
  }, []);

  const burstHearts = () => {
    const ids = Array.from({ length: 7 }, (_, i) => Date.now() + i);
    setHearts(ids);
    setTimeout(() => setHearts([]), 1400);
  };

  const act = async (action: "feed" | "play") => {
    try {
      const d = await api<{ pet: PetState; leveledUp: boolean; xpGained: number }>("/api/kitty/pet", {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      if (d.leveledUp) {
        setLevelUp(true);
        setTimeout(() => setLevelUp(false), 3200);
      }
      burstHearts();
      reload();
      onMsg(
        action === "feed"
          ? `Yum! +${d.xpGained} XP${d.leveledUp ? " — LEVEL UP!" : ""}`
          : `So much fun! +${d.xpGained} XP`
      );
    } catch (e) {
      onMsg(e instanceof Error ? e.message : "The pet did not understand that.");
    }
  };

  const rename = async () => {
    const name = newName.trim();
    if (!name) return;
    try {
      await api("/api/kitty/pet", { method: "POST", body: JSON.stringify({ action: "rename", name }) });
      setRenaming(false);
      setNewName("");
      reload();
      onMsg(`From today, the pet is ${name}`);
    } catch (e) {
      onMsg(e instanceof Error ? e.message : "Rename failed.");
    }
  };

  const feedIn = pet ? Math.max(0, Math.ceil((feedReadyAt - Date.now()) / 1000)) : 0;
  const playIn = pet ? Math.max(0, Math.ceil((playReadyAt - Date.now()) / 1000)) : 0;
  const hungerTint =
    !pet || pet.hunger > 60
      ? "from-emerald-400 to-emerald-500"
      : pet.hunger > 30
        ? "from-amber-400 to-amber-500"
        : "from-rose-400 to-rose-500";

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* pet stage */}
      <motion.div {...fall(0.08)} className="kittu-canvas relative flex flex-col items-center justify-center overflow-hidden rounded-[1.6rem] border border-[#f9d5e5] p-6 shadow-[0_14px_40px_-20px_rgba(236,72,153,0.3)]">
        <Sparkles className="kittu-twinkle absolute right-6 top-5 h-5 w-5 text-violet-400/70" aria-hidden />
        <Sparkles className="kittu-twinkle absolute left-7 top-14 h-4 w-4 text-pink-400/60" style={{ animationDelay: "0.8s" }} aria-hidden />

        {/* level-up burst */}
        <AnimatePresence>
          {levelUp && (
            <motion.div
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.4, filter: "blur(8px)" }}
              className="absolute inset-0 z-10 flex items-center justify-center"
            >
              <div className="rounded-3xl border-2 border-pink-300 bg-white/95 px-6 py-4 text-center shadow-[0_20px_60px_-16px_rgba(236,72,153,0.6)]">
                <p className="kittu-gradient-text font-display text-[22px] font-bold">LEVEL UP!</p>
                <p className="mt-0.5 text-[12px] font-semibold text-[#4c3d78]">the pet grew — say mew!</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* hearts burst */}
        <AnimatePresence>
          {hearts.map((id) => (
            <motion.span
              key={id}
              initial={{ opacity: 0, y: 0, x: (Math.random() - 0.5) * 120, scale: 0.5 }}
              animate={{ opacity: [0, 1, 1, 0], y: -110, scale: 1.1, rotate: (Math.random() - 0.5) * 40 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.3, ease: "easeOut" }}
              className="pointer-events-none absolute bottom-1/3 z-10 text-[22px]"
              aria-hidden
            >
              {"\u{1F495}"}
            </motion.span>
          ))}
        </AnimatePresence>

        {pet ? (
          <>
            <img
              src={PET_IMAGES[pet.stage]}
              alt={`Pet stage ${pet.stage}`}
              className="kittu-float-slow h-44 w-44 rounded-[2.2rem] border-4 border-white object-cover shadow-[0_24px_60px_-18px_rgba(236,72,153,0.5)] sm:h-52 sm:w-52"
            />
            <div className="mt-4 flex items-center gap-2">
              {renaming ? (
                <>
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="new name"
                    maxLength={24}
                    aria-label="New pet name"
                    className="w-40 rounded-xl border border-[#f9d5e5] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#2b2140] focus:outline-none"
                  />
                  <button onClick={rename} className="kittu-btn rounded-xl px-3 py-1.5 text-[12px] font-bold text-white">
                    Save
                  </button>
                  <button onClick={() => setRenaming(false)} className="rounded-xl border border-[#f9d5e5] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#4c3d78]">
                    Keep {pet.name}
                  </button>
                </>
              ) : (
                <>
                  <p className="font-display text-[20px] font-bold text-[#2b2140]">{pet.name}</p>
                  <button
                    onClick={() => {
                      setRenaming(true);
                      setNewName(pet.name);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#f9d5e5] bg-white text-[#6b5f8c] transition hover:text-pink-600"
                    aria-label="Rename the pet"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
            <p className="mt-1 text-[12px] font-semibold text-pink-600">
              Level {pet.level} · {pet.levelName} · Stage {pet.stage}/4
            </p>
          </>
        ) : (
          <div className="shimmer h-52 w-52 rounded-[2.2rem]" />
        )}
      </motion.div>

      {/* care panel */}
      <motion.div {...fall(0.14)} className={`rounded-[1.6rem] border border-[#f9d5e5] bg-white/85 p-5 shadow-[0_14px_40px_-20px_rgba(236,72,153,0.25)] backdrop-blur-md`}>
        {pet ? (
          <>
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-pink-500/90">Care panel</p>
              <span className="flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-[11px] font-bold text-orange-600" title="Feeding on a new day extends the streak">
                {"\u{1F525}"} {pet.streakDays} day{pet.streakDays === 1 ? "" : "s"}
              </span>
            </div>

            {/* XP */}
            <div className="mt-3.5">
              <div className="flex justify-between text-[11px] font-semibold text-[#6b5f8c]">
                <span>XP</span>
                <span className="tnum">
                  {pet.xpIntoLevel}/{pet.xpForLevel} to level {pet.level + 1}
                </span>
              </div>
              <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-pink-100">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-pink-500 to-violet-500"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, (pet.xpIntoLevel / Math.max(1, pet.xpForLevel)) * 100)}%` }}
                  transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
            </div>

            {/* hunger */}
            <div className="mt-4">
              <div className="flex justify-between text-[11px] font-semibold text-[#6b5f8c]">
                <span>{"\u{1F371}"} Hunger (fills back when fed)</span>
                <span className="tnum">{pet.hunger}%</span>
              </div>
              <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-pink-100">
                <motion.div
                  className={`h-full rounded-full bg-gradient-to-r ${hungerTint}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${pet.hunger}%` }}
                  transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
            </div>

            {/* buttons */}
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                onClick={() => act("feed")}
                disabled={feedIn > 0}
                className="kittu-btn flex h-[52px] flex-col items-center justify-center rounded-2xl text-white disabled:cursor-not-allowed disabled:opacity-55"
              >
                <span className="text-[15px]">{"\u{1F36A}"} Feed</span>
                <span className="text-[10px] font-semibold opacity-90">
                  {feedIn > 0 ? `ready in ${Math.floor(feedIn / 60)}:${String(feedIn % 60).padStart(2, "0")}` : "munch time"}
                </span>
              </button>
              <button
                onClick={() => act("play")}
                disabled={playIn > 0}
                className="flex h-[52px] flex-col items-center justify-center rounded-2xl border-2 border-pink-300 bg-white text-pink-600 transition hover:bg-pink-50 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <span className="text-[15px]">{"\u{1F3BE}"} Play</span>
                <span className="text-[10px] font-semibold opacity-90">
                  {playIn > 0 ? `ready in ${playIn}s` : "play time"}
                </span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-pink-50 px-2 py-2.5">
                <p className="text-[16px] font-bold tnum text-[#2b2140]">{pet.fedTotal}</p>
                <p className="text-[9.5px] font-semibold uppercase tracking-wider text-[#a79ec4]">meals</p>
              </div>
              <div className="rounded-xl bg-pink-50 px-2 py-2.5">
                <p className="text-[16px] font-bold tnum text-[#2b2140]">{pet.playTotal}</p>
                <p className="text-[9.5px] font-semibold uppercase tracking-wider text-[#a79ec4]">plays</p>
              </div>
              <div className="rounded-xl bg-pink-50 px-2 py-2.5">
                <p className="text-[16px] font-bold tnum text-[#2b2140]">{pet.xp}</p>
                <p className="text-[9.5px] font-semibold uppercase tracking-wider text-[#a79ec4]">total xp</p>
              </div>
            </div>
            <p className="mt-3 text-center text-[11px] leading-relaxed text-[#a79ec4]">
              Feeding on a new day gives bonus XP and grows the streak. The pet evolves:
              egg {"\u2192"} baby {"\u2192"} teen {"\u2192"} royal.
            </p>
          </>
        ) : (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center">
            <div className="shimmer h-4 w-40 rounded-full bg-pink-100" />
            <p className="mt-3 text-[12px] text-[#a79ec4]">waking the pet up…</p>
          </div>
        )}
      </motion.div>
    </div>
  );
}
