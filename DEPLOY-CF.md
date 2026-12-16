# PHINE-ERP — Cloudflare Workers deployment

## Live
- **URL**: https://phine-erp.onenationpakistan.workers.dev
- Worker name: `phine-erp` (Cloudflare account 03718430ffdc4880529e6433bedde3c7)
- Stack: Next.js 16 (App Router) + @opennextjs/cloudflare + nodejs_compat
- Version ID at first live deploy: f785dcc5-bd40-4ab1-9bc1-5e710f24db5f (2026-12-16)

## Databases (UNCHANGED — zero data migration)
- **Neon PostgreSQL** (`neondb` @ ep-ancient-moon-b3slngu5-pooler...aws.neon.tech) — the financial vault.
  - Reached via `@prisma/adapter-neon` `PrismaNeonHTTP` + `@neondatabase/serverless` (HTTP driver, fetch-based, Workers-native).
  - Prisma schema uses `previewFeatures = ["driverAdapters", "queryCompiler"]` (client engine = WASM).
  - `src/lib/db.ts` builds the client lazily via Proxy (Workers populate process.env per request).
- **Turso/libSQL** (`all-pinehills-data-muhammadwhiz`) — Kittu Corner (diary + pet Mochi).
  - `src/lib/server/kitty-store.ts` imports `@libsql/client/web` (Workers HTTP transport).

## Worker secrets (set via `wrangler secret put`)
| Secret | Purpose |
|---|---|
| `DATABASE_URL` | Neon connection string (postgresql://…pooler…/neondb?sslmode=require) |
| `SESSION_SECRET` | HMAC session signing (rotated 2026-12-16 — all users just re-login) |
| `CRON_SECRET` | reminder/cron endpoints |
| `TURSO_DATABASE_URL` | libsql://all-pinehills-data-muhammadwhiz… |
| `TURSO_AUTH_TOKEN` | Turso read-write JWT |

`OPENROUTER_API_KEY` / `OPENROUTER_MODEL` were write-only on Vercel and could not be recovered —
the Kittu AI chat falls back to its honest digest engine (Wikipedia-anchored). Add the key later via
`wrangler secret put OPENROUTER_API_KEY` to restore full LLM synthesis.

## Build & deploy
```bash
bun install
bun run build:cf      # prisma generate + next build + opennextjs-cloudflare build
bun run deploy:cf     # opennextjs-cloudflare deploy
# or: CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… wrangler deploy
```

## Verified live (2026-12-16)
- `/` 200 · `/login` 200
- Login (Kittu api, PRINCIPAL) → 200 + session
- `/api/stats` → Rs 1,203,000 income / 23 entries / 5 expenses (real Neon data)
- `/api/kitty/pet` → Mochi (Turso)
- PRINCIPAL write-block → 403 VIEW ONLY (governance intact)

## Provenance
Source recovered byte-for-byte from the final Vercel production deployment
(dpl_9pQAG5gt1UzfiDVHQPYGkKtF6YXZ, 2026-11-16) via the deployment files API
(258/258 files). Data snapshots: Muhammad-Whiz/phine-erp-recovery (private).
