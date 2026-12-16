// One-shot codemod: API-layer permission guards for remaining routes.
// Each entry: [file, [before, after][]] — every "before" MUST match exactly once.
import { readFileSync, writeFileSync } from "fs";

const IMP_FULL =
  'import { getActingUser, getEntityId, clientIp, canAction, notPermitted, requireAuthUser } from "@/lib/server/session";';
const IMP_NO_IP =
  'import { getActingUser, getEntityId, canAction, notPermitted, requireAuthUser } from "@/lib/server/session";';

function viewGate(mod: string) {
  return `  const actor = await getActingUser(req);
  const authDenial = requireAuthUser(actor);
  if (authDenial) return authDenial;
  if (!canAction(actor, "${mod}", "VIEW")) return notPermitted("${mod}", "VIEW");`;
}
function writeGate(mod: string, action: string) {
  return `    const user = await getActingUser(req);
    if (!canAction(user, "${mod}", "${action}")) return notPermitted("${mod}", "${action}");`;
}

const jobs: [string, [string, string][]][] = [
  // ---------------- ASSETS ----------------
  [
    "src/app/api/assets/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET() {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("assets")}\n  const entityId = await getEntityId();`,
      ],
      [
        `  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const b = await req.json();`,
        `  try {\n${writeGate("assets", "CREATE")}\n    const entityId = await getEntityId();\n    const b = await req.json();`,
      ],
    ],
  ],
  [
    "src/app/api/assets/[id]/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `  try {\n    const { id } = await params;\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();`,
        `  try {\n    const { id } = await params;\n${writeGate("assets", "EDIT")}\n    const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- ACCOUNTS ----------------
  [
    "src/app/api/accounts/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET() {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("accounts")}\n  const entityId = await getEntityId();`,
      ],
      [
        `  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const body = await req.json();`,
        `  try {\n${writeGate("accounts", "CREATE")}\n    const entityId = await getEntityId();\n    const body = await req.json();`,
      ],
    ],
  ],
  [
    "src/app/api/accounts/[id]/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `  try {\n    const { id } = await params;\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();`,
        `  try {\n    const { id } = await params;\n${writeGate("accounts", "EDIT")}\n    const entityId = await getEntityId();`,
      ],
      [
        `export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {\n  try {\n    const { id } = await params;\n    const user = await getActingUser(req);`,
        `export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {\n  try {\n    const { id } = await params;\n${writeGate("accounts", "DELETE")}`,
      ],
    ],
  ],
  [
    "src/app/api/accounts/[id]/ledger/route.ts",
    [
      ['import { getEntityId } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {\n  const { id } = await params;\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {\n  const { id } = await params;\n${viewGate("accounts")}\n  const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- EXPENSES FAMILY ----------------
  [
    "src/app/api/bills/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET(req: Request) {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("expenses")}\n  const entityId = await getEntityId();`,
      ],
      [
        `  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const b = await req.json();`,
        `  try {\n${writeGate("expenses", "CREATE")}\n    const entityId = await getEntityId();\n    const b = await req.json();`,
      ],
    ],
  ],
  [
    "src/app/api/bills/[id]/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `  try {\n    const { id } = await params;\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();`,
        `  try {\n    const { id } = await params;\n${writeGate("expenses", "EDIT")}\n    const entityId = await getEntityId();`,
      ],
    ],
  ],
  [
    "src/app/api/vendors/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET() {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("expenses")}\n  const entityId = await getEntityId();`,
      ],
      [
        `  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const b = await req.json();`,
        `  try {\n${writeGate("expenses", "CREATE")}\n    const entityId = await getEntityId();\n    const b = await req.json();`,
      ],
    ],
  ],
  [
    "src/app/api/renewals/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET() {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("expenses")}\n  const entityId = await getEntityId();`,
      ],
      [
        `  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const b = await req.json();`,
        `  try {\n${writeGate("expenses", "CREATE")}\n    const entityId = await getEntityId();\n    const b = await req.json();`,
      ],
    ],
  ],
  [
    "src/app/api/renewals/[id]/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `  try {\n    const { id } = await params;\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();`,
        `  try {\n    const { id } = await params;\n${writeGate("expenses", "EDIT")}\n    const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- BANK REC ----------------
  [
    "src/app/api/bank-rec/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET(req: Request) {\n  try {\n    const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n  try {\n${viewGate("bankrec")}\n    const entityId = await getEntityId();`,
      ],
      [
        `export async function POST(req: Request) {\n  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const body = await req.json();`,
        `export async function POST(req: Request) {\n  try {\n${writeGate("bankrec", "CREATE")}\n    const entityId = await getEntityId();\n    const body = await req.json();`,
      ],
      [
        `export async function DELETE(req: Request) {\n  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();`,
        `export async function DELETE(req: Request) {\n  try {\n${writeGate("bankrec", "DELETE")}\n    const entityId = await getEntityId();`,
      ],
    ],
  ],
  [
    "src/app/api/bank-rec/lines/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function PATCH(req: Request) {\n  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const body = await req.json();\n    const action = String(body.action ?? "");`,
        `export async function PATCH(req: Request) {\n  try {\n${writeGate("bankrec", "EDIT")}\n    const entityId = await getEntityId();\n    const body = await req.json();\n    const action = String(body.action ?? "");`,
      ],
      [
        `export async function POST(req: Request) {\n  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const body = await req.json();\n    const statementId = String(body.statementId ?? "");`,
        `export async function POST(req: Request) {\n  try {\n${writeGate("bankrec", "EDIT")}\n    const entityId = await getEntityId();\n    const body = await req.json();\n    const statementId = String(body.statementId ?? "");`,
      ],
    ],
  ],
  [
    "src/app/api/bank-rec/opening/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const ip = clientIp(req);`,
        `  try {\n${writeGate("bankrec", "EDIT")}\n    const entityId = await getEntityId();\n    const ip = clientIp(req);`,
      ],
    ],
  ],
  [
    "src/app/api/bank-rec/candidates/route.ts",
    [
      ['import { getEntityId } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function GET(req: Request) {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("bankrec")}\n  const entityId = await getEntityId();`,
      ],
    ],
  ],
  [
    "src/app/api/bank-rec/export/route.ts",
    [
      ['import { getEntityId } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function GET(req: Request) {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n  const actor = await getActingUser(req);\n  const authDenial = requireAuthUser(actor);\n  if (authDenial) return authDenial;\n  if (!canAction(actor, "bankrec", "EXPORT")) return notPermitted("bankrec", "EXPORT");\n  const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- BUDGETS (accounts module) ----------------
  [
    "src/app/api/budgets/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET(req: Request) {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("accounts")}\n  const entityId = await getEntityId();`,
      ],
      [
        `export async function POST(req: Request) {\n  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const b = await req.json();`,
        `export async function POST(req: Request) {\n  try {\n${writeGate("accounts", "EDIT")}\n    const entityId = await getEntityId();\n    const b = await req.json();`,
      ],
      [
        `export async function DELETE(req: Request) {\n  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();`,
        `export async function DELETE(req: Request) {\n  try {\n${writeGate("accounts", "EDIT")}\n    const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- SETTINGS / FISCAL / AUDIT ----------------
  [
    "src/app/api/settings/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET() {\n  const [entity, settings, slabs, fiscalYears] = await Promise.all([`,
        `export async function GET(req: Request) {\n${viewGate("settings")}\n  const [entity, settings, slabs, fiscalYears] = await Promise.all([`,
      ],
      [
        `export async function PATCH(req: Request) {\n  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();`,
        `export async function PATCH(req: Request) {\n  try {\n${writeGate("settings", "EDIT")}\n    const entityId = await getEntityId();`,
      ],
    ],
  ],
  [
    "src/app/api/fiscal-close/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET(req: Request) {\n  try {\n    const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n  try {\n${viewGate("settings")}\n    const entityId = await getEntityId();`,
      ],
      [
        `export async function POST(req: Request) {\n  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();\n    const ip = clientIp(req);`,
        `export async function POST(req: Request) {\n  try {\n${writeGate("settings", "EDIT")}\n    const entityId = await getEntityId();\n    const ip = clientIp(req);`,
      ],
    ],
  ],
  [
    "src/app/api/audit/route.ts",
    [
      ['import { getEntityId } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function GET(req: Request) {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("audit")}\n  const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- ANOMALIES (auth-read, audit-edit) ----------------
  [
    "src/app/api/anomalies/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET() {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n  const actor = await getActingUser(req);\n  const authDenial = requireAuthUser(actor);\n  if (authDenial) return authDenial;\n  const entityId = await getEntityId();`,
      ],
      [
        `export async function PATCH(req: Request) {\n  try {\n    const user = await getActingUser(req);\n    const entityId = await getEntityId();`,
        `export async function PATCH(req: Request) {\n  try {\n${writeGate("audit", "EDIT")}\n    const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- DASHBOARD (auth-read) ----------------
  [
    "src/app/api/dashboard/route.ts",
    [
      ['import { getEntityId } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function GET() {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n  const actor = await getActingUser(req);\n  const authDenial = requireAuthUser(actor);\n  if (authDenial) return authDenial;\n  const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- REPORTS ----------------
  [
    "src/app/api/reports/route.ts",
    [
      ['import { getEntityId } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function GET(req: Request) {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("reports")}\n  const entityId = await getEntityId();`,
      ],
    ],
  ],
  [
    "src/app/api/reports/board/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_FULL],
      [
        `export async function GET(req: Request) {\n  try {\n    const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n  try {\n${viewGate("reports")}\n    const entityId = await getEntityId();`,
      ],
      [
        `  try {\n    const user = await getActingUser(req);\n    if (user.role === "VIEWER") {\n      return NextResponse.json({ error: "Viewers cannot generate board reports." }, { status: 403 });\n    }`,
        `  try {\n${writeGate("reports", "CREATE")}`,
      ],
    ],
  ],
  [
    "src/app/api/reports/board/print/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function GET(req: Request) {\n  const entityId = await getEntityId();\n  const user = await getActingUser(req);`,
        `export async function GET(req: Request) {\n  const actor = await getActingUser(req);\n  const authDenial = requireAuthUser(actor);\n  if (authDenial) return authDenial;\n  if (!canAction(actor, "reports", "PRINT")) return notPermitted("reports", "PRINT");\n  const user = actor;\n  const entityId = await getEntityId();`,
      ],
    ],
  ],
  [
    "src/app/api/reports/student-statements/route.ts",
    [
      ['import { getEntityId } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function GET(req: Request) {\n  const entityId = await getEntityId();`,
        `export async function GET(req: Request) {\n${viewGate("reports")}\n  const entityId = await getEntityId();`,
      ],
    ],
  ],
  [
    "src/app/api/reports/student-statements/print/route.ts",
    [
      ['import { getActingUser, getEntityId, clientIp } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function GET(req: Request) {\n  const entityId = await getEntityId();\n  const user = await getActingUser(req);`,
        `export async function GET(req: Request) {\n  const actor = await getActingUser(req);\n  const authDenial = requireAuthUser(actor);\n  if (authDenial) return authDenial;\n  if (!canAction(actor, "reports", "PRINT")) return notPermitted("reports", "PRINT");\n  const user = actor;\n  const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- AI ----------------
  [
    "src/app/api/ai/narration/route.ts",
    [
      [
        `export async function POST(req: Request) {\n  try {\n    const body = await req.json();`,
        `export async function POST(req: Request) {\n  try {\n    const actor = await getActingUser(req);\n    if (!canAction(actor, "vouchers", "CREATE")) return notPermitted("vouchers", "CREATE");\n    const body = await req.json();`,
      ],
    ],
  ],
  [
    "src/app/api/ai/ocr-bill/route.ts",
    [
      [
        `export async function POST(req: Request) {\n  try {\n    const formData = await req.formData();`,
        `export async function POST(req: Request) {\n  try {\n    const actor = await getActingUser(req);\n    if (!canAction(actor, "expenses", "CREATE")) return notPermitted("expenses", "CREATE");\n    const formData = await req.formData();`,
      ],
    ],
  ],
  [
    "src/app/api/ai/query/route.ts",
    [
      ['import { getEntityId } from "@/lib/server/session";', IMP_NO_IP],
      [
        `export async function POST(req: Request) {\n  try {\n    const entityId = await getEntityId();`,
        `export async function POST(req: Request) {\n  try {\n    const actor = await getActingUser(req);\n    const authDenial = requireAuthUser(actor);\n    if (authDenial) return authDenial;\n    const entityId = await getEntityId();`,
      ],
    ],
  ],
  // ---------------- SCHEDULER ----------------
  [
    "src/app/api/scheduler/run/[job]/route.ts",
    [
      ['import { getActingUser } from "@/lib/server/session";', 'import { getActingUser, canAction, notPermitted } from "@/lib/server/session";'],
      [
        `  const user = await getActingUser(req);`,
        `  const user = await getActingUser(req);\n  if (!canAction(user, "settings", "EDIT")) return notPermitted("settings", "EDIT");`,
      ],
    ],
  ],
  [
    "src/app/api/scheduler/status/route.ts",
    [
      [
        `export async function GET() {`,
        `export async function GET(req: Request) {\n  const actor = await getActingUser(req);\n  const authDenial = requireAuthUser(actor);\n  if (authDenial) return authDenial;`,
      ],
    ],
  ],
  // ---------------- SEED (reference data ensure) ----------------
  [
    "src/app/api/seed/route.ts",
    [
      [
        `export async function POST(req: Request) {\n  try {\n    const existing = await db.entity.findFirst();`,
        `export async function POST(req: Request) {\n  try {\n    const actor = await getActingUser(req);\n    if (!canAction(actor, "settings", "EDIT")) return notPermitted("settings", "EDIT");\n    const existing = await db.entity.findFirst();`,
      ],
    ],
  ],
];

let failures = 0;
for (const [file, edits] of jobs) {
  let src = readFileSync(file, "utf8");
  for (const [before, after] of edits) {
    const count = src.split(before).length - 1;
    if (count !== 1) {
      console.error(`MISMATCH (${count}x) in ${file}:\n${before.split("\n").slice(0, 3).join("\n")}`);
      failures++;
      continue;
    }
    src = src.replace(before, after);
  }
  writeFileSync(file, src);
  console.log(`ok: ${file}`);
}
if (failures) {
  console.error(`\n${failures} mismatch(es) — review above.`);
  process.exit(1);
}
console.log("\nAll guards applied.");
