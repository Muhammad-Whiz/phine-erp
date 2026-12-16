import { db } from "@/lib/db";
import { getSessionUser, unauthorized } from "@/lib/server/session";
import { FEE_SUGGESTIONS } from "@/lib/erp";

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [incomeTotalAgg, expenseTotalAgg, incomeMonthAgg, expenseMonthAgg, incomeCount, expenseCount, byCategoryRaw, recentIncome, recentExpense, feeItemRows] =
    await Promise.all([
      db.income.aggregate({ _sum: { totalAmount: true } }),
      db.expense.aggregate({ _sum: { amount: true } }),
      db.income.aggregate({ _sum: { totalAmount: true }, where: { stampedAt: { gte: monthStart } } }),
      db.expense.aggregate({ _sum: { amount: true }, where: { stampedAt: { gte: monthStart } } }),
      db.income.count(),
      db.expense.count(),
      db.expense.groupBy({ by: ["category"], _sum: { amount: true }, _count: { _all: true } }),
      db.income.findMany({ orderBy: { stampedAt: "desc" }, take: 6 }),
      db.expense.findMany({ orderBy: { stampedAt: "desc" }, take: 6 }),
      db.income.findMany({ select: { feeItemsJson: true } }),
    ]);

  const incomeTotal = incomeTotalAgg._sum.totalAmount ?? 0;
  const expenseTotal = expenseTotalAgg._sum.amount ?? 0;

  // ---- 14-day sparkline series (daily sums, oldest → newest) ----
  const seriesStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13);
  const [seriesIncomeRows, seriesExpenseRows] = await Promise.all([
    db.income.findMany({ where: { stampedAt: { gte: seriesStart } }, select: { stampedAt: true, totalAmount: true } }),
    db.expense.findMany({ where: { stampedAt: { gte: seriesStart } }, select: { stampedAt: true, amount: true } }),
  ]);
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const incomeBuckets = new Map<string, number>();
  for (const r of seriesIncomeRows) {
    const k = dayKey(new Date(r.stampedAt));
    incomeBuckets.set(k, (incomeBuckets.get(k) ?? 0) + r.totalAmount);
  }
  const expenseBuckets = new Map<string, number>();
  for (const r of seriesExpenseRows) {
    const k = dayKey(new Date(r.stampedAt));
    expenseBuckets.set(k, (expenseBuckets.get(k) ?? 0) + r.amount);
  }
  const incomeSeries: number[] = [];
  const expenseSeries: number[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const k = dayKey(d);
    incomeSeries.push(incomeBuckets.get(k) ?? 0);
    expenseSeries.push(expenseBuckets.get(k) ?? 0);
  }

  // ---- income by fee type: freeform [{label, amount}] items, aggregated ----
  // labels are operator-typed, so group case-insensitively and prefer the
  // canonical FEE_SUGGESTIONS casing for the display name.
  const feeAgg = new Map<string, { total: number; count: number; names: Map<string, number> }>();
  for (const row of feeItemRows) {
    const items = Array.isArray(row.feeItemsJson) ? (row.feeItemsJson as Array<unknown>) : [];
    for (const raw of items) {
      const it = raw as { label?: unknown; amount?: unknown };
      const label = typeof it.label === "string" ? it.label.trim() : "";
      const amount = typeof it.amount === "number" ? it.amount : Number(it.amount) || 0;
      if (!label || !amount) continue;
      const key = label.toLowerCase();
      const cur = feeAgg.get(key) ?? { total: 0, count: 0, names: new Map<string, number>() };
      cur.total += Math.round(amount);
      cur.count += 1;
      cur.names.set(label, (cur.names.get(label) ?? 0) + 1);
      feeAgg.set(key, cur);
    }
  }
  const incomeByFeeItem = Array.from(feeAgg.entries())
    .map(([key, v]) => {
      const mostTyped = Array.from(v.names.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
      const canon = FEE_SUGGESTIONS.find((s) => s.toLowerCase() === key);
      return { label: canon ?? mostTyped, total: v.total, count: v.count };
    })
    .sort((a, b) => {
      const aT = a.label.toLowerCase() === "tuition fee" ? 1 : 0;
      const bT = b.label.toLowerCase() === "tuition fee" ? 1 : 0;
      if (aT !== bT) return bT - aT; // tuition fee pinned first — the head fee
      return b.total - a.total;
    });

  return Response.json({
    incomeTotal,
    expenseTotal,
    net: incomeTotal - expenseTotal,
    incomeMonth: incomeMonthAgg._sum.totalAmount ?? 0,
    expenseMonth: expenseMonthAgg._sum.amount ?? 0,
    incomeCount,
    expenseCount,
    incomeSeries,
    expenseSeries,
    byCategory: byCategoryRaw.map((c) => ({
      category: c.category,
      total: c._sum.amount ?? 0,
      count: c._count._all,
    })),
    incomeByFeeItem,
    recentIncome,
    recentExpense,
    generatedAt: now.toISOString(),
  });
}
