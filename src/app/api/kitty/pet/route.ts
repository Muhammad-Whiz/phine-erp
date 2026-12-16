// ============================================================
// /api/kitty/pet — Kittu api's companion. GET auto-adopts;
// POST { action: "feed" | "play" | "rename", name? } acts.
// Honoured observer only. State lives in the shared Turso DB.
// ============================================================
import { getSessionUser, forbidden, unauthorized } from "@/lib/server/session";
import { kittyDb, kittyConfigured, unconfigured, getPet, petAction } from "@/lib/server/kitty-store";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "PRINCIPAL") return forbidden("The pet is Kittu api's friend alone.");
  if (!kittyConfigured()) return unconfigured();

  const db = kittyDb()!;
  const pet = await getPet(db, user.email);
  return Response.json({ pet });
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "PRINCIPAL") return forbidden("The pet is Kittu api's friend alone.");
  if (!kittyConfigured()) return unconfigured();

  const body = (await req.json().catch(() => ({}))) as { action?: string; name?: string };
  const action = (body.action || "").toLowerCase();
  if (!["feed", "play", "rename"].includes(action)) {
    return Response.json({ error: "action must be feed, play or rename." }, { status: 400 });
  }

  const db = kittyDb()!;
  try {
    const result = await petAction(db, user.email, action as "feed" | "play" | "rename", body.name);
    if ("renamed" in result) {
      return Response.json({ ok: true, renamed: true, pet: result.pet });
    }
    return Response.json({ ok: true, ...result });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "The pet did not understand that." },
      { status: 429 }
    );
  }
}
