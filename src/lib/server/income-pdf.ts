// ============================================================
// PHINE-ERP — Official Income Documents (server-side PDF)
// Harvard / Oxford diploma language: EB Garamond, triple
// academic frame with Oxford corner brackets, gold flourish,
// wax-gold official seal, Pinyon Script copperplate signature.
//
// Two document types per income entry —
//   receipt : OFFICIAL FEE RECEIPT   (money acknowledged)
//   voucher : OFFICIAL FEE VOUCHER   (transaction posted)
// Deterministic: any reprint of an entry renders identically.
// ============================================================

import { PDFDocument, rgb, degrees, type PDFFont, type PDFPage, type PDFImage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import {
  SERIF_B64,
  SERIF_SEMI_B64,
  SERIF_BOLD_B64,
  ELITE_SCRIPT_B64,
  LOGO_PNG_B64,
} from "@/assets/font-data";

export type IncomeDocType = "receipt" | "voucher";

export interface IncomePdfEntry {
  id?: string;
  tokenNo: string;
  studentName: string;
  fatherName: string | null;
  program: string;
  semester: string;
  feeItemsJson: unknown;
  totalAmount: number;
  note: string | null;
  createdBy: string;
  stampedAt: Date | string;
  studentPhoto?: string | null;
}

// ---------- palette (Harvard oxblood × Oxford gold) ----------

const MAROON = rgb(0.407, 0.102, 0.141); // #681a24 — house oxblood
const OXBLOOD = rgb(0.29, 0.067, 0.098); // deep seal ink
const GOLD = rgb(0.678, 0.545, 0.18); // #ad8b2e
const GOLD_SOFT = rgb(0.815, 0.733, 0.522); // #d0bb85
const GOLD_DEEP = rgb(0.478, 0.384, 0.129);
const INK = rgb(0.114, 0.102, 0.086); // warm near-black
const SLATE = rgb(0.42, 0.394, 0.357); // sub text
const FAINT = rgb(0.58, 0.55, 0.5);
const GREEN = rgb(0.102, 0.42, 0.271); // deep receipt green

const A4W = 595.28;
const A4H = 841.89;
const CX = A4W / 2;

// ---------- fonts ----------

interface Fonts {
  serif: PDFFont;
  serifSemi: PDFFont;
  serifBold: PDFFont;
  script: PDFFont;
}

async function baseDoc(): Promise<{ pdf: PDFDocument; f: Fonts; crest: PDFImage }> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle("Pine Hills INAHS — Official Document");
  pdf.setAuthor("Pine Hills Institute of Nursing & Allied Health Sciences");
  pdf.setSubject("PHINE-ERP official financial document");
  pdf.setCreator("PHINE-ERP");

  const [serif, serifSemi, serifBold, script] = await Promise.all([
    pdf.embedFont(Buffer.from(SERIF_B64, "base64"), { subset: true }),
    pdf.embedFont(Buffer.from(SERIF_SEMI_B64, "base64"), { subset: true }),
    pdf.embedFont(Buffer.from(SERIF_BOLD_B64, "base64"), { subset: true }),
    pdf.embedFont(Buffer.from(ELITE_SCRIPT_B64, "base64"), { subset: true }),
  ]);
  const crest = await pdf.embedPng(Buffer.from(LOGO_PNG_B64, "base64"));
  return { pdf, f: { serif, serifSemi, serifBold, script }, crest };
}

// ---------- drawing helpers ----------

function diamond(page: PDFPage, cx: number, cy: number, r: number, color: ReturnType<typeof rgb>, opacity = 1) {
  const pts: [number, number][] = [
    [cx, cy + r],
    [cx + r, cy],
    [cx, cy - r],
    [cx - r, cy],
    [cx, cy + r],
  ];
  for (let i = 0; i < 4; i++) {
    page.drawLine({
      start: { x: pts[i][0], y: pts[i][1] },
      end: { x: pts[i + 1][0], y: pts[i + 1][1] },
      thickness: Math.max(0.7, r * 0.45),
      color,
      opacity,
    });
  }
}

