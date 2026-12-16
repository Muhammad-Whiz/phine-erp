// Codemod 2: gate empty-state CTAs by module CREATE permission in all views.
import { readFileSync, writeFileSync } from "fs";

type Job = [string, [string, string][]];
const jobs: Job[] = [
  // ---------------- vouchers ----------------
  [
    "src/components/pinehills/views/vouchers-view.tsx",
    [
      [
        `import { usePineHills } from "@/lib/store";`,
        `import { usePineHills } from "@/lib/store";\nimport { canAction } from "@/lib/permissions";`,
      ],
      [
        `  const role = (actingUser?.role ?? "").toUpperCase();\n  const isAdmin = ADMIN_ROLES.includes(role);`,
        `  const role = (actingUser?.role ?? "").toUpperCase();\n  const isAdmin = ADMIN_ROLES.includes(role);\n  const canCreateVoucher = canAction(role, actingUser?.permissions ?? null, "vouchers", "CREATE");`,
      ],
      [
        `              action={<Button className="h-9 bg-primary text-primary-foreground" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> New Voucher</Button>}`,
        `              action={canCreateVoucher ? <Button className="h-9 bg-primary text-primary-foreground" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> New Voucher</Button> : undefined}`,
      ],
    ],
  ],
  // ---------------- payroll ----------------
  [
    "src/components/pinehills/views/payroll-view.tsx",
    [
      [
        `import { usePineHills } from "@/lib/store";`,
        `import { usePineHills } from "@/lib/store";\nimport { canAction } from "@/lib/permissions";`,
      ],
      [
        `export function PayrollView() {\n  const { toast } = useToast();\n  const actingUser = usePineHills((s) => s.actingUser);`,
        `export function PayrollView() {\n  const { toast } = useToast();\n  const actingUser = usePineHills((s) => s.actingUser);\n  const canCreateRun = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "payroll", "CREATE");`,
      ],
      [
        `            action={\n              <Button className="h-9" onClick={() => setNewOpen(true)}>\n                <Plus className="h-3.5 w-3.5" /> New Payroll Run\n              </Button>\n            }`,
        `            action={\n              canCreateRun ? (\n                <Button className="h-9" onClick={() => setNewOpen(true)}>\n                  <Plus className="h-3.5 w-3.5" /> New Payroll Run\n                </Button>\n              ) : undefined\n            }`,
      ],
    ],
  ],
  // ---------------- fees ----------------
  [
    "src/components/pinehills/views/fees-view.tsx",
    [
      [
        `import { usePineHills } from "@/lib/store";`,
        `import { usePineHills } from "@/lib/store";\nimport { canAction } from "@/lib/permissions";`,
      ],
      [
        `  const canRetryDelivery = (actingUser?.role ?? "").toUpperCase() !== "VIEWER";`,
        `  const canRetryDelivery = (actingUser?.role ?? "").toUpperCase() !== "VIEWER";\n  const canCreateChallans = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "fees", "CREATE");`,
      ],
      [
        `            action={\n              <Button onClick={openGenerate}>\n                <Plus className="h-3.5 w-3.5" /> Generate Monthly Challans\n              </Button>\n            }`,
        `            action={\n              canCreateChallans ? (\n                <Button onClick={openGenerate}>\n                  <Plus className="h-3.5 w-3.5" /> Generate Monthly Challans\n                </Button>\n              ) : undefined\n            }`,
      ],
    ],
  ],
  // ---------------- deposits ----------------
  [
    "src/components/pinehills/views/deposits-view.tsx",
    [
      [
        `import { usePineHills } from "@/lib/store";`,
        `import { usePineHills } from "@/lib/store";\nimport { canAction } from "@/lib/permissions";`,
      ],
      [
        `  const role = (actingUser?.role ?? "").toUpperCase();\n\n  const [tab, setTab] = useState<PartyTab>("ALL");`,
        `  const role = (actingUser?.role ?? "").toUpperCase();\n  const canReceiveDeposit = canAction(role, actingUser?.permissions ?? null, "deposits", "CREATE");\n\n  const [tab, setTab] = useState<PartyTab>("ALL");`,
      ],
      [
        `            action={\n              <Button onClick={openReceive}>\n                <Plus className="h-3.5 w-3.5" /> Receive First Deposit\n              </Button>\n            }`,
        `            action={\n              canReceiveDeposit ? (\n                <Button onClick={openReceive}>\n                  <Plus className="h-3.5 w-3.5" /> Receive First Deposit\n                </Button>\n              ) : undefined\n            }`,
      ],
    ],
  ],
  // ---------------- accounts ----------------
  [
    "src/components/pinehills/views/accounts-view.tsx",
    [
      [
        `import { usePineHills } from "@/lib/store";`,
        `import { usePineHills } from "@/lib/store";\nimport { canAction } from "@/lib/permissions";`,
      ],
      [
        `export function AccountsView() {\n  const { toast } = useToast();`,
        `export function AccountsView() {\n  const { toast } = useToast();\n  const actingUser = usePineHills((s) => s.actingUser);\n  const canCreateAccount = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "accounts", "CREATE");`,
      ],
      [
        `            action={\n              <Button onClick={openDialog} className="h-9 bg-primary text-primary-foreground">\n                <Plus className="h-3.5 w-3.5" /> Add First Account\n              </Button>\n            }`,
        `            action={\n              canCreateAccount ? (\n                <Button onClick={openDialog} className="h-9 bg-primary text-primary-foreground">\n                  <Plus className="h-3.5 w-3.5" /> Add First Account\n                </Button>\n              ) : undefined\n            }`,
      ],
    ],
  ],
  // ---------------- expenses (bills + renewals) ----------------
  [
    "src/components/pinehills/views/expenses-view.tsx",
    [
      [
        `import { usePineHills } from "@/lib/store";`,
        `import { usePineHills } from "@/lib/store";\nimport { canAction } from "@/lib/permissions";`,
      ],
      [
        `export function ExpensesView() {\n  const { toast } = useToast();`,
        `export function ExpensesView() {\n  const { toast } = useToast();\n  const actingUser = usePineHills((s) => s.actingUser);\n  const canCreateExpense = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "expenses", "CREATE");`,
      ],
      [
        `                action={\n                  <Button onClick={openBillDialog}>\n                    <Plus className="h-3.5 w-3.5" /> Register First Bill\n                  </Button>\n                }`,
        `                action={\n                  canCreateExpense ? (\n                    <Button onClick={openBillDialog}>\n                      <Plus className="h-3.5 w-3.5" /> Register First Bill\n                    </Button>\n                  ) : undefined\n                }`,
      ],
      [
        `                action={\n                  <Button onClick={openRenewalDialog}>\n                    <Plus className="h-3.5 w-3.5" /> Track First Renewal\n                  </Button>\n                }`,
        `                action={\n                  canCreateExpense ? (\n                    <Button onClick={openRenewalDialog}>\n                      <Plus className="h-3.5 w-3.5" /> Track First Renewal\n                    </Button>\n                  ) : undefined\n                }`,
      ],
    ],
  ],
  // ---------------- bank rec ----------------
  [
    "src/components/pinehills/views/bank-rec-view.tsx",
    [
      [
        `import { usePineHills } from "@/lib/store";`,
        `import { usePineHills } from "@/lib/store";\nimport { canAction } from "@/lib/permissions";`,
      ],
      [
        `  const role = (actingUser?.role ?? "").toUpperCase();\n\n  const [accounts, setAccounts] = useState<BankAccount[]>([]);`,
        `  const role = (actingUser?.role ?? "").toUpperCase();\n  const canImportStatement = canAction(role, actingUser?.permissions ?? null, "bankrec", "CREATE");\n\n  const [accounts, setAccounts] = useState<BankAccount[]>([]);`,
      ],
      [
        `              action={\n                <Button onClick={openImport} className="h-9 bg-primary text-primary-foreground">\n                  <Plus className="h-3.5 w-3.5" /> Import Statement\n                </Button>\n              }`,
        `              action={\n                canImportStatement ? (\n                  <Button onClick={openImport} className="h-9 bg-primary text-primary-foreground">\n                    <Plus className="h-3.5 w-3.5" /> Import Statement\n                  </Button>\n                ) : undefined\n              }`,
      ],
    ],
  ],
  // ---------------- assets ----------------
  [
    "src/components/pinehills/views/assets-view.tsx",
    [
      [
        `import { usePineHills } from "@/lib/store";`,
        `import { usePineHills } from "@/lib/store";\nimport { canAction } from "@/lib/permissions";`,
      ],
      [
        `export function AssetsView() {\n  const { toast } = useToast();`,
        `export function AssetsView() {\n  const { toast } = useToast();\n  const actingUser = usePineHills((s) => s.actingUser);\n  const canCreateAsset = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "assets", "CREATE");`,
      ],
      [
        `              action={\n                <Button className="h-9" onClick={() => setAddOpen(true)}>\n                  <Plus className="h-3.5 w-3.5" /> Add Asset\n                </Button>\n              }`,
        `              action={\n                canCreateAsset ? (\n                  <Button className="h-9" onClick={() => setAddOpen(true)}>\n                    <Plus className="h-3.5 w-3.5" /> Add Asset\n                  </Button>\n                ) : undefined\n              }`,
      ],
    ],
  ],
  // ---------------- staff ----------------
  [
    "src/components/pinehills/views/staff-view.tsx",
    [
      [
        `import { usePineHills } from "@/lib/store";`,
        `import { usePineHills } from "@/lib/store";\nimport { canAction } from "@/lib/permissions";`,
      ],
      [
        `export function StaffView() {\n  /* list state */`,
        `export function StaffView() {\n  const actingUser = usePineHills((s) => s.actingUser);\n  const canOnboardStaff = canAction((actingUser?.role ?? ""), actingUser?.permissions ?? null, "payroll", "CREATE");\n  /* list state */`,
      ],
      [
        `                action={\n                  <Button className="h-9 gap-2" onClick={() => openForm("create")}>\n                    <UserPlus className="h-3.5 w-3.5" /> Onboard Staff\n                  </Button>\n                }`,
        `                action={\n                  canOnboardStaff ? (\n                    <Button className="h-9 gap-2" onClick={() => openForm("create")}>\n                      <UserPlus className="h-3.5 w-3.5" /> Onboard Staff\n                    </Button>\n                  ) : undefined\n                }`,
      ],
    ],
  ],
];

let failures = 0;
for (const [file, edits] of jobs) {
  let src = readFileSync(file, "utf8");
  let ok = true;
  for (const [before, after] of edits) {
    const count = src.split(before).length - 1;
    if (count !== 1) {
      console.error(`MISMATCH (${count}x) in ${file}: ${before.split("\n")[0].slice(0, 80)}`);
      ok = false;
      failures++;
      continue;
    }
    src = src.replace(before, after);
  }
  if (ok || src !== readFileSync(file, "utf8")) writeFileSync(file, src);
  if (ok) console.log(`ok: ${file}`);
}
if (failures) {
  console.error(`\n${failures} mismatch(es).`);
  process.exit(1);
}
console.log("All view CTAs gated.");
