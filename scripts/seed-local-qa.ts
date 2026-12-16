/**
 * Seed the LOCAL QA database (embedded Postgres) with one MD, one Account
 * Office user and a few entries so the receipt/voucher flows can be E2E
 * tested. NEVER run against production — it targets the local-pg URL only.
 *   DATABASE_URL=postgresql://phine:phine@127.0.0.1:54329/phine_qa bun run scripts/seed-local-qa.ts
 */
import { PrismaClient } from "@prisma/client";
import { scryptSync, randomBytes } from "crypto";

const db = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString("base64")}$${hash.toString("base64")}`;
}

async function main() {
  const md = await db.user.upsert({
    where: { email: "md@pinehills.com" },
    update: { passwordHash: hashPassword("md12345") },
    create: {
      email: "md@pinehills.com",
      name: "Harmain Ghani",
      passwordHash: hashPassword("md12345"),
      role: "MD",
    },
  });
  const ao = await db.user.upsert({
    where: { email: "accounts@pinehills.com" },
    update: { passwordHash: hashPassword("account12345") },
    create: {
      email: "accounts@pinehills.com",
      name: "Accounts Office",
      passwordHash: hashPassword("account12345"),
      role: "ACCOUNT_OFFICE",
    },
  });

  const incomeCount = await db.income.count();
  if (incomeCount === 0) {
    await db.income.createMany({
      data: [
        {
          tokenNo: "PH-261027-0001",
          studentName: "Ayesha Khan",
          fatherName: "Muhammad Imran Khan",
          program: "BSN",
          semester: "Semester 1",
          feeItemsJson: [
            { label: "Tuition Fee", amount: 65000 },
            { label: "Admission Fee", amount: 15000 },
          ],
          totalAmount: 80000,
          note: "First installment",
          createdBy: ao.name,
          createdByEmail: ao.email,
        },
        {
          tokenNo: "PH-261027-0002",
          studentName: "Bilal Ahmed",
          fatherName: "Tariq Ahmed",
          program: "BSN",
          semester: "Semester 2",
          feeItemsJson: [{ label: "Tuition Fee", amount: 68000 }],
          totalAmount: 68000,
          note: null,
          createdBy: ao.name,
          createdByEmail: ao.email,
        },
      ],
    });
  }

  const expenseCount = await db.expense.count();
  if (expenseCount === 0) {
    await db.expense.createMany({
      data: [
        {
          category: "FOOD_TEA",
          itemName: "Tea for staff room",
          amount: 350,
          note: "Monthly ration",
          spentOn: new Date(),
          createdBy: ao.name,
          createdByEmail: ao.email,
        },
        {
          category: "BILLS",
          itemName: "Sui Gas Bill — October",
          amount: 4200,
          note: null,
          spentOn: new Date(),
          createdBy: ao.name,
          createdByEmail: ao.email,
        },
        {
          category: "SALARY",
          itemName: "Bilal Ahmed",
          amount: 45000,
          note: "October salary",
          spentOn: new Date(),
          createdBy: md.name,
          createdByEmail: md.email,
        },
      ],
    });
  }

  console.log(
    "local QA seeded:",
    await db.user.count(),
    "users ·",
    await db.income.count(),
    "income ·",
    await db.expense.count(),
    "expenses"
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
