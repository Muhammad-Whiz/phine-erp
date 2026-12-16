"use client";

import { useCallback, useEffect, useState } from "react";
import { DatabaseBackup, Download, ShieldCheck, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { usePineHills } from "@/lib/store";
import { useToast } from "@/hooks/use-toast";
import { HudPanel } from "@/components/pinehills/kit/core";

interface SnapshotInfo {
  key: string;
  date: string;
  bytes: number;
  rows: number;
  tables: number;
  auto: boolean;
}

/**
 * DATA SAFETY — MD/Institute-Admin-only panel.
 * Shows the rolling snapshot vault (every table, gzipped, stored inside the
 * database), lets the MD snapshot on demand and download a full JSON backup.
 * Cron snapshots nightly at 02:00 UTC via /api/scheduler/run/backup.
 */
export function DataSafetyPanel() {
  const role = usePineHills((s) => s.actingUser?.role ?? "");
  const { toast } = useToast();
  const [snapshots, setSnapshots] = useState<SnapshotInfo[] | null>(null);
  const [busy, setBusy] = useState(false);

  const isOffice = role === "MD" || role === "INSTITUTE_ADMIN" || role === "SUPER_ADMIN";

  const load = useCallback(async () => {
    if (!isOffice) return;
    try {
      const r = await api<{ snapshots: SnapshotInfo[] }>("/api/backup");
      setSnapshots(r.snapshots);
    } catch {
      setSnapshots([]);
    }
  }, [isOffice]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isOffice) return null;

  async function snapshotNow() {
    setBusy(true);
    try {
      await api("/api/scheduler/run/backup", { method: "POST" });
      toast({ title: "Snapshot stored", description: "Every table captured into the vault — nothing can go back." });
      await load();
    } catch (e) {
      toast({ title: "Snapshot failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  const latest = snapshots?.[0];

  return (
    <HudPanel className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg border border-emerald-500/25 bg-emerald-500/10">
            <DatabaseBackup className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          </div>
          <div>
            <p className="hud-label">DATA SAFETY · SNAPSHOT VAULT</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              Every table imaged nightly at 02:00 — nothing is ever lost, nothing goes back. Audit chain included.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="h-9" onClick={() => void load()} aria-label="Refresh snapshot list">
            <RefreshCw className={cn("h-3.5 w-3.5", !snapshots && "animate-spin")} />
          </Button>
          <Button className="h-9 bg-primary text-primary-foreground" onClick={() => void snapshotNow()} disabled={busy}>
            <ShieldCheck className="h-3.5 w-3.5" /> {busy ? "Snapshotting…" : "Snapshot now"}
          </Button>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {!snapshots && <div className="shimmer h-12 rounded-lg" />}
        {snapshots && snapshots.length === 0 && (
          <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
            No snapshots yet — press <span className="font-semibold text-foreground">Snapshot now</span> to seal the
            current state of the institute.
          </p>
        )}
        {snapshots?.slice(0, 7).map((s) => (
          <div
            key={s.key}
            className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/40 px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate font-mono text-xs" style={{ fontVariantNumeric: "tabular-nums" }}>
                {new Date(s.date).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
              </p>
              <p className="hud-label mt-0.5">
                {s.rows.toLocaleString()} rows · {s.tables} tables · {Math.max(1, Math.round(s.bytes / 1024))} KB
              </p>
            </div>
            <a
              href={`/api/backup?download=${encodeURIComponent(s.key)}`}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border transition-colors hover:bg-muted"
              aria-label={`Download snapshot from ${s.date}`}
              title="Download full backup (JSON)"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          </div>
        ))}
      </div>

      {latest && (
        <p className="mt-3 text-[11px] text-muted-foreground">
          Latest snapshot:{" "}
          <span className="font-semibold text-foreground">
            {new Date(latest.date).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
          </span>{" "}
          — held inside the database and downloadable as a file. Keep a weekly copy on your own machine for
          belt-and-braces safety.
        </p>
      )}
    </HudPanel>
  );
}
