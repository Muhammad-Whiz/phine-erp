// ============================================================
// PHINE-ERP v2 — shared client foundation
// roles, theme tokens (MD command deck vs Account Office
// cream-white), formatting, category metadata, image resize.
// ============================================================

export type Role = "MD" | "ACCOUNT_OFFICE" | "PRINCIPAL";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface FeeItem {
  label: string;
  amount: number;
}

export interface IncomeEntry {
  id: string;
  tokenNo: string;
  studentName: string;
  studentPhoto: string | null;
  fatherName: string | null;
  program: string;
  semester: string;
  feeItemsJson: FeeItem[];
  totalAmount: number;
  note: string | null;
  createdBy: string;
  createdByEmail: string;
  stampedAt: string;
  editedOnce: boolean;
  createdAt: string;
  /** Account Office only: a single-use MD approval is ready to be spent */
  editApproved?: boolean;
  /** Account Office only: status of the latest edit request it filed */
  myRequestStatus?: string | null;
}

export interface ExpenseEntry {
  id: string;
  category: string;
  itemName: string;
  amount: number;
  note: string | null;
  spentOn: string;
  createdBy: string;
  createdByEmail: string;
  stampedAt: string;
  editedOnce: boolean;
  createdAt: string;
  /** Account Office only: a single-use MD approval is ready to be spent */
  editApproved?: boolean;
  /** Account Office only: status of the latest edit request it filed */
  myRequestStatus?: string | null;
}

// ---------------- edit governance ----------------

export interface EditRequestRow {
  id: string;
  targetType: "INCOME" | "EXPENSE";
  targetId: string;
  targetLabel: string;
  requestedByName: string;
  requestedByEmail: string;
  note: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "USED";
  resolvedBy: string | null;
  resolvedAt: string | null;
  usedAt: string | null;
  createdAt: string;
}

// ---------------- media ----------------

export interface PlayingVideo {
  id: string;
  title: string;
  /** optional YouTube mix/playlist id (e.g. RDoPjyOC4xMTQ) — plays the whole radio queue */
  list?: string;
}

export interface Stats {
  incomeTotal: number;
  expenseTotal: number;
  net: number;
  incomeMonth: number;
  expenseMonth: number;
  incomeCount: number;
  expenseCount: number;
  /** 14-day daily sums (oldest → newest) for the KPI sparklines */
  incomeSeries: number[];
  expenseSeries: number[];
  byCategory: { category: string; total: number; count: number }[];
  /** income aggregated by fee-item label — tuition fee pinned first, then by size */
  incomeByFeeItem: { label: string; total: number; count: number }[];
  recentIncome: IncomeEntry[];
  recentExpense: ExpenseEntry[];
  generatedAt: string;
}

// ---------------- formatting ----------------

export function fmtPKR(n: number): string {
  return "Rs " + Math.round(n).toLocaleString("en-PK");
}

export function fmtStamp(iso: string): string {
  const d = new Date(iso);
  return (
    d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) +
    " · " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
  );
}

export function fmtStampFull(iso: string): string {
  const d = new Date(iso);
  return (
    d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) +
    " · " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })
  );
}

// ---------------- out-going heads ----------------

export interface CategoryMeta {
  key: string;
  label: string;
  short: string;
  desc: string;
  suggestions: string[];
  mdTint: string; // icon chip classes on MD theme
  aoTint: string; // icon chip classes on AO theme
}

