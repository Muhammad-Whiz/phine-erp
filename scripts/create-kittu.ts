// ============================================================
// create-kittu.ts — provision the honoured observer account.
// Role: PRINCIPAL (read-only by server enforcement).
// Password hash format matches src/lib/server/session.ts:
//   s1$<salt b64>$<scrypt-64 b64>  (N=16384, r=8, p=1)
// Usage:
//   DATABASE_URL="postgres://..." bun run scripts/create-kittu.ts
// If DATABASE_URL is absent, the script looks for it inside a
// .env.production.local file next to the project root (never
// committed) — or any file path passed as argv[2].
// ============================================================
import { readFileSync } from "fs";
import { resolve } from "path";
import { randomBytes, scryptSync } from "crypto";
import { PrismaClient } from "@prisma/client";

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString("base64")}$${hash.toString("base64")}`;
}

function loadDatabaseUrl(): string | null {
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0) {
    return process.env.DATABASE_URL.trim();
  }
  const candidates = [
    process.argv[2],
    resolve(process.cwd(), ".env.production.local"),
    resolve(process.cwd(), ".env"),
  ];
  for (const c of candidates) {
    if (!c) continue;
    try {
      const raw = readFileSync(c, "utf8");
      const line = raw
        .split("\n")
        .map((l) => l.trim())
        .find((l) => l.startsWith("DATABASE_URL="));
      if (line) return line.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
    } catch {
      // file missing — try next candidate
    }
  }
  return null;
}

const OPERATOR = {
  email: "kittuapi@pinehills.edu.pk",
  name: "Kittuapi",
  role: "PRINCIPAL",
  password: "iamproudofwhoiam",
};

async function main() {
  const url = loadDatabaseUrl();
  if (!url) {
    console.error("FATAL: DATABASE_URL not found (env, argv file, .env.production.local, .env).");
    process.exit(1);
  }
  const masked = url.replace(/\/\/([^@]+)@/, "//***@");
  console.log(`Target DB: ${masked}`);

  const db = new PrismaClient({ datasources: { db: { url } } });
  try {
    const saved = await db.user.upsert({
      where: { email: OPERATOR.email },
      update: {
        name: OPERATOR.name,
        role: OPERATOR.role,
        passwordHash: hashPassword(OPERATOR.password),
      },
      create: {
        email: OPERATOR.email,
        name: OPERATOR.name,
        role: OPERATOR.role,
        passwordHash: hashPassword(OPERATOR.password),
      },
    });
    console.log(`OK — operator ready: ${saved.email} · ${saved.name} · role=${saved.role} · id=${saved.id}`);
    const roster = await db.user.findMany({
      select: { email: true, role: true, name: true },
      orderBy: { createdAt: "asc" },
    });
    console.log("Operator roster:");
    for (const u of roster) console.log(`  - ${u.email} · ${u.name} · ${u.role}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error("FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
