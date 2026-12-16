"use client";

// ============================================================
// PHINE-ERP — /setup
// First-boot bootstrap: the ONE Managing Director account is
// created here and the entity is sealed. The wizard is locked
// forever after bootstrap — late arrivals are redirected.
// ============================================================

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SetupWizard } from "@/components/pinehills/auth";
import { usePineHills, type SessionUser } from "@/lib/store";
import { Skeleton } from "@/components/pinehills/kit/core";

export default function SetupPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/session")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("session unavailable"))))
      .then((s: { authenticated: boolean; needsSetup: boolean }) => {
        if (!alive) return;
        if (!s.needsSetup) router.replace(s.authenticated ? "/" : "/login");
        else setReady(true);
      })
      .catch(() => {
        if (alive) router.replace("/login");
      });
    return () => {
      alive = false;
    };
  }, [router]);

  const onDone = (user: SessionUser) => {
    const { setSessionUser, setActingUser } = usePineHills.getState();
    setSessionUser(user);
    setActingUser({ id: user.id, name: user.name, email: user.email, role: user.role, department: user.department });
    router.replace("/");
  };

  // The wizard is full-screen by design (its own AuthShell).
  if (!ready) {
    return (
      <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#08090B] px-4">
        <div className="ambient-bg" aria-hidden="true" />
        <div className="grid-overlay" aria-hidden="true" />
        <Skeleton className="relative z-10 h-[560px] w-full max-w-3xl rounded-2xl" aria-hidden="true" />
      </main>
    );
  }
  return <SetupWizard onDone={onDone} />;
}