export const CATEGORIES: CategoryMeta[] = [
  {
    key: "FOOD_TEA",
    label: "Food, Drinks & Tea",
    short: "Food & Tea",
    desc: "Tea, meals and refreshments for staff & guests",
    suggestions: ["Tea", "Lunch", "Dinner", "Refreshment", "Snacks", "Biscuits", "Water"],
    mdTint: "bg-amber-500/10 text-amber-300 border-amber-500/25",
    aoTint: "bg-orange-50 text-orange-600 border-orange-100",
  },
  {
    key: "MISCELLANEOUS",
    label: "Miscellaneous",
    short: "Misc.",
    desc: "Anything that fits nowhere else — name it yourself",
    suggestions: [],
    mdTint: "bg-violet-500/10 text-violet-300 border-violet-500/25",
    aoTint: "bg-violet-50 text-violet-600 border-violet-100",
  },
  {
    key: "FUEL",
    label: "Fuel",
    short: "Fuel",
    desc: "Car, generator & grass cutting machine",
    suggestions: ["Car Petrol", "Generator Diesel/Petrol", "Grass Cutting Machine", "Bike Petrol", "Tractor Diesel"],
    mdTint: "bg-rose-500/10 text-rose-300 border-rose-500/25",
    aoTint: "bg-rose-50 text-rose-600 border-rose-100",
  },
  {
    key: "MAINTENANCE",
    label: "Maintenance",
    short: "Maintenance",
    desc: "Repairs & upkeep — type the exact work name",
    suggestions: ["Electricity Work", "Plumbing", "Internet Repair", "AC Service", "Painting", "Carpenter"],
    mdTint: "bg-cyan-500/10 text-cyan-300 border-cyan-500/25",
    aoTint: "bg-cyan-50 text-cyan-700 border-cyan-100",
  },
  {
    key: "SALARY",
    label: "Salary",
    short: "Salary",
    desc: "Every salary paid — person name & amount",
    suggestions: [],
    mdTint: "bg-emerald-500/10 text-emerald-300 border-emerald-500/25",
    aoTint: "bg-emerald-50 text-emerald-700 border-emerald-100",
  },
  {
    key: "BILLS",
    label: "Bills",
    short: "Bills",
    desc: "Gas, electricity, internet, tax & other utilities",
    suggestions: ["Electricity Bill", "Sui Gas Bill", "Internet Bill", "Water Bill", "Telephone Bill", "Tax"],
    mdTint: "bg-yellow-500/10 text-yellow-300 border-yellow-500/25",
    aoTint: "bg-yellow-50 text-yellow-700 border-yellow-100",
  },
];

export function categoryMeta(key: string): CategoryMeta {
  return CATEGORIES.find((c) => c.key === key) || CATEGORIES[1];
}

// ---------------- programs & semesters ----------------

export const PROGRAMS = [
  "BS Nursing (Generic)",
  "Post-RN BSN",
  "CNA",
  "LHV",
  "Community Midwifery",
  "Nursing Assistant",
  "Anesthesia",
  "Pharm B (Pharmacy)",
  "Allied Health Sciences",
  "BS Radiology Technology",
  "BS Surgical Technology",
  "Fine Arts",
  "Other",
];

export const SEMESTERS = [
  "Semester 1",
  "Semester 2",
  "Semester 3",
  "Semester 4",
  "Semester 5",
  "Semester 6",
  "Semester 7",
  "Semester 8",
  "Final Year",
  "N/A",
];

export const FEE_SUGGESTIONS = [
  "Tuition Fee",
  "Admission Fee",
  "Registration Fee",
  "Exam Fee",
  "Library Fee",
  "Lab Fee",
  "Transport Fee",
  "Hostel Fee",
  "Annual Charges",
  "Uniform",
];

// ---------------- theme tokens ----------------

export interface ThemeTokens {
  dark: boolean;
  page: string;
  textMain: string;
  textSub: string;
  textFaint: string;
  card: string;
  hoverCard: string;
  accentBtn: string;
  subtleBtn: string;
  iconGhostBtn: string;
  dangerBtn: string;
  input: string;
  selectTrigger: string;
  chip: string;
  statValue: string;
  lockChip: string;
  panel: string; // modal panel
  scrollbar: string;
  divider: string;
  navActive: string;
  navIdle: string;
}

