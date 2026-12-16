// ============================================================
// kitty-init.ts — one-shot: create Kittu api's personal tables
// in the shared Pine Hills Turso database. Safe to re-run.
//   TURSO_DATABASE_URL='libsql://…' TURSO_AUTH_TOKEN='…' bun scripts/kitty-init.ts
// ============================================================
import { createClient } from "@libsql/client";

const url = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
if (!url || !authToken) {
  console.error("FATAL: TURSO_DATABASE_URL and TURSO_AUTH_TOKEN required.");
  process.exit(1);
}

const db = createClient({ url, authToken });

await db.execute(`CREATE TABLE IF NOT EXISTS kitty_pet (
  email TEXT PRIMARY KEY,
  pet_name TEXT NOT NULL DEFAULT 'Mochi',
  xp INTEGER NOT NULL DEFAULT 0,
  fed_total INTEGER NOT NULL DEFAULT 0,
  play_total INTEGER NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 0,
  last_fed_day TEXT,
  last_fed_at TEXT,
  last_play_at TEXT,
  adopted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
)`);
await db.execute(`CREATE TABLE IF NOT EXISTS kitty_notes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  mood TEXT NOT NULL DEFAULT '\u{1FA77}',
  note_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
)`);
await db.execute(
  `CREATE INDEX IF NOT EXISTS idx_kitty_notes_email_date ON kitty_notes(email, note_date)`
);

const t = await db.execute(
  `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'kitty%' ORDER BY name`
);
console.log("kitty tables:", t.rows.map((r) => r.name as string).join(", "));
console.log("Done — Kittu api world tables ready.");
