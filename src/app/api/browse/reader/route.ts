import { forbidden, getSessionUser, unauthorized } from "@/lib/server/session";

// ============================================================
// GET /api/browse/reader?url=… — MD-only reader mode for the
// built-in browser. Fetches a page server-side and distills it
// to clean readable text, so sites that refuse to be embedded
// (X-Frame-Options / CSP) can still be read in-house.
// ============================================================

const MAX_BYTES = 900_000; // cap the download
const TIMEOUT_MS = 9_000;

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (h === "0.0.0.0" || h === "::1" || h === "[::1]") return true;
  if (/^127\./.test(h)) return true;
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  return false;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => {
      try {
        return String.fromCharCode(Number(d));
      } catch {
        return "";
      }
    });
}

/** strip scripts/styles/nav, keep the readable prose */
function extractText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeEntities((titleMatch?.[1] || "").trim()).slice(0, 200);

  let body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|form|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(h1|h2|h3)[^>]*>/gi, "\n\n## ")
    .replace(/<\/(h1|h2|h3)>/gi, "\n")
    .replace(/<(p|div|section|article|li|br)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  body = decodeEntities(body)
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // drop boilerplate-short lines at the top (menus etc.) — keep lines with real sentences
  const lines = body.split("\n").filter((l) => l.trim().length > 0);
  const kept = lines.filter((l) => l.trim().length >= 2);
  return { title, text: kept.join("\n").slice(0, 14_000) };
}

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "MD") {
    return forbidden("Reader mode is reserved for the MD.");
  }

  const raw = new URL(req.url).searchParams.get("url")?.trim() || "";
  let target: URL;
  try {
    target = new URL(raw);
    if (!["http:", "https:"].includes(target.protocol)) throw new Error("protocol");
  } catch {
    return Response.json({ error: "That doesn't look like a valid http(s) web address." }, { status: 400 });
  }
  if (isBlockedHost(target.hostname)) {
    return Response.json({ error: "That address is not reachable from here." }, { status: 400 });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(target.toString(), {
      signal: ctrl.signal,
      redirect: "follow",
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
        "accept-language": "en-US,en;q=0.9,ur;q=0.8",
      },
    });
    if (!res.ok) {
      return Response.json(
        { error: `The site answered with ${res.status} — try another address or search.` },
        { status: 502 }
      );
    }
    const type = res.headers.get("content-type") || "";
    if (!/text\/html|text\/plain|xhtml/.test(type)) {
      return Response.json(
        { error: "That link is not a readable page (binary or media). Open it in a new tab instead." },
        { status: 415 }
      );
    }
    const buf = await res.arrayBuffer();
    const html = new TextDecoder("utf-8", { fatal: false }).decode(buf.slice(0, MAX_BYTES));
    const { title, text } =
      type.includes("text/plain") ? { title: target.hostname, text: html.replace(/<[^>]+>/g, " ").slice(0, 14_000) } : extractText(html);

    if (!text || text.length < 40) {
      return Response.json(
        { error: "No readable text found — the page is likely all media or scripts. Open it in a new tab." },
        { status: 422 }
      );
    }

    return Response.json({
      url: res.url || target.toString(),
      host: target.hostname.replace(/^www\./, ""),
      title: title || target.hostname,
      text,
      words: text.split(/\s+/).length,
    });
  } catch (e) {
    const msg =
      e instanceof Error && e.name === "AbortError"
        ? "The site took too long to answer."
        : "The site could not be reached from here.";
    return Response.json({ error: msg }, { status: 504 });
  } finally {
    clearTimeout(timer);
  }
}
