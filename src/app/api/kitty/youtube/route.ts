// ============================================================
// /api/kitty/youtube — real YouTube search for Kittu api's
// music corner. Keyless provider chain:
//   1) YouTube innertube (the public web client) — primary
//   2) Piped public instances — secondary
//   3) web-search chain (zai → Bing RSS) — last resort
// Honoured observer only.
// ============================================================
import { getSessionUser, forbidden, unauthorized } from "@/lib/server/session";
import { searchWeb } from "@/lib/server/web-search";

export const runtime = "nodejs";
export const maxDuration = 30;

export interface VideoHit {
  id: string;
  title: string;
  channel?: string;
  duration?: string;
  url: string;
  source: "youtube" | "piped" | "search";
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

function pushVideo(
  out: VideoHit[],
  seen: Set<string>,
  id: string,
  title: string,
  source: VideoHit["source"],
  channel?: string,
  duration?: string
) {
  if (!id || !/^[\w-]{11}$/.test(id) || seen.has(id)) return;
  seen.add(id);
  out.push({
    id,
    title: (title || "Untitled").replace(/\s*[-|]\s*YouTube\s*$/i, "").slice(0, 120),
    channel: channel?.slice(0, 80),
    duration: duration?.slice(0, 12),
    url: `https://www.youtube.com/watch?v=${id}`,
    source,
  });
}

// ---------- provider 1: YouTube innertube (public web client) ----------
async function innertubeSearch(q: string, out: VideoHit[], seen: Set<string>): Promise<boolean> {
  try {
    const res = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": UA,
        "accept-language": "en-US,en;q=0.9",
        origin: "https://www.youtube.com",
        referer: "https://www.youtube.com/",
      },
      body: JSON.stringify({
        context: {
          client: { clientName: "WEB", clientVersion: "2.20241126.01.00", hl: "en", gl: "PK" },
        },
        query: q,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(9_000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as Record<string, unknown>;
    const sections = dig(
      data,
      "contents",
      "twoColumnSearchResultsRenderer",
      "primaryContents",
      "sectionListRenderer",
      "contents"
    ) as Array<{ contents?: Array<{ itemSectionRenderer?: { contents?: unknown[] } }> }> | undefined;
    if (!Array.isArray(sections)) return false;
    for (const section of sections) {
      for (const item of section?.contents ?? []) {
        const inner = (item as { itemSectionRenderer?: { contents?: unknown[] } })?.itemSectionRenderer
          ?.contents;
        if (!Array.isArray(inner)) continue;
        for (const raw of inner) {
          const v = raw as {
            videoRenderer?: {
              videoId?: string;
              title?: { runs?: Array<{ text?: string }> };
              ownerText?: { runs?: Array<{ text?: string }> };
              lengthText?: { simpleText?: string };
            };
          };
          const vr = v?.videoRenderer;
          if (!vr?.videoId) continue;
          pushVideo(
            out,
            seen,
            vr.videoId,
            vr.title?.runs?.[0]?.text ?? "",
            "youtube",
            vr.ownerText?.runs?.[0]?.text,
            vr.lengthText?.simpleText
          );
          if (out.length >= 12) return true;
        }
      }
    }
    return out.length > 0;
  } catch {
    return false;
  }
}

// ---------- provider 2: Piped public instances ----------
const PIPED_APIS = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
  "https://api.piped.private.coffee",
];

async function pipedSearch(q: string, out: VideoHit[], seen: Set<string>): Promise<boolean> {
  for (const base of PIPED_APIS) {
    try {
      const res = await fetch(`${base}/search?q=${encodeURIComponent(q)}&filter=videos`, {
        headers: { accept: "application/json", "user-agent": UA },
        cache: "no-store",
        signal: AbortSignal.timeout(7_000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        items?: Array<{ url?: string; title?: string; uploaderName?: string; duration?: number }>;
      };
      for (const item of data.items || []) {
        const m = /(?:watch\?v=|youtu\.be\/)([\w-]{11})/.exec(item.url || "");
        if (!m) continue;
        pushVideo(
          out,
          seen,
          m[1],
          item.title ?? "",
          "piped",
          item.uploaderName,
          item.duration
            ? `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, "0")}`
            : undefined
        );
        if (out.length >= 12) return true;
      }
      if (out.length > 0) return true;
    } catch {
      // instance down — try the next
    }
  }
  return false;
}

// ---------- provider 3: web search chain ----------
async function searchFallback(q: string, out: VideoHit[], seen: Set<string>): Promise<boolean> {
  const ID_RE = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/;
  const { hits } = await searchWeb(`youtube.com/watch ${q}`, 16);
  for (const h of hits) {
    const m = ID_RE.exec(h.url);
    if (!m) continue;
    pushVideo(out, seen, m[1], h.title, "search", h.host);
    if (out.length >= 12) break;
  }
  return out.length > 0;
}

// tiny safe path digger
function dig(obj: unknown, ...path: string[]): unknown {
  let cur: unknown = obj;
  for (const key of path) {
    if (cur && typeof cur === "object" && key in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[key];
    } else {
      return undefined;
    }
  }
  return cur;
}

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "PRINCIPAL") return forbidden("The music corner is Kittu api's stage.");

  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 120);
  if (!q) return Response.json({ error: "Search for a song first." }, { status: 400 });

  const out: VideoHit[] = [];
  const seen = new Set<string>();

  let provider: VideoHit["source"] | "none" = "none";
  if (await innertubeSearch(q, out, seen)) provider = "youtube";
  else if (await pipedSearch(q, out, seen)) provider = "piped";
  else if (await searchFallback(q, out, seen)) provider = "search";

  return Response.json({ videos: out, count: out.length, query: q, provider });
}
