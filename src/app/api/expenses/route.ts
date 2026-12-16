import { db } from "@/lib/db";
import { getSessionUser, readOnlyBlock, unauthorized } from "@/lib/server/session";

export const EXPENSE_CATEGORIES = [
  "FOOD_TEA",
  "MISCELLANEOUS",
  "FUEL",
  "MAINTENANCE",
  "SALARY",
  "BILLS",
] as const;

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const url = new URL(req.url);
  const category = url.searchParams.get("category");
  const q = url.searchParams.get("q")?.trim();

  const rows = await db.expense.findMany({
    where: {
      ...(category && (EXPENSE_CATEGORIES as readonly string[]).includes(category)
        ? { category }
        : {}),
      ...(q
        ? {
            OR: [
              { itemName: { contains: q, mode: "insensitive" } },
              { note: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { stampedAt: "desc" },
    take: 500,
  });

  // Account Office sees its own permission state per record:
  // editApproved = a single-use MD approval is waiting to be spent,
  // myRequestStatus = the latest request it filed for that record.
  let entries: unknown[] = rows;
  if (user.role !== "MD") {
    const mine = await db.editRequest.findMany({
      where: { requestedByEmail: user.email, targetType: "EXPENSE" },
      orderBy: { createdAt: "desc" },
    });
    const approvedIds = new Set(
      mine.filter((r) => r.status === "APPROVED" && !r.usedAt).map((r) => r.targetId)
    );
    const latest = new Map<string, string>();
    for (const r of mine) if (!latest.has(r.targetId)) latest.set(r.targetId, r.status);
    entries = rows.map((row) => ({
      ...row,
      editApproved: approvedIds.has(row.id),
      myRequestStatus: latest.get(row.id) ?? null,
    }));
  }

  return Response.json({ entries });
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  const ro = readOnlyBlock(user);
  if (ro) return ro;

  const body = (await req.json()) as {
    category?: string;
    itemName?: string;
    amount?: number;
    note?: string;
    spentOn?: string;
  };

  const category = (body.category || "").trim();
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) {
    return Response.json({ error: "Choose a valid out-going head." }, { status: 400 });
  }
  const itemName = (body.itemName || "").trim();
  if (!itemName) {
    return Response.json({ error: "Item name is required." }, { status: 400 });
  }
  const amount = Math.round(Number(body.amount) || 0);
  if (amount <= 0) {
    return Response.json({ error: "Enter a valid amount." }, { status: 400 });
  }

  const spentOn = body.spentOn ? new Date(body.spentOn) : new Date();

  const entry = await db.expense.create({
    data: {
      category,
      itemName,
      amount,
      note: (body.note || "").trim() || null,
      spentOn: Number.isNaN(spentOn.getTime()) ? new Date() : spentOn,
      createdBy: user.name,
      createdByEmail: user.email,
      stampedAt: new Date(),
    },
  });

  return Response.json({ entry }, { status: 201 });
}