/** Letter-spaced (tracked) text — pdf-lib has no native tracking. */
function tracked(
  page: PDFPage,
  text: string,
  opts: {
    x?: number;
    cx?: number;
    y: number;
    size: number;
    font: PDFFont;
    color?: ReturnType<typeof rgb>;
    tracking?: number;
    opacity?: number;
  }
) {
  const { y, size, font, tracking = 0, color = INK, opacity = 1 } = opts;
  const chars = [...text];
  const total =
    chars.reduce((s, ch) => s + font.widthOfTextAtSize(ch, size), 0) +
    tracking * Math.max(0, chars.length - 1);
  let x = opts.cx !== undefined ? opts.cx - total / 2 : (opts.x ?? 0);
  for (const ch of chars) {
    page.drawText(ch, { x, y, size, font, color, opacity });
    x += font.widthOfTextAtSize(ch, size) + tracking;
  }
  return total;
}

/** Gold flourish rule with a maroon rosette centre. */
function flourishRule(page: PDFPage, cy: number, half = 118) {
  page.drawLine({ start: { x: CX - half, y: cy }, end: { x: CX - 16, y: cy }, thickness: 0.7, color: GOLD });
  page.drawLine({ start: { x: CX + 16, y: cy }, end: { x: CX + half, y: cy }, thickness: 0.7, color: GOLD });
  diamond(page, CX, cy, 3.4, MAROON);
  diamond(page, CX - 16, cy, 1.8, GOLD_DEEP);
  diamond(page, CX + 16, cy, 1.8, GOLD_DEEP);
}

/** Triple academic frame + Oxford corner brackets. */
function certificateFrame(page: PDFPage) {
  const o = 18;
  const g = o + 7;
  const g2 = g + 4.5;
  const b = g2 + 13;
  page.drawRectangle({ x: o, y: o, width: A4W - o * 2, height: A4H - o * 2, borderColor: MAROON, borderWidth: 2.4 });
  page.drawRectangle({ x: g, y: g, width: A4W - g * 2, height: A4H - g * 2, borderColor: GOLD, borderWidth: 1.1 });
  page.drawRectangle({ x: g2, y: g2, width: A4W - g2 * 2, height: A4H - g2 * 2, borderColor: GOLD_SOFT, borderWidth: 0.5 });

  const len = 36;
  const corners: [number, number, number, number][] = [
    [b, A4H - b, 1, 1],
    [A4W - b, A4H - b, -1, 1],
    [b, b, 1, -1],
    [A4W - b, b, -1, -1],
  ];
  for (const [x, y, dx, dy] of corners) {
    page.drawLine({ start: { x, y }, end: { x: x + dx * len, y }, thickness: 1.1, color: MAROON });
    page.drawLine({ start: { x, y }, end: { x, y: y + dy * len }, thickness: 1.1, color: MAROON });
    diamond(page, x, y, 4.6, MAROON);
    diamond(page, x, y, 2.3, GOLD_SOFT);
  }
}

