"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Building2,
  CalendarRange,
  Lock,
  Save,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  EmptyState,
  HudPanel,
  PageHeader,
  Skeleton,
  StatusBadge,
} from "@/components/pinehills/kit/core";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { FiscalCloseWizard } from "@/components/pinehills/kit/fiscal-close";
import { AutomationPanel } from "@/components/pinehills/kit/automation-panel";
import { UserManagementPanel } from "@/components/pinehills/kit/user-management";
import { EditRequestsPanel } from "@/components/pinehills/kit/edit-requests-panel";
import { DataSafetyPanel } from "@/components/pinehills/kit/data-safety-panel";

/* ---------------- API payload contracts ---------------- */

interface EntityDto {
  id: string;
  name: string;
  shortName: string | null;
  legalType: string | null;
  ntn: string | null;
  strn: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
  currency: string | null;
}

interface SettingDto {
  key: string;
  value: string;
  updatedBy: string | null;
  updatedAt: string;
}

interface FiscalYearDto {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
}

interface SettingsResponse {
  entity: EntityDto;
  settings: SettingDto[];
  slabs: unknown[];
  fiscalYears: FiscalYearDto[];
}

interface UserDto {
  id: string;
  name: string;
  email: string;
  role: string;
  department?: string | null;
  permissions?: Record<string, string> | null;
  isActive: boolean;
}

interface UsersResponse {
  users: UserDto[];
}

interface EntityFormState {
  name: string;
  ntn: string;
  strn: string;
  city: string;
  phone: string;
  email: string;
  address: string;
}

interface StatutoryFormState {
  eobi_employee_rate: string;
  eobi_employer_rate: string;
  eobi_minimum_wage: string;
  pessi_employer_rate: string;
  approval_threshold: string;
  deposit_interest_rate: string;
  deposit_interest_account: string;
  tax_year: string;
}

const ROLE_LABELS: Record<string, string> = {
  MD: "Managing Director",
  SUPER_ADMIN: "Super Admin",
  INSTITUTE_ADMIN: "Institute Admin",
  ACCOUNTANT: "Accountant",
  APPROVER: "Approver / Registrar",
  AUDITOR: "Auditor",
  VIEWER: "Viewer",
};

const EMPTY_ENTITY_FORM: EntityFormState = {
  name: "",
  ntn: "",
  strn: "",
  city: "",
  phone: "",
  email: "",
  address: "",
};

const EMPTY_STATUTORY_FORM: StatutoryFormState = {
  eobi_employee_rate: "",
  eobi_employer_rate: "",
  eobi_minimum_wage: "",
  pessi_employer_rate: "",
  approval_threshold: "",
  deposit_interest_rate: "",
  deposit_interest_account: "",
  tax_year: "",
};

