import { NextResponse } from "next/server";
import QRCode from "qrcode";

/**
 * GET /api/qr?data=<text>&dark=<hex>&light=<hex>
 * Server-side QR generation → PNG data URL. Used by ID cards and receipts.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const data = url.searchParams.get("data");
  if (!data) return NextResponse.json({ error: "data query param required" }, { status: 400 });
  const dark = url.searchParams.get("dark") ?? "#0A0B0D";
  const light = url.searchParams.get("light") ?? "#FFFFFF";
  if (data.length > 512) return NextResponse.json({ error: "data too long" }, { status: 400 });

  try {
    const dataUrl = await QRCode.toDataURL(data, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 256,
      color: { dark, light },
    });
    return NextResponse.json({ dataUrl });
  } catch (err) {
    console.error("QR generation failed:", err);
    return NextResponse.json({ error: "QR generation failed" }, { status: 500 });
  }
}
