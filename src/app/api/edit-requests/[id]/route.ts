import { db } from "@/lib/db";
import { forbidden, getSessionUser, unauthorized } from "@/lib/server/session";

type Params = { params: Promise<{ id: string }> };

// PATCH — the MD's verdict on an Account Office edit request.
// APPROVE mints a single-use edit grant for that exact record;
// REJECT closes it (the office may file a fresh request later).
export async function PATCH(req: Request, { params }: Params) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role !== "MD") {
    return forbidden("Only the MD can decide edit requests.");
  }

  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  const action = (body.action || "").toUpperCase();
  if (!["APPROVE", "REJECT"].includes(action)) {
    return Response.json({ error: "action must be APPROVE or REJECT." }, { status: 400 });
  }

  const existing = await db.editRequest.findUnique({ where: { id } });
  if (!existing) {
    return Response.json({ error: "Request not found." }, { status: 404 });
  }
  if (existing.status !== "PENDING") {
    return Response.json(
      { error: `This request was already ${existing.status.toLowerCase()}.` },
      { status: 409 }
    );
  }

  const request = await db.editRequest.update({
    where: { id },
    data: {
      status: action === "APPROVE" ? "APPROVED" : "REJECTED",
      resolvedBy: user.name,
      resolvedAt: new Date(),
    },
  });

  return Response.json({ request });
}
