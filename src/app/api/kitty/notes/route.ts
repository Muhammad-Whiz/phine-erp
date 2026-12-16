// ============================================================
// /api/kitty/notes — Kittu api's personal diary pages.
// GET lists, POST creates, PATCH edits, DELETE ?id= removes.
// Honoured observer only — every row is scoped to her email.
// ============================================================
import { getSessionUser, forbidden, unauthorized } from "@/lib/server/session";
import {
  kittyDb,
  kittyConfigured,
  unconfigured,
  listNotes,
  createNote,
  updateNote,
  deleteNote,
} from "@/lib/server/kitty-store";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "PRINCIPAL") return forbidden("The diary is Kittu api's private world.");
  if (!kittyConfigured()) return unconfigured();

  const db = kittyDb()!;
  const notes = await listNotes(db, user.email);
  return Response.json({ notes });
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "PRINCIPAL") return forbidden("The diary is Kittu api's private world.");
  if (!kittyConfigured()) return unconfigured();

  const body = (await req.json().catch(() => ({}))) as {
    title?: string;
    body?: string;
    mood?: string;
    note_date?: string;
  };
  const db = kittyDb()!;
  try {
    const note = await createNote(db, user.email, {
      title: body.title,
      body: body.body || "",
      mood: body.mood,
      note_date: body.note_date || new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10),
    });
    return Response.json({ ok: true, note });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "The diary refused that page." },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "PRINCIPAL") return forbidden("The diary is Kittu api's private world.");
  if (!kittyConfigured()) return unconfigured();

  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    title?: string;
    body?: string;
    mood?: string;
    note_date?: string;
  };
  if (!body.id) return Response.json({ error: "Missing note id." }, { status: 400 });

  const db = kittyDb()!;
  try {
    const ok = await updateNote(db, user.email, body.id, {
      title: body.title,
      body: body.body || "",
      mood: body.mood,
      note_date: body.note_date || "",
    });
    if (!ok) return Response.json({ error: "That page does not exist." }, { status: 404 });
    const notes = await listNotes(db, user.email);
    return Response.json({ ok: true, notes });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "The diary refused that edit." },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "PRINCIPAL") return forbidden("The diary is Kittu api's private world.");
  if (!kittyConfigured()) return unconfigured();

  const id = new URL(req.url).searchParams.get("id") || "";
  if (!id) return Response.json({ error: "Missing note id." }, { status: 400 });

  const db = kittyDb()!;
  const ok = await deleteNote(db, user.email, id);
  if (!ok) return Response.json({ error: "That page does not exist." }, { status: 404 });
  return Response.json({ ok: true });
}
