import { randomBytes, scryptSync } from "crypto";
import { PrismaClient } from "@prisma/client";

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString("base64")}$${hash.toString("base64")}`;
}

const db = new PrismaClient();

const users = [
  { email: "md@pinehills.com", name: "Managing Director", role: "MD", password: "md12345" },
  { email: "accounts@pinehills.com", name: "Account Office", role: "ACCOUNT_OFFICE", password: "account12345" },
  { email: "principal@pinehills.com", name: "Principal", role: "PRINCIPAL", password: "principal12345" },
];

async function main() {
  for (const u of users) {
    await db.user.upsert({
      where: { email: u.email },
      update: { passwordHash: hashPassword(u.password), name: u.name, role: u.role },
      create: { email: u.email, name: u.name, role: u.role, passwordHash: hashPassword(u.password) },
    });
    console.log(`seeded ${u.role}: ${u.email}`);
  }
  const income = await db.income.count();
  const expense = await db.expense.count();
  console.log(`data check — income: ${income}, expenses: ${expense} (must be 0)`);
}

main().finally(() => db.$disconnect());