/** Institute gold seal — oxblood ink ring inside double gold rings + laurel diamonds. */
function officialStamp(
  page: PDFPage,
  f: Fonts,
  cx: number,
  cy: number,
  scale = 1,
  rotDeg = -9,
  goldSeal = false
) {
  const th = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  // rotated inner text — pivot maths keeps each line centred on (cx, cy)
  const rotatedText = (text: string, size: number, dy: number, font: PDFFont, color: ReturnType<typeof rgb>, extra = 0) => {
    const w = font.widthOfTextAtSize(text, size);
    const u = -w / 2 + extra;
    page.drawText(text, {
      x: cx + u * cos - dy * sin,
      y: cy + u * sin + dy * cos,
      size,
      font,
      color,
      rotate: degrees(rotDeg),
    });
    return w;
  };

  const r = 30 * scale;
  page.drawCircle({ x: cx, y: cy, size: r, borderColor: OXBLOOD, borderWidth: 2 * scale, opacity: 0, borderOpacity: 0.88 });
  page.drawCircle({ x: cx, y: cy, size: r - 3.6 * scale, borderColor: OXBLOOD, borderWidth: 0.8 * scale, opacity: 0, borderOpacity: 0.8 });

  rotatedText("PINE HILLS", 5.6 * scale, 6.4 * scale, f.serifBold, OXBLOOD);
  const wSub = rotatedText("INAHS", 4.4 * scale, -5 * scale, f.serifSemi, OXBLOOD);
  diamond(page, cx - (wSub / 2 + 7 * scale) * cos, cy - (wSub / 2 + 7 * scale) * sin, 1.6 * scale, OXBLOOD, 0.9);
  diamond(page, cx + (wSub / 2 + 7 * scale) * cos, cy + (wSub / 2 + 7 * scale) * sin, 1.6 * scale, OXBLOOD, 0.9);
  diamond(page, cx, cy, 1.5 * scale, OXBLOOD, 0.9);

  if (goldSeal) {
    page.drawCircle({ x: cx, y: cy, size: r + 4.2 * scale, borderColor: GOLD, borderWidth: 1.5, opacity: 0, borderOpacity: 0.9 });
    page.drawCircle({ x: cx, y: cy, size: r + 6.8 * scale, borderColor: GOLD_SOFT, borderWidth: 0.55, opacity: 0, borderOpacity: 0.85 });
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      diamond(page, cx + Math.cos(a) * (r + 5.5) * scale, cy + Math.sin(a) * (r + 5.5) * scale, 1.15 * scale, GOLD_DEEP, 0.9);
    }
  }
}

/** Rotated status stamp — PAID (receipt) / POSTED (voucher). */
function statusStamp(
  page: PDFPage,
  f: Fonts,
  cx: number,
  cy: number,
  kind: IncomeDocType
) {
  const rot = -12;
  const th = (rot * Math.PI) / 180;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  const w = 128;
  const h = 46;
  const color = kind === "receipt" ? GREEN : MAROON;
  const x = cx - (w / 2) * cos + (h / 2) * sin;
  const y = cy - (w / 2) * sin - (h / 2) * cos;

  const rect = (ix: number, iy: number, iw: number, ih: number, bw: number, op: number) => {
    const rx = x + ix * cos - iy * sin;
    const ry = y + ix * sin + iy * cos;
    page.drawRectangle({ x: rx, y: ry, width: iw, height: ih, rotate: degrees(rot), borderColor: color, borderWidth: bw, opacity: 0, borderOpacity: op });
  };
  rect(0, 0, w, h, 2.4, 0.85);
  rect(3.4, 3.4, w - 6.8, h - 6.8, 0.6, 0.6);

  const text = (t: string, size: number, dy: number, font: PDFFont, tracking: number) => {
    const chars = [...t];
    const tw = chars.reduce((s, ch) => s + font.widthOfTextAtSize(ch, size), 0) + tracking * (chars.length - 1);
    const lx = w / 2 - tw / 2;
    const px = x + lx * cos - dy * sin;
    const py = y + lx * sin + dy * cos;
    let cursor = px;
    for (const ch of chars) {
      page.drawText(ch, { x: cursor, y: py, size, font, color, rotate: degrees(rot), opacity: 0.92 });
      cursor += font.widthOfTextAtSize(ch, size) + tracking;
    }
  };

  text(kind === "receipt" ? "PAID" : "POSTED", 17, 16.5, f.serifBold, 6);
  text(kind === "receipt" ? "FEE RECEIVED · PHINE-ERP" : "INCOME POSTED · PHINE-ERP", 4.9, 7.5, f.serifSemi, 1.4);
}

