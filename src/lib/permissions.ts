// ============================================================
// PHINE-ERP — permission model v2 (client + server safe).
//
// HIERARCHY — the MD is the one above all. Every account is created
// by an authorized admin (MD → Institute Admin → Accounts Head →
// Accountant), never self-registered, never seeded.
//
// GRANTS — per module × per action. Stored on the User row as
// permissionsJson ({"vouchers":["VIEW","CREATE","EDIT"], ...}) by the
// MD. Role defaults apply when no explicit grant exists. The MD can
// NEVER be locked out of anything (hardcoded apex bypass).
//
// COMPAT — v1 stored plain "READ"/"WRITE"/"NONE" strings per module;
// they are transparently mapped to v2 action sets so existing rows
// keep working.
// ============================================================

export const MODULES = [
  "students",
  "programs",
  "fees",
  "vouchers",
  "expenses",
  "payroll",
  "deposits",
  "accounts",
  "assets",
  "bankrec",
  "reports",
  "audit",
  "compliance",
  "settings",
  "users",
] as const;

export type ModuleKey = (typeof MODULES)[number];

export const ACTIONS = ["VIEW", "CREATE", "EDIT", "DELETE", "APPROVE", "EXPORT", "PRINT"] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_LABELS: Record<Action, string> = {
  VIEW: "View",
  CREATE: "Create",
  EDIT: "Edit",
  DELETE: "Delete",
  APPROVE: "Approve",
  EXPORT: "Export",
  PRINT: "Print",
};

export const MODULE_LABELS: Record<ModuleKey, string> = {
  students: "Students",
  programs: "Programs & Syllabus",
  fees: "Fee Challans",
  vouchers: "Vouchers / Ledger",
  expenses: "Expenses & Bills",
  payroll: "Payroll & Staff",
  deposits: "Security Deposits",
  accounts: "Chart of Accounts",
  assets: "Fixed Assets",
  bankrec: "Bank Reconciliation",
  reports: "Reports & Board Packs",
  audit: "Audit Trail",
  compliance: "Compliance",
  settings: "Institute Settings",
  users: "User Management",
};

export const MODULE_DESCRIPTIONS: Record<ModuleKey, string> = {
  students: "Student profiles, enrollment and 360° records",
  programs: "Academic catalog, fee structure and syllabus",
  fees: "Challan issuance, payments and reminders",
  vouchers: "Double-entry vouchers, approval and reversal",
  expenses: "Vendor bills, renewals and expense payments",
  payroll: "Staff directory and salary runs",
  deposits: "Refundable security deposits and refunds",
  accounts: "Chart of accounts and ledgers",
  assets: "Fixed asset register and depreciation",
  bankrec: "Bank statement import and matching",
  reports: "Financial reports and AI board packs",
  audit: "Hash-chained audit trail",
  compliance: "Tax slabs, deposit interest and WHT",
  settings: "Institute profile, statutory rates, automation",
  users: "Create department accounts and grant access (MD)",
};

// ------------------------------------------------------------
// Role hierarchy — MD sits above everything. SUPER_ADMIN is the
// internal system/automation identity only (never login-able).
// ------------------------------------------------------------
export const ROLE_RANK: Record<string, number> = {
  MD: 100,
  SUPER_ADMIN: 95,
  INSTITUTE_ADMIN: 90,
  PRINCIPAL: 85,
  ACCOUNTS_HEAD: 80,
  APPROVER: 70,
  ACCOUNTANT: 60,
  HR: 60,
  AUDITOR: 50,
  TEACHER: 30,
  RECEPTIONIST: 20,
  STUDENT: 10,
  PARENT: 10,
};

export const ROLE_LABELS: Record<string, string> = {
  MD: "Managing Director",
  SUPER_ADMIN: "System",
  INSTITUTE_ADMIN: "Institute Admin",
  PRINCIPAL: "Principal",
  ACCOUNTS_HEAD: "Accounts Head",
  APPROVER: "Approver",
  ACCOUNTANT: "Accountant",
  HR: "HR / Payroll",
  AUDITOR: "Auditor",
  TEACHER: "Teacher",
  RECEPTIONIST: "Receptionist",
  STUDENT: "Student",
  PARENT: "Parent",
};

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  MD: "Above all — creates every account, grants every permission, sees everything. Cannot be created, only transferred.",
  SUPER_ADMIN: "Internal automation identity (no login)",
  INSTITUTE_ADMIN: "Full control of the institute — created by the MD",
  PRINCIPAL: "Read-and-download oversight of every register — can never write. Created by the MD only",
  ACCOUNTS_HEAD: "Owns the books: vouchers, approvals, reconciliation — created by MD or Institute Admin",
  APPROVER: "Approves vouchers, refunds and payroll — cannot create",
  ACCOUNTANT: "Creates vouchers, fees, bills and payroll drafts — cannot approve",
  HR: "Manages staff, payroll and deposits — created by MD or Institute Admin",
  AUDITOR: "Read-only oversight of every register, the audit trail and exports — created by MD",
  TEACHER: "Own classes, attendance and marks — created by Institute Admin",
  RECEPTIONIST: "Creates student profiles and fee receipts — created by Institute Admin",
  STUDENT: "Views own profile, fees and results",
  PARENT: "Views the child's profile, fees and results",
};

