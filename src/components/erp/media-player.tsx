"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Clapperboard,
  Link2,
  ListMusic,
  Loader2,
  Minus,
  Pause,
  Play,
  Search,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from "lucide-react";
import type { PlayingVideo, ThemeTokens } from "@/lib/erp";

const ID_RE = "([\\w-]{11})";

/** pull a YouTube id + optional mix/playlist id from any URL shape (or a raw id) */
export function parseYouTubeInput(input: string): { id: string; list?: string } | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return { id: s };
  const idPatterns = [
    new RegExp(`(?:youtube\\.com\\/watch\\?(?:.*&)?v=)${ID_RE}`),
    new RegExp(`(?:youtu\\.be\\/)${ID_RE}`),
    new RegExp(`(?:youtube\\.com\\/shorts\\/)${ID_RE}`),
    new RegExp(`(?:youtube\\.com\\/embed\\/)${ID_RE}`),
    new RegExp(`(?:youtube\\.com\\/live\\/)${ID_RE}`),
  ];
  let id: string | null = null;
  for (const re of idPatterns) {
    const m = s.match(re);
    if (m?.[1]) {
      id = m[1];
      break;
    }
  }
  if (!id) return null;
  const list = s.match(/[?&]list=([\w-]+)/)?.[1];
  return { id, list: list || undefined };
}

/** legacy single-id helper (kept for callers that only want the video id) */
export function parseYouTubeId(input: string): string | null {
  return parseYouTubeInput(input)?.id ?? null;
}

interface FoundVideo {
  videoId: string;
  title: string;
  host: string;
  list?: string;
}

const QUICK: { label: string; emoji: string; id?: string; list?: string; query?: string; tag?: string }[] = [
  { label: "Behka Na — Parey Hut Love", emoji: "🎵", id: "oPjyOC4xMTQ", list: "RDoPjyOC4xMTQ", tag: "radio mix" },
  { label: "lofi beats to relax", emoji: "🎧", id: "jfKfPfyJRdk" },
  { label: "Nyan Cat", emoji: "🌈", id: "QH2-TGUlwu4" },
  { label: "kittens meowing", emoji: "🐱", query: "kittens meowing cute cats" },
  { label: "relaxing piano songs", emoji: "🎹", query: "relaxing piano music songs" },
  { label: "Coke Studio songs", emoji: "🎤", query: "Coke Studio Pakistan best songs" },
];

/* ============================================================
   FloatingPlayer v3 — real controls: play/pause, next/prev,
   mute + volume, seekable progress, a live "Up Next" queue and
   automatic end-of-track advance. Talks to the YouTube iframe
   through the official postMessage channel (no API key needed),
   and degrades silently wherever the widget refuses to talk.
   ============================================================ */

const YT_STATE_ENDED = 0;

