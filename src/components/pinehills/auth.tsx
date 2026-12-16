"use client";

// ============================================================
// PHINE-ERP — authentication gates.
// SetupWizard (first MD bootstrap) · LoginScreen · InviteAccept ·
// ForcePasswordChange. Everything real: no demo accounts, no
// auto-generated passwords, policy enforced live in the UI.
// ============================================================

import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, Lock, Mail, User as UserIcon, Building2, CalendarRange,
  KeyRound, Check, X, ArrowRight, ArrowLeft, Loader2, Smartphone, EyeOff, Eye,
  AlertTriangle, Sparkles, BadgeCheck,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/lib/store";

// ------------------------------------------------------------
// Shared shell
// ------------------------------------------------------------

function AuthShell({ children, step }: { children: React.ReactNode; step?: { n: number; total: number; label: string } }) {
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden border-r border-[rgba(240,165,0,0.12)] bg-[#0A0B0D] lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -left-40 -top-40 h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle,rgba(240,165,0,0.14),transparent_65%)]" />
          <div className="absolute -bottom-52 -right-24 h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(240,165,0,0.08),transparent_65%)]" />
          <div className="grid-overlay absolute inset-0 opacity-60" />
        </div>
        <div className="relative flex items-center gap-3">
          <span className="sidebar-brand-mark relative block h-12 w-12 overflow-hidden rounded-xl p-0.5 ring-1 ring-[rgba(240,165,0,0.3)]">
            <img src="/brand/pinehills-logo.png" alt="PHINE-ERP mark" className="h-full w-full object-contain" />
          </span>
          <div>
            <p className="text-xl font-bold tracking-tight">
              PHINE<span className="text-[var(--gold)]">-</span>ERP
            </p>
            <p className="hud-label mt-1">Financial Command System</p>
          </div>
        </div>
        <div className="relative max-w-md">
          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="text-[34px] font-bold leading-[1.15] tracking-tight"
          >
            Command your <span className="text-[var(--gold)]">institution.</span>
          </motion.h1>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            One sealed ledger. One MD above all. Every voucher, fee, payroll run and audit
            entry — double-entry verified and hash-chained, from admissions to board pack.
          </p>
          <div className="mt-8 flex flex-wrap gap-2">
            {["Hash-chained ledger", "Maker-checker", "MD apex control", "PKR · FBR slabs"].map((chip) => (
              <span key={chip} className="rounded-full border border-[rgba(240,165,0,0.22)] bg-[rgba(240,165,0,0.06)] px-3 py-1.5 text-[11px] font-medium text-[var(--gold)]">
                {chip}
              </span>
            ))}
          </div>
        </div>
        <p className="hud-label relative">PINE HILLS INAHS · ABBOTTABAD · PKR</p>
      </div>

      {/* Form panel */}
      <div className="relative flex min-h-screen items-center justify-center bg-background px-4 py-10 sm:px-8">
        <div className="ambient-bg" aria-hidden="true" />
        <div className="relative z-10 w-full max-w-[420px]">
          {step && (
            <div className="mb-6">
              <div className="mb-2 flex items-center justify-between">
                <p className="hud-label">{step.label.toUpperCase()}</p>
                <p className="font-mono text-[11px] text-muted-foreground tnum">{step.n} / {step.total}</p>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-muted">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[rgba(240,165,0,0.55)] to-[var(--gold)]"
                  initial={false}
                  animate={{ width: `${(step.n / step.total) * 100}%` }}
                  transition={{ type: "spring", stiffness: 160, damping: 26 }}
                />
              </div>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Password policy — live meter
// ------------------------------------------------------------

const POLICY_RULES: { label: string; test: (p: string) => boolean }[] = [
  { label: "12+ characters", test: (p) => p.length >= 12 },
  { label: "Uppercase letter", test: (p) => /[A-Z]/.test(p) },
  { label: "Lowercase letter", test: (p) => /[a-z]/.test(p) },
  { label: "Number", test: (p) => /[0-9]/.test(p) },
  { label: "Symbol", test: (p) => /[^A-Za-z0-9]/.test(p) },
];

export function PasswordMeter({ value, showRules = true }: { value: string; showRules?: boolean }) {
  const passed = POLICY_RULES.filter((r) => r.test(value)).length;
  const pct = (passed / POLICY_RULES.length) * 100;
  const tone = pct <= 40 ? "var(--signal-red)" : pct < 100 ? "var(--signal-amber)" : "var(--signal-emerald)";
  return (
    <div>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <motion.div
          className="h-full rounded-full"
          style={{ background: tone }}
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={{ type: "spring", stiffness: 220, damping: 28 }}
        />
      </div>
      {showRules && (
        <div className="mt-2.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
          {POLICY_RULES.map((r) => {
            const ok = r.test(value);
            return (
              <p key={r.label} className={cn("flex items-center gap-1.5 text-[11px] transition-colors", ok ? "text-[var(--signal-emerald)]" : "text-muted-foreground")}>
                {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                {r.label}
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Field({ label, icon: Icon, children }: { label: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="hud-label mb-1.5 block">{label}</span>
      <span className="relative block">
        <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        {children}
      </span>
    </label>
  );
}

const inputCls =
  "h-11 w-full rounded-lg border border-border bg-muted/40 pl-10 pr-10 text-sm outline-none transition-all placeholder:text-muted-foreground/60 focus:border-[rgba(240,165,0,0.55)] focus:bg-muted focus:shadow-[0_0_0_3px_rgba(240,165,0,0.10)]";

function PasswordInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <input
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={inputCls}
        autoComplete="new-password"
        required
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
        aria-label={show ? "Hide password" : "Show password"}
        tabIndex={-1}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </>
  );
}

function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <motion.p
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-start gap-2 rounded-lg border border-[rgba(255,77,109,0.35)] bg-[rgba(255,77,109,0.08)] px-3 py-2.5 text-[12.5px] leading-relaxed text-[var(--signal-red)]"
      role="alert"
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      {message}
    </motion.p>
  );
}

const submitCls =
  "flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--gold)] text-sm font-bold text-black transition-all hover:brightness-110 hover:shadow-[0_0_24px_rgba(240,165,0,0.35)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60";

// ------------------------------------------------------------
// SETUP WIZARD — the one and only MD bootstrap
// ------------------------------------------------------------

export function SetupWizard({ onDone }: { onDone: (user: SessionUser) => void }) {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1 — institute
  const [instituteName, setInstituteName] = useState("Pine Hills Institute of Nursing & Allied Health Sciences");
  const [instituteType, setInstituteType] = useState("INSTITUTE");
  const [ntn, setNtn] = useState("");
  const [strn, setStrn] = useState("");
  const [campusName, setCampusName] = useState("Main Campus — Abbottabad");
  // Step 2 — fiscal
  const [fiscalStart, setFiscalStart] = useState("2025-07-01");
  const [fiscalEnd, setFiscalEnd] = useState("2026-06-30");
  // Step 3 — MD
  const [mdName, setMdName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // Step 4 — 2FA
  const [enable2fa, setEnable2fa] = useState(false);
  const [totpChallenge, setTotpChallenge] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");

  const policyOk = useMemo(() => POLICY_RULES.every((r) => r.test(password)), [password]);
  const passwordsMatch = password.length > 0 && password === confirm;

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ ok: boolean; totp: { qrDataUrl: string; secret: string } | null; user: { id: string; name: string; email: string } }>("/api/auth/setup", {
        method: "POST",
        body: JSON.stringify({ instituteName, instituteType, ntn, strn, campusName, fiscalStart, fiscalEnd, mdName, email, password, enable2fa }),
      });
      if (res.totp) {
        setTotpChallenge(res.totp);
      } else {
        onDone({
          id: res.user.id, name: res.user.name, email: res.user.email, role: "MD",
          department: "ADMIN", totpEnabled: false, mustChangePassword: false,
        });
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Setup failed — please try again.");
    } finally {
      setBusy(false);
    }
  };

  const confirmTotp = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/totp", { method: "POST", body: JSON.stringify({ action: "confirm", code: totpCode }) });
      const session = await api<{ sessionUser: SessionUser | null }>("/api/auth/session");
      if (session.sessionUser) onDone(session.sessionUser);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not confirm the code.");
    } finally {
      setBusy(false);
    }
  };

  // 2FA confirmation screen
  if (totpChallenge) {
    return (
      <AuthShell>
        <div className="hud-panel hud-panel-glow p-7">
          <div className="mb-1 flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--gold)]" />
            <p className="hud-label">SECURE THE MD ACCOUNT</p>
          </div>
          <h2 className="text-xl font-bold tracking-tight">Scan, then confirm</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Add the secret to Google Authenticator / Authy, then enter the 6-digit code to switch 2FA on.
          </p>
          <img src={totpChallenge.qrDataUrl} alt="TOTP QR code" className="mx-auto my-5 rounded-lg border border-border bg-white p-2" width={180} height={180} />
          <p className="mb-4 break-all rounded-lg border border-border bg-muted/40 px-3 py-2 text-center font-mono text-[11px] tracking-wider text-muted-foreground">
            {totpChallenge.secret}
          </p>
          <ErrorNote message={error} />
          <input
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            inputMode="numeric"
            className={cn(inputCls, "mt-1 text-center font-mono text-lg tracking-[0.4em]")}
          />
          <button onClick={confirmTotp} disabled={busy || totpCode.length !== 6} className={cn(submitCls, "mt-4")}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
            Confirm & enter PHINE-ERP
          </button>
          <button
            onClick={() => api("/api/auth/session").then(() => window.location.reload())}
            className="mt-3 w-full text-center text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            Skip for now — enable later from Settings
          </button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      step={{ n: step, total: 4, label: step === 1 ? "Institute" : step === 2 ? "Fiscal year" : step === 3 ? "MD account" : "Security" }}
    >
      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.div key="s1" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.22 }} className="space-y-4">
            <div>
              <div className="mb-1 flex items-center gap-2"><Building2 className="h-4 w-4 text-[var(--gold)]" /><p className="hud-label">INSTITUTE SETUP</p></div>
              <h2 className="text-2xl font-bold tracking-tight">Name your institution</h2>
            </div>
            <Field label="Institute name" icon={Building2}>
              <input value={instituteName} onChange={(e) => setInstituteName(e.target.value)} className={inputCls} placeholder="Institute of…" />
            </Field>
            <Field label="Type" icon={Sparkles}>
              <select value={instituteType} onChange={(e) => setInstituteType(e.target.value)} className={inputCls}>
                <option value="INSTITUTE">Institute</option>
                <option value="COLLEGE">College</option>
                <option value="UNIVERSITY">University</option>
                <option value="SCHOOL">School</option>
                <option value="ACADEMY">Academy</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="NTN (optional)" icon={BadgeCheck}>
                <input value={ntn} onChange={(e) => setNtn(e.target.value)} className={inputCls} placeholder="0000000-0" />
              </Field>
              <Field label="STRN (optional)" icon={BadgeCheck}>
                <input value={strn} onChange={(e) => setStrn(e.target.value)} className={inputCls} placeholder="00-00-0000-000-00" />
              </Field>
            </div>
            <Field label="Campus name" icon={Building2}>
              <input value={campusName} onChange={(e) => setCampusName(e.target.value)} className={inputCls} placeholder="Main Campus — City" />
            </Field>
            <button onClick={() => setStep(2)} disabled={!instituteName.trim()} className={submitCls}>
              Continue <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div key="s2" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.22 }} className="space-y-4">
            <div>
              <div className="mb-1 flex items-center gap-2"><CalendarRange className="h-4 w-4 text-[var(--gold)]" /><p className="hud-label">FISCAL YEAR</p></div>
              <h2 className="text-2xl font-bold tracking-tight">Set the reporting year</h2>
              <p className="mt-1 text-xs text-muted-foreground">The ledger, budgets and board packs all follow this window. You can add more years later.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Starts" icon={CalendarRange}>
                <input type="date" value={fiscalStart} onChange={(e) => setFiscalStart(e.target.value)} className={inputCls} />
              </Field>
              <Field label="Ends" icon={CalendarRange}>
                <input type="date" value={fiscalEnd} onChange={(e) => setFiscalEnd(e.target.value)} className={inputCls} />
              </Field>
            </div>
            <ErrorNote message={error} />
            <div className="flex gap-2">
              <button onClick={() => setStep(1)} className="grid h-11 w-11 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:text-foreground" aria-label="Back">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button onClick={() => setStep(3)} disabled={!fiscalStart || !fiscalEnd} className={submitCls}>
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div key="s3" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.22 }} className="space-y-4">
            <div>
              <div className="mb-1 flex items-center gap-2"><UserIcon className="h-4 w-4 text-[var(--gold)]" /><p className="hud-label">MD ACCOUNT — THE ONE ABOVE ALL</p></div>
              <h2 className="text-2xl font-bold tracking-tight">Create the Managing Director</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                This is the only MD account. From it, every department account will be created and granted access. Type the password yourself — nothing is pre-filled.
              </p>
            </div>
            <Field label="MD full name" icon={UserIcon}>
              <input value={mdName} onChange={(e) => setMdName(e.target.value)} className={inputCls} placeholder="Full name" />
            </Field>
            <Field label="Email" icon={Mail}>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="md@institute.edu.pk" autoComplete="username" />
            </Field>
            <Field label="Password" icon={Lock}>
              <PasswordInput value={password} onChange={setPassword} placeholder="Min 12 chars · upper · lower · number · symbol" />
            </Field>
            <PasswordMeter value={password} />
            <Field label="Confirm password" icon={Lock}>
              <PasswordInput value={confirm} onChange={setConfirm} placeholder="Repeat the password" />
            </Field>
            {confirm.length > 0 && !passwordsMatch && <p className="text-[11px] text-[var(--signal-red)]">Passwords do not match.</p>}
            <ErrorNote message={error} />
            <div className="flex gap-2">
              <button onClick={() => setStep(2)} className="grid h-11 w-11 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:text-foreground" aria-label="Back">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => setStep(4)}
                disabled={!mdName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !policyOk || !passwordsMatch}
                className={submitCls}
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}

        {step === 4 && (
          <motion.div key="s4" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.22 }} className="space-y-4">
            <div>
              <div className="mb-1 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[var(--gold)]" /><p className="hud-label">SECURITY</p></div>
              <h2 className="text-2xl font-bold tracking-tight">Two-factor authentication</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Strongly recommended for the MD account. Requires any TOTP authenticator app.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEnable2fa((s) => !s)}
              className={cn(
                "flex w-full items-center justify-between rounded-xl border p-4 text-left transition-all",
                enable2fa ? "border-[rgba(240,165,0,0.5)] bg-[rgba(240,165,0,0.07)]" : "border-border bg-muted/30 hover:border-[rgba(240,165,0,0.3)]"
              )}
              aria-pressed={enable2fa}
            >
              <span>
                <span className="block text-sm font-semibold">Enable 2FA now</span>
                <span className="hud-label mt-0.5 block">TOTP · 30s codes · works offline</span>
              </span>
              <span className={cn("grid h-6 w-6 place-items-center rounded-md border", enable2fa ? "border-[var(--gold)] bg-[var(--gold)] text-black" : "border-border")}>
                {enable2fa && <Check className="h-4 w-4" />}
              </span>
            </button>
            <ErrorNote message={error} />
            <div className="flex gap-2">
              <button onClick={() => setStep(3)} className="grid h-11 w-11 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:text-foreground" aria-label="Back">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button onClick={finish} disabled={busy} className={submitCls}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Create the MD & sign in
              </button>
            </div>
            <p className="text-center text-[10.5px] leading-relaxed text-muted-foreground">
              The wizard locks permanently after this. Every future account is created by the MD from User Management.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}

