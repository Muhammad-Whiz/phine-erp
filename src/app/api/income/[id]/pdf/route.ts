import { db } from "@/lib/db";
import { getSessionUser, unauthorized, forbidden } from "@/lib/server/session";
import { renderIncomeDocument, type IncomeDocType } from "@/lib/server/income-pdf";

// ============================================================
// GET /api/income/[id]/pdf?type=receipt|voucher
// Official A4 document download for any income entry.
// Issued by ACCOUNT_OFFICE & MD; PRINCIPAL is view-only
// (mirrors the on-screen receipt governance).
// ============================================================

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  if (user.role === "PRINCIPAL") {
    return forbidden("VIEW ONLY — receipts & vouchers are issued by Accounts Office and the MD.");
  }

  const { id } = await params;
  const url = new URL(req.url);
  const type: IncomeDocType = url.searchParams.get("type") === "voucher" ? "voucher" : "receipt";

  const entry = await db.income.findUnique({ where: { id } });
  if (!entry) return Response.json({ error: "Entry not found." }, { status: 404 });

  try {
    const bytes = await renderIncomeDocument(
      {
        id: entry.id,
        tokenNo: entry.tokenNo,
        studentName: entry.studentName,
        fatherName: entry.fatherName,
        program: entry.program,
        semester: entry.semester,
        feeItemsJson: entry.feeItemsJson,
        totalAmount: entry.totalAmount,
        note: entry.note,
        createdBy: entry.createdBy,
        stampedAt: entry.stampedAt,
        studentPhoto: entry.studentPhoto,
      },
      type
    );

    const filename = `${type}-${entry.tokenNo}.pdf`;
    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    console.error("income-pdf failed", err);
    return Response.json({ error: "Could not render the document." }, { status: 500 });
  }
}