export function FloatingPlayer({
  video,
  queue,
  minimized,
  onMinimize,
  onClose,
  onNext,
  onPrev,
  hasPrev,
  t,
  observer = false,
}: {
  video: PlayingVideo;
  queue: PlayingVideo[];
  minimized: boolean;
  onMinimize: () => void;
  onClose: () => void;
  /** next track: queue is non-empty → shift it; else list-mix advances itself */
  onNext: () => void;
  onPrev: () => void;
  hasPrev: boolean;
  t: ThemeTokens;
  /** the honoured observer gets the soft lavender player */
  observer?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(70);
  const [progress, setProgress] = useState({ cur: 0, dur: 0 });
  const [showQueue, setShowQueue] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  const queueRef = useRef(queue);
  const videoRef = useRef(video);
  const onNextRef = useRef(onNext);
  useEffect(() => {
    queueRef.current = queue;
    videoRef.current = video;
    onNextRef.current = onNext;
  }, [queue, video, onNext]);

  const width = expanded ? "min(92vw, 620px)" : "min(88vw, 360px)";

  // ---------- postMessage channel ----------
  const send = useCallback((func: string, args: unknown[] = []) => {
    try {
      frameRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "command", func, args }),
        "*"
      );
    } catch {
      /* the widget owes us nothing */
    }
  }, []);

  // handshake + incoming telemetry
  useEffect(() => {
    readyRef.current = false;
    // async reset — the new embed autoplays (kept out of the sync effect body)
    const reset = setTimeout(() => {
      setProgress({ cur: 0, dur: 0 });
      setPlaying(true);
    }, 0);
    const onMessage = (e: MessageEvent) => {
      try {
        if (typeof e.origin === "string" && e.origin !== "" && !/youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname)) return;
      } catch {
        return;
      }
      let data: { event?: string; info?: { playerState?: number; currentTime?: number; duration?: number } };
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      if (data?.event !== "onStateChange" && data?.event !== "infoDelivery") return;
      readyRef.current = true;
      const info = data.info;
      if (!info) return;
      if (typeof info.playerState === "number") {
        if (info.playerState === YT_STATE_ENDED) {
          if (queueRef.current.length > 0) onNextRef.current(); // our queue takes over
          else if (!videoRef.current.list) setPlaying(false); // lone video finished
          // else: a list-mix keeps playing by itself
        } else {
          setPlaying(info.playerState === 1 || info.playerState === 3); // playing or buffering
        }
      }
      if (typeof info.currentTime === "number" && typeof info.duration === "number" && info.duration > 0) {
        setProgress({ cur: info.currentTime, dur: info.duration });
      }
    };
    window.addEventListener("message", onMessage);
    // the widget needs a moment before it accepts the listening handshake
    const handshakes = [1200, 3000].map((ms) =>
      setTimeout(() => {
        try {
          frameRef.current?.contentWindow?.postMessage(
            JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
            "*"
          );
        } catch {
          /* silent */
        }
      }, ms)
    );
    return () => {
      window.removeEventListener("message", onMessage);
      handshakes.forEach(clearTimeout);
      clearTimeout(reset);
    };
  }, [video.id, video.list]);

  const togglePlay = () => {
    if (playing) {
      send("pauseVideo");
      setPlaying(false);
    } else {
      send("playVideo");
      setPlaying(true);
    }
  };

  const toggleMute = () => {
    if (muted) {
      send("unMute");
      send("setVolume", [volume]);
      setMuted(false);
    } else {
      send("mute");
      setMuted(true);
    }
  };

  const changeVolume = (v: number) => {
    setVolume(v);
    if (!muted) send("setVolume", [v]);
  };

  const seek = (pct: number) => {
    if (progress.dur <= 0) return;
    const sec = Math.max(0, Math.min(progress.dur - 2, Math.round((pct / 100) * progress.dur)));
    send("seekTo", [sec, true]);
    setProgress((p) => ({ ...p, cur: sec }));
  };

  const nextTrack = () => {
    if (queueRef.current.length > 0) {
      onNext(); // app-shell shifts the queue
    } else if (videoRef.current.list) {
      send("nextVideo"); // YouTube's own mix takes over
    }
  };

  const fmtTime = (s: number) => {
    if (!Number.isFinite(s) || s <= 0) return "0:00";
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, "0")}`;
  };

  const pct = progress.dur > 0 ? Math.min(100, (progress.cur / progress.dur) * 100) : 0;

  return (
    <AnimatePresence>
      {minimized ? (
        /* ---- docked pill ---- */
        <motion.button
          key="pill"
          initial={{ opacity: 0, y: 24, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.94 }}
          transition={{ type: "spring", stiffness: 280, damping: 22 }}
          onClick={onMinimize}
          className={`print-hide fixed bottom-20 left-3 z-[55] flex max-w-[260px] items-center gap-2.5 rounded-full border py-2 pl-2.5 pr-4 shadow-2xl backdrop-blur-xl md:bottom-6 ${
            t.dark
              ? "border-amber-500/30 bg-[#12100a]/95 text-amber-200"
              : "border-black/[0.08] bg-white/95 text-[#1d1d1f]"
          }`}
          aria-label="Restore media player"
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-black">
            <Play className="h-3.5 w-3.5 fill-current" />
            <span className="absolute inset-0 animate-ping rounded-full bg-amber-400/40" />
          </span>
          <span className="min-w-0 text-left">
            <span className="block truncate text-[11.5px] font-semibold">{video.title}</span>
            <span className={`block font-mono text-[8px] tracking-[0.2em] ${t.textFaint}`}>
              NOW PLAYING{queue.length > 0 ? ` · ${queue.length} QUEUED` : ""} · TAP TO RESTORE
            </span>
          </span>
        </motion.button>
      ) : (
        <motion.div
          key="player"
          initial={{ opacity: 0, y: 40, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.95 }}
          transition={{ type: "spring", stiffness: 240, damping: 24 }}
          style={{ width }}
          className={`print-hide fixed bottom-20 right-3 z-[55] overflow-hidden rounded-2xl border shadow-[0_30px_80px_rgba(0,0,0,0.5)] backdrop-blur-xl md:bottom-6 ${
            t.dark
              ? "rounded-2xl border-amber-500/30 bg-[#12100a]/97"
              : observer
                ? "rounded-2xl border-[2px] border-[#f9a8d4]/70 bg-white/97 shadow-[0_24px_70px_-18px_rgba(168,85,247,0.45)]"
                : "rounded-2xl border-black/[0.08] bg-white/97"
          }`}
          role="dialog"
          aria-label={`Playing ${video.title}`}
        >
          {/* title bar */}
          <div className={`flex items-center gap-2 px-3 py-2 ${t.dark ? "bg-white/[0.03]" : "bg-[#f7f7f9]"}`}>
            <span className={`flex h-6 w-6 items-center justify-center rounded-md ${t.dark ? "bg-amber-500/15 text-amber-300" : "bg-[#e4002b]/10 text-[#c40024]"}`}>
              <Youtube className="h-3.5 w-3.5" />
            </span>
            <p className={`min-w-0 flex-1 truncate text-[11.5px] font-semibold ${t.textMain}`} title={video.title}>
              {video.title}
            </p>
            {queue.length > 0 && (
              <button
                onClick={() => setShowQueue((v) => !v)}
                aria-label={showQueue ? "Hide queue" : "Show queue"}
                className={`flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[9.5px] font-bold transition ${t.iconGhostBtn}`}
              >
                <ListMusic className="h-3.5 w-3.5" /> {queue.length}
              </button>
            )}
            <button
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? "Shrink player" : "Enlarge player"}
              className={`flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold transition ${t.iconGhostBtn}`}
            >
              {expanded ? "▾" : "▴"}
            </button>
            <button onClick={onMinimize} aria-label="Minimize player" className={`flex h-6 w-6 items-center justify-center rounded-md transition ${t.iconGhostBtn}`}>
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button onClick={onClose} aria-label="Close player" className={`flex h-6 w-6 items-center justify-center rounded-md transition ${t.dangerBtn}`}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 16:9 embed — youtube-nocookie + enablejsapi for the control channel */}
          <div className="relative aspect-video w-full bg-black">
            <iframe
              key={`${video.id}:${video.list ?? ""}`}
              ref={frameRef}
              src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1${video.list ? `&list=${encodeURIComponent(video.list)}` : ""}`}
              title={video.title}
              allow="autoplay; encrypted-media; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="absolute inset-0 h-full w-full"
            />
          </div>

          {/* ---- control deck ---- */}
          <div className={`px-3 pb-2.5 pt-2 ${t.dark ? "bg-white/[0.02]" : "bg-[#fbfbfd]"}`}>
            {/* progress */}
            <div
              role="slider"
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pct)}
              tabIndex={0}
              onClick={(e) => {
                const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                seek(((e.clientX - r.left) / r.width) * 100);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") seek(Math.min(100, pct + 5));
                if (e.key === "ArrowLeft") seek(Math.max(0, pct - 5));
              }}
              className={`group relative h-1.5 w-full cursor-pointer overflow-hidden rounded-full ${t.dark ? "bg-amber-500/15" : "bg-black/[0.08]"}`}
            >
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 transition-[width] duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="mt-1.5 flex items-center gap-2">
              {/* play / pause */}
              <button
                onClick={togglePlay}
                aria-label={playing ? "Pause" : "Play"}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                  t.dark ? "bg-amber-500/15 text-amber-200 hover:bg-amber-500/30" : "bg-[#e4002b]/[0.08] text-[#c40024] hover:bg-[#e4002b]/[0.16]"
                }`}
              >
                {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
              </button>

              {/* next */}
              {(queue.length > 0 || !!video.list) && (
                <button
                  onClick={nextTrack}
                  aria-label="Next track"
                  title={queue.length > 0 ? "Play next in queue" : "Next in the mix"}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${t.iconGhostBtn}`}
                >
                  <SkipForward className="h-4 w-4 fill-current" />
                </button>
              )}

              {/* prev */}
              {hasPrev && (
                <button
                  onClick={onPrev}
                  aria-label="Previous track"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${t.iconGhostBtn}`}
                >
                  <SkipForward className="h-4 w-4 rotate-180 fill-current" />
                </button>
              )}

              {/* time */}
              <span className={`shrink-0 font-mono text-[9.5px] tabular-nums ${t.textFaint}`}>
                {fmtTime(progress.cur)}{progress.dur > 0 ? ` / ${fmtTime(progress.dur)}` : ""}
              </span>

              {/* volume */}
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                <button onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"} className={`flex h-7 w-7 items-center justify-center rounded-full transition ${t.iconGhostBtn}`}>
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={muted ? 0 : volume}
                  onChange={(e) => changeVolume(Number(e.target.value))}
                  aria-label="Volume"
                  className="h-1 w-14 cursor-pointer accent-amber-500"
                />
              </div>
            </div>

            {/* up next */}
            {showQueue && queue.length > 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className={`mt-2 overflow-hidden rounded-xl border ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}
              >
                <p className={`px-2.5 pt-1.5 text-[8.5px] font-bold uppercase tracking-[0.22em] ${t.textFaint}`}>Up next</p>
                <div className={`${t.scrollbar} max-h-28 overflow-y-auto px-1.5 pb-1.5 pt-1`}>
                  {queue.map((q, i) => (
                    <button
                      key={`${q.id}:${i}`}
                      onClick={() => onNext()}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${t.dark ? "hover:bg-amber-500/10" : "hover:bg-black/[0.04]"}`}
                    >
                      <ListMusic className={`h-3 w-3 shrink-0 ${t.textFaint}`} />
                      <span className={`min-w-0 flex-1 truncate text-[11px] font-medium ${t.textMain}`}>{q.title}</span>
                      {i === 0 && (
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[7.5px] font-bold uppercase tracking-widest ${t.dark ? "bg-amber-500/20 text-amber-300" : "bg-[#e4002b]/10 text-[#c40024]"}`}>
                          next
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============ discovery panel — find what to play ============ */

export function MediaPanel({
  open,
  onClose,
  onPlay,
  onQueue,
  t,
}: {
  open: boolean;
  onClose: () => void;
  onPlay: (v: PlayingVideo) => void;
  onQueue: (v: PlayingVideo) => void;
  t: ThemeTokens;
}) {
  const [q, setQ] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<FoundVideo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setUrl("");
      setError(null);
      setResults(null);
      setTimeout(() => inputRef.current?.focus(), 60);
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

  const search = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const needle = q.trim();
      if (!needle || busy) return;
      // pasted a link / id directly?
      const direct = parseYouTubeInput(needle);
      if (direct) {
        onPlay({ id: direct.id, list: direct.list, title: direct.list ? "Your mix — playing the radio queue" : "Your video" });
        onClose();
        return;
      }
      runSearch(needle);
    },
    [q, busy, onPlay, onClose]
  );

  const playUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const direct = parseYouTubeInput(url);
    if (!direct) {
      setError("That doesn't look like a YouTube link or video ID.");
      return;
    }
    onPlay({ id: direct.id, list: direct.list, title: direct.list ? "Your mix — playing the radio queue" : "Your video" });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[88] flex items-start justify-center px-4 pt-[10vh] sm:pt-[14vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Media player — find something to watch"
        >
          <button aria-label="Close media panel" onClick={onClose} className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[6px]" />
          <motion.div
            initial={{ opacity: 0, y: -18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className={`relative w-full max-w-[520px] overflow-hidden rounded-3xl ${
              t.dark
                ? "border border-amber-500/25 bg-[#12100a]/97 shadow-[0_40px_120px_rgba(0,0,0,0.8)]"
                : "border border-black/[0.06] bg-white shadow-[0_40px_120px_rgba(120,8,28,0.3)]"
            }`}
            onKeyDown={(e) => e.key === "Escape" && onClose()}
          >
            {/* header */}
            <div className={`flex items-center gap-3 border-b px-5 py-4 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
              <span className={`flex h-10 w-10 items-center justify-center rounded-2xl border ${t.dark ? "border-amber-500/30 bg-amber-500/10 text-amber-300" : "border-[#e4002b]/20 bg-[#e4002b]/[0.07] text-[#c40024]"}`}>
                <Clapperboard className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className={`font-display text-[16px] font-bold ${t.textMain}`}>Media player</h3>
                <p className={`text-[11px] ${t.textFaint}`}>Songs, mixes, queues — a pop-up studio while you work.</p>
              </div>
              <button onClick={onClose} aria-label="Close" className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${t.iconGhostBtn}`}>
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className={`space-y-5 px-5 py-5 ${t.scrollbar} max-h-[60vh] overflow-y-auto`}>
              {/* quick chips */}
              <section>
                <p className={`mb-2 text-[9.5px] font-bold uppercase tracking-[0.24em] ${t.textFaint}`}>Play instantly</p>
                <div className="flex flex-wrap gap-2">
                  {QUICK.map((chip) => (
                    <span
                      key={chip.label}
                      className={`flex items-center overflow-hidden rounded-full border ${
                        t.dark ? "border-amber-500/25 bg-amber-500/[0.06]" : "border-black/[0.07] bg-white shadow-sm"
                      }`}
                    >
                      <button
                        onClick={() => {
                          if (chip.id) {
                            onPlay({ id: chip.id, list: chip.list, title: chip.label });
                            onClose();
                          } else if (chip.query) {
                            const query = chip.query;
                            setQ(query);
                            setTimeout(() => runSearch(query), 30);
                          }
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium transition hover:-translate-y-0.5"
                      >
                        <span aria-hidden>{chip.emoji}</span> {chip.label}
                        {chip.tag && (
                          <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.14em] ${t.dark ? "bg-amber-500/20 text-amber-300" : "bg-[#e4002b]/10 text-[#c40024]"}`}>
                            {chip.tag}
                          </span>
                        )}
                      </button>
                      {chip.id && (
                        <button
                          onClick={() => onQueue({ id: chip.id as string, list: chip.list, title: chip.label })}
                          aria-label={`Queue ${chip.label}`}
                          title="Add to queue — plays after the current song"
                          className={`mr-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[10px] transition ${t.iconGhostBtn}`}
                        >
                          <ListMusic className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </section>

              {/* search the web for videos */}
              <section>
                <p className={`mb-2 text-[9.5px] font-bold uppercase tracking-[0.24em] ${t.textFaint}`}>Find on the web</p>
                <form onSubmit={search} className={`flex h-11 items-center gap-2.5 rounded-xl border px-3.5 ${t.input}`}>
                  <Search className="h-4 w-4 shrink-0 opacity-50" aria-hidden />
                  <input
                    ref={inputRef}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="meow songs, lofi mix, cat videos…"
                    aria-label="Search for videos"
                    className={`h-full w-full bg-transparent text-[13.5px] font-medium outline-none ${t.textMain}`}
                  />
                  <button
                    type="submit"
                    disabled={busy || !q.trim()}
                    className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition disabled:opacity-50 ${t.accentBtn}`}
                  >
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    Find
                  </button>
                </form>
              </section>

              {/* error */}
              <AnimatePresence>
                {error && (
                  <motion.p
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`rounded-xl border px-3.5 py-2.5 text-[12px] ${
                      t.dark ? "border-amber-500/25 bg-amber-500/[0.06] text-amber-200" : "border-[#e4002b]/20 bg-[#fff2f3] text-[#a6001f]"
                    }`}
                  >
                    {error}
                  </motion.p>
                )}
              </AnimatePresence>

              {/* results */}
              <AnimatePresence>
                {results && results.length > 0 && (
                  <motion.section
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="space-y-1.5"
                  >
                    {results.map((v, i) => (
                      <motion.div
                        key={v.videoId}
                        initial={{ opacity: 0, x: -14 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.05 }}
                        className={`flex items-center gap-2 rounded-xl px-3 py-2.5 transition ${
                          t.dark ? "bg-white/[0.03] hover:bg-amber-500/[0.08]" : "bg-[#f5f5f7] hover:bg-[#fff2f4]"
                        }`}
                      >
                        <button
                          onClick={() => {
                            onPlay({ id: v.videoId, list: v.list, title: v.title });
                            onClose();
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${t.dark ? "bg-amber-500/15 text-amber-300" : "bg-[#e4002b]/10 text-[#c40024]"}`}>
                            <Play className="h-4 w-4 fill-current" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={`block truncate text-[12.5px] font-semibold ${t.textMain}`}>{v.title}</span>
                            <span className={`block truncate text-[10px] ${t.textFaint}`}>youtube · watch in pop-up</span>
                          </span>
                        </button>
                        <button
                          onClick={() => onQueue({ id: v.videoId, list: v.list, title: v.title })}
                          aria-label={`Queue ${v.title}`}
                          title="Add to queue"
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${t.iconGhostBtn}`}
                        >
                          <ListMusic className="h-4 w-4" />
                        </button>
                      </motion.div>
                    ))}
                  </motion.section>
                )}
              </AnimatePresence>

              {/* paste url */}
              <section>
                <p className={`mb-2 text-[9.5px] font-bold uppercase tracking-[0.24em] ${t.textFaint}`}>Have a link?</p>
                <form onSubmit={playUrl} className={`flex h-11 items-center gap-2.5 rounded-xl border px-3.5 ${t.input}`}>
                  <Link2 className="h-4 w-4 shrink-0 opacity-50" aria-hidden />
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://youtube.com/watch?v=…"
                    aria-label="Paste a YouTube link"
                    className={`h-full w-full bg-transparent text-[13px] outline-none ${t.textMain}`}
                  />
                  <button type="submit" className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition ${t.subtleBtn}`}>
                    <Play className="h-3.5 w-3.5 fill-current" /> Play
                  </button>
                </form>
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  async function runSearch(needle: string) {
    if (!needle || busy) return;
    setBusy(true);
    setError(null);
    setResults(null);
    try {
      const res = await fetch(`/api/media/search?q=${encodeURIComponent(needle)}`);
      const data = (await res.json()) as { videos?: FoundVideo[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Video search failed.");
      setResults(data.videos ?? []);
      if (!data.videos?.length) setError("No playable videos found — try different words, or paste a YouTube link.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video search failed.");
    } finally {
      setBusy(false);
    }
  }
}