// ------------------------------------------------------------
// LOGIN
// ------------------------------------------------------------

export function LoginScreen({ onDone, entityName }: { onDone: (user: SessionUser, acting?: import("@/lib/store").ActingUser | null) => void; entityName?: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needTotp, setNeedTotp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ ok: boolean; user: { id: string; name: string; email: string; role: string; department?: string | null; mustChangePassword: boolean; permissions?: Record<string, string | string[]> | null } }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, totp: needTotp ? totp : undefined }),
      });
      onDone(
        {
          id: res.user.id, name: res.user.name, email: res.user.email, role: res.user.role,
          department: res.user.department ?? null, totpEnabled: needTotp, mustChangePassword: res.user.mustChangePassword,
        },
        {
          id: res.user.id, name: res.user.name, email: res.user.email, role: res.user.role,
          department: res.user.department ?? null, permissions: res.user.permissions ?? null,
        }
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === "TOTP_REQUIRED") {
        setNeedTotp(true);
        setError(null);
      } else {
        setError(err instanceof ApiError ? err.message : "Sign-in failed — please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="hud-panel hud-panel-glow p-7">
        <div className="mb-1 flex items-center gap-2">
          <Lock className="h-4 w-4 text-[var(--gold)]" />
          <p className="hud-label">RESTRICTED ACCESS</p>
        </div>
        <h2 className="text-2xl font-bold tracking-tight">Sign in</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {entityName ? `${entityName} · ` : ""}Accounts are issued by the MD — there is no public registration.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Email" icon={Mail}>
            <input
              type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className={inputCls} placeholder="you@institute.edu.pk" autoComplete="username" required
            />
          </Field>
          <Field label="Password" icon={KeyRound}>
            <span className="relative block">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                className={inputCls} placeholder="••••••••••••" autoComplete="current-password" required
              />
            </span>
          </Field>
          <AnimatePresence>
            {needTotp && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <Field label="Authenticator code" icon={Smartphone}>
                  <input
                    value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className={cn(inputCls, "text-center font-mono text-lg tracking-[0.4em]")}
                    placeholder="000000" inputMode="numeric" autoFocus
                  />
                </Field>
              </motion.div>
            )}
          </AnimatePresence>
          <ErrorNote message={error} />
          <button type="submit" disabled={busy || (needTotp && totp.length !== 6)} className={submitCls}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {needTotp ? "Verify & sign in" : "Sign in"}
          </button>
        </form>
        <p className="mt-5 border-t border-border pt-4 text-[10.5px] leading-relaxed text-muted-foreground">
          Forgot your password? An authorized admin resets it from User Management — the new password must be changed at first login.
        </p>
      </div>
    </AuthShell>
  );
}

