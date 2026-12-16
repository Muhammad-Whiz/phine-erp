"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import { Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/* ==================================================================== */
/* PRINT DOCUMENTS ENGINE                                                */
/* Paper-true previews (white sheet, print-true sizing) for:             */
/*   • Fee Challan — 3-copy bank slip with QR verification               */
/*   • Payslip  — earnings / deductions / net pay in words               */
/*   • Voucher  — journal with lines, approvals and hash chain           */
/* Print CSS (globals.css): body:has(.print-doc-dialog) prints ONLY the   */
/* #pinehills-print-doc sheet. Everything else is hidden.                */
/* ==================================================================== */

export interface PrintEntity {
  name: string;
  shortName: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  ntn: string | null;
  strn: string | null;
  logoUrl: string | null;
}

/** Shared fetch: entity profile for document headers. */
export function usePrintEntity(open: boolean): PrintEntity | null {
  const [entity, setEntity] = useState<PrintEntity | null>(null);
  useEffect(() => {
    if (!open || entity) return;
    let cancelled = false;
    api<{ entity: PrintEntity }>("/api/settings")
      .then((d) => { if (!cancelled) setEntity(d.entity); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [open, entity]);
  return entity;
}

/** QR data URL fetcher (server-rendered PNG via /api/qr), cached per payload. */
export function useQrDataUrl(data: string | null): string | null {
  const [cache, setCache] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!data || cache[data]) return;
    let cancelled = false;
    api<{ dataUrl: string }>(`/api/qr?data=${encodeURIComponent(data)}`)
      .then((d) => {
        if (!cancelled) setCache((c) => ({ ...c, [data]: d.dataUrl }));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [data, cache]);
  return (data && cache[data]) || null;
}

/* ---------------------------- helpers ----------------------------- */

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ""}`;
}

/** PKR amount in words using Pakistani numbering (crore / lac / thousand). */
export function pkrInWords(value: number): string {
  const n = Math.floor(Math.abs(value));
  if (n === 0) return "Rupees Zero Only";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lac = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const hundred = Math.floor((n % 1_000) / 100);
  const rest = n % 100;
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lac) parts.push(`${twoDigits(lac)} Lac`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigits(rest));
  return `Rupees ${parts.join(" ")} Only`;
}

export function fmtDocDate(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const fmtMoney = (n: number) =>
  n.toLocaleString("en-PK", { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });

/* --------------------------- doc chrome ---------------------------- */

function DocHeader({ entity, docTitle, docNo }: { entity: PrintEntity; docTitle: string; docNo: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
      <div className="flex items-start gap-3">
        {entity.logoUrl && (
          <span className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-md border border-black/15 bg-white">
            <Image src={entity.logoUrl} alt="Institute logo" fill sizes="56px" className="object-contain p-0.5" unoptimized />
          </span>
        )}
        <div>
          <p className="text-[17px] font-extrabold uppercase leading-tight tracking-wide text-black">{entity.name}</p>
          <p className="mt-0.5 text-[10.5px] leading-snug text-black/70">
            {[entity.address, entity.city].filter(Boolean).join(", ") || "—"}
            {entity.phone ? ` · Tel: ${entity.phone}` : ""}
            {entity.email ? ` · ${entity.email}` : ""}
          </p>
          <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-wider text-black/70">
            {entity.ntn ? `NTN: ${entity.ntn}` : ""}{entity.strn ? `${entity.ntn ? " · " : ""}STRN: ${entity.strn}` : ""}
            {!entity.ntn && !entity.strn ? "\u00A0" : ""}
          </p>
        </div>
      </div>
      <div className="text-right">
        <p className="inline-block border-2 border-black px-3 py-1 text-[12px] font-extrabold uppercase tracking-[0.18em] text-black">
          {docTitle}
        </p>
        <p className="mt-1.5 font-mono text-[11px] font-bold text-black">{docNo}</p>
      </div>
    </div>
  );
}

function DocFooter({ note }: { note: string }) {
  return (
    <div className="mt-3 flex items-end justify-between border-t border-black/40 pt-2">
      <p className="max-w-[65%] text-[8.5px] leading-relaxed text-black/60">{note}</p>
      <div className="text-center">
        <div className="mb-0.5 h-6 w-40 border-b border-black" />
        <p className="text-[8.5px] uppercase tracking-widest text-black/70">Authorised Signature</p>
      </div>
    </div>
  );
}

function LoadingDoc() {
  return (
    <div className="flex h-64 items-center justify-center gap-2 text-[var(--gold)]">
      <Loader2 className="h-4 w-4 animate-spin" />
      <span className="hud-label">PREPARING DOCUMENT</span>
    </div>
  );
}

/* ------------------------- dialog wrapper -------------------------- */

export function PrintDocDialog({
  open, onOpenChange, title, description, ready, docTitle, docNo, children, fileName,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  ready: boolean;
  docTitle: string;
  docNo: string;
  children: ReactNode;
  fileName: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="print-doc-dialog max-h-[92vh] overflow-y-auto bg-popover sm:max-w-3xl">
        <DialogHeader className="no-print">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open && (
          <div
            id="pinehills-print-doc"
            className="mx-auto w-full max-w-[780px] bg-white p-6 text-black shadow-[0_10px_40px_rgba(0,0,0,0.5)]"
          >
            {ready ? children : <LoadingDoc />}
          </div>
        )}
        <DialogFooter className="no-print items-center gap-2 sm:justify-between">
          <p className="font-mono text-[10px] text-muted-foreground">{fileName}</p>
          <Button
            className="h-9 bg-primary text-primary-foreground hover:bg-primary/90"
            disabled={!ready}
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" /> Print {docTitle}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ==================================================================== */
/* FEE CHALLAN — 3-copy bank slip (Student / Bank / Institute)           */
/* ==================================================================== */

export interface ChallanDocData {
  challanNo: string;
  month: number;
  year: number;
  headsJson: string;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: string;
  paidDate: string | null;
  paymentMode: string | null;
  voucherId: string | null;
  student: { name: string; rollNo: string; program: string; className: string | null; guardianPhone: string | null };
  studentQrToken: string | null;
}

function parseDocHeads(json: string): { head: string; amount: number }[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return (parsed as { head: string; amount: number }[]).filter(
      (h) => h && typeof h.head === "string" && typeof h.amount === "number"
    );
  } catch {
    return [];
  }
}

function ChallanCopy({
  entity, challan, copyLabel, qrDataUrl,
}: {
  entity: PrintEntity;
  challan: ChallanDocData;
  copyLabel: string;
  qrDataUrl: string | null;
}) {
  const heads = parseDocHeads(challan.headsJson);
  return (
    <div className="border-b border-dashed border-black/50 py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="border border-black px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.2em]">{copyLabel}</span>
            <span className="font-mono text-[9px] uppercase tracking-widest text-black/60">
              Fee Challan · {new Date(challan.year, challan.month - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-[10.5px]">
            <p><span className="text-black/60">Student:</span> <span className="font-semibold">{challan.student.name}</span></p>
            <p><span className="text-black/60">Roll No:</span> <span className="font-mono font-semibold">{challan.student.rollNo}</span></p>
            <p><span className="text-black/60">Program:</span> {challan.student.program}{challan.student.className ? ` · ${challan.student.className}` : ""}</p>
            <p><span className="text-black/60">Contact:</span> <span className="font-mono">{challan.student.guardianPhone ?? "—"}</span></p>
          </div>
          <table className="mt-2 w-full border-collapse text-[10px]">
            <thead>
              <tr>
                <th className="border border-black/60 bg-black/[0.04] px-2 py-1 text-left font-bold uppercase tracking-wider">Fee Head</th>
                <th className="w-28 border border-black/60 bg-black/[0.04] px-2 py-1 text-right font-bold uppercase tracking-wider">Amount (PKR)</th>
              </tr>
            </thead>
            <tbody>
              {heads.map((h) => (
                <tr key={h.head}>
                  <td className="border border-black/40 px-2 py-1">{h.head}</td>
                  <td className="border border-black/40 px-2 py-1 text-right font-mono tnum">{fmtMoney(h.amount)}</td>
                </tr>
              ))}
              <tr>
                <td className="border border-black bg-black/[0.06] px-2 py-1 font-extrabold uppercase">Total Payable</td>
                <td className="border border-black bg-black/[0.06] px-2 py-1 text-right font-mono font-extrabold tnum">{fmtMoney(challan.totalAmount)}</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-0.5 text-[9.5px] text-black/75">
            <p><span className="text-black/50">Due date:</span> <span className="font-mono font-semibold">{fmtDocDate(challan.dueDate)}</span></p>
            <p><span className="text-black/50">Status:</span> <span className="font-mono font-semibold uppercase">{challan.status}</span></p>
            {challan.paidDate && <p><span className="text-black/50">Paid on:</span> <span className="font-mono">{fmtDocDate(challan.paidDate)}</span></p>}
            {challan.paymentMode && <p><span className="text-black/50">Mode:</span> <span className="font-mono">{challan.paymentMode}</span></p>}
          </div>
        </div>
        <div className="flex w-24 shrink-0 flex-col items-center gap-1 pt-1">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="Challan verification QR code" className="h-[84px] w-[84px]" />
          ) : (
            <div className="h-[84px] w-[84px] animate-pulse bg-black/10" />
          )}
          <p className="text-center text-[7px] uppercase leading-tight tracking-widest text-black/55">
            Scan to verify challan
          </p>
        </div>
      </div>
    </div>
  );
}

export function ChallanPrintBody({ open, challan }: { open: boolean; challan: ChallanDocData }) {
  const entity = usePrintEntity(open);
  const verifyUrl = challan.studentQrToken
    ? (typeof window !== "undefined" ? `${window.location.origin}/?verify=${challan.studentQrToken}` : challan.studentQrToken)
    : `CHALLAN:${challan.challanNo}`;
  const qr = useQrDataUrl(entity ? verifyUrl : null);
  const ready = !!entity && (!!qr || !challan.studentQrToken);
  const heads = parseDocHeads(challan.headsJson);

  return (
    <div className={cn(!ready && "opacity-60")}>
      {entity && (
        <>
          <DocHeader entity={entity} docTitle="FEE CHALLAN" docNo={challan.challanNo} />
          <div className="mt-1 divide-y-0">
            <ChallanCopy entity={entity} challan={challan} copyLabel="Bank Copy" qrDataUrl={qr} />
            <ChallanCopy entity={entity} challan={challan} copyLabel="Institute Copy" qrDataUrl={qr} />
            <ChallanCopy entity={entity} challan={challan} copyLabel="Student Copy" qrDataUrl={qr} />
          </div>
          <DocFooter
            note={`Amount in words: ${pkrInWords(challan.totalAmount)}. Please present this challan at the accounts office or transfer via the referenced bank account, quoting the challan number. Computer-generated document — verify authenticity by scanning the QR code. Pine Hills INAHS, Abbottabad.`}
          />
          <p className="mt-1 text-[8px] text-black/45">
            Heads: {heads.map((h) => h.head).join(" + ")}.
          </p>
        </>
      )}
      {!entity && <LoadingDoc />}
    </div>
  );
}

/* ==================================================================== */
/* PAYSLIP                                                               */
/* ==================================================================== */

export interface PayslipDocData {
  month: number;
  year: number;
  basic: number;
  allowancesJson: string;
  gross: number;
  tax: number;
  eobi: number;
  otherDeductions: number;
  deductionsJson: string;
  net: number;
  status: string;
  payDate: string | null;
  staff: { name: string; empNo: string; designation: string; department: string; cnic: string | null; bankName: string | null; bankAccount: string | null };
  runStatus: string;
}

function parseDocLines(json: string): { name: string; amount: number }[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return (parsed as { name: string; amount: number }[]).filter(
      (d) => d && typeof d.name === "string" && typeof d.amount === "number"
    );
  } catch {
    return [];
  }
}

export function PayslipPrintBody({ open, payslip }: { open: boolean; payslip: PayslipDocData }) {
  const entity = usePrintEntity(open);
  if (!entity) return <LoadingDoc />;

  const allowances = parseDocLines(payslip.allowancesJson);
  const deductions = parseDocLines(payslip.deductionsJson).filter((d) => d.amount > 0);
  const period = new Date(payslip.year, payslip.month - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <div>
      <DocHeader
        entity={entity}
        docTitle="SALARY SLIP"
        docNo={`${payslip.staff.empNo} · ${period.toUpperCase()}`}
      />

      <div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-1 text-[10.5px]">
        <p><span className="text-black/60">Employee:</span> <span className="font-semibold">{payslip.staff.name}</span></p>
        <p><span className="text-black/60">Emp No:</span> <span className="font-mono font-semibold">{payslip.staff.empNo}</span></p>
        <p><span className="text-black/60">Designation:</span> {payslip.staff.designation}</p>
        <p><span className="text-black/60">Department:</span> {payslip.staff.department}</p>
        <p><span className="text-black/60">CNIC:</span> <span className="font-mono">{payslip.staff.cnic ?? "—"}</span></p>
        <p>
          <span className="text-black/60">Bank:</span>{" "}
          <span className="font-mono">{payslip.staff.bankName ? `${payslip.staff.bankName} ${payslip.staff.bankAccount ?? ""}`.trim() : "—"}</span>
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-4">
        {/* Earnings */}
        <div>
          <p className="border border-black bg-black/[0.06] px-2 py-1 text-[10px] font-extrabold uppercase tracking-widest">Earnings</p>
          <table className="w-full border-collapse text-[10px]">
            <tbody>
              <tr>
                <td className="border border-black/40 px-2 py-1">Basic Salary</td>
                <td className="w-24 border border-black/40 px-2 py-1 text-right font-mono tnum">{fmtMoney(payslip.basic)}</td>
              </tr>
              {allowances.map((a) => (
                <tr key={a.name}>
                  <td className="border border-black/40 px-2 py-1">{a.name}</td>
                  <td className="border border-black/40 px-2 py-1 text-right font-mono tnum">{fmtMoney(a.amount)}</td>
                </tr>
              ))}
              <tr>
                <td className="border border-black bg-black/[0.06] px-2 py-1 font-bold uppercase">Gross Salary</td>
                <td className="border border-black bg-black/[0.06] px-2 py-1 text-right font-mono font-bold tnum">{fmtMoney(payslip.gross)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {/* Deductions */}
        <div>
          <p className="border border-black bg-black/[0.06] px-2 py-1 text-[10px] font-extrabold uppercase tracking-widest">Deductions</p>
          <table className="w-full border-collapse text-[10px]">
            <tbody>
              {deductions.length === 0 && (
                <tr><td className="border border-black/40 px-2 py-1 text-black/50">No deductions</td><td className="border border-black/40 px-2 py-1 text-right font-mono tnum">0</td></tr>
              )}
              {deductions.map((d) => (
                <tr key={d.name}>
                  <td className="border border-black/40 px-2 py-1">{d.name}</td>
                  <td className="border border-black/40 px-2 py-1 text-right font-mono tnum">{fmtMoney(d.amount)}</td>
                </tr>
              ))}
              <tr>
                <td className="border border-black bg-black/[0.06] px-2 py-1 font-bold uppercase">Total Deductions</td>
                <td className="border border-black bg-black/[0.06] px-2 py-1 text-right font-mono font-bold tnum">{fmtMoney(payslip.tax + payslip.eobi + payslip.otherDeductions)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-2 border-black px-3 py-2">
        <p className="text-[11px] font-extrabold uppercase tracking-widest">Net Payable</p>
        <p className="text-right">
          <span className="font-mono text-[15px] font-extrabold tnum">Rs {fmtMoney(payslip.net)}</span>
          <span className="block text-[8.5px] text-black/60">{pkrInWords(payslip.net)}</span>
        </p>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-5 text-[9.5px] text-black/75">
        <p><span className="text-black/50">Tax (u/s 149):</span> <span className="font-mono">{fmtMoney(payslip.tax)}</span></p>
        <p><span className="text-black/50">EOBI:</span> <span className="font-mono">{fmtMoney(payslip.eobi)}</span></p>
        <p><span className="text-black/50">Pay status:</span> <span className="font-mono font-semibold uppercase">{payslip.status}</span></p>
        {payslip.payDate && <p><span className="text-black/50">Paid on:</span> <span className="font-mono">{fmtDocDate(payslip.payDate)}</span></p>}
      </div>

      <div className="mt-8 grid grid-cols-2 gap-8 text-center">
        <div>
          <div className="h-8 border-b border-black/70" />
          <p className="mt-1 text-[8.5px] uppercase tracking-widest text-black/70">Received By (Employee)</p>
        </div>
        <div>
          <div className="h-8 border-b border-black/70" />
          <p className="mt-1 text-[8.5px] uppercase tracking-widest text-black/70">Accounts Officer</p>
        </div>
      </div>

      <DocFooter note="This salary slip is computer-generated from the PHINE-ERP payroll ledger and is valid without manual signature when verified against payroll run records. Statutory deductions: Income Tax u/s 149 (Income Tax Ordinance 2001) and EOBI as per registered rates." />
    </div>
  );
}

/* ==================================================================== */
/* VOUCHER (journal print)                                               */
/* ==================================================================== */

export interface VoucherDocData {
  voucherNo: string;
  type: string;
  date: string;
  narration: string;
  paymentMode: string;
  reference: string | null;
  amount: number;
  status: string;
  createdBy: string;
  approvedBy: string | null;
  hash: string;
  prevHash: string | null;
  partyName: string | null;
  lines: { account: { code: string; name: string }; debit: number; credit: number; narration: string | null }[];
}

export function VoucherPrintBody({ open, voucher }: { open: boolean; voucher: VoucherDocData }) {
  const entity = usePrintEntity(open);
  const qr = useQrDataUrl(entity ? `VOUCHER:${voucher.voucherNo}:${voucher.hash.slice(0, 16)}` : null);
  if (!entity) return <LoadingDoc />;

  const dr = voucher.lines.reduce((s, l) => s + l.debit, 0);
  const cr = voucher.lines.reduce((s, l) => s + l.credit, 0);
  const typeLabel = voucher.type === "RECEIPT" ? "RECEIPT VOUCHER"
    : voucher.type === "PAYMENT" ? "PAYMENT VOUCHER"
    : voucher.type === "CONTRA" ? "CONTRA VOUCHER" : "JOURNAL VOUCHER";

  return (
    <div>
      <DocHeader entity={entity} docTitle={typeLabel} docNo={voucher.voucherNo} />

      <div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-1 text-[10.5px]">
        <p><span className="text-black/60">Date:</span> <span className="font-mono font-semibold">{fmtDocDate(voucher.date)}</span></p>
        <p><span className="text-black/60">Mode:</span> <span className="font-mono">{voucher.paymentMode}</span></p>
        <p><span className="text-black/60">Party:</span> {voucher.partyName ?? "—"}</p>
        <p><span className="text-black/60">Reference:</span> <span className="font-mono">{voucher.reference ?? "—"}</span></p>
        <p className="col-span-2"><span className="text-black/60">Narration:</span> {voucher.narration}</p>
      </div>

      <table className="mt-3 w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <th className="border border-black/60 bg-black/[0.04] px-2 py-1 text-left font-bold uppercase tracking-wider">Code</th>
            <th className="border border-black/60 bg-black/[0.04] px-2 py-1 text-left font-bold uppercase tracking-wider">Account</th>
            <th className="w-24 border border-black/60 bg-black/[0.04] px-2 py-1 text-right font-bold uppercase tracking-wider">Debit (PKR)</th>
            <th className="w-24 border border-black/60 bg-black/[0.04] px-2 py-1 text-right font-bold uppercase tracking-wider">Credit (PKR)</th>
          </tr>
        </thead>
        <tbody>
          {voucher.lines.map((l, i) => (
            <tr key={`${l.account.code}-${i}`}>
              <td className="border border-black/40 px-2 py-1 font-mono">{l.account.code}</td>
              <td className="border border-black/40 px-2 py-1">
                {l.account.name}
                {l.narration ? <span className="block text-[8.5px] text-black/55">{l.narration}</span> : null}
              </td>
              <td className="border border-black/40 px-2 py-1 text-right font-mono tnum">{l.debit ? fmtMoney(l.debit) : "—"}</td>
              <td className="border border-black/40 px-2 py-1 text-right font-mono tnum">{l.credit ? fmtMoney(l.credit) : "—"}</td>
            </tr>
          ))}
          <tr>
            <td className="border border-black bg-black/[0.06] px-2 py-1 font-extrabold uppercase" colSpan={2}>Totals</td>
            <td className="border border-black bg-black/[0.06] px-2 py-1 text-right font-mono font-extrabold tnum">{fmtMoney(dr)}</td>
            <td className="border border-black bg-black/[0.06] px-2 py-1 text-right font-mono font-extrabold tnum">{fmtMoney(cr)}</td>
          </tr>
        </tbody>
      </table>

      <div className="mt-2 flex items-center justify-between text-[9.5px] text-black/75">
        <p><span className="text-black/50">Prepared by:</span> <span className="font-semibold">{voucher.createdBy}</span></p>
        <p><span className="text-black/50">Approved by:</span> <span className="font-semibold">{voucher.approvedBy ?? "PENDING"}</span></p>
        <p><span className="text-black/50">Status:</span> <span className="font-mono font-semibold uppercase">{voucher.status}</span></p>
      </div>

      <div className="mt-2 flex items-start justify-between gap-4 border border-black/30 bg-black/[0.03] px-3 py-2">
        <div className="min-w-0">
          <p className="text-[8px] font-bold uppercase tracking-widest text-black/60">Hash-chain integrity (SHA-256)</p>
          <p className="mt-0.5 truncate font-mono text-[8.5px] text-black/80">HASH {voucher.hash}</p>
          <p className="truncate font-mono text-[8.5px] text-black/50">PREV {voucher.prevHash ?? "GENESIS"}</p>
        </div>
        {qr && (
          <div className="flex shrink-0 flex-col items-center">
            <img src={qr} alt="Voucher audit QR code" className="h-16 w-16" />
            <p className="mt-0.5 text-[6.5px] uppercase tracking-widest text-black/50">Audit ref</p>
          </div>
        )}
      </div>

      <DocFooter note="Double-entry voucher: total debits equal total credits. This document is part of an append-only, SHA-256 hash-chained ledger — any alteration breaks the chain and is flagged by the audit trail. Generated by PHINE-ERP." />
    </div>
  );
}

/* ==================================================================== */
/* STUDENT FEE STATEMENT (ledger extract)                                */
/* ==================================================================== */

export interface StatementDocData {
  student: {
    name: string;
    rollNo: string;
    fatherName: string;
    program: string;
    className: string | null;
    guardianPhone: string | null;
    status: string;
    admissionDate: string | null;
  };
  challans: {
    challanNo: string;
    month: number;
    year: number;
    totalAmount: number;
    paidAmount: number;
    dueDate: string | null;
    status: string;
  }[];
  deposits: { amount: number; refundedAmount: number; status: string; receivedDate: string }[];
  totals: { billed: number; paid: number; outstanding: number; depositHeld: number };
}

const DOC_MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

export function StatementPrintBody({ open, data }: { open: boolean; data: StatementDocData }) {
  const entity = usePrintEntity(open);
  if (!entity) return <LoadingDoc />;

  const sorted = [...data.challans].sort((a, b) => a.year - b.year || a.month - b.month);
  const period = sorted.length
    ? `${DOC_MONTHS[sorted[0].month - 1] ?? ""} ${sorted[0].year} — ${DOC_MONTHS[sorted[sorted.length - 1].month - 1] ?? ""} ${sorted[sorted.length - 1].year}`
    : "No billing history";
  const depositHeld = data.deposits.reduce((s, d) => s + (d.amount - d.refundedAmount), 0);
  const generated = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  return (
    <div>
      <DocHeader
        entity={entity}
        docTitle="FEE STATEMENT"
        docNo={data.student.rollNo}
      />

      <div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-1 text-[10.5px]">
        <p><span className="text-black/60">Student:</span> <span className="font-semibold">{data.student.name}</span></p>
        <p><span className="text-black/60">Roll No:</span> <span className="font-mono font-semibold">{data.student.rollNo}</span></p>
        <p><span className="text-black/60">Father Name:</span> {data.student.fatherName}</p>
        <p><span className="text-black/60">Program:</span> {data.student.program}{data.student.className ? ` · ${data.student.className}` : ""}</p>
        <p><span className="text-black/60">Guardian Phone:</span> <span className="font-mono">{data.student.guardianPhone ?? "—"}</span></p>
        <p><span className="text-black/60">Status:</span> <span className="font-mono font-semibold uppercase">{data.student.status}</span></p>
      </div>

      <div className="mt-2 flex items-center justify-between rounded-sm border border-black/30 bg-black/[0.03] px-3 py-1.5 text-[10px]">
        <p><span className="text-black/60">Statement period:</span> <span className="font-semibold">{period}</span></p>
        <p className="font-mono text-black/60">Generated {generated}</p>
      </div>

      <table className="mt-3 w-full border-collapse text-[10px]">
        <thead>
          <tr>
            <th className="border border-black/60 bg-black/[0.04] px-2 py-1 text-left font-bold uppercase tracking-wider">Challan No</th>
            <th className="border border-black/60 bg-black/[0.04] px-2 py-1 text-left font-bold uppercase tracking-wider">Month</th>
            <th className="border border-black/60 bg-black/[0.04] px-2 py-1 text-left font-bold uppercase tracking-wider">Due Date</th>
            <th className="w-20 border border-black/60 bg-black/[0.04] px-2 py-1 text-right font-bold uppercase tracking-wider">Billed</th>
            <th className="w-20 border border-black/60 bg-black/[0.04] px-2 py-1 text-right font-bold uppercase tracking-wider">Paid</th>
            <th className="w-20 border border-black/60 bg-black/[0.04] px-2 py-1 text-right font-bold uppercase tracking-wider">Balance</th>
            <th className="w-16 border border-black/60 bg-black/[0.04] px-2 py-1 text-center font-bold uppercase tracking-wider">Status</th>
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 && (
            <tr>
              <td className="border border-black/40 px-2 py-2 text-center text-black/50" colSpan={7}>No fee challans raised for this student yet.</td>
            </tr>
          )}
          {sorted.map((c) => (
            <tr key={c.challanNo}>
              <td className="border border-black/40 px-2 py-1 font-mono">{c.challanNo}</td>
              <td className="border border-black/40 px-2 py-1">{DOC_MONTHS[c.month - 1] ?? c.month} {c.year}</td>
              <td className="border border-black/40 px-2 py-1 font-mono">{fmtDocDate(c.dueDate)}</td>
              <td className="border border-black/40 px-2 py-1 text-right font-mono tnum">{fmtMoney(c.totalAmount)}</td>
              <td className="border border-black/40 px-2 py-1 text-right font-mono tnum">{fmtMoney(c.paidAmount)}</td>
              <td className="border border-black/40 px-2 py-1 text-right font-mono font-semibold tnum">{fmtMoney(c.totalAmount - c.paidAmount)}</td>
              <td className="border border-black/40 px-2 py-1 text-center font-mono text-[8.5px] font-bold uppercase">{c.status}</td>
            </tr>
          ))}
          <tr>
            <td className="border border-black bg-black/[0.06] px-2 py-1 font-extrabold uppercase" colSpan={3}>Totals</td>
            <td className="border border-black bg-black/[0.06] px-2 py-1 text-right font-mono font-extrabold tnum">{fmtMoney(data.totals.billed)}</td>
            <td className="border border-black bg-black/[0.06] px-2 py-1 text-right font-mono font-extrabold tnum">{fmtMoney(data.totals.paid)}</td>
            <td className="border border-black bg-black/[0.06] px-2 py-1 text-right font-mono font-extrabold tnum">{fmtMoney(data.totals.outstanding)}</td>
            <td className="border border-black bg-black/[0.06] px-2 py-1" />
          </tr>
        </tbody>
      </table>

      {/* Security deposits */}
      <div className="mt-3">
        <p className="border border-black bg-black/[0.06] px-2 py-1 text-[10px] font-extrabold uppercase tracking-widest">Security Deposits (liability — refundable)</p>
        <table className="w-full border-collapse text-[10px]">
          <tbody>
            {data.deposits.length === 0 && (
              <tr><td className="border border-black/40 px-2 py-1 text-black/50">No security deposits on record.</td><td className="w-24 border border-black/40 px-2 py-1 text-right font-mono tnum">0</td></tr>
            )}
            {data.deposits.map((d, i) => (
              <tr key={i}>
                <td className="border border-black/40 px-2 py-1">
                  Received {fmtDocDate(d.receivedDate)} · <span className="font-mono uppercase">{d.status.replace(/_/g, " ")}</span>
                </td>
                <td className="w-24 border border-black/40 px-2 py-1 text-right font-mono tnum">
                  {fmtMoney(d.amount - d.refundedAmount)} held
                </td>
              </tr>
            ))}
            <tr>
              <td className="border border-black bg-black/[0.06] px-2 py-1 font-bold uppercase">Total Held (balance-sheet liability)</td>
              <td className="border border-black bg-black/[0.06] px-2 py-1 text-right font-mono font-bold tnum">{fmtMoney(depositHeld)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Amount due banner */}
      <div className="mt-3 flex items-center justify-between border-2 border-black px-3 py-2">
        <p className="text-[11px] font-extrabold uppercase tracking-widest">Outstanding Dues</p>
        <p className="text-right">
          <span className="font-mono text-[15px] font-extrabold tnum">Rs {fmtMoney(data.totals.outstanding)}</span>
          <span className="block text-[8.5px] text-black/60">
            {data.totals.outstanding > 0 ? pkrInWords(data.totals.outstanding) : "No dues — account clear"}
          </span>
        </p>
      </div>

      <DocFooter note="This statement is a computer-generated extract of the student's fee ledger held by the accounts office. Amounts derive from the double-entry ledger of Pine Hills INAHS and reconcile to fee receipt vouchers on record. Security deposits are refundable liabilities, not income." />
    </div>
  );
}
