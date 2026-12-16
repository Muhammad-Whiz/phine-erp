// ============================================================
// kitty-store — Kittu api's personal world persistence.
// Her own notes (diary) and her pet live in the shared Pine
// Hills Turso database, namespaced to her email. Everything is
// scoped to the honoured observer and computed server-side.
// ============================================================
import { createClient, type Client } from "@libsql/client/web";
import { randomUUID } from "crypto";

let client: Client | null = null;

export function kittyDb(): Client | null {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url) return null;
  // Local QA worlds may use an embedded file: database (no token needed).
  if (url.startsWith("file:")) {
    if (!client) client = createClient({ url });
    return client;
  }
  if (!authToken) return null;
  if (!client) client = createClient({ url, authToken });
  return client;
}

export function kittyConfigured(): boolean {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (!url) return false;
  if (url.startsWith("file:")) return true;
  return Boolean(process.env.TURSO_AUTH_TOKEN?.trim());
}

export function unconfigured() {
  return Response.json(
    { error: "The Kittu api corner is not wired to its world yet — envs missing." },
    { status: 503 }
  );
}

// ---------------- pet ----------------

export interface PetState {
  name: string;
  xp: number;
  level: number;
  stage: 1 | 2 | 3 | 4;
  levelName: string;
  xpIntoLevel: number;
  xpForLevel: number;
  hunger: number;
  fedTotal: number;
  playTotal: number;
  streakDays: number;
  lastFedAt: string | null;
  lastFedDay: string | null;
  lastPlayAt: string | null;
  adoptedAt: string;
  canFeedInSec: number;
  canPlayInSec: number;
}

const FEED_COOLDOWN_SEC = 20 * 60; // 20 minutes
const PLAY_COOLDOWN_SEC = 5 * 60; // 5 minutes
const HUNGER_DECAY_MIN = 720; // fully hungry 12h after the last feed
const XP_PER_FEED = 25;
const XP_FEED_STREAK_BONUS = 15;
const XP_PER_PLAY = 8;
const LEVEL_XP = [0, 120, 300, 560, 900, 1350, 1900, 2600, 3500, 4600]; // level 1..10

const STAGE_NAMES = ["Egg", "Baby", "Teen", "Royal"];
const LEVEL_NAMES = [
  "Just Hatched",
  "Little Spark",
  "Curl-Up Cutie",
  "Pounce Pro",
  "Sunbeam Napper",
  "Mischief Manager",
  "Cuddle Captain",
  "Vault Guardian",
  "Royal Charm",
  "Legend of the Vault",
];

function levelFor(xp: number): number {
  let lvl = 1;
  for (let i = 1; i < LEVEL_XP.length; i++) if (xp >= LEVEL_XP[i]) lvl = i + 1;
  return Math.min(lvl, LEVEL_XP.length);
}

function stageFor(level: number): 1 | 2 | 3 | 4 {
  if (level <= 1) return 1;
  if (level <= 3) return 2;
  if (level <= 6) return 3;
  return 4;
}

function hungerFor(lastFedAt: string | null): number {
  if (!lastFedAt) return 100;
  const mins = Math.max(0, (Date.now() - new Date(lastFedAt).getTime()) / 60_000);
  return Math.max(0, Math.min(100, Math.round(100 - (mins / HUNGER_DECAY_MIN) * 100)));
}

