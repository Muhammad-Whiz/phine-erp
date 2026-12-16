"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Database, Activity } from "lucide-react";
import { usePineHills } from "@/lib/store";

export function Footer() {
  const { actingUser } = usePineHills();
  const [clock, setClock] = useState<string>("--:--:--");
  const [chainValid, setChainValid] = useState<boolean | null>(null);

  useEffect(() => {
    const tick = () => {
      setClock(new Date().toLocaleTimeString("en-GB", { hour12: false }));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const check = () =>
      fetch("/api/audit")
        .then((r) => r.json())
        .then((d) => setChainValid(!!d.chainValid))
        .catch(() => setChainValid(null));
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, []);

  return (
    <footer className="mt-auto border-t border-border bg-sidebar/60 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl no-print">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className={`h-3.5 w-3.5 ${chainValid === false ? "text-[var(--signal-red)]" : "text-[var(--signal-emerald)]"}`} />
          <span className={`font-mono text-[10px] tracking-wider ${chainValid === false ? "text-[var(--signal-red)]" : "text-[var(--signal-emerald)]"}`}>
            {chainValid === false ? "CHAIN BROKEN" : "HASH CHAIN VERIFIED"}
          </span>
        </div>
        <div className="hidden items-center gap-1.5 sm:flex">
          <Database className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="font-mono text-[10px] text-muted-foreground">
            PINE HILLS INAHS · ABBOTTABAD · PKR
          </span>
        </div>
        <div className="ml-auto flex items-center gap-5">
          <span className="hidden font-mono text-[10px] text-muted-foreground md:inline">
            {actingUser ? `ACTING: ${actingUser.name.toUpperCase()} · ${actingUser.role}` : "SESSION INITIALIZING"}
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
            <Activity className="h-3 w-3 text-[var(--signal-emerald)]" />
            <span className="tnum">{clock}</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