/** Elite copperplate signature over a printed name plate. */
function signatureBlock(
  page: PDFPage,
  f: Fonts,
  xRight: number,
  yBaseline: number,
  name: string
) {
  const width = 176;
  const cx = xRight - width / 2;
  const size = Math.min(21, Math.max(13, 21 * (140 / Math.max(60, f.script.widthOfTextAtSize(name, 21)))));
  const w = f.script.widthOfTextAtSize(name, size);

  page.drawText(name, {
    x: cx - w / 2,
    y: yBaseline + 6,
    size,
    font: f.script,
    color: rgb(0.11, 0.11, 0.24),
  });
  page.drawLine({ start: { x: cx - width / 2, y: yBaseline }, end: { x: xRight, y: yBaseline }, thickness: 0.8, color: INK, opacity: 0.75 });
  // printed name — hidden when it would just repeat the role label
  const printed = name.toUpperCase();
  if (printed !== "ACCOUNTS OFFICE") {
    tracked(page, printed, { cx, y: yBaseline - 11, size: 7.2, font: f.serifSemi, color: INK, tracking: 0.5 });
    tracked(page, "ACCOUNTS OFFICE", { cx, y: yBaseline - 21, size: 6.4, font: f.serifSemi, color: SLATE, tracking: 2 });
  } else {
    tracked(page, "ACCOUNTS OFFICE", { cx, y: yBaseline - 12, size: 7, font: f.serifSemi, color: INK, tracking: 2.2 });
  }
  tracked(page, "PINE HILLS INAHS · ABBOTTABAD", { cx, y: yBaseline - 27, size: 5.6, font: f.serifSemi, color: FAINT, tracking: 1.2 });
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number, maxLines = 3): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > maxWidth && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines) break;
    } else cur = next;
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  return lines;
}

/** Deterministic voucher number for an income entry (FV-YYMMDD-TAIL). */
export function incomeVoucherNo(entry: IncomePdfEntry): string {
  const d = new Date(entry.stampedAt);
  const y = String(d.getFullYear()).slice(2);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const tail = ((entry.id ?? entry.tokenNo).replace(/[^a-zA-Z0-9]/g, "").slice(-4) || "0000").toUpperCase();
  return `FV-${y}${m}${day}-${tail}`;
}

/** Rupee amount in words (Pakistani numbering: thousand / lakh / crore). */
export function amountInWordsPKR(n: number): string {
  const num = Math.max(0, Math.round(n));
  if (num === 0) return "Zero Rupees Only";
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const below1000 = (x: number): string => {
    const parts: string[] = [];
    if (x >= 100) {
      parts.push(`${ones[Math.floor(x / 100)]} Hundred`);
      x %= 100;
    }
    if (x >= 20) {
      parts.push(tens[Math.floor(x / 10)]);
      x %= 10;
    }
    if (x > 0) parts.push(ones[x]);
    return parts.join(" ");
  };
  const chunks: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;
  if (crore) chunks.push(`${below1000(crore)} Crore`);
  if (lakh) chunks.push(`${below1000(lakh)} Lakh`);
  if (thousand) chunks.push(`${below1000(thousand)} Thousand`);
  if (rest) chunks.push(below1000(rest));
  return `${chunks.join(" ")} Rupees Only`;
}

const fmtDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const fmtStamp = (d: Date) =>
  `${fmtDate(d)} · ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`;
const fmtPKR = (n: number) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

// ---------- main renderer ----------

