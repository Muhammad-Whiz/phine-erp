"use client";

import { motion } from "framer-motion";
import { createPortal } from "react-dom";
import { BadgeCheck, FileDown, Printer, ReceiptText, ScrollText } from "lucide-react";
import { fmtPKR, fmtStampFull, type IncomeEntry, type ThemeTokens } from "@/lib/erp";

export function printTokenReceipt() {
  document.body.classList.add("printing-receipt");
  const cleanup = () => {
    document.body.classList.remove("printing-receipt");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
  setTimeout(cleanup, 2500);
}

export function TokenReceipt({ entry }: { entry: IncomeEntry }) {
  const items = Array.isArray(entry.feeItemsJson) ? entry.feeItemsJson : [];

  return (
    <div
      id="token-print-area"
      className="relative mx-auto w-full max-w-[430px] overflow-hidden rounded-xl border border-black/10 bg-white text-[#1a1a1a] shadow-[0_10px_50px_rgba(0,0,0,0.18)]"
    >
      {/* watermark crest */}
      { }
      <img
        src="/brand/logo.png"
        alt=""
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[54%] h-64 w-64 -translate-x-1/2 -translate-y-1/2 opacity-[0.05]"
      />

      <div className="relative p-6 sm:p-7">
        {/* header */}
        <div className="text-center">
          { }
          <img src="/brand/logo.png" alt="Pine Hills INAHS crest" className="mx-auto h-14 w-14 object-contain" />
          <h2 className="mt-2 text-[13px] font-bold uppercase leading-tight tracking-wide text-[#111]">
            Pine Hills Institute of Nursing
          </h2>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#555]">
            & Allied Health Sciences · Abbottabad
          </p>
          <div className="mt-2.5 inline-block rounded bg-[#0d3b2e] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.28em] text-white">
            Official Fee Token
          </div>
        </div>

        {/* token no + PAID stamp */}
        <div className="mt-4 flex items-start justify-between gap-3 border-y border-dashed border-black/15 py-3">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#888]">Token No.</p>
            <p className="font-mono text-xl font-bold tracking-wider text-[#0d3b2e]">{entry.tokenNo}</p>
            <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#888]">
              Stamped {fmtStampFull(entry.stampedAt)}
            </p>
          </div>
          <div className="relative -rotate-12 rounded-md border-[2.5px] border-emerald-600 px-2.5 py-1 text-center">
            <p className="flex items-center gap-1 text-[13px] font-black tracking-widest text-emerald-700">
              <BadgeCheck className="h-3.5 w-3.5" /> PAID
            </p>
            <p className="text-[6.5px] font-bold uppercase tracking-[0.2em] text-emerald-700">
              Fee Received
            </p>
          </div>
        </div>

        {/* student */}
        <div className="mt-4 flex gap-4">
          <div className="flex-1 space-y-2.5">
            <Field label="Student Name" value={entry.studentName} strong />
            {entry.fatherName ? <Field label="Father Name" value={entry.fatherName} /> : null}
            <Field label="Program / Department" value={entry.program} />
            <Field label="Semester" value={entry.semester} />
          </div>
          {entry.studentPhoto ? (
            <div className="shrink-0">
              <p className="mb-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#888]">Photo</p>
              { }
              <img
                src={entry.studentPhoto}
                alt={`Photo of ${entry.studentName}`}
                className="h-20 w-16 rounded-md border border-black/10 object-cover"
              />
            </div>
          ) : null}
        </div>

        {/* fee items */}
        <table className="mt-5 w-full text-[12px]">
          <thead>
            <tr className="border-b border-black/15 text-left text-[9px] uppercase tracking-[0.16em] text-[#888]">
              <th className="pb-1.5 font-semibold">Fee Head</th>
              <th className="pb-1.5 text-right font-semibold">Amount (PKR)</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={`${it.label}-${i}`} className="border-b border-black/[0.06] last:border-0">
                <td className="py-1.5 pr-3 font-medium">{it.label}</td>
                <td className="py-1.5 text-right font-mono tnum">{it.amount.toLocaleString("en-PK")}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-black/70">
              <td className="pt-2 text-[12px] font-bold uppercase tracking-wider">Total Received</td>
              <td className="pt-2 text-right font-mono text-[15px] font-bold tnum text-[#0d3b2e]">
                {fmtPKR(entry.totalAmount)}
              </td>
            </tr>
          </tfoot>
        </table>

        {entry.note ? (
          <p className="mt-3 rounded-md bg-black/[0.035] px-3 py-2 text-[11px] text-[#444]">
            <span className="font-semibold uppercase tracking-wider text-[9px] text-[#888]">Note · </span>
            {entry.note}
          </p>
        ) : null}

        {/* footer */}
        <div className="mt-5 flex items-end justify-between gap-4 border-t border-black/10 pt-3">
          <div>
            <p className="text-[9px] uppercase tracking-[0.16em] text-[#888]">Stamped by</p>
            <p className="text-[11px] font-bold">{entry.createdBy}</p>
            <p className="text-[9px] text-[#999]">System-generated token · PHINE-ERP</p>
          </div>
          <div className="flex flex-col items-end">
            {/* faux barcode */}
            <div className="flex h-8 items-stretch gap-[1.5px]">
              {[3, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 2, 1, 3, 1, 2, 1, 3, 2, 1, 2, 1, 3].map((w, i) => (
                <span key={i} className="bg-[#1a1a1a]" style={{ width: w }} />
              ))}
            </div>
            <p className="mt-1 font-mono text-[8px] tracking-[0.3em] text-[#666]">{entry.tokenNo}</p>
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

/** Themed overlay hosting the receipt with print + done actions. */
export function TokenModal({
  entry,
  onClose,
  t,
  title,
}: {
  entry: IncomeEntry | null;
  onClose: () => void;
  t: ThemeTokens;
  title: string;
}) {
  if (!entry) return null;
  // portal to <body> — the sticky navbar can never cover the receipt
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
          <p className="font-mono text-[11px] font-bold tracking-[0.25em] uppercase">{title}</p>
          <button onClick={onClose} className={`${t.iconGhostBtn} rounded-full p-2 transition`} aria-label="Close">
            ✕
          </button>
        </div>
        <div className={`${t.scrollbar} overflow-y-auto rounded-2xl`}>
          <TokenReceipt entry={entry} />
        </div>
        <div className="mt-4 space-y-2.5">
          {/* official PDF downloads — Harvard-style A4, works for any entry */}
          <div className="grid grid-cols-2 gap-3">
            <a
              href={`/api/income/${entry.id}/pdf?type=receipt`}
              download
              className="flex items-center justify-center gap-2 rounded-xl bg-[#0d3b2e] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#12543f]"
            >
              <FileDown className="h-4 w-4" /> Receipt PDF
            </a>
            <a
              href={`/api/income/${entry.id}/pdf?type=voucher`}
              download
              className="flex items-center justify-center gap-2 rounded-xl bg-[#6d1a24] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#8a222f]"
            >
              <FileDown className="h-4 w-4" /> Voucher PDF
            </a>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={printTokenReceipt}
              className="flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-3 text-sm font-semibold text-[#1d1d1f] transition hover:bg-black/[0.03]"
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
          <p className="flex items-center justify-center gap-1.5 text-center text-[10px] text-[#8a8a90]">
            <ReceiptText className="h-3 w-3" /> Official A4 receipt
            <span className="text-[#c0c0c4]">·</span>
            <ScrollText className="h-3 w-3" /> voucher — crest, seal &amp; copperplate signature
          </p>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
