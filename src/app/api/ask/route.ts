import { getSessionUser, unauthorized } from "@/lib/server/session";
import { searchWeb } from "@/lib/server/web-search";
import ZAI from "z-ai-web-dev-sdk";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/ask — Perplexity-style answer engine.
 * 1) searchWeb (z-ai in sandbox → Bing RSS fallback on Vercel)
 * 2) synthesize a cited answer via LLM (when available), else digest snippets.
 */
export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const body = (await req.json().catch(() => ({}))) as { q?: string };
  const query = typeof body.q === "string" ? body.q.trim().slice(0, 500) : "";
  if (!query) {
    return Response.json({ error: "Ask something first." }, { status: 400 });
  }

  try {
    // ---------- step 1: search the web ----------
    const { hits, provider } = await searchWeb(query, 6);

    const sources = hits.map((h) => ({
      title: h.title,
      url: h.url,
      snippet: h.snippet,
      host: h.host,
      date: h.date,
      favicon: "",
    }));

    // ---------- step 2: synthesize a cited answer ----------
    let answer = "";
    let engine: "ai" | "digest" = "digest";

    if (sources.length > 0 && provider !== "none") {
      const context = sources
        .map((s, i) => `[${i + 1}] ${s.title} — ${s.host}\n${s.snippet}`)
        .join("\n\n");
      try {
        const zai = await ZAI.create();
        const completion = await zai.chat.completions.create({
          messages: [
            {
              role: "assistant",
              content:
                "You are the PHINE-ERP answer engine — a Perplexity-style research copilot inside a school finance ERP. Answer the operator's question using ONLY the numbered web sources given. Be precise, current and concise (max ~170 words). Use short paragraphs or tight bullet points. Cite inline like [1], [2] immediately after each claim, mapping to the source numbers. If the sources do not fully answer, briefly say what is missing. Never invent facts.",
            },
            {
              role: "user",
              content: `Question: ${query}\n\nSources:\n${context}`,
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

    if (!answer && sources.length > 0) {
      engine = "digest";
      answer = sources
        .slice(0, 4)
        .map((s, i) => `${s.snippet || s.title} [${i + 1}]`)
        .join("\n\n");
    }

    if (!answer) {
      return Response.json(
        { error: "The web channel is quiet right now — try again in a moment." },
        { status: 502 }
      );
    }

    return Response.json({ query, answer, sources, engine });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Answer engine failed." },
      { status: 500 }
    );
  }
}
