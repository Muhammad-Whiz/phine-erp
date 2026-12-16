"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpenText,
  ExternalLink,
  Globe,
  Loader2,
  RotateCw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { type ThemeTokens } from "@/lib/erp";

// ============================================================
// BROWSER VIEW — the MD's built-in browser (MD only).
// · Address bar: type a phrase → native web search (ad-free
//   result cards); type an address → opens the live viewport.
// · Live viewport: real iframe. Sites that refuse embedding
//   get an honest helper bar: Read here (server-side reader)
//   or open in a new tab.
// · Reader mode: clean typographic text of any article —
//   fetched server-side, so blocked embeds still read fine.
// ============================================================

interface SearchHit {
  url: string;
  title: string;
  snippet: string;
  host: string;
  date: string;
}

interface ReaderDoc {
  url: string;
  host: string;
  title: string;
  text: string;
  words: number;
}

const BOOKMARKS = [
  { label: "BBC News", url: "https://www.bbc.com/news" },
  { label: "Google News", url: "https://news.google.com/" },
  { label: "The News", url: "https://www.thenews.com.pk/" },
  { label: "Tribune", url: "https://tribune.com.pk/" },
  { label: "Nursing World", url: "https://www.nursingworld.org/" },
];

function normalizeUrl(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[\w-]+(\.[\w-]+)+(\/|$|:\d)/.test(s)) return `https://${s}`;
  return null; // not an address — treat as a search phrase
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

type Mode =
  | { kind: "home" }
  | { kind: "search"; query: string }
  | { kind: "site"; url: string }
  | { kind: "reader"; url: string };

