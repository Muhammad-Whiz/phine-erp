// @ts-nocheck — one-shot migration tool run with bun runtime (bun:sqlite).
/**
 * One-shot migration: SQLite (db/custom.db) → Neon Postgres.
 * Copies Entity + User + Setting rows verbatim (password hashes are portable),
 * then rotates the 4 operational accounts to fresh strong passwords.
 * Run: DATABASE_URL='<neon>' bun scripts/migrate-to-neon.ts
 */
import { Database } from "bun:sqlite";
import { randomBytes, scryptSync } from "crypto";
import { PrismaClient } from "@prisma/client";

const pg = new PrismaClient();
const sqlite = new Database("db/custom.db", { readonly: true });

function scryptHash(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString("base64")}$${hash.toString("base64")}`;
}

function rows(table: string): Record<string, unknown>[] {
  return sqlite.query(`SELECT * FROM "${table}"`).all() as Record<string, unknown>[];
}

function date(v: unknown): Date | null {
  if (v == null) return null;
  const d = new Date(v as string);
  return isNaN(d.getTime()) ? null : d;
}

async function main() {
  // ---------- Entity ----------
  for (const e of rows("Entity")) {
    await pg.entity.upsert({
      where: { id: e.id as string },
      create: {
        id: e.id as string, name: e.name as string, shortName: e.shortName as string | null,
        legalType: (e.legalType as string) ?? "INSTITUTE", ntn: e.ntn as string | null,
        strn: e.strn as string | null, address: e.address as string | null, city: e.city as string | null,
        phone: e.phone as string | null, email: e.email as string | null, logoUrl: e.logoUrl as string | null,
        currency: (e.currency as string) ?? "PKR", fiscalStartMonth: (e.fiscalStartMonth as number) ?? 7,
        createdAt: date(e.createdAt) ?? new Date(),
      },
      update: {},
    });
  }
  console.log("Entity copied:", rows("Entity").length);

  // ---------- Setting ----------
  for (const s of rows("Setting")) {
    await pg.setting.upsert({
      where: { key: s.key as string },
      create: { key: s.key as string, value: s.value as string, updatedBy: s.updatedBy as string | null, updatedAt: date(s.updatedAt) ?? new Date() },
      update: { value: s.value as string },
    });
  }
  console.log("Settings copied:", rows("Setting").length);

  // ---------- User (verbatim hashes) ----------
  const sqliteUsers = rows("User");
  for (const u of sqliteUsers) {
    await pg.user.upsert({
      where: { id: u.id as string },
      create: {
        id: u.id as string, entityId: u.entityId as string, email: u.email as string, name: u.name as string,
        passwordHash: u.passwordHash as string | null, role: u.role as string, department: u.department as string | null,
        permissionsJson: u.permissionsJson as string | null, totpEnabled: !!u.totpEnabled, totpSecret: u.totpSecret as string | null,
        mustChangePassword: !!u.mustChangePassword, failedLogins: (u.failedLogins as number) ?? 0,
        lockedUntil: date(u.lockedUntil), invitedBy: u.invitedBy as string | null,
        lastLogin: date(u.lastLogin), isActive: u.isActive == null ? true : !!u.isActive,
        createdAt: date(u.createdAt) ?? new Date(),
      },
      update: {},
    });
  }
  console.log("Users copied:", sqliteUsers.length, sqliteUsers.map((u) => u.email).join(", "));

  // ---------- Rotate the 4 operational accounts ----------
  const EMAILS = ["md@pinehills.com", "principal@pinehills.com", "accountoffice@pinehills.com", "hr@pinehills.com"];
  const gen = () => {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
    const bytes = randomBytes(22);
    let out = "";
    for (let i = 0; i < 22; i++) out += alphabet[bytes[i] % alphabet.length];
    return out.slice(0, 6) + "." + out.slice(6, 12) + "-" + out.slice(12, 18) + "#" + out.slice(18);
  };
  const creds: { email: string; password: string }[] = [];
  for (const email of EMAILS) {
    const u = await pg.user.findFirst({ where: { email } });
    if (!u) { console.log("skip (not found):", email); continue; }
    const password = gen();
    await pg.user.update({ where: { id: u.id }, data: { passwordHash: scryptHash(password), mustChangePassword: false, failedLogins: 0, lockedUntil: null, isActive: true } });
    creds.push({ email, password });
    console.log("rotated:", email);
  }
  console.log("CREDS_JSON=" + JSON.stringify(creds));

  // ---------- Verify ----------
  const total = await pg.user.count();
  console.log("Postgres users total:", total);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
