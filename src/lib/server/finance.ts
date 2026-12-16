// ============================================================
// PINEHILLS finance core — rounding, tax (u/s 149), EOBI,
// depreciation (SLM/WDV), PKR formatting. All rates are read
// from the database (TaxSlab / Setting) — never hardcoded.
// ============================================================

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export const PKR_MAJOR_UNITS = ["", "Thousand", "Million", "Billion", "Trillion"];

/** Format PKR for display: Rs 1,234,567.00 */
export function formatPKR(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "Rs 0";
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString("en-PK", {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${n < 0 ? "-" : ""}Rs ${formatted}`;
}

/** Compact format for KPI cards: Rs 1.25M */
export function formatPKRCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "Rs 0";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}Rs ${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}Rs ${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 100_000) return `${sign}Rs ${(abs / 100_000).toFixed(1)} lac`;
  if (abs >= 1_000) return `${sign}Rs ${(abs / 1_000).toFixed(1)}K`;
  return `${sign}Rs ${abs.toLocaleString("en-PK")}`;
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ` ${ONES[o]}` : ""}`;
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return `${h ? `${ONES[h]} Hundred${rest ? " " : ""}` : ""}${rest ? twoDigits(rest) : ""}`;
}

/** Amount in words (PKR, Pakistani numbering: crore / lac). */
export function amountInWords(amount: number): string {
  const n = Math.floor(Math.abs(amount));
  if (n === 0) return "Zero Rupees Only";
  const crore = Math.floor(n / 10_000_000);
  const lac = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const rest = n % 1_000;
  const parts: string[] = [];
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lac) parts.push(`${threeDigits(lac)} Lac`);
  if (thousand) parts.push(`${threeDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `${parts.join(" ")} Rupees Only`;
}

// ------------------------------------------------------------
// Income tax u/s 149 — progressive slab engine.
// slabs come from DB (TaxSlab, section=149), sorted by minIncome.
// Each slab: minIncome, maxIncome (null=∞), rate (%), fixedAmount.
// Tax = fixedAmount + rate% of (taxable - minIncome).
// ------------------------------------------------------------

export interface SlabRow {
  minIncome: number;
  maxIncome: number | null;
  rate: number;
  fixedAmount: number;
}

export function taxFromSlabs(
  annualTaxable: number,
  slabs: SlabRow[]
): { tax: number; slab: SlabRow | null; breakdown: string } {
  if (slabs.length === 0) return { tax: 0, slab: null, breakdown: "No slabs configured" };
  const sorted = [...slabs].sort((a, b) => a.minIncome - b.minIncome);
  let applicable: SlabRow | null = null;
  for (const s of sorted) {
    if (annualTaxable > s.minIncome && (s.maxIncome === null || annualTaxable <= s.maxIncome)) {
      applicable = s;
    }
  }
  // Below the first non-zero slab (first slab is usually 0% starting at 0)
  if (!applicable) {
    const first = sorted[0];
    if (annualTaxable <= first.minIncome) return { tax: 0, slab: null, breakdown: "Below taxable threshold" };
    applicable = first;
  }
  const excess = Math.max(0, annualTaxable - applicable.minIncome);
  const tax = round2(applicable.fixedAmount + (excess * applicable.rate) / 100);
  return {
    tax,
    slab: applicable,
    breakdown: `Slab ${applicable.minIncome.toLocaleString()}–${applicable.maxIncome?.toLocaleString() ?? "∞"}: ${applicable.fixedAmount.toLocaleString()} + ${applicable.rate}% of excess`,
  };
}

/** Monthly payroll tax: project monthly → annual, compute, de-project. */
export function monthlyTaxFromAnnualSlabs(monthlyTaxable: number, slabs: SlabRow[]): number {
  const annual = monthlyTaxable * 12;
  const { tax } = taxFromSlabs(annual, slabs);
  return round2(tax / 12);
}

// ------------------------------------------------------------
// EOBI — contributions from Settings (insurable wage = min wage).
// Standard: employee 1%, employer 5% of minimum wage.
// ------------------------------------------------------------

export function eobiContribution(minimumWage: number, employeeRatePct: number, employerRatePct: number) {
  return {
    employee: round2((minimumWage * employeeRatePct) / 100),
    employer: round2((minimumWage * employerRatePct) / 100),
  };
}

// ------------------------------------------------------------
// Depreciation
// ------------------------------------------------------------

export function monthlyDepreciationSLM(cost: number, salvage: number, usefulLifeYears: number): number {
  if (usefulLifeYears <= 0) return 0;
  const annual = (cost - salvage) / usefulLifeYears;
  return round2(annual / 12);
}

export function monthlyDepreciationWDV(bookValue: number, ratePct: number): number {
  return round2((bookValue * ratePct) / 100 / 12);
}

export function periodKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const PAYMENT_MODES = ["CASH", "BANK", "CHEQUE", "ONLINE", "ADJUSTMENT"] as const;
export const VOUCHER_TYPES = ["RECEIPT", "PAYMENT", "JOURNAL", "CONTRA"] as const;
export const ACCOUNT_TYPES = ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"] as const;

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
