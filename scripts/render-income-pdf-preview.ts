// ============================================================
// Local visual QA — render sample income receipt & voucher PDFs
// with mock data (no DB needed):
//   bun scripts/render-income-pdf-preview.ts
// Output: tmp-pdf/receipt-sample.pdf, tmp-pdf/voucher-sample.pdf
// ============================================================

import { mkdirSync, writeFileSync } from "fs";
import { renderIncomeDocument } from "../src/lib/server/income-pdf";

const sample = {
  id: "cku2sample0000abcd",
  tokenNo: "PH-261026-4270",
  studentName: "Talha Ghori",
  fatherName: "Muhammad Aslam Ghori",
  program: "BS Nursing (Generic)",
  semester: "Semester 3",
  feeItemsJson: [
    { label: "Tuition Fee", amount: 25000 },
    { label: "Lab Fee", amount: 3000 },
    { label: "Library Fee", amount: 1200 },
  ],
  totalAmount: 29200,
  note: "Second installment received at the accounts counter.",
  createdBy: "Accounts Office",
  stampedAt: new Date("2026-01-26T10:42:00"),
  studentPhoto: null as string | null,
};

const longName = {
  ...sample,
  id: "cku2longname0000efgh",
  tokenNo: "PH-260129-1188",
  studentName: "Muhammad Abdullah Al-Noor Rahman Bin Saeed",
  program: "BS Radiology Technology",
  feeItemsJson: [
    { label: "Admission Fee", amount: 15000 },
    { label: "Tuition Fee", amount: 65000 },
    { label: "Exam Fee", amount: 4500 },
    { label: "Uniform", amount: 2800 },
  ],
  totalAmount: 87300,
  note: null,
};

mkdirSync("tmp-pdf", { recursive: true });
for (const [name, entry, type] of [
  ["receipt-sample", sample, "receipt"],
  ["voucher-sample", sample, "voucher"],
  ["receipt-longname", longName, "receipt"],
  ["voucher-longname", longName, "voucher"],
] as const) {
  const bytes = await renderIncomeDocument(entry, type);
  writeFileSync(`tmp-pdf/${name}.pdf`, bytes);
  console.log(`✓ tmp-pdf/${name}.pdf (${(bytes.length / 1024).toFixed(0)} KB)`);
}