/** Roles that can be granted to real login accounts (SUPER_ADMIN excluded). */
export const ASSIGNABLE_ROLES = [
  "INSTITUTE_ADMIN", "PRINCIPAL", "ACCOUNTS_HEAD", "APPROVER", "ACCOUNTANT",
  "HR", "AUDITOR", "TEACHER", "RECEPTIONIST", "STUDENT", "PARENT",
] as const;

export const VALID_ROLES = ["MD", ...ASSIGNABLE_ROLES];

// ------------------------------------------------------------
// Who may create which role — MD is the only apex creator. There is
// exactly ONE MD per institute; transfer (not creation) is the only path.
// ------------------------------------------------------------
export const CREATOR_RULES: Record<string, string[]> = {
  MD: [...ASSIGNABLE_ROLES],
  INSTITUTE_ADMIN: ["ACCOUNTS_HEAD", "APPROVER", "ACCOUNTANT", "HR", "AUDITOR", "TEACHER", "RECEPTIONIST"],
  ACCOUNTS_HEAD: ["ACCOUNTANT"],
};

export function canCreateRole(actorRole: string, targetRole: string): boolean {
  if (actorRole === "MD") return targetRole !== "MD" && targetRole !== "SUPER_ADMIN";
  return (CREATOR_RULES[actorRole] ?? []).includes(targetRole);
}

// ------------------------------------------------------------
// Role default grants — action sets per module. Kept intentionally
// explicit so an auditor can read the whole security posture here.
// ------------------------------------------------------------
type Grant = readonly Action[];
type RoleMatrix = Partial<Record<ModuleKey, Grant>>;

const FULL: readonly Action[] = ACTIONS;
const RW: readonly Action[] = ["VIEW", "CREATE", "EDIT", "EXPORT", "PRINT"];
const RW_DEL: readonly Action[] = [...RW, "DELETE"];
const RO: readonly Action[] = ["VIEW", "EXPORT", "PRINT"];
const VIEW_ONLY: readonly Action[] = ["VIEW"];
const NONE: readonly Action[] = [];

const FINANCE_RW: ModuleKey[] = ["fees", "vouchers", "expenses", "payroll", "deposits", "accounts", "assets", "bankrec"];
const READ_EVERYTHING: ModuleKey[] = MODULES.filter((m) => !["users", "settings"].includes(m)) as ModuleKey[];

function financeMatrix(grant: Grant, viewOnly: ModuleKey[] = []): RoleMatrix {
  const m: RoleMatrix = {};
  for (const mod of MODULES) m[mod] = viewOnly.includes(mod) ? VIEW_ONLY : NONE;
  for (const mod of FINANCE_RW) m[mod] = viewOnly.includes(mod) ? VIEW_ONLY : grant;
  return m;
}

