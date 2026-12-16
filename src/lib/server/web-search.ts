// ============================================================
// server-side web search with provider chain
// 1) z-ai web_search (works inside the sandbox studio)
// 2) Bing RSS fallback (keyless, works on any host — Vercel ready)
// ============================================================

export interface SearchHit {
  url: string;
  title: string;
  snippet: string;
  host: string;
  date: string;
}

export interface SearchResult {
  hits: SearchHit[];
  provider: "zai" | "bing" | "none";
}

export async function searchWeb(query: string, num = 8): Promise<SearchResult> {
  // ---------- provider 1: z-ai (sandbox) ----------
  try {
    const { default: ZAI } = await import("z-ai-web-dev-sdk");
    const zai = await ZAI.create();
    const raw = (await zai.functions.invoke("web_search", { query, num })) as Array<{
      url?: string;
      name?: string;
      snippet?: string;
      host_name?: string;
      date?: string;
    }>;
    if (Array.isArray(raw) && raw.length > 0) {
      const hits: SearchHit[] = [];
      for (const r of raw) {
        if (!r.url || !r.url.startsWith("http")) continue;
        hits.push({
          url: r.url,
          title: (r.name ?? "Untitled").slice(0, 160),
          snippet: (r.snippet ?? "").slice(0, 400),
          host: r.host_name ?? hostOf(r.url),
          date: r.date ?? "",
        });
        if (hits.length >= num) break;
      }
      if (hits.length > 0) return { hits, provider: "zai" };
    }
  } catch {
    // sandbox API unreachable (e.g. running on Vercel) → fall through
  }

  // ---------- provider 2: Bing RSS (keyless, public) ----------
  const bing = await bingSearch(query, num);
  return { hits: bing, provider: bing.length > 0 ? "bing" : "none" };
}

async function bingSearch(query: string, num: number): Promise<SearchHit[]> {
  const variants = [
    `https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss&setmkt=en-US&setlang=en-US&count=${Math.min(20, num + 4)}`,
    `https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss&ensearch=1`,
    `https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss`,
  ];
  for (const url of variants) {
    const hits = await bingFetch(url, num);
    if (hits.length > 0) return hits;
  }
  return [];
}

async function bingFetch(url: string, num: number): Promise<SearchHit[]> {
  try {
    const res = await fetch(url, {
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        accept: "application/rss+xml, application/xml, text/xml, */*",
        "accept-language": "en-US,en;q=0.9",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    if (!xml.includes("<item>")) return [];
    const chunks = xml.split("<item>").slice(1);
    const hits: SearchHit[] = [];
    for (const chunk of chunks) {
      const link = decodeXml(pick(chunk, "link") ?? "");
      if (!link.startsWith("http") || /bing\.com|go\.microsoft/.test(link)) continue;
      hits.push({
        url: link,
        title: decodeXml(pick(chunk, "title") ?? "Untitled").slice(0, 160),
        snippet: decodeXml(pick(chunk, "description") ?? "").slice(0, 400),
        host: hostOf(link),
        date: decodeXml(pick(chunk, "pubDate") ?? ""),
      });
      if (hits.length >= num) break;
    }
    return hits;
  } catch {
    return [];
  }
}

function pick(xml: string, tag: string): string | null {
  const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return m ? m[1].trim() : null;
}

function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "web";
  }
}
