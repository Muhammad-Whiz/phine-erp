import { db } from "@/lib/db";
import { forbidden, getSessionUser, readOnlyBlock, unauthorized } from "@/lib/server/session";

const CATEGORIES_HINT = "photo must be an image data-url under 600KB";

function sanitizePhoto(photo: unknown): string | null | undefined {
  if (photo === undefined) return undefined;
  if (photo === null || photo === "") return null;
  if (typeof photo === "string" && photo.startsWith("data:image/") && photo.length < 700_000) {
    return photo;
  }
  throw new Error(CATEGORIES_HINT);
}

export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim();
  const rows = await db.income.findMany({
    where: q
      ? {
          OR: [
            { studentName: { contains: q, mode: "insensitive" } },
            { tokenNo: { contains: q, mode: "insensitive" } },
            { program: { contains: q, mode: "insensitive" } },
            { semester: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { stampedAt: "desc" },
    take: 500,
  });

  // Account Office sees its own permission state per record:
  // editApproved = a single-use MD approval is waiting to be spent,
  // myRequestStatus = the latest request it filed for that record.
  let entries: unknown[] = rows;
  if (user.role !== "MD") {
    const mine = await db.editRequest.findMany({
      where: { requestedByEmail: user.email, targetType: "INCOME" },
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
    studentName?: string;
    fatherName?: string;
    program?: string;
    semester?: string;
    feeItems?: { label?: string; amount?: number }[];
    note?: string;
    studentPhoto?: string;
  };

  const studentName = (body.studentName || "").trim();
  const program = (body.program || "").trim();
  const semester = (body.semester || "").trim();
  if (!studentName || !program || !semester) {
    return Response.json(
      { error: "Student name, program and semester are required." },
      { status: 400 }
    );
  }

  const feeItems = (body.feeItems || [])
    .map((it) => ({ label: (it.label || "").trim(), amount: Math.round(Number(it.amount) || 0) }))
    .filter((it) => it.label && it.amount > 0);
  if (feeItems.length === 0) {
    return Response.json({ error: "Add at least one fee head with an amount." }, { status: 400 });
  }
  const totalAmount = feeItems.reduce((s, it) => s + it.amount, 0);

  let studentPhoto: string | null = null;
  try {
    const p = sanitizePhoto(body.studentPhoto);
    studentPhoto = typeof p === "string" ? p : null;
  } catch {
    return Response.json({ error: CATEGORIES_HINT }, { status: 400 });
  }

  // Auto-generate a unique official token number: PH-YYMMDD-XXXX
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  let tokenNo = "";
  for (let i = 0; i < 8; i++) {
    const candidate = `PH-${yy}${mm}${dd}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const clash = await db.income.findUnique({ where: { tokenNo: candidate } });
    if (!clash) {
      tokenNo = candidate;
      break;
    }
  }
  if (!tokenNo) tokenNo = `PH-${yy}${mm}${dd}-${Date.now().toString().slice(-6)}`;

  const entry = await db.income.create({
    data: {
      tokenNo,
      studentName,
      fatherName: (body.fatherName || "").trim() || null,
      program,
      semester,
      feeItemsJson: feeItems,
      totalAmount,
      note: (body.note || "").trim() || null,
      studentPhoto,
      createdBy: user.name,
      createdByEmail: user.email,
      stampedAt: now,
    },
  });

  return Response.json({ entry }, { status: 201 });
}
