import { db } from "@/lib/db";
import { forbidden, getSessionUser, readOnlyBlock, unauthorized } from "@/lib/server/session";

// ============================================================
// EDIT-REQUESTS — the permission bridge between Account Office
// and the MD.
//
// · Account Office creates freely but holds ZERO edit rights.
//   To change anything it must file an EditRequest for that
//   exact record; the MD approves it; the NEXT edit of that
//   record spends the approval (single-use) and it locks again.
// · The MD never requests — full authority, unlimited silent
//   edits (handled inside the record PATCH routes).
// ============================================================

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const isMD = user.role === "MD";

  const requests = await db.editRequest.findMany({
    where: isMD ? undefined : { requestedByEmail: user.email },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }], // PENDING first, then newest
    take: 120,
  });

  const pending = requests.filter((r) => r.status === "PENDING").length;

  return Response.json({ requests, pending, role: user.role });
}

export async function POST(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role === "MD") {
    return forbidden("The MD holds full authority — no permission needed.");
  }
  const ro = readOnlyBlock(user);
  if (ro) return ro;

  const body = (await req.json().catch(() => ({}))) as {
    targetType?: string;
    targetId?: string;
    note?: string;
  };

  const targetType = (body.targetType || "").toUpperCase();
  const targetId = (body.targetId || "").trim();
  if (!["INCOME", "EXPENSE"].includes(targetType) || !targetId) {
    return Response.json({ error: "A valid record is required." }, { status: 400 });
  }

  // resolve the record for a live label snapshot
  let label = "Record";
  if (targetType === "INCOME") {
    const row = await db.income.findUnique({ where: { id: targetId } });
    if (!row) return Response.json({ error: "That fee token no longer exists." }, { status: 404 });
    label = `${row.tokenNo} — ${row.studentName}`;
  } else {
    const row = await db.expense.findUnique({ where: { id: targetId } });
    if (!row) return Response.json({ error: "That expense no longer exists." }, { status: 404 });
    label = row.itemName;
  }

  // an already-approved, unused grant? tell the client it can edit right now
  const liveGrant = await db.editRequest.findFirst({
    where: { targetType, targetId, requestedByEmail: user.email, status: "APPROVED", usedAt: null },
  });
  if (liveGrant) {
    return Response.json({ request: liveGrant, alreadyApproved: true });
  }

  // idempotent — one PENDING per record per requester
  const existing = await db.editRequest.findFirst({
    where: { targetType, targetId, requestedByEmail: user.email, status: "PENDING" },
  });
  if (existing) {
    return Response.json({ request: existing, duplicate: true });
  }

  const request = await db.editRequest.create({
    data: {
      targetType,
      targetId,
      targetLabel: label,
      requestedByName: user.name,
      requestedByEmail: user.email,
      note: (body.note || "").trim() || null,
      status: "PENDING",
    },
  });

  return Response.json({ request }, { status: 201 });
}
