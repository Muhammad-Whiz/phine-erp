"use client";

// ============================================================
// PHINE-ERP — /signup
// Invite-only onboarding. With ?invite=<token> the one-time
// acceptance flow runs; without it, a code entry screen.
// There is deliberately no public registration.
// ============================================================

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, KeyRound, MailQuestion } from "lucide-react";
import { InviteAcceptScreen } from "@/components/pinehills/auth";
import { usePineHills, type ActingUser, type SessionUser } from "@/lib/store";
import { Skeleton } from "@/components/pinehills/kit/core";

const EASE = [0.22, 1, 0.36, 1] as const;

function AuthBackdrop() {
  return (
    <>
      <div className="ambient-bg" aria-hidden="true" />
      <div className="grid-overlay" aria-hidden="true" />
    </>
  );
}

/** No token yet — ask for the invite code handed over by the MD. */
function InviteCodeEntry() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError("Paste the invite code or link you received.");
      return;
    }
    // Accept either the raw token or a full /signup?invite=… link.
    const match = trimmed.match(/invite=([A-Za-z0-9_-]+)/);
    const token = match ? match[1] : trimmed.replace(/^.*\//, "");
    if (!token) {
      setError("That does not look like an invite code.");
      return;
    }
    router.push(`/signup?invite=${encodeURIComponent(token)}`);
  };

  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: EASE }}
      className="hud-panel hud-panel-glow w-full max-w-md p-7 sm:p-8"
    >
      <span className="relative mb-5 grid h-14 w-14 place-items-center overflow-hidden rounded-xl bg-black/40 p-1.5 ring-1 ring-[rgba(240,165,0,0.35)] shadow-[0_0_28px_rgba(240,165,0,0.18)]">
        <img src="/brand/pinehills-logo.png" alt="Pine Hills INAHS shield" className="h-full w-full object-contain" />
      </span>
      <div className="mb-1 flex items-center gap-2">
        <MailQuestion className="h-4 w-4 text-[var(--gold)]" aria-hidden="true" />
        <p className="hud-label">INVITE-ONLY SYSTEM</p>
      </div>
      <h1 className="text-2xl font-bold tracking-tight">Have an invite code?</h1>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        PHINE-ERP has no public registration. The Managing Director issues every account as a one-time invite — paste yours to set your password and activate access.
      </p>
      <form onSubmit={go} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="invite-code" className="hud-label mb-1.5 block">
            Invite code or link
          </label>
          <span className="relative block">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              id="invite-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(null);
              }}
              className="h-10 w-full rounded-lg border border-border bg-muted/40 pl-9 pr-3 font-mono text-sm outline-none transition-all focus:border-[rgba(240,165,0,0.55)] focus:bg-muted focus:shadow-[0_0_0_3px_rgba(240,165,0,0.14)] aria-[invalid=true]:border-[rgba(255,59,59,0.6)]"
              placeholder="e.g. a1b2c3… or /signup?invite=…"
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={error ? "invite-code-error" : undefined}
            />
          </span>
        </div>
        {error && (
          <p id="invite-code-error" role="alert" className="text-xs font-medium text-[var(--signal-red)]">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="auth-sheen flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.015] active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
        >
          Continue with invite
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
      <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
        <a href="/login" className="text-xs font-semibold text-[var(--gold)] transition-colors hover:text-[#ffd28a]">
          ← Already activated? Sign in
        </a>
        <span className="hud-label">© PINE HILLS INAHS</span>
      </div>
    </motion.div>
  );
}

export default function SignupPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let alive = true;
    const invite = new URLSearchParams(window.location.search).get("invite");
    fetch("/api/auth/session")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("session unavailable"))))
      .then((s: { authenticated: boolean; needsSetup: boolean }) => {
        if (!alive) return;
        if (s.needsSetup) router.replace("/setup");
        else if (s.authenticated && !invite) router.replace("/");
        else {
          setToken(invite);
          setChecking(false);
        }
      })
      .catch(() => {
        if (alive) {
          setToken(invite);
          setChecking(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [router]);

  const onAccepted = (user: SessionUser, acting?: ActingUser | null) => {
    const { setSessionUser, setActingUser } = usePineHills.getState();
    setSessionUser(user);
    setActingUser(
      acting ?? { id: user.id, name: user.name, email: user.email, role: user.role, department: user.department }
    );
    // Arm the fighter-pilot sky-drop entrance for the shell.
    try { sessionStorage.setItem("phine-skydrop", String(Date.now())); } catch { /* private mode */ }
    router.replace("/");
  };

  // The acceptance screen is full-screen by design (its own AuthShell).
  if (token) return <InviteAcceptScreen token={token} onDone={onAccepted} />;

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#08090B] px-4 py-10">
      <AuthBackdrop />
      <div className="relative z-10 flex w-full justify-center">
        {checking ? <Skeleton className="h-96 w-full max-w-md rounded-2xl" /> : <InviteCodeEntry />}
      </div>
      <p className="hud-label absolute bottom-5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap">
        PHINE-ERP · Command your institution.
      </p>
    </main>
  );
}