export function BrowserView({ t }: { t: ThemeTokens }) {
  const [address, setAddress] = useState("");
  const [mode, setMode] = useState<Mode>({ kind: "home" });
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [reader, setReader] = useState<ReaderDoc | null>(null);
  const [reading, setReading] = useState(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [siteKey, setSiteKey] = useState(0); // reload nonce
  const [loaded, setLoaded] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const addrRef = useRef<HTMLInputElement>(null);

  const runSearch = useCallback(async (query: string) => {
    setSearching(true);
    setHits(null);
    setReader(null);
    setReaderError(null);
    setMode({ kind: "search", query });
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      const data = (await res.json()) as { hits?: SearchHit[] };
      setHits(data.hits ?? []);
    } catch {
      setHits([]);
    } finally {
      setSearching(false);
    }
  }, []);

  const readHere = useCallback(async (url: string) => {
    setReading(true);
    setReader(null);
    setReaderError(null);
    setMode({ kind: "reader", url });
    try {
      const res = await fetch(`/api/browse/reader?url=${encodeURIComponent(url)}`);
      const data = (await res.json()) as ReaderDoc & { error?: string };
      if (!res.ok || data.error) throw new Error(data.error || "Could not read that page.");
      setReader(data);
    } catch (e) {
      setReaderError(e instanceof Error ? e.message : "Could not read that page.");
    } finally {
      setReading(false);
    }
  }, []);

  const go = (raw: string) => {
    const url = normalizeUrl(raw);
    if (url) {
      setMode({ kind: "site", url });
      setHits(null);
      setReader(null);
      setReaderError(null);
      setLoaded(false);
      setSiteKey((k) => k + 1);
      setAddress(url);
    } else if (raw.trim()) {
      runSearch(raw.trim());
      setAddress(raw.trim());
    }
  };

  // navigation events from the search-mode cards
  const openSite = (url: string) => {
    setMode({ kind: "site", url });
    setAddress(url);
    setLoaded(false);
    setSiteKey((k) => k + 1);
  };

  useEffect(() => {
    // reset transient state when leaving site mode
    if (mode.kind !== "site") setLoaded(false);
  }, [mode]);

  const back = () => {
    setMode({ kind: "home" });
    setAddress("");
    setHits(null);
    setReader(null);
    setReaderError(null);
  };

  return (
    <div className="space-y-4">
      {/* ===== address bar ===== */}
      <motion.form
        initial={{ y: -60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 110, damping: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          go(address);
        }}
        className={`flex items-center gap-2 rounded-full border px-2 py-1.5 ${t.input}`}
      >
        <button type="button" onClick={back} aria-label="Back to browser home" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${t.iconGhostBtn}`}>
          <ArrowLeft className="h-4 w-4" />
        </button>
        <Globe className="h-4 w-4 shrink-0 opacity-50" aria-hidden />
        <input
          ref={addrRef}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Search the web, or type an address like dawn.com…"
          aria-label="Browser address bar — search or type a web address"
          className={`h-8 w-full bg-transparent text-[13.5px] font-medium outline-none ${t.textMain}`}
        />
        <button
          type="submit"
          disabled={!address.trim()}
          className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition disabled:opacity-50 ${t.accentBtn}`}
        >
          <Search className="h-3.5 w-3.5" /> Go
        </button>
      </motion.form>

      {/* ===== bookmarks ===== */}
      <div className="flex flex-wrap items-center gap-2">
        {BOOKMARKS.map((b) => (
          <button
            key={b.label}
            onClick={() => openSite(b.url)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition hover:-translate-y-0.5 ${
              t.dark
                ? "border-amber-500/25 bg-amber-500/[0.06] text-amber-200 hover:bg-amber-500/[0.14]"
                : "border-black/[0.07] bg-white text-[#3d3d42] shadow-sm hover:border-[#e4002b]/30 hover:bg-[#fff2f4]"
            }`}
          >
            <Globe className="h-3 w-3 opacity-60" /> {b.label}
          </button>
        ))}
        {mode.kind !== "home" && (
          <span className={`ml-auto truncate font-mono text-[10px] tracking-wider ${t.textFaint}`}>
            {mode.kind === "search" ? `search · ${mode.query}` : mode.kind === "site" ? hostOf(mode.url) : mode.kind === "reader" ? `reader · ${hostOf(mode.url)}` : ""}
          </span>
        )}
      </div>

      {/* ===== home ===== */}
      {mode.kind === "home" && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          className={`flex flex-col items-center gap-3 rounded-[1.4rem] border-dashed py-16 text-center ${t.card}`}
        >
          <span className={`flex h-14 w-14 items-center justify-center rounded-2xl ${t.dark ? "bg-amber-500/10 text-amber-300" : "bg-[#e4002b]/[0.07] text-[#c40024]"}`}>
            <Globe className="h-7 w-7" />
          </span>
          <h3 className={`font-display text-[17px] font-bold ${t.textMain}`}>The MD&apos;s browser</h3>
          <p className={`max-w-sm text-[12.5px] leading-relaxed ${t.textSub}`}>
            Type anything to search the web — results land right here, clean and ad-free.
            Type an address to open the site itself, or tap <BookOpenText className="inline h-3.5 w-3.5" /> Read&nbsp;here on any page that refuses to load.
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {["nursing admissions pakistan", "PMDC fee policy", "exchange rate today", "nursing times news"].map((s) => (
              <button
                key={s}
                onClick={() => {
                  setAddress(s);
                  runSearch(s);
                }}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] transition hover:-translate-y-0.5 ${t.subtleBtn}`}
              >
                <Sparkles className="h-3 w-3" /> {s}
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {/* ===== search results ===== */}
      {mode.kind === "search" && (
        <div className="space-y-2.5">
          {searching && (
            <div className={`flex items-center gap-3 rounded-2xl p-5 ${t.card}`}>
              <Loader2 className={`h-4 w-4 animate-spin ${t.textFaint}`} />
              <p className={`text-[13px] ${t.textSub}`}>Scanning the web for &ldquo;{mode.query}&rdquo;…</p>
            </div>
          )}
          {!searching && hits?.length === 0 && (
            <div className={`rounded-2xl border-dashed p-8 text-center text-[13px] ${t.card} ${t.textSub}`}>
              Nothing found — try different words.
            </div>
          )}
          <AnimatePresence>
            {hits?.map((h, i) => (
              <motion.article
                key={h.url + i}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.05, 0.35) }}
                className={`group p-4 sm:p-5 ${t.card} ${t.hoverCard} transition`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <a
                      href={h.url}
                      target="_blank"
                      rel="noreferrer"
                      className={`block truncate text-[14.5px] font-bold underline-offset-2 hover:underline ${t.dark ? "text-amber-200" : "text-[#1d1d1f]"}`}
                    >
                      {h.title || h.url}
                    </a>
                    <p className={`mt-0.5 font-mono text-[10px] tracking-wider ${t.textFaint}`}>
                      {h.host} {h.date ? `· ${h.date}` : ""}
                    </p>
                    <p className={`mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed ${t.textSub}`}>{h.snippet}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => openSite(h.url)}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition ${t.accentBtn}`}
                  >
                    <Globe className="h-3.5 w-3.5" /> Open here
                  </button>
                  <button
                    onClick={() => readHere(h.url)}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold transition ${t.subtleBtn}`}
                  >
                    <BookOpenText className="h-3.5 w-3.5" /> Read here
                  </button>
                  <a
                    href={h.url}
                    target="_blank"
                    rel="noreferrer"
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-medium transition ${t.subtleBtn}`}
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> New tab
                  </a>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* ===== live site viewport ===== */}
      {mode.kind === "site" && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={`overflow-hidden rounded-[1.4rem] ${t.card}`}>
          <div className={`flex items-center justify-between gap-2 border-b px-4 py-2.5 ${t.dark ? "border-amber-500/12" : "border-black/[0.05]"}`}>
            <p className={`min-w-0 truncate font-mono text-[10.5px] tracking-wider ${t.textFaint}`} title={mode.url}>
              {mode.url}
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <button onClick={() => setSiteKey((k) => k + 1)} aria-label="Reload page" className={`rounded-full p-1.5 transition ${t.iconGhostBtn}`}>
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button onClick={() => readHere(mode.url)} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${t.subtleBtn}`}>
                <BookOpenText className="h-3.5 w-3.5" /> Read here
              </button>
              <a href={mode.url} target="_blank" rel="noreferrer" aria-label="Open in a new tab" className={`rounded-full p-1.5 transition ${t.iconGhostBtn}`}>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
          <div className="relative aspect-[4/3] w-full bg-white sm:aspect-[16/9]">
            {!loaded && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-inherit">
                <Loader2 className={`h-5 w-5 animate-spin ${t.dark ? "text-amber-300/60" : "text-[#c40024]/50"}`} />
                <p className={`text-[11.5px] ${t.textFaint}`}>Loading {hostOf(mode.url)}…</p>
              </div>
            )}
            <iframe
              key={siteKey}
              ref={frameRef}
              src={mode.url}
              title={`Embedded view of ${hostOf(mode.url)}`}
              onLoad={() => setLoaded(true)}
              referrerPolicy="strict-origin-when-cross-origin"
              className="absolute inset-0 h-full w-full"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
          </div>
          <div className={`flex items-start gap-2.5 border-t px-4 py-3 ${t.dark ? "border-amber-500/12" : "border-black/[0.05]"}`}>
            <ShieldAlert className={`mt-0.5 h-4 w-4 shrink-0 ${t.textFaint}`} />
            <p className={`text-[11.5px] leading-relaxed ${t.textSub}`}>
              If the page stays blank, the site refuses to be embedded — that&apos;s normal and safe.
              Tap <button onClick={() => readHere(mode.url)} className={`font-semibold underline ${t.textMain}`}>Read here</button> for the
              clean text version, or open it in a new tab.
            </p>
          </div>
        </motion.div>
      )}

      {/* ===== reader mode ===== */}
      {mode.kind === "reader" && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={`overflow-hidden rounded-[1.4rem] ${t.card}`}>
          <div className={`flex items-center justify-between gap-2 border-b px-4 py-2.5 ${t.dark ? "border-amber-500/12" : "border-black/[0.05]"}`}>
            <div className="flex min-w-0 items-center gap-2">
              <BookOpenText className={`h-4 w-4 shrink-0 ${t.dark ? "text-amber-300" : "text-[#c40024]"}`} />
              <p className={`min-w-0 truncate text-[13px] font-semibold ${t.textMain}`}>{reader?.title || hostOf(mode.url)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <a href={mode.url} target="_blank" rel="noreferrer" className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${t.subtleBtn}`}>
                <ExternalLink className="h-3.5 w-3.5" /> Original
              </a>
              <button onClick={back} aria-label="Close reader" className={`rounded-full p-1.5 transition ${t.iconGhostBtn}`}>
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className={`${t.scrollbar} max-h-[68vh] overflow-y-auto px-5 py-5 sm:px-8`}>
            {reading && (
              <div className="flex flex-col items-center gap-3 py-16">
                <Loader2 className={`h-6 w-6 animate-spin ${t.textFaint}`} />
                <p className={`text-[12.5px] ${t.textSub}`}>Distilling {hostOf(mode.url)} into clean text…</p>
              </div>
            )}
            {readerError && !reading && (
              <div className={`rounded-2xl border p-5 text-[13px] ${t.dark ? "border-red-500/25 bg-red-500/[0.06] text-red-200" : "border-red-200 bg-red-50 text-red-700"}`}>
                {readerError}
                <div className="mt-3 flex gap-2">
                  <button onClick={() => readHere(mode.url)} className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold ${t.subtleBtn}`}>Try again</button>
                  <a href={mode.url} target="_blank" rel="noreferrer" className={`rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold ${t.subtleBtn}`}>Open in new tab</a>
                </div>
              </div>
            )}
            {reader && !reading && (
              <article className="space-y-3.5">
                <div>
                  <h2 className={`text-[20px] font-bold leading-snug ${t.textMain}`}>{reader.title}</h2>
                  <p className={`mt-1 font-mono text-[10px] tracking-wider ${t.textFaint}`}>
                    {reader.host} · {reader.words.toLocaleString()} words · reader mode
                  </p>
                </div>
                {reader.text.split("\n").map((para, i) =>
                  para.trim().startsWith("## ") ? (
                    <h3 key={i} className={`pt-2 text-[15px] font-bold ${t.textMain}`}>{para.replace(/^##\s*/, "")}</h3>
                  ) : (
                    <p key={i} className={`text-[13.5px] leading-[1.75] ${t.textSub}`}>{para}</p>
                  )
                )}
              </article>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}
