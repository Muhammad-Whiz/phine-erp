import { db } from "@/lib/db";
import { forbidden, getSessionUser, readOnlyBlock, unauthorized } from "@/lib/server/session";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  const ro = readOnlyBlock(user);
  if (ro) return ro;
  const { id } = await params;

  const existing = await db.income.findUnique({ where: { id } });
  if (!existing) return Response.json({ error: "Entry not found." }, { status: 404 });

  const body = (await req.json()) as {
    studentName?: string;
    fatherName?: string;
    program?: string;
    semester?: string;
    feeItems?: { label?: string; amount?: number }[];
    note?: string;
    studentPhoto?: string | null;
  };

  const data: Record<string, unknown> = {};

  if (body.studentName !== undefined) data.studentName = body.studentName.trim();
  if (body.fatherName !== undefined) data.fatherName = body.fatherName.trim() || null;
  if (body.program !== undefined) data.program = body.program.trim();
  if (body.semester !== undefined) data.semester = body.semester.trim();
  if (body.note !== undefined) data.note = body.note.trim() || null;
  if (body.studentPhoto !== undefined) {
    if (body.studentPhoto === null || body.studentPhoto === "") {
      data.studentPhoto = null;
    } else if (
      typeof body.studentPhoto === "string" &&
      body.studentPhoto.startsWith("data:image/") &&
      body.studentPhoto.length < 700_000
    ) {
      data.studentPhoto = body.studentPhoto;
    }
  }
  if (body.feeItems !== undefined) {
    const feeItems = body.feeItems
      .map((it) => ({ label: (it.label || "").trim(), amount: Math.round(Number(it.amount) || 0) }))
      .filter((it) => it.label && it.amount > 0);
    if (feeItems.length === 0) {
      return Response.json({ error: "At least one fee head is required." }, { status: 400 });
    }
    data.feeItemsJson = feeItems;
    data.totalAmount = feeItems.reduce((s, it) => s + it.amount, 0);
  }

  if (user.role === "MD") {
    // MD is above all: changes silently, any number of times,
    // and the official stamp + creation date stay untouched —
    // the record reads as if it was born this way.
    const entry = await db.income.update({ where: { id }, data });
    return Response.json({ entry, stampPreserved: true });
  }

  // ACCOUNT_OFFICE — zero free edits. Every change needs a
  // single-use approval minted by the MD. The next edit spends
  // it; the record locks again until a fresh approval arrives.
  const grant = await db.editRequest.findFirst({
    where: {
      targetType: "INCOME",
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
  // atomic consume — parallel requests can never both spend one approval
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

  const entry = await db.income.update({
    where: { id },
    data: { ...data, editedOnce: true, stampedAt: new Date() }, // Account Office change re-stamps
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
  await db.income.delete({ where: { id } });
  return Response.json({ ok: true });
}