function fmtDate(d: string): string {
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function SettingsView() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [entity, setEntity] = useState<EntityDto | null>(null);
  const [fiscalYears, setFiscalYears] = useState<FiscalYearDto[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [entityForm, setEntityForm] = useState<EntityFormState>(EMPTY_ENTITY_FORM);
  const [statutoryForm, setStatutoryForm] = useState<StatutoryFormState>(EMPTY_STATUTORY_FORM);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingStatutory, setSavingStatutory] = useState(false);
  const [closeWizardYear, setCloseWizardYear] = useState<string | null>(null);
  const didLoad = useRef(false);

  const load = useCallback(async () => {
    if (!didLoad.current) setLoading(true);
    try {
      const [s, u] = await Promise.all([
        api<SettingsResponse>("/api/settings"),
        api<UsersResponse>("/api/users"),
      ]);
      setEntity(s.entity);
      setFiscalYears(s.fiscalYears);
      setUsers(u.users);
      setEntityForm({
        name: s.entity.name ?? "",
        ntn: s.entity.ntn ?? "",
        strn: s.entity.strn ?? "",
        city: s.entity.city ?? "",
        phone: s.entity.phone ?? "",
        email: s.entity.email ?? "",
        address: s.entity.address ?? "",
      });
      const m: Record<string, string> = {};
      for (const it of s.settings) m[it.key] = it.value;
      setStatutoryForm({
        eobi_employee_rate: m["eobi_employee_rate"] ?? "",
        eobi_employer_rate: m["eobi_employer_rate"] ?? "",
        eobi_minimum_wage: m["eobi_minimum_wage"] ?? "",
        pessi_employer_rate: m["pessi_employer_rate"] ?? "",
        approval_threshold: m["approval_threshold"] ?? "",
        deposit_interest_rate: m["deposit_interest_rate"] ?? "",
        deposit_interest_account: m["deposit_interest_account"] ?? "",
        tax_year: m["tax_year"] ?? "",
      });
      setLoadError(false);
      didLoad.current = true;
    } catch (e) {
      setLoadError(true);
      toast({ title: "Failed to load settings", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile() {
    if (!entityForm.name.trim()) {
      toast({ title: "Institute name is required", variant: "destructive" });
      return;
    }
    setSavingProfile(true);
    try {
      await api("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          entity: {
            name: entityForm.name.trim(),
            ntn: entityForm.ntn.trim(),
            strn: entityForm.strn.trim(),
            city: entityForm.city.trim(),
            phone: entityForm.phone.trim(),
            email: entityForm.email.trim(),
            address: entityForm.address.trim(),
          },
        }),
      });
      toast({ title: "Institute profile saved", description: "Entity record updated — change stamped into the audit chain." });
      await load();
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveStatutory() {
    setSavingStatutory(true);
    try {
      await api("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          settings: [
            { key: "eobi_employee_rate", value: statutoryForm.eobi_employee_rate },
            { key: "eobi_employer_rate", value: statutoryForm.eobi_employer_rate },
            { key: "eobi_minimum_wage", value: statutoryForm.eobi_minimum_wage },
            { key: "pessi_employer_rate", value: statutoryForm.pessi_employer_rate },
            { key: "approval_threshold", value: statutoryForm.approval_threshold },
            { key: "deposit_interest_rate", value: statutoryForm.deposit_interest_rate },
            { key: "deposit_interest_account", value: statutoryForm.deposit_interest_account },
            { key: "tax_year", value: statutoryForm.tax_year },
          ],
        }),
      });
      toast({ title: "Statutory settings saved", description: "Payroll deductions and approval thresholds updated." });
      await load();
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSavingStatutory(false);
    }
  }

  if (loading) {
    return (
      <div>
        <PageHeader kicker="GOVERNANCE" title="Institute Settings" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      </div>
    );
  }

  if (!entity || loadError) {
    return (
      <div>
        <PageHeader kicker="GOVERNANCE" title="Institute Settings" />
        <HudPanel>
          <EmptyState
            icon={<Scale className="h-6 w-6" />}
            title="Settings unreachable"
            message="The institute record could not be loaded. Retry to restore the settings panel."
            action={
              <Button variant="outline" className="h-9" onClick={() => void load()}>
                Retry
              </Button>
            }
          />
        </HudPanel>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        kicker="GOVERNANCE"
        title="Institute Settings"
        subtitle="Identity, statutory deductions and access control for the whole ERP. Every change here is attributed, hash-chained and instantly enforced across modules."
      />

      {/* MD / Institute Admin only — one-edit-per-record approval queue (self-guards by role). */}
      <div className="mb-4">
        <EditRequestsPanel />
      </div>

      {/* MD / Institute Admin only — nightly snapshot vault + on-demand full backup. */}
      <div className="mb-4">
        <DataSafetyPanel />
      </div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {/* LEFT — Institute profile */}
          <HudPanel className="p-4 sm:p-5">
            <div className="flex items-center gap-4">
              <img
                src="/brand/pinehills-logo.png"
                alt={entity.name}
                className="h-16 w-16 rounded-lg border border-border object-contain p-1"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{entity.shortName ?? entity.name}</p>
                <p className="hud-label mt-1">
                  {entity.city ?? "—"} · {entity.currency ?? "PKR"} · {entity.legalType ?? "INSTITUTE"}
                </p>
              </div>
            </div>

            <Separator className="my-4" />

            <p className="hud-label mb-3">INSTITUTE PROFILE</p>
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="ent-name" className="text-xs">Institute name</Label>
                <Input
                  id="ent-name"
                  value={entityForm.name}
                  onChange={(e) => setEntityForm((f) => ({ ...f, name: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="ent-ntn" className="text-xs">NTN</Label>
                  <Input
                    id="ent-ntn"
                    value={entityForm.ntn}
                    onChange={(e) => setEntityForm((f) => ({ ...f, ntn: e.target.value }))}
                    placeholder="FBR registration"
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ent-strn" className="text-xs">STRN</Label>
                  <Input
                    id="ent-strn"
                    value={entityForm.strn}
                    onChange={(e) => setEntityForm((f) => ({ ...f, strn: e.target.value }))}
                    placeholder="Sales tax registration"
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="ent-city" className="text-xs">City</Label>
                  <Input
                    id="ent-city"
                    value={entityForm.city}
                    onChange={(e) => setEntityForm((f) => ({ ...f, city: e.target.value }))}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ent-phone" className="text-xs">Phone</Label>
                  <Input
                    id="ent-phone"
                    value={entityForm.phone}
                    onChange={(e) => setEntityForm((f) => ({ ...f, phone: e.target.value }))}
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ent-email" className="text-xs">Email</Label>
                <Input
                  id="ent-email"
                  type="email"
                  value={entityForm.email}
                  onChange={(e) => setEntityForm((f) => ({ ...f, email: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ent-address" className="text-xs">Address</Label>
                <Input
                  id="ent-address"
                  value={entityForm.address}
                  onChange={(e) => setEntityForm((f) => ({ ...f, address: e.target.value }))}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-[11px] text-muted-foreground">Printed on challans, payslips and audit exports.</p>
              <Button
                onClick={() => void saveProfile()}
                disabled={savingProfile}
                className="h-9 bg-primary text-primary-foreground"
              >
                <Save className="h-3.5 w-3.5" /> {savingProfile ? "Saving…" : "Save Profile"}
              </Button>
            </div>
          </HudPanel>

          {/* RIGHT — Statutory settings */}
          <HudPanel className="p-4 sm:p-5">
            <p className="hud-label">STATUTORY SETTINGS</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Drives payroll deductions and the maker-checker threshold. Values are effective immediately after save.
            </p>

            <div className="mt-4 grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="st-eobi-emp" className="text-xs">EOBI — Employee %</Label>
                  <Input
                    id="st-eobi-emp"
                    type="number"
                    min="0"
                    step="0.01"
                    value={statutoryForm.eobi_employee_rate}
                    onChange={(e) => setStatutoryForm((f) => ({ ...f, eobi_employee_rate: e.target.value }))}
                    className="h-9 font-mono text-xs tnum"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="st-eobi-er" className="text-xs">EOBI — Employer %</Label>
                  <Input
                    id="st-eobi-er"
                    type="number"
                    min="0"
                    step="0.01"
                    value={statutoryForm.eobi_employer_rate}
                    onChange={(e) => setStatutoryForm((f) => ({ ...f, eobi_employer_rate: e.target.value }))}
                    className="h-9 font-mono text-xs tnum"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="st-eobi-wage" className="text-xs">EOBI Minimum Wage (PKR)</Label>
                  <Input
                    id="st-eobi-wage"
                    type="number"
                    min="0"
                    step="1"
                    value={statutoryForm.eobi_minimum_wage}
                    onChange={(e) => setStatutoryForm((f) => ({ ...f, eobi_minimum_wage: e.target.value }))}
                    className="h-9 font-mono text-xs tnum"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="st-pessi" className="text-xs">PESSI — Employer %</Label>
                  <Input
                    id="st-pessi"
                    type="number"
                    min="0"
                    step="0.01"
                    value={statutoryForm.pessi_employer_rate}
                    onChange={(e) => setStatutoryForm((f) => ({ ...f, pessi_employer_rate: e.target.value }))}
                    className="h-9 font-mono text-xs tnum"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="st-threshold" className="text-xs">Approval Threshold (PKR)</Label>
                  <Input
                    id="st-threshold"
                    type="number"
                    min="0"
                    step="1"
                    value={statutoryForm.approval_threshold}
                    onChange={(e) => setStatutoryForm((f) => ({ ...f, approval_threshold: e.target.value }))}
                    className="h-9 font-mono text-xs tnum"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="st-taxyear" className="text-xs">Active Tax Year</Label>
                  <Input
                    id="st-taxyear"
                    value={statutoryForm.tax_year}
                    onChange={(e) => setStatutoryForm((f) => ({ ...f, tax_year: e.target.value }))}
                    placeholder="e.g. 2024-25"
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="st-dep-interest" className="text-xs">Deposit Interest Rate (% p.a.)</Label>
                  <Input
                    id="st-dep-interest"
                    type="number"
                    min="0"
                    step="0.5"
                    value={statutoryForm.deposit_interest_rate}
                    onChange={(e) => setStatutoryForm((f) => ({ ...f, deposit_interest_rate: e.target.value }))}
                    className="h-9 font-mono text-xs tnum"
                  />
                  <p className="text-[10px] text-muted-foreground">0 = accrual disabled</p>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="st-dep-account" className="text-xs">Deposit Interest Expense A/C (code)</Label>
                  <Input
                    id="st-dep-account"
                    value={statutoryForm.deposit_interest_account}
                    onChange={(e) => setStatutoryForm((f) => ({ ...f, deposit_interest_account: e.target.value }))}
                    placeholder="e.g. 5060"
                    className="h-9 font-mono text-xs"
                  />
                  <p className="text-[10px] text-muted-foreground">COA code, e.g. 5060</p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-end">
              <Button
                onClick={() => void saveStatutory()}
                disabled={savingStatutory}
                className="h-9 bg-primary text-primary-foreground"
              >
                <Save className="h-3.5 w-3.5" /> {savingStatutory ? "Saving…" : "Save Statutory Settings"}
              </Button>
            </div>

            <Separator className="my-4" />

            {/* User management — MD-only account administration */}
            <UserManagementPanel />
          </HudPanel>
        </div>

        {/* Automation — scheduler daemon control surface */}
        <AutomationPanel />

        {/* Danger zone — fiscal years */}
        <HudPanel className="mt-4 overflow-hidden border-l-2 border-l-[var(--signal-red)]">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <ShieldAlert className="h-4 w-4 text-[var(--signal-red)]" />
            <p className="text-sm font-semibold">Danger Zone</p>
            <p className="hud-label ml-auto">FISCAL YEARS · READ-ONLY GOVERNANCE</p>
          </div>
          <div className="px-4 py-3">
            <p className="mb-3 text-[11px] text-muted-foreground">
              Closing a fiscal year locks every voucher, challan and payslip inside it permanently. The wizard checks
              the trial balance, generates the maker-checker closing entry and seals the year with an audited LOCK
              action. The operation cannot be undone from this panel.
            </p>
            {fiscalYears.length === 0 ? (
              <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
                <CalendarRange className="h-3.5 w-3.5" />
                No fiscal years configured yet.
              </div>
            ) : (
              <div className="space-y-1">
                {fiscalYears.map((fy) => (
                  <div
                    key={fy.id}
                    className="hud-row flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-transparent px-2 py-2 hover:border-border"
                  >
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                    <span className="font-mono text-xs font-semibold">{fy.name}</span>
                    <span className="font-mono text-[10px] text-muted-foreground tnum">
                      {fmtDate(fy.startDate)} — {fmtDate(fy.endDate)}
                    </span>
                    <StatusBadge status={fy.status} />
                    <Button
                      variant="outline"
                      size="sm"
                      className="ml-auto h-7 px-2.5 text-[11px]"
                      onClick={() => setCloseWizardYear(fy.id)}
                    >
                      <Lock className="h-3 w-3" />
                      {fy.status === "CLOSED" ? "View Seal" : "Close Year"}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </HudPanel>

        <FiscalCloseWizard
          open={closeWizardYear !== null}
          onOpenChange={(o) => {
            if (!o) setCloseWizardYear(null);
          }}
          yearId={closeWizardYear}
          onSealed={() => void load()}
        />
      </motion.div>
    </div>
  );
}