export async function renderIncomeDocument(
  entry: IncomePdfEntry,
  type: IncomeDocType = "receipt"
): Promise<Uint8Array> {
  const { pdf, f, crest } = await baseDoc();
  const page = pdf.addPage([A4W, A4H]);

  const isReceipt = type === "receipt";
  const docNo = isReceipt ? entry.tokenNo : incomeVoucherNo(entry);
  const stampDate = new Date(entry.stampedAt);
  const items = (Array.isArray(entry.feeItemsJson) ? entry.feeItemsJson : [])
    .map((it) => ({ label: String((it as { label?: unknown })?.label ?? "Fee"), amount: Math.round(Number((it as { amount?: unknown })?.amount) || 0) }))
    .filter((it) => it.label);

  // ----- watermark crest behind the ledger -----
  page.drawImage(crest, { x: CX - 150, y: 330, width: 300, height: 294.1, opacity: 0.045 });

  // ----- frame -----
  certificateFrame(page);

  // ----- masthead -----
  page.drawImage(crest, { x: CX - 26, y: 733, width: 52, height: 51.4 });
  tracked(page, "PINE HILLS INSTITUTE OF NURSING", { cx: CX, y: 716, size: 16.5, font: f.serifBold, color: INK, tracking: 1.1 });
  tracked(page, "& ALLIED HEALTH SCIENCES · ABBOTTABAD", { cx: CX, y: 702, size: 9.6, font: f.serifSemi, color: GOLD_DEEP, tracking: 3 });
  flourishRule(page, 691);

  // ----- document title -----
  tracked(page, isReceipt ? "OFFICIAL FEE RECEIPT" : "OFFICIAL FEE VOUCHER", {
    cx: CX,
    y: 654,
    size: 29,
    font: f.serifBold,
    color: MAROON,
    tracking: 7,
  });
  page.drawLine({ start: { x: CX - 108, y: 645 }, end: { x: CX + 108, y: 645 }, thickness: 0.6, color: GOLD });
  tracked(page, isReceipt ? "RECEIPT OF MONEY DULY RECEIVED" : "RECORD OF FEES DULY POSTED", {
    cx: CX,
    y: 633,
    size: 7.6,
    font: f.serifSemi,
    color: SLATE,
    tracking: 2.6,
  });

  // ----- meta band: doc no + stamped at -----
  page.drawLine({ start: { x: 64, y: 613 }, end: { x: A4W - 64, y: 613 }, thickness: 0.5, color: GOLD_SOFT });
  tracked(page, isReceipt ? "TOKEN NO." : "VOUCHER NO.", { x: 70, y: 599, size: 6.8, font: f.serifSemi, color: FAINT, tracking: 2.2 });
  tracked(page, "STAMPED", { cx: CX + 118, y: 599, size: 6.8, font: f.serifSemi, color: FAINT, tracking: 2.2 });
  page.drawText(docNo, { x: 70, y: 585, size: 12.5, font: f.serifBold, color: MAROON });
  tracked(page, fmtStamp(stampDate), { cx: CX + 118, y: 585, size: 9.4, font: f.serifSemi, color: INK, tracking: 0.2 });
  page.drawLine({ start: { x: 64, y: 574 }, end: { x: A4W - 64, y: 574 }, thickness: 0.5, color: GOLD_SOFT });

  // ----- student particulars -----
  const photo = entry.studentPhoto?.startsWith("data:image/") ? entry.studentPhoto : null;
  tracked(page, isReceipt ? "RECEIVED FROM" : "IN RESPECT OF", { x: 70, y: 556, size: 7, font: f.serifSemi, color: GOLD_DEEP, tracking: 2.6 });

  let nameSize = 21;
  let nameW = f.serifSemi.widthOfTextAtSize(entry.studentName, nameSize);
  if (nameW > 380) {
    nameSize = Math.max(13, (380 / nameW) * nameSize);
    nameW = f.serifSemi.widthOfTextAtSize(entry.studentName, nameSize);
  }
  page.drawText(entry.studentName, { x: 70, y: 532, size: nameSize, font: f.serifSemi, color: INK });
  page.drawLine({ start: { x: 70, y: 524 }, end: { x: 70 + nameW + 8, y: 524 }, thickness: 0.7, color: GOLD });
  diamond(page, 70 + nameW + 14, 524, 2.2, GOLD_DEEP);

  // photo (optional) — gold-framed passport portrait
  let photoImg: PDFImage | null = null;
  if (photo) {
    try {
      photoImg = await pdf.embedJpg(Buffer.from(photo.replace(/^data:image\/\w+;base64,/, ""), "base64"));
    } catch {
      photoImg = null;
    }
  }
  if (photoImg) {
    const pw = 62;
    const ph = 76;
    page.drawRectangle({ x: A4W - 116 - 2.5, y: 480 - 2.5, width: pw + 5, height: ph + 5, borderColor: GOLD, borderWidth: 1, opacity: 0, borderOpacity: 0.9 });
    page.drawImage(photoImg, { x: A4W - 116, y: 480, width: pw, height: ph });
  }

  // two-column particulars grid
  const colL = 70;
  const colR = photoImg ? 300 : 310;
  const gridMaxW = photoImg ? 200 : 215;
  const cell = (x: number, y: number, label: string, value: string) => {
    tracked(page, label, { x, y: y + 12, size: 6.6, font: f.serifSemi, color: FAINT, tracking: 2 });
    let vsize = 10.6;
    let vw = f.serifSemi.widthOfTextAtSize(value, vsize);
    if (vw > gridMaxW) {
      vsize = Math.max(8, (gridMaxW / vw) * vsize);
      vw = f.serifSemi.widthOfTextAtSize(value, vsize);
    }
    page.drawText(value, { x, y, size: vsize, font: f.serifSemi, color: INK });
  };
  const father = entry.fatherName?.trim() || "—";
  const receivedBy = entry.createdBy?.trim() || "Accounts Office";
  cell(colL, 486, "FATHER NAME", father);
  cell(colR, 486, "PROGRAM / DEPARTMENT", entry.program);
  cell(colL, 452, "SEMESTER", entry.semester);
  cell(colR, 452, isReceipt ? "RECEIVED BY" : "POSTED BY", receivedBy);

  // ----- fee ledger -----
  const rowsTop = 416;
  tracked(page, "FEE HEAD", { x: 70, y: rowsTop, size: 7.2, font: f.serifSemi, color: GOLD_DEEP, tracking: 2.4 });
  tracked(page, "AMOUNT (PKR)", { x: A4W - 70 - 92, y: rowsTop, size: 7.2, font: f.serifSemi, color: GOLD_DEEP, tracking: 2.4 });
  page.drawLine({ start: { x: 64, y: rowsTop - 8 }, end: { x: A4W - 64, y: rowsTop - 8 }, thickness: 0.9, color: MAROON });

  let y = rowsTop - 27;
  for (const it of items) {
    page.drawText(it.label, { x: 70, y, size: 11.2, font: f.serif, color: INK });
    const amt = Math.round(it.amount).toLocaleString("en-PK");
    const aw = f.serif.widthOfTextAtSize(amt, 11.2);
    page.drawText(amt, { x: A4W - 70 - aw, y, size: 11.2, font: f.serif, color: INK });
    // dotted leader between label and amount
    const labelEnd = 70 + f.serif.widthOfTextAtSize(it.label, 11.2) + 10;
    const amountStart = A4W - 70 - aw - 10;
    if (amountStart > labelEnd) {
      for (let dx = labelEnd; dx < amountStart; dx += 7) {
        page.drawCircle({ x: dx, y: y + 3.2, size: 0.55, color: GOLD_SOFT });
      }
    }
    y -= 20;
  }

  // total
  const totalY = y - 4;
  page.drawLine({ start: { x: 64, y: totalY + 15 }, end: { x: A4W - 64, y: totalY + 15 }, thickness: 0.5, color: GOLD });
  page.drawLine({ start: { x: 64, y: totalY + 12 }, end: { x: A4W - 64, y: totalY + 12 }, thickness: 1.6, color: MAROON });
  tracked(page, isReceipt ? "TOTAL RECEIVED" : "TOTAL POSTED", { x: 70, y: totalY, size: 11, font: f.serifBold, color: INK, tracking: 1.4 });
  const totalStr = fmtPKR(entry.totalAmount);
  const tw2 = f.serifBold.widthOfTextAtSize(totalStr, 16.5);
  page.drawText(totalStr, { x: A4W - 70 - tw2, y: totalY - 1.5, size: 16.5, font: f.serifBold, color: MAROON });

  // amount in words
  tracked(page, "AMOUNT IN WORDS", { x: 70, y: totalY - 18, size: 6.4, font: f.serifSemi, color: FAINT, tracking: 2 });
  page.drawText(`${amountInWordsPKR(entry.totalAmount)}`, { x: 70, y: totalY - 32, size: 10.6, font: f.serifSemi, color: SLATE });

  // note (optional)
  if (entry.note?.trim()) {
    const lines = wrap(`Note — ${entry.note.trim()}`, f.serif, 9.4, 300, 2);
    lines.forEach((ln, i) => page.drawText(ln, { x: 70, y: totalY - 50 - i * 12, size: 9.4, font: f.serif, color: FAINT }));
  }

  // ----- attestation microcopy -----
  tracked(
    page,
    isReceipt
      ? "THIS RECEIPT ACKNOWLEDGES THE SUM SHOWN ABOVE, RECEIVED FOR THE STUDENT NAMED, AND STANDS RECORDED IN THE INSTITUTE LEDGER."
      : "THIS VOUCHER CERTIFIES THAT THE SUM SHOWN ABOVE WAS POSTED TO THE INSTITUTE INCOME LEDGER AGAINST THE STUDENT NAMED.",
    { cx: CX, y: 82, size: 6.9, font: f.serifSemi, color: SLATE, tracking: 0.55 }
  );

  // ----- status stamp (rotated, over the free right field) -----
  statusStamp(page, f, 445, 225, type);

  // ----- bottom band: QR · seal · signature -----
  const bandY = 150;

  // QR (left)
  const qrPayload = isReceipt
    ? `OFFICIAL FEE RECEIPT | ${entry.tokenNo} | ${entry.studentName} | ${entry.program} | ${fmtPKR(entry.totalAmount)} | ${fmtDate(stampDate)} | Pine Hills INAHS Abbottabad`
    : `OFFICIAL FEE VOUCHER | ${docNo} | ${entry.studentName} | ${fmtPKR(entry.totalAmount)} | ${fmtDate(stampDate)} | Pine Hills INAHS Abbottabad`;
  const qrDataUrl = await QRCode.toDataURL(qrPayload, { margin: 0, width: 248, errorCorrectionLevel: "M" });
  const qrImg = await pdf.embedPng(Buffer.from(qrDataUrl.replace(/^data:image\/\w+;base64,/, ""), "base64"));
  page.drawImage(qrImg, { x: 84, y: bandY - 32, width: 62, height: 62 });
  page.drawRectangle({ x: 81, y: bandY - 35, width: 68, height: 68, borderColor: GOLD_SOFT, borderWidth: 0.8, opacity: 0, borderOpacity: 0.9 });
  tracked(page, "SCAN TO VERIFY", { cx: 115, y: bandY - 48, size: 5.8, font: f.serifSemi, color: SLATE, tracking: 1.6 });
  tracked(page, docNo, { cx: 115, y: bandY - 58, size: 5.4, font: f.serifSemi, color: FAINT, tracking: 0.8 });

  // gold seal (centre)
  officialStamp(page, f, CX, bandY, 0.92, -9, true);

  // signature (right)
  signatureBlock(page, f, A4W - 78, bandY + 4, entry.createdBy?.trim() || "Accounts Office");

  // ----- footer -----
  page.drawLine({ start: { x: 46, y: 66 }, end: { x: A4W - 46, y: 66 }, thickness: 0.7, color: GOLD });
  tracked(page, `${isReceipt ? "RECEIPT" : "VOUCHER"} · ${docNo}`, { x: 48, y: 52, size: 6.2, font: f.serifSemi, color: SLATE, tracking: 1.6 });
  tracked(page, `ISSUED ${fmtDate(new Date())}`, { cx: A4W - 48, y: 52, size: 6.2, font: f.serifSemi, color: SLATE, tracking: 1.6 });
  tracked(page, "SYSTEM-GENERATED OFFICIAL DOCUMENT · PHINE-ERP · PINE HILLS INSTITUTE OF NURSING & ALLIED HEALTH SCIENCES", {
    cx: CX,
    y: 38,
    size: 5.7,
    font: f.serifSemi,
    color: GOLD_DEEP,
    tracking: 1.1,
  });

  return pdf.save();
}