export const MD_THEME: ThemeTokens = {
  dark: true,
  page: "gold-aurora bg-[#0a0b0d] text-amber-50",
  textMain: "text-amber-50",
  textSub: "text-amber-100/60",
  textFaint: "text-amber-100/35",
  card:
    "rounded-[1.4rem] border border-amber-500/[0.16] bg-white/[0.035] backdrop-blur-md md-glow-card shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]",
  hoverCard: "hover:border-amber-500/45 hover:shadow-[0_0_44px_-10px_rgba(240,165,0,0.28)]",
  accentBtn:
    "bg-gradient-to-b from-amber-300 to-amber-500 text-black font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_10px_30px_-10px_rgba(240,165,0,0.55)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_0_38px_rgba(240,165,0,0.4)] hover:brightness-105",
  subtleBtn:
    "border border-amber-500/25 bg-amber-500/[0.06] text-amber-200 hover:bg-amber-500/[0.14] hover:border-amber-500/45",
  iconGhostBtn: "text-amber-200/60 hover:text-amber-200 hover:bg-amber-500/10",
  dangerBtn: "border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20",
  input:
    "rounded-xl border border-amber-500/20 bg-black/50 text-amber-50 placeholder:text-amber-100/25 focus:border-amber-400/60 focus:shadow-[0_0_18px_rgba(240,165,0,0.18)]",
  selectTrigger: "rounded-xl border-amber-500/20 bg-black/50 text-amber-50",
  chip: "border border-amber-500/25 bg-amber-500/[0.08] text-amber-200",
  statValue: "gold-text font-display font-bold tnum tracking-[-0.01em]",
  lockChip: "border border-amber-500/30 bg-amber-500/10 text-amber-300",
  panel:
    "rounded-[1.6rem] border border-amber-500/25 bg-[#12100a]/95 backdrop-blur-2xl shadow-[0_30px_90px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(240,165,0,0.12)]",
  scrollbar: "nice-scroll",
  divider: "bg-amber-500/10",
  navActive:
    "bg-gradient-to-r from-amber-500/[0.17] to-amber-500/[0.05] text-amber-200 border border-amber-500/40 shadow-[inset_0_1px_0_rgba(240,165,0,0.14)]",
  navIdle: "text-amber-100/45 hover:text-amber-100 hover:bg-white/[0.04] border border-transparent",
};

export const AO_THEME: ThemeTokens = {
  dark: false,
  page: "ao-canvas lv-monogram-red text-[#1d1d1f]",
  textMain: "text-[#17171a]",
  textSub: "text-[#5f5f66]",
  textFaint: "text-[#a3a3ab]",
  card:
    "rounded-[1.6rem] bg-white border border-black/[0.055] shadow-[0_2px_14px_rgba(150,20,40,0.05),0_18px_44px_-22px_rgba(150,20,40,0.14)] hover:shadow-[0_14px_42px_-18px_rgba(150,20,40,0.22)]",
  hoverCard: "hover:-translate-y-0.5",
  accentBtn:
    "btn-kfc text-white font-semibold rounded-full",
  subtleBtn:
    "bg-white text-[#1d1d1f] border border-black/[0.07] rounded-full hover:bg-[#fff2f4] hover:border-[#e4002b]/30 font-medium shadow-sm",
  iconGhostBtn: "text-[#86868b] hover:text-[#c40024] hover:bg-[#e4002b]/[0.06] rounded-full",
  dangerBtn: "bg-red-50 text-[#c40024] rounded-full hover:bg-red-100 border border-red-200/60",
  input:
    "rounded-2xl bg-white border border-black/[0.07] text-[#1d1d1f] placeholder:text-[#aeaeb2] focus:border-[#e4002b]/55 focus:ring-4 focus:ring-[#e4002b]/[0.09] shadow-sm",
  selectTrigger: "rounded-2xl bg-white border border-black/[0.07] text-[#1d1d1f]",
  chip: "bg-white text-[#6e6e73] rounded-full border border-black/[0.05]",
  statValue: "text-[#17171a] font-display font-bold tnum tracking-[-0.01em]",
  lockChip: "bg-amber-50 text-amber-700 rounded-full border border-amber-200/70",
  panel:
    "rounded-[2rem] bg-white shadow-[0_30px_90px_rgba(150,20,40,0.22)]",
  scrollbar: "nice-scroll-light",
  divider: "bg-black/[0.06]",
  navActive: "bg-[#e4002b]/[0.07] text-[#c40024] font-semibold border border-[#e4002b]/20",
  navIdle: "text-[#86868b] hover:text-[#1d1d1f] hover:bg-black/[0.04]",
};

