/**
 * Boot the LOCAL QA database — an embedded, user-space PostgreSQL (port
 * 54329, db `phine_qa`, user `phine`). Data dir: .localpg/ (gitignored).
 * NEVER pointed at production; the dev server picks it up via .env.local.
 *   Usage: bun run scripts/local-pg.ts   (keep running in the background)
 */
import { existsSync } from "fs";
import { join } from "path";
import EmbeddedPostgres from "embedded-postgres";

const PORT = 54329;
const USER = "phine";
const PASSWORD = "phine";
const DB = "phine_qa";
const DATA_DIR = ".localpg";

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    onLog: () => {},
    onError: () => {},
  });

  // initialise only on a fresh data dir (initdb refuses non-empty dirs)
  if (!existsSync(join(DATA_DIR, "PG_VERSION"))) {
    await pg.initialise();
    console.log("[local-pg] initialised fresh data dir");
  }
  await pg.start();

  // create the QA database if this is a fresh data dir
  try {
    await pg.createDatabase(DB);
    console.log(`[local-pg] created database ${DB}`);
  } catch {
    console.log(`[local-pg] database ${DB} already exists`);
  }

  console.log(`[local-pg] ready on port ${PORT} — DATABASE_URL=postgresql://${USER}:${PASSWORD}@127.0.0.1:${PORT}/${DB}`);
  // keep alive until the process is killed
  setInterval(() => {}, 60_000);
}

main().catch((err) => {
  console.error("[local-pg] failed:", err);
  process.exit(1);
});
