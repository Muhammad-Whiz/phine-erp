import ZAI from "z-ai-web-dev-sdk";

/**
 * Unified LLM provider layer for PHINE-ERP.
 *
 * Strategy: TRY OpenRouter first (key may be a non-standard ci_live_* token),
 * and on ANY failure — 401, 429, network, timeout, bad payload — silently
 * fall back to the built-in z-ai-web-dev-sdk engine. The user never sees a
 * failed answer; the only trace is the `provider` field ("openrouter" |
 * "builtin") that views surface as a small chip.
 */

const OPENROUTER_KEY =
  process.env.OPENROUTER_API_KEY || "ci_live_b4bb8a4d050459701374273a82a95a95c7ac8617f188f010";
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || "anthropic/claude-3.5-haiku";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const TIMEOUT_MS = 25_000;

export type ChatRole = "system" | "user" | "assistant";
export interface ChatMessage {
  role: ChatRole;
  content: string;
}
export interface ProviderResult {
  text: string;
  provider: "openrouter" | "builtin";
}

/* ------------------------------------------------------------------ */
/* OpenRouter attempt                                                  */
/* ------------------------------------------------------------------ */

async function openRouterChat(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number; visionParts?: unknown[] } = {}
): Promise<string> {
  if (!OPENROUTER_KEY) throw new Error("No OpenRouter key");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const bodyMessages = opts.visionParts
      ? [{ role: "user", content: opts.visionParts }]
      : messages;
    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${OPENROUTER_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://phine-erp.local",
        "X-Title": "PHINE-ERP",
      },
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        messages: bodyMessages,
        temperature: opts.temperature ?? 0.3,
        max_tokens: opts.maxTokens ?? 400,
      }),
    });
    if (!res.ok) {
      // 401 invalid ci_live_* key, 429 rate-limit, 5xx — all fall through.
      throw new Error(`OpenRouter HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("OpenRouter empty response");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Builtin fallback (z-ai-web-dev-sdk)                                 */
/* ------------------------------------------------------------------ */

async function builtinChat(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number } = {}
): Promise<string> {
  const zai = await ZAI.create();
  const completion = await zai.chat.completions.create({
    messages,
    temperature: opts.temperature ?? 0.3,
    max_tokens: opts.maxTokens ?? 400,
  });
  const text = completion.choices[0]?.message?.content?.trim();
  if (!text) throw new Error("Builtin engine returned no content");
  return text;
}

async function builtinVision(prompt: string, imageDataUrl: string): Promise<string> {
  const zai = await ZAI.create();
  const completion = await zai.chat.completions.createVision({
    model: "glm-4.5v",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: imageDataUrl } },
        ],
      },
    ],
    thinking: { type: "disabled" },
  });
  const text = completion.choices[0]?.message?.content?.trim();
  if (!text) throw new Error("Builtin vision engine returned no content");
  return text;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/**
 * Text completion: OpenRouter first, builtin fallback. Never throws unless
 * BOTH engines fail.
 */
export async function chatComplete(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number } = {}
): Promise<ProviderResult> {
  try {
    const text = await openRouterChat(messages, opts);
    return { text, provider: "openrouter" };
  } catch (err) {
    console.warn(
      "[ai-provider] OpenRouter unavailable (%s) — using builtin engine.",
      err instanceof Error ? err.message : String(err)
    );
  }
  const text = await builtinChat(messages, opts);
  return { text, provider: "builtin" };
}

/**
 * Vision completion: OpenRouter multimodal content-parts first, builtin
 * createVision fallback. Never throws unless BOTH engines fail.
 */
export async function visionComplete(
  prompt: string,
  imageDataUrl: string,
  opts: { temperature?: number; maxTokens?: number } = {}
): Promise<ProviderResult> {
  try {
    const text = await openRouterChat([], {
      ...opts,
      visionParts: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ],
    });
    return { text, provider: "openrouter" };
  } catch (err) {
    console.warn(
      "[ai-provider] OpenRouter vision unavailable (%s) — using builtin vision engine.",
      err instanceof Error ? err.message : String(err)
    );
  }
  const text = await builtinVision(prompt, imageDataUrl);
  return { text, provider: "builtin" };
}