function petDay(date = new Date()): string {
  // PKT (UTC+5) calendar day
  return new Date(date.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}

interface PetRow {
  pet_name: string;
  xp: number;
  fed_total: number;
  play_total: number;
  streak_days: number;
  last_fed_day: string | null;
  last_fed_at: string | null;
  last_play_at: string | null;
  adopted_at: string;
}

function rowToState(r: PetRow): PetState {
  const level = levelFor(r.xp);
  const stage = stageFor(level);
  const floor = LEVEL_XP[level - 1] ?? 0;
  const next = LEVEL_XP[level] ?? LEVEL_XP[LEVEL_XP.length - 1];
  const now = Date.now();
  const fedGap = r.last_fed_at ? now - new Date(r.last_fed_at).getTime() : Number.MAX_SAFE_INTEGER;
  const playGap = r.last_play_at ? now - new Date(r.last_play_at).getTime() : Number.MAX_SAFE_INTEGER;
  return {
    name: r.pet_name,
    xp: r.xp,
    level,
    stage,
    levelName: LEVEL_NAMES[level - 1] ?? "Legend",
    xpIntoLevel: Math.min(r.xp - floor, next - floor),
    xpForLevel: next - floor,
    hunger: hungerFor(r.last_fed_at),
    fedTotal: r.fed_total,
    playTotal: r.play_total,
    streakDays: r.streak_days,
    lastFedAt: r.last_fed_at,
    lastFedDay: r.last_fed_day,
    lastPlayAt: r.last_play_at,
    adoptedAt: r.adopted_at,
    canFeedInSec: Math.max(0, Math.ceil((FEED_COOLDOWN_SEC * 1000 - fedGap) / 1000)),
    canPlayInSec: Math.max(0, Math.ceil((PLAY_COOLDOWN_SEC * 1000 - playGap) / 1000)),
  };
}

/** Auto-adopts on first read, so her pet always exists. */
export async function getPet(db: Client, email: string): Promise<PetState> {
  const found = await db.execute({ sql: "SELECT * FROM kitty_pet WHERE email = ?", args: [email] });
  let row = found.rows[0] as unknown as PetRow | undefined;
  if (!row) {
    await db.execute({
      sql: `INSERT INTO kitty_pet (email, pet_name) VALUES (?, ?) ON CONFLICT(email) DO NOTHING`,
      args: [email, "Mochi"],
    });
    const again = await db.execute({ sql: "SELECT * FROM kitty_pet WHERE email = ?", args: [email] });
    row = again.rows[0] as unknown as PetRow;
  }
  return rowToState(row);
}

export interface FeedResult {
  pet: PetState;
  leveledUp: boolean;
  streakIncreased: boolean;
  xpGained: number;
}

export async function petAction(
  db: Client,
  email: string,
  action: "feed" | "play" | "rename",
  arg?: string
): Promise<FeedResult | { renamed: boolean; pet: PetState }> {
  const before = await getPet(db, email);

  if (action === "rename") {
    const name = (arg || "").trim().slice(0, 24);
    if (!name) throw new Error("A pet needs a name.");
    await db.execute({ sql: "UPDATE kitty_pet SET pet_name = ? WHERE email = ?", args: [name, email] });
    const after = await getPet(db, email);
    return { renamed: true, pet: after };
  }

  if (action === "feed" && before.canFeedInSec > 0) {
    throw new Error(`Too soon — ${before.name} is still nibbling. Try in ${Math.ceil(before.canFeedInSec / 60)} min.`);
  }
  if (action === "play" && before.canPlayInSec > 0) {
    throw new Error(`Too soon — ${before.name} is catching their breath. Try in ${before.canPlayInSec}s.`);
  }

  const today = petDay();
  let streak = before.streakDays;
  let xpGain = action === "feed" ? XP_PER_FEED : XP_PER_PLAY;

  if (action === "feed") {
    // streak counts distinct PKT days with a feed — feeding on a new
    // day extends it (missing a day never resets, she is busy being great)
    if (before.lastFedDay !== today) {
      streak += 1;
      xpGain += XP_FEED_STREAK_BONUS;
    }
  }

  const newXp = before.xp + xpGain;
  const newLevel = levelFor(newXp);
  const leveledUp = newLevel > before.level;

  await db.execute({
    sql: `UPDATE kitty_pet SET
            xp = ?,
            fed_total = fed_total + ?,
            play_total = play_total + ?,
            streak_days = ?,
            last_fed_day = ?,
            last_fed_at = ?,
            last_play_at = ?
          WHERE email = ?`,
    args: [
      newXp,
      action === "feed" ? 1 : 0,
      action === "play" ? 1 : 0,
      streak,
      action === "feed" ? today : before.lastFedDay,
      action === "feed" ? new Date().toISOString() : before.lastFedAt,
      action === "play" ? new Date().toISOString() : before.lastPlayAt,
      email,
    ],
  });

  const after = await getPet(db, email);
  return { pet: after, leveledUp, streakIncreased: action === "feed" && before.lastFedDay !== today, xpGained: xpGain };
}

// ---------------- notes (personal diary) ----------------

export interface NoteRow {
  id: string;
  title: string;
  body: string;
  mood: string;
  note_date: string;
  created_at: string;
  updated_at: string;
}

export async function listNotes(db: Client, email: string, limit = 200): Promise<NoteRow[]> {
  const res = await db.execute({
    sql: `SELECT id, title, body, mood, note_date, created_at, updated_at
          FROM kitty_notes WHERE email = ?
          ORDER BY note_date DESC, created_at DESC LIMIT ?`,
    args: [email, limit],
  });
  return res.rows as unknown as NoteRow[];
}

export interface NoteInput {
  title?: string;
  body: string;
  mood?: string;
  note_date: string;
}

function cleanNote(input: NoteInput): Required<Omit<NoteInput, "title">> & { title: string } {
  const body = (input.body || "").trim();
  const title = (input.title || "").trim().slice(0, 120);
  const mood = (input.mood || "\u{1FA77}").trim().slice(0, 8) || "\u{1FA77}";
  const note_date = (input.note_date || "").trim();
  if (!body) throw new Error("A diary page needs some words.");
  if (body.length > 8000) throw new Error("That page is a whole book — keep it under 8,000 characters.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(note_date)) throw new Error("The diary needs a real date (YYYY-MM-DD).");
  return { title, body, mood, note_date };
}

export async function createNote(db: Client, email: string, input: NoteInput): Promise<NoteRow> {
  const c = cleanNote(input);
  const id = randomUUID();
  await db.execute({
    sql: `INSERT INTO kitty_notes (id, email, title, body, mood, note_date) VALUES (?, ?, ?, ?, ?, ?)`,
    args: [id, email, c.title, c.body, c.mood, c.note_date],
  });
  return (await listNotes(db, email, 1))[0];
}

export async function updateNote(
  db: Client,
  email: string,
  id: string,
  input: NoteInput
): Promise<boolean> {
  const c = cleanNote(input);
  const res = await db.execute({
    sql: `UPDATE kitty_notes SET title = ?, body = ?, mood = ?, note_date = ?,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
          WHERE id = ? AND email = ?`,
    args: [c.title, c.body, c.mood, c.note_date, id, email],
  });
  return res.rowsAffected > 0;
}

export async function deleteNote(db: Client, email: string, id: string): Promise<boolean> {
  const res = await db.execute({
    sql: `DELETE FROM kitty_notes WHERE id = ? AND email = ?`,
    args: [id, email],
  });
  return res.rowsAffected > 0;
}
