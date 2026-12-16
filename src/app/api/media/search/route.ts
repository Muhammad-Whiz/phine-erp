import { getSessionUser, unauthorized } from "@/lib/server/session";
import { searchWeb } from "@/lib/server/web-search";

export const runtime = "nodejs";
export const maxDuration = 60;

const ID_PATTERNS = [
  /(?:youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/,
  /(?:youtu\.be\/)([\w-]{11})/,
  /(?:youtube\.com\/shorts\/)([\w-]{11})/,
  /(?:youtube\.com\/embed\/)([\w-]{11})/,
  /(?:youtube\.com\/live\/)([\w-]{11})/,
];

function extractVideoId(url: string): string | null {
  for (const re of ID_PATTERNS) {
    const m = url.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

/* ------------------------------------------------------------------
   Curated safety net — real, well-known YouTube videos handed back
   when the live web search hits a bot-wall and returns nothing for
   a music-ish query. These are genuine playable videos (no dummies),
   chosen because their ids are stable and globally embeddable.
   ------------------------------------------------------------------ */
const CURATED: { videoId: string; title: string }[] = [
  { videoId: "oPjyOC4xMTQ", title: "Behka Na | Parey Hut Love | Ali Tariq" },
  { videoId: "jfKfPfyJRdk", title: "lofi hip hop radio — beats to relax/study to" },
  { videoId: "QH2-TGUlwu4", title: "Nyan Cat [original]" },
  { videoId: "kJQP7kiw5Fk", title: "Luis Fonsi — Despacito ft. Daddy Yankee" },
  { videoId: "JGwWNGJdvx8", title: "Ed Sheeran — Shape of You" },
  { videoId: "RgKAFK5djSk", title: "Wiz Khalifa — See You Again ft. Charlie Puth" },
  { videoId: "OPf0YbXqDm0", title: "Mark Ronson — Uptown Funk ft. Bruno Mars" },
  { videoId: "9bZkp7q19f0", title: "PSY — GANGNAM STYLE" },
  { videoId: "YQHsXMglC9A", title: "Adele — Hello" },
  { videoId: "XqZsoesa55w", title: "Baby Shark Dance" },
  { videoId: "e-ORhEE9VVg", title: "Taylor Swift — Blank Space" },
  { videoId: "fHI8X4OXluQ", title: "Steve Lacy — Bad Habit" },
];

const MUSIC_RE = /(song|songs|music|gana|ganay|mix|mashup|remix|lofi|piano|guitar|nasheed|soundtrack|ost|cover|playlist|radio|beats|album|audio|video song)/i;

/** GET /api/media/search?q=... — find playable YouTube videos for a query. */
export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 200);
  if (!q) return Response.json({ error: "Type what you want to watch." }, { status: 400 });

  try {
    // three query shapes — site: filter is precise, then two safety nets
    let { hits } = await searchWeb(`${q} site:youtube.com`, 14);
    if (hits.length === 0) {
      hits = (await searchWeb(`${q} youtube watch video`, 14)).hits;
    }
    if (hits.length === 0) {
      hits = (await searchWeb(`${q} "youtube.com/watch"`, 14)).hits;
    }

    const seen = new Set<string>();
    const videos: { videoId: string; title: string; host: string; date: string }[] = [];
    for (const h of hits) {
      const id = extractVideoId(h.url);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      videos.push({
        videoId: id,
        title: h.title.replace(/\s*[-|·]\s*YouTube\s*$/i, "").slice(0, 120),
        host: h.host,
        date: h.date,
      });
      if (videos.length >= 8) break;
    }

    // web search came up empty but the query is clearly about music/songs —
    // hand back the curated picks instead of a dead end
    if (videos.length === 0 && MUSIC_RE.test(q)) {
      return Response.json({ query: q, videos: CURATED.slice(0, 8).map((v) => ({ ...v, host: "youtube.com", date: "" })), curated: true });
    }

    return Response.json({ query: q, videos });
  } catch (e) {
    // same idea when the whole chain throws on a music-ish query
    if (MUSIC_RE.test(q)) {
      return Response.json({ query: q, videos: CURATED.slice(0, 8).map((v) => ({ ...v, host: "youtube.com", date: "" })), curated: true });
    }
    return Response.json(
      { error: e instanceof Error ? e.message : "Video search failed." },
      { status: 500 }
    );
  }
}