export const KITTU_THEME: ThemeTokens = {
  dark: false,
  page: "kittu-canvas text-[#2b2140]",
  textMain: "text-[#2b2140]",
  textSub: "text-[#6b5f8c]",
  textFaint: "text-[#a79ec4]",
  card:
    "rounded-[1.6rem] bg-white/85 backdrop-blur-md border border-[#fbd9ea] shadow-[0_2px_14px_rgba(236,72,153,0.06),0_18px_44px_-22px_rgba(236,72,153,0.18)] hover:shadow-[0_14px_42px_-18px_rgba(236,72,153,0.28)]",
  hoverCard: "hover:-translate-y-0.5",
  accentBtn:
    "kittu-btn text-white font-semibold rounded-full",
  subtleBtn:
    "bg-white text-[#4c3d78] border border-[#fbd9ea] rounded-full hover:bg-[#fff0f6] hover:border-[#f9a8d4]/80 font-medium shadow-sm",
  iconGhostBtn: "text-[#b08ac2] hover:text-[#ec4899] hover:bg-[#ec4899]/[0.07] rounded-full",
  dangerBtn: "bg-rose-50 text-rose-600 rounded-full hover:bg-rose-100 border border-rose-200/60",
  input:
    "rounded-2xl bg-white border border-[#fbd9ea] text-[#2b2140] placeholder:text-[#c0aee0] focus:border-[#f472b6]/60 focus:ring-4 focus:ring-[#f472b6]/[0.12] shadow-sm",
  selectTrigger: "rounded-2xl bg-white border border-[#fbd9ea] text-[#2b2140]",
  chip: "bg-white text-[#6b5f8c] rounded-full border border-[#fbd9ea]",
  statValue: "kittu-gradient-text font-display font-bold tnum tracking-[-0.01em]",
  lockChip: "bg-amber-50 text-amber-700 rounded-full border border-amber-200/70",
  panel:
    "rounded-[1.8rem] border border-[#fbd9ea] bg-white/95 backdrop-blur-2xl shadow-[0_30px_90px_rgba(236,72,153,0.22)]",
  scrollbar: "nice-scroll-light",
  divider: "bg-[#fbd9ea]",
  navActive:
    "bg-gradient-to-r from-[#ec4899]/[0.14] to-[#f472b6]/[0.09] text-[#db2777] font-semibold border border-[#f9a8d4]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]",
  navIdle: "text-[#8d80b3] hover:text-[#db2777] hover:bg-white/70",
};

export function themeFor(role: Role): ThemeTokens {
  // The Principal — Kittu's Observatory — gets her own joyful
  // pastel canvas: violet and pink, mascots and sparkles. Same
  // house, same grace, but every pen is taken away.
  return role === "MD" ? MD_THEME : role === "PRINCIPAL" ? KITTU_THEME : AO_THEME;
}

// ---------------- client image resize (optional student photo) ----------------

export async function resizeImageToDataUrl(file: File, max = 480, quality = 0.78): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}

// ---------------- api helper ----------------

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers || {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return data;
}

// ---------------- eternal vault seal toast ----------------
// every write is permanent server-side storage; this announces it

export function vaultSeal(msg: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("ph-vault-seal", { detail: { msg } }));
}