const ROLE_DEFAULTS: Record<string, RoleMatrix> = {
  MD: {},
  SUPER_ADMIN: {},

  INSTITUTE_ADMIN: {
    students: RW_DEL, programs: RW_DEL, fees: FULL, vouchers: FULL, expenses: FULL,
    payroll: FULL, deposits: FULL, accounts: FULL, assets: FULL, bankrec: FULL,
    reports: FULL, audit: RO, compliance: RW, settings: FULL, users: ["VIEW", "CREATE", "EDIT"],
  },

  // Principal — sees and downloads everything, writes nothing. Ever.
  PRINCIPAL: {
    ...Object.fromEntries(READ_EVERYTHING.map((m) => [m, RO])),
    settings: VIEW_ONLY, users: VIEW_ONLY,
  } as RoleMatrix,

  ACCOUNTS_HEAD: {
    ...financeMatrix(FULL),
    students: VIEW_ONLY, programs: VIEW_ONLY,
    reports: FULL, audit: RO, compliance: RW, settings: ["VIEW", "EDIT", "EXPORT"],
    users: ["VIEW", "CREATE"],
  },

  APPROVER: {
    ...financeMatrix(["VIEW", "APPROVE", "EXPORT", "PRINT"]),
    students: VIEW_ONLY, programs: VIEW_ONLY,
    reports: RO, audit: RO, compliance: VIEW_ONLY, settings: NONE, users: NONE,
  },

  ACCOUNTANT: {
    ...financeMatrix(RW),
    students: VIEW_ONLY, programs: VIEW_ONLY,
    reports: RO, audit: VIEW_ONLY, compliance: VIEW_ONLY, settings: VIEW_ONLY, users: NONE,
  },

  HR: {
    ...financeMatrix(RW, ["fees", "vouchers", "expenses", "accounts", "assets", "bankrec"]),
    students: VIEW_ONLY, programs: NONE,
    reports: RO, audit: VIEW_ONLY, compliance: VIEW_ONLY, settings: VIEW_ONLY, users: NONE,
  },

  AUDITOR: {
    ...Object.fromEntries(READ_EVERYTHING.map((m) => [m, RO])),
    settings: VIEW_ONLY, users: VIEW_ONLY,
  } as RoleMatrix,

  TEACHER: {
    students: VIEW_ONLY, programs: VIEW_ONLY,
    fees: NONE, vouchers: NONE, expenses: NONE, payroll: NONE, deposits: NONE,
    accounts: NONE, assets: NONE, bankrec: NONE, reports: NONE, audit: NONE,
    compliance: NONE, settings: NONE, users: NONE,
  },

  RECEPTIONIST: {
    students: ["VIEW", "CREATE", "EDIT", "EXPORT", "PRINT"], programs: VIEW_ONLY,
    fees: ["VIEW", "CREATE", "EDIT", "PRINT"],
    vouchers: NONE, expenses: NONE, payroll: NONE, deposits: NONE,
    accounts: NONE, assets: NONE, bankrec: NONE, reports: NONE, audit: NONE,
    compliance: NONE, settings: NONE, users: NONE,
  },

  STUDENT: {
    students: VIEW_ONLY,
  } as RoleMatrix,

  PARENT: {
    students: VIEW_ONLY,
  } as RoleMatrix,
};

// ------------------------------------------------------------
// permissionsJson parsing — supports v2 (action arrays / "ALL") and
// legacy v1 ("READ" | "WRITE" | "NONE" strings).
// ------------------------------------------------------------
export type PermissionsJson = Record<string, string | string[]>;

export function parsePermissions(raw: string | null | undefined): PermissionsJson | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    return null;
  } catch {
    return null;
  }
}

function grantFromExplicit(entry: string | string[] | undefined): Grant {
  if (!entry) return NONE;
  if (Array.isArray(entry)) {
    const valid = entry.filter((a): a is Action => (ACTIONS as readonly string[]).includes(a));
    return valid.length ? valid : NONE;
  }
  if (entry === "ALL") return FULL;
  if (entry === "WRITE") return RW; // legacy v1
  if (entry === "READ") return RO; // legacy v1
  return NONE; // "NONE" or unknown
}

/** Every action the user effectively holds on a module. */
export function effectiveActions(
  role: string,
  permissions: PermissionsJson | null | undefined,
  module: ModuleKey
): readonly Action[] {
  if (role === "MD" || role === "SUPER_ADMIN") return FULL;
  const explicit = permissions?.[module];
  if (explicit !== undefined && explicit !== null) return grantFromExplicit(explicit);
  return ROLE_DEFAULTS[role]?.[module] ?? NONE;
}

export function canAction(
  role: string,
  permissions: PermissionsJson | null | undefined,
  module: ModuleKey,
  action: Action
): boolean {
  return effectiveActions(role, permissions, module).includes(action);
}

// ------------------------------------------------------------
// Legacy compat — existing call sites use can(role, perms, module, "READ"|"WRITE").
// READ → VIEW · WRITE → CREATE or EDIT. New code should use canAction().
// ------------------------------------------------------------
export type AccessLevel = "READ" | "WRITE";

export function can(
  role: string,
  permissions: PermissionsJson | null | undefined,
  module: ModuleKey,
  level: AccessLevel
): boolean {
  if (level === "READ") return canAction(role, permissions, module, "VIEW");
  if (level === "WRITE") return canAction(role, permissions, module, "CREATE") || canAction(role, permissions, module, "EDIT");
  return false;
}

/** Role-accent theming for dashboards (subtle, professional). */
export const ROLE_ACCENTS: Record<string, string> = {
  MD: "cyan",
  INSTITUTE_ADMIN: "violet",
  PRINCIPAL: "violet",
  ACCOUNTS_HEAD: "amber",
  APPROVER: "cyan",
  ACCOUNTANT: "amber",
  HR: "rose",
  AUDITOR: "emerald",
  TEACHER: "blue",
  RECEPTIONIST: "emerald",
  STUDENT: "cyan",
  PARENT: "cyan",
};

export const DEPARTMENTS = [
  "ADMIN", "FINANCE", "ADMISSIONS", "ACADEMICS", "AUDIT", "IT", "EXAMINATION", "HR",
] as const;
