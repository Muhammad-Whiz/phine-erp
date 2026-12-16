// ============================================================
// /api/kitty/chat — Kittu api's own AI companion.
// Warm persona + real web search (zai → Bing RSS chain) with
// inline citations, conversation-aware. Honoured observer only.
// ============================================================
import { getSessionUser, forbidden, unauthorized } from "@/lib/server/session";
import { searchWeb } from "@/lib/server/web-search";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

/** Keyless, high-quality encyclopedia hits — anchors factual questions. */
async function wikiSearch(query: string, limit = 3): Promise<Array<{ title: string; url: string; snippet: string; host: string }>> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=${limit}&origin=*&srsearch=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { search?: Array<{ title: string; snippet: string }> };
    };
    return (data.query?.search ?? []).map((r) => ({
      title: `${r.title} — Wikipedia`,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, "_"))}`,
      snippet: (r.snippet || "")
        .replace(/<[^>]+>/g, "")
        .replace(/&#0?39;|&apos;|&#x27;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .slice(0, 400),
      host: "en.wikipedia.org",
    }));
  } catch {
    return [];
  }
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "PRINCIPAL") return forbidden("The AI friend is Kittu api's alone.");

  const body = (await req.json().catch(() => ({}))) as { messages?: ChatMsg[] };
  const history = (body.messages || [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

  const lastUser = [...history].reverse().find((m) => m.role === "user");
  if (!lastUser || !lastUser.content.trim()) {
    return Response.json({ error: "Ask something first." }, { status: 400 });
  }

  // ---------- step 1: search the web for fresh context ----------
  const [{ hits }, wiki] = await Promise.all([searchWeb(lastUser.content, 6), wikiSearch(lastUser.content, 3)]);

  // wiki anchors first (quality), then web hits, deduped
  const seenUrl = new Set<string>();
  const merged = [...wiki, ...hits].filter((h) => {
    if (seenUrl.has(h.url)) return false;
    seenUrl.add(h.url);
    return true;
  });
  const contextList = merged.slice(0, 8);
  const sources = contextList.map((h) => ({ title: h.title, url: h.url, host: h.host }));

  // ---------- step 2: synthesize a warm, cited answer ----------
  let answer = "";
  let engine: "ai" | "digest" = "digest";

  if (contextList.length > 0) {
    const context = contextList
      .map((s, i) => `[${i + 1}] ${s.title} — ${s.host}\n${s.snippet}`)
      .join("\n\n");
    try {
      const { default: ZAI } = await import("z-ai-web-dev-sdk");
      const zai = await ZAI.create();
      const convo = history.map((m) => ({ role: m.role, content: m.content }));
      const completion = await zai.chat.completions.create({
        messages: [
          {
            role: "assistant",
            content: `You are Kittu api's personal AI friend living inside the PHINE-ERP observatory at Pine Hills INAHS. You are cheerful, warm and playful — a little like a helpful kitty — and you may use a tasteful emoji or two. Answer the question using the numbered web sources when they help. Keep it short and lovely (max ~160 words), friendly and clear, never fake facts. Cite inline like [1], [2] right after a claim that came from a source. If the sources don't cover it, answer from general knowledge and gently say you couldn't verify it online today. Greet her by her name, Kittu api, only if it feels natural.`,
          },
          ...convo.slice(0, -1),
          {
            role: "user",
            content: `${lastUser.content}\n\n(Here are fresh web sources for you:)\n${context}`,
          },
        ],
        thinking: { type: "disabled" },
      });
      answer = (completion.choices[0]?.message?.content ?? "").trim();
      if (answer) engine = "ai";
    } catch {
      answer = "";
    }
  }

  if (!answer && contextList.length > 0) {
    engine = "digest";
    answer =
      `I could not reach my thinking cloud just now, so here is what I found for you:\n\n` +
      contextList
        .slice(0, 4)
        .map((s, i) => `${s.snippet || s.title} [${i + 1}]`)
        .join("\n\n");
  }

  if (!answer) {
    answer =
      "My web channel is being shy right now — everything else in your corner still works. Try asking me again in a moment. 🐾";
  }

  return Response.json({ answer, engine, sources, provider: sources.length > 0 ? "chain" : "none" });
}
