import { db } from "@/lib/db";
import { getSessionUser, unauthorized, forbidden } from "@/lib/server/session";

// GET /api/backup — full eternal-vault export (MD only).
// Everything ever recorded, verbatim, so no device loss can ever touch the books.
export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "MD") {
    return forbidden("Vault backup is restricted to the MD's clearance.");
  }

  const [users, income, expenses] = await Promise.all([
    db.user.findMany({
      select: { id: true, name: true, email: true, role: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    db.income.findMany({ orderBy: { stampedAt: "asc" } }),
    db.expense.findMany({ orderBy: { stampedAt: "asc" } }),
  ]);

  const exportedAt = new Date();
  const payload = {
    vault: "PHINE-ERP ETERNAL VAULT — FULL EXPORT",
    institution: "Pine Hills Institute of Nursing & Allied Health Sciences, Abbottabad",
    note: "Every record below is permanently stamped in the server vault. This file is a verbatim mirror taken at exportedAt.",
    exportedBy: { name: user.name, email: user.email, role: user.role },
    exportedAt: exportedAt.toISOString(),
    counts: { operators: users.length, incomeEntries: income.length, expenseEntries: expenses.length },
    operators: users,
    income,
    expenses,
  };

  const fname = `pinehills-vault-${exportedAt.toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="${fname}"`,
      "cache-control": "no-store",
    },
  });
}