// ------------------------------------------------------------
// INVITE ACCEPTANCE
// ------------------------------------------------------------

interface InviteInfo { name: string; email: string; role: string; invitedBy: string; roleLabel: string }

export function InviteAcceptScreen({ token, onDone }: { token: string; onDone: (user: SessionUser, acting?: import("@/lib/store").ActingUser | null) => void }) {
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useMemo(() => {
    fetch(`/api/auth/accept-invite?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Invalid invite");
        setInfo({ ...d.invite, roleLabel: d.invite.role });
      })
      .catch((e) => setInvalid(e.message));
  }, [token]);

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ ok: boolean; user: { id: string; name: string; email: string; role: string; department?: string | null; permissions?: Record<string, string | string[]> | null } }>("/api/auth/accept-invite", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      onDone(
        {
          id: res.user.id, name: res.user.name, email: res.user.email, role: res.user.role,
          department: res.user.department ?? null, totpEnabled: false, mustChangePassword: false,
        },
        {
          id: res.user.id, name: res.user.name, email: res.user.email, role: res.user.role,
          department: res.user.department ?? null, permissions: res.user.permissions ?? null,
        }
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not accept the invite.");
    } finally {
      setBusy(false);
    }
  };

  const policyOk = useMemo(() => POLICY_RULES.every((r) => r.test(password)), [password]);

  return (
    <AuthShell>
      <div className="hud-panel hud-panel-glow p-7">
        <div className="mb-1 flex items-center gap-2">
          <Mail className="h-4 w-4 text-[var(--gold)]" />
          <p className="hud-label">ACCOUNT INVITE</p>
        </div>
        {invalid && (
          <>
            <h2 className="text-xl font-bold tracking-tight text-[var(--signal-red)]">Invite unavailable</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{invalid}</p>
            <button onClick={() => window.location.assign("/")} className={cn(submitCls, "mt-6")}>
              Go to sign-in
            </button>
          </>
        )}
        {!invalid && !info && <div className="shimmer mt-4 h-40 rounded-lg" />}
        {info && (
          <>
            <h2 className="text-2xl font-bold tracking-tight">Welcome, {info.name}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {info.invitedBy} invited you to join as <strong className="text-foreground">{info.roleLabel}</strong> ({info.email}). Set your own password — it is never shared with anyone, including the MD.
            </p>
            <div className="mt-6 space-y-4">
              <Field label="Your password" icon={Lock}>
                <PasswordInput value={password} onChange={setPassword} placeholder="Min 12 chars · upper · lower · number · symbol" />
              </Field>
              <PasswordMeter value={password} />
              <Field label="Confirm password" icon={Lock}>
                <PasswordInput value={confirm} onChange={setConfirm} placeholder="Repeat the password" />
              </Field>
              {confirm.length > 0 && password !== confirm && <p className="text-[11px] text-[var(--signal-red)]">Passwords do not match.</p>}
              <ErrorNote message={error} />
              <button onClick={accept} disabled={busy || !policyOk || password !== confirm} className={submitCls}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
                Activate my account
              </button>
            </div>
          </>
        )}
      </div>
    </AuthShell>
  );
}

// ------------------------------------------------------------
// FORCED PASSWORD CHANGE (admin-issued credentials)
// ------------------------------------------------------------

export function ForcePasswordChange({ onDone }: { onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const policyOk = useMemo(() => POLICY_RULES.every((r) => r.test(next)), [next]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/password", { method: "POST", body: JSON.stringify({ current, next }) });
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not change the password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="hud-panel hud-panel-glow p-7">
        <div className="mb-1 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[var(--signal-amber)]" />
          <p className="hud-label">FIRST LOGIN · CHANGE REQUIRED</p>
        </div>
        <h2 className="text-2xl font-bold tracking-tight">Set your own password</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          An admin issued temporary credentials. Choose a new password before continuing.
        </p>
        <div className="mt-6 space-y-4">
          <Field label="Current (temporary) password" icon={Lock}>
            <PasswordInput value={current} onChange={setCurrent} placeholder="The one the admin gave you" />
          </Field>
          <Field label="New password" icon={KeyRound}>
            <PasswordInput value={next} onChange={setNext} placeholder="Min 12 chars · upper · lower · number · symbol" />
          </Field>
          <PasswordMeter value={next} />
          <Field label="Confirm new password" icon={Lock}>
            <PasswordInput value={confirm} onChange={setConfirm} placeholder="Repeat the new password" />
          </Field>
          {confirm.length > 0 && next !== confirm && <p className="text-[11px] text-[var(--signal-red)]">Passwords do not match.</p>}
          <ErrorNote message={error} />
          <button onClick={submit} disabled={busy || !policyOk || next !== confirm} className={submitCls}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            Save & continue
          </button>
        </div>
      </div>
    </AuthShell>
  );
}
