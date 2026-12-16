"use client";

import { motion } from "framer-motion";
import { createPortal } from "react-dom";
import { BadgeCheck, Printer } from "lucide-react";
import { categoryMeta, fmtPKR, fmtStampFull, type ExpenseEntry, type ThemeTokens } from "@/lib/erp";

/** Deterministic voucher number — stable per entry, every reprint identical. */
export function voucherNoFor(entry: ExpenseEntry): string {
  const d = new Date(entry.stampedAt);
  const y = String(d.getFullYear()).slice(2);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const tail = (entry.id.replace(/[^a-zA-Z0-9]/g, "").slice(-4) || "0000").toUpperCase();
  return `PV-${y}${m}${day}-${tail}`;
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

export function printVoucherDoc() {
  document.body.classList.add("printing-voucher");
  const cleanup = () => {
    document.body.classList.remove("printing-voucher");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
  setTimeout(cleanup, 2500);
}

export function VoucherDoc({ entry }: { entry: ExpenseEntry }) {
  const meta = categoryMeta(entry.category);
  const voucherNo = voucherNoFor(entry);

  return (
    <div
      id="voucher-print-area"
      className="relative mx-auto w-full max-w-[430px] overflow-hidden rounded-xl border border-black/10 bg-white text-[#1a1a1a] shadow-[0_10px_50px_rgba(0,0,0,0.18)]"
    >
      {/* watermark crest */}
      <img
        src="/brand/logo.png"
        alt=""
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[54%] h-64 w-64 -translate-x-1/2 -translate-y-1/2 opacity-[0.05]"
      />

      <div className="relative p-6 sm:p-7">
        {/* header */}
        <div className="text-center">
          <img src="/brand/logo.png" alt="Pine Hills INAHS crest" className="mx-auto h-14 w-14 object-contain" />
          <h2 className="mt-2 text-[13px] font-bold uppercase leading-tight tracking-wide text-[#111]">
            Pine Hills Institute of Nursing
          </h2>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#555]">
            & Allied Health Sciences · Abbottabad
          </p>
          <div className="mt-2.5 inline-block rounded bg-[#6d1a24] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.28em] text-white">
            Official Payment Voucher
          </div>
        </div>

        {/* voucher no + PAID stamp */}
        <div className="mt-4 flex items-start justify-between gap-3 border-y border-dashed border-black/15 py-3">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#888]">Voucher No.</p>
            <p className="font-mono text-lg font-bold tracking-wider text-[#6d1a24]">{voucherNo}</p>
            <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#888]">
              Stamped {fmtStampFull(entry.stampedAt)}
            </p>
          </div>
          <div className="relative -rotate-12 rounded-md border-[2.5px] border-rose-600 px-2.5 py-1 text-center">
            <p className="flex items-center gap-1 text-[13px] font-black tracking-widest text-rose-700">
              <BadgeCheck className="h-3.5 w-3.5" /> PAID
            </p>
            <p className="text-[6.5px] font-bold uppercase tracking-[0.2em] text-rose-700">
              Out-Going Recorded
            </p>
          </div>
        </div>

        {/* particulars */}
        <div className="mt-4 space-y-2.5">
          <Field label="Paid To / For" value={entry.itemName} strong />
          <Field label="Head" value={meta.label} />
          <Field label="Date of Expenditure" value={new Date(entry.spentOn).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} />
        </div>

        {/* amount block */}
        <div className="mt-5 rounded-lg border border-black/10 bg-black/[0.02] p-4">
          <div className="flex items-end justify-between gap-3">
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#888]">Amount Paid</p>
            <p className="font-mono text-2xl font-bold tnum text-[#6d1a24]">{fmtPKR(entry.amount)}</p>
          </div>
          <div className="mt-2 border-t border-dashed border-black/15 pt-2">
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#888]">Amount in Words</p>
            <p className="mt-0.5 text-[12px] font-semibold italic leading-snug text-[#333]">{amountInWordsPKR(entry.amount)}</p>
          </div>
        </div>

        {entry.note ? (
          <p className="mt-3 rounded-md bg-black/[0.035] px-3 py-2 text-[11px] text-[#444]">
            <span className="font-semibold uppercase tracking-wider text-[9px] text-[#888]">Note · </span>
            {entry.note}
          </p>
        ) : null}

        {/* signatures */}
        <div className="mt-6 grid grid-cols-3 gap-3 border-t border-black/10 pt-4">
          <SignatureLine label="Prepared By" name={entry.createdBy} />
          <SignatureLine label="Checked By" name="Accounts Office" />
          <SignatureLine label="Approved By" name="Managing Director" />
        </div>

        {/* footer */}
        <div className="mt-4 flex items-end justify-between gap-4">
          <div>
            <p className="text-[9px] uppercase tracking-[0.16em] text-[#888]">Recorded by</p>
            <p className="text-[11px] font-bold">{entry.createdBy}</p>
            <p className="text-[9px] text-[#999]">System-generated voucher · PHINE-ERP</p>
          </div>
          <div className="flex flex-col items-end">
            <div className="flex h-8 items-stretch gap-[1.5px]">
              {[3, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 2, 1, 3, 1, 2, 1, 3, 2, 1, 2, 1, 3].map((w, i) => (
                <span key={i} className="bg-[#1a1a1a]" style={{ width: w }} />
              ))}
            </div>
            <p className="mt-1 font-mono text-[8px] tracking-[0.3em] text-[#666]">{voucherNo}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#888]">{label}</p>
      <p className={`text-[13px] leading-snug ${strong ? "font-bold text-[#111]" : "font-medium text-[#222]"}`}>
        {value}
      </p>
    </div>
  );
}

function SignatureLine({ label, name }: { label: string; name: string }) {
  return (
    <div className="text-center">
      <div className="h-7 border-b border-black/50" />
      <p className="mt-1 text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[#888]">{label}</p>
      <p className="text-[9px] leading-tight text-[#555]">{name}</p>
    </div>
  );
}

/** Themed overlay hosting the voucher with print + done actions. */
export function VoucherModal({
  entry,
  onClose,
  t,
  title,
}: {
  entry: ExpenseEntry | null;
  onClose: () => void;
  t: ThemeTokens;
  title: string;
}) {
  if (!entry) return null;
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[62] flex items-center justify-center p-4">
      <div
        className="print-hide absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <motion.div
        initial={{ opacity: 0, y: 60, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 190, damping: 20 }}
        className="print-hide relative z-10 flex max-h-[92vh] w-full max-w-md flex-col"
      >
        <div className={`mb-3 flex items-center justify-between px-1 ${t.textMain}`}>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.25em]">{title}</p>
          <button onClick={onClose} className={`${t.iconGhostBtn} rounded-full p-2 transition`} aria-label="Close">
            ✕
          </button>
        </div>
        <div className={`${t.scrollbar} overflow-y-auto rounded-2xl`}>
          <VoucherDoc entry={entry} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            onClick={printVoucherDoc}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#6d1a24] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#8a222f]"
          >
            <Printer className="h-4 w-4" /> Print / Save PDF
          </button>
          <button
            onClick={onClose}
            className={`${t.subtleBtn} rounded-xl px-4 py-3 text-sm transition`}
          >
            Done
          </button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
