import { db } from "@/lib/db";
import { forbidden, getSessionUser, readOnlyBlock, unauthorized } from "@/lib/server/session";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  const ro = readOnlyBlock(user);
  if (ro) return ro;
  const { id } = await params;

  const existing = await db.expense.findUnique({ where: { id } });
  if (!existing) return Response.json({ error: "Entry not found." }, { status: 404 });

  const body = (await req.json()) as {
    category?: string;
    itemName?: string;
    amount?: number;
    note?: string;
    spentOn?: string;
  };

  const data: Record<string, unknown> = {};
  if (body.category !== undefined) data.category = body.category.trim();
  if (body.itemName !== undefined) data.itemName = body.itemName.trim();
  if (body.amount !== undefined) data.amount = Math.round(Number(body.amount) || 0);
  if (body.note !== undefined) data.note = body.note.trim() || null;
  if (body.spentOn !== undefined) {
    const d = new Date(body.spentOn);
    if (!Number.isNaN(d.getTime())) data.spentOn = d;
  }

  if (user.role === "MD") {
    // MD changes anything at any moment — silently, any number of
    // times; the original stamp stays untouched, no trace is kept.
    const entry = await db.expense.update({ where: { id }, data });
    return Response.json({ entry, stampPreserved: true });
  }

  // ACCOUNT_OFFICE — zero free edits; every change needs a
  // single-use MD approval (spent atomically on this edit).
  const grant = await db.editRequest.findFirst({
    where: {
      targetType: "EXPENSE",
      targetId: id,
      requestedByEmail: user.email,
      status: "APPROVED",
      usedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });
  if (!grant) {
    return Response.json(
      {
        error: "EDIT LOCKED — records can only be changed after the MD approves an edit request.",
        code: "EDIT_LOCKED",
        requestable: true,
      },
      { status: 423 }
    );
  }
  const consumed = await db.editRequest.updateMany({
    where: { id: grant.id, status: "APPROVED", usedAt: null },
    data: { status: "USED", usedAt: new Date() },
  });
  if (consumed.count === 0) {
    return Response.json(
      {
        error: "EDIT LOCKED — that approval was just spent. Send a new edit request.",
        code: "EDIT_LOCKED",
        requestable: true,
      },
      { status: 423 }
    );
  }

  const entry = await db.expense.update({
    where: { id },
    data: { ...data, editedOnce: true, stampedAt: new Date() },
  });
  return Response.json({ entry });
}

export async function DELETE(req: Request, { params }: Params) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "MD") {
    return forbidden("Only the MD can delete records.");
  }
  const { id } = await params;
  await db.expense.delete({ where: { id } });
  return Response.json({ ok: true });
}
