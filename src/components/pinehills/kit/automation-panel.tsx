"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  CalendarClock,
  Coins,
  Loader2,
  Play,
  Radio,
  Save,
  Timer,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HudPanel, Skeleton } from "@/components/pinehills/kit/core";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

/**
 * Automation — control surface for the PHINE-ERP scheduler daemon
 * (mini-services/scheduler, port 3031 via the gateway).
 *
 * The daemon reads its schedule from the app's own Settings keys, so every
 * change here is a normal audited settings update: the panel simply writes
 * `reminder_auto_enabled` / `reminder_auto_hour` /
 * `deposit_interest_auto_enabled` / `deposit_interest_auto_day` through
 * PATCH /api/settings, then the daemon picks them up on its next 30s tick.
 */

const SCHEDULER_BASE = "/api/scheduler/status";
const RUN_BASE = "/api/scheduler/run";

interface JobRun {
  job: string;
  at: string;
  ok: boolean;
  summary: string;
  trigger: "schedule" | "manual";
}

interface SchedulerStatus {
  ok: boolean;
  startedAt: string | null;
  now: string;
  settings: {
    reminderAutoEnabled: boolean;
    reminderAutoHour: number;
    reminderAutoChannel: string;
    interestAutoEnabled: boolean;
    interestAutoDay: number;
  };
  lastRuns: { reminders?: JobRun; interest?: JobRun };
  history: JobRun[];
  next: { reminders: string | null; interest: string | null };
}

function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function fmtUptime(startedAt: string | null): string {
  if (!startedAt) return "—";
  const sec = Math.max(0, Math.round((Date.now() - new Date(startedAt).getTime()) / 1000));
  if (sec < 90) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 90) return `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 36) return `${h}h ${min % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function hoursAgo(iso: string | null | undefined): string {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 90_000) return "just now";
  const min = Math.round(diff / 60_000);
  if (min < 90) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function AutomationPanel() {
  const { toast } = useToast();
  const [status, setStatus] = useState<SchedulerStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [reminderHour, setReminderHour] = useState("9");
  const [reminderChannel, setReminderChannel] = useState("SMS");
  const [interestEnabled, setInterestEnabled] = useState(true);
  const [interestDay, setInterestDay] = useState("1");
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const dirty = useRef(false);

  // Reminder gateway — sandbox (logged delivery) or webhook (JSON POST).
  const [gatewayMode, setGatewayMode] = useState<string>("sandbox");
  const [gatewayUrl, setGatewayUrl] = useState("");
  const [gatewaySaving, setGatewaySaving] = useState(false);
  const gatewayLoaded = useRef(false);

  const load = useCallback(async () => {
    try {
      const s = await api<SchedulerStatus>(SCHEDULER_BASE, { cache: "no-store" });
      setStatus(s);
      setStatusError(false);
      if (!dirty.current) {
        setRemindersEnabled(s.settings.reminderAutoEnabled);
        setReminderHour(String(s.settings.reminderAutoHour));
        if (["TEXT", "SMS", "WHATSAPP"].includes(s.settings.reminderAutoChannel)) setReminderChannel(s.settings.reminderAutoChannel);
        setInterestEnabled(s.settings.interestAutoEnabled);
        setInterestDay(String(s.settings.interestAutoDay));
      }
    } catch {
      setStatusError(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 30_000); // live mirror of the daemon tick
    return () => clearInterval(t);
  }, [load]);

  // Gateway config lives in audited Settings — read once on mount.
  useEffect(() => {
    void (async () => {
      try {
        const d = await api<{ settings: { key: string; value: string }[] }>("/api/settings");
        const mode = d.settings.find((s) => s.key === "reminder_gateway_mode")?.value;
        const url = d.settings.find((s) => s.key === "reminder_gateway_url")?.value;
        if (mode === "webhook" || mode === "sandbox") setGatewayMode(mode);
        if (typeof url === "string") setGatewayUrl(url);
      } catch {
        /* defaults stand */
      } finally {
        gatewayLoaded.current = true;
      }
    })();
  }, []);

  async function saveGateway() {
    setGatewaySaving(true);
    try {
      const mode = gatewayMode === "webhook" ? "webhook" : "sandbox";
      await api("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          settings: [
            { key: "reminder_gateway_mode", value: mode },
            { key: "reminder_gateway_url", value: gatewayUrl.trim() },
          ],
        }),
      });
      toast({
        title: "Reminder gateway saved",
        description:
          mode === "webhook" && !gatewayUrl.trim()
            ? "Webhook mode with no URL — reminders will be held QUEUED until a URL is set."
            : `Sweeps will deliver via ${mode.toUpperCase()}. Every delivery status is stored on the reminder log.`,
      });
    } catch (e) {
      toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setGatewaySaving(false);
    }
  }

  async function saveAutomation() {
    setSaving(true);
    try {
      const hour = Math.min(23, Math.max(0, Math.floor(Number(reminderHour) || 0)));
      const day = Math.min(28, Math.max(1, Math.floor(Number(interestDay) || 1)));
      await api("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          settings: [
            { key: "reminder_auto_enabled", value: remindersEnabled ? "true" : "false" },
            { key: "reminder_auto_hour", value: String(hour) },
            { key: "reminder_auto_channel", value: ["TEXT", "SMS", "WHATSAPP"].includes(reminderChannel) ? reminderChannel : "SMS" },
            { key: "deposit_interest_auto_enabled", value: interestEnabled ? "true" : "false" },
            { key: "deposit_interest_auto_day", value: String(day) },
          ],
        }),
      });
      dirty.current = false;
      setReminderHour(String(hour));
      setInterestDay(String(day));
      toast({ title: "Automation schedule saved", description: "The daemon picks up the new schedule within 30 seconds." });
      void load();
    } catch (e) {
      toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  async function runNow(job: "reminders" | "interest") {
    setRunning(job);
    try {
      const res = await api<{ ok: boolean; run: JobRun }>(`${RUN_BASE}/${job}`, { method: "POST" });
      toast({
        title: res.run.ok ? `${job === "reminders" ? "Reminder sweep" : "Interest accrual"} completed` : "Job failed",
        description: res.run.summary,
        variant: res.run.ok ? "default" : "destructive",
      });
      void load();
    } catch (e) {
      toast({ title: "Run failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setRunning(null);
    }
  }

  const online = !statusError && status?.ok === true;
  const lastRem = status?.lastRuns?.reminders;
  const lastInt = status?.lastRuns?.interest;

  return (
    <HudPanel className="mt-4 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <Zap className="h-4 w-4 text-[var(--gold)]" />
        <p className="text-sm font-semibold">Automation</p>
        <span
          className={cn(
            "ml-1 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-wider uppercase",
            online
              ? "border-[rgba(0,229,138,0.3)] bg-[rgba(0,229,138,0.12)] text-[var(--signal-emerald)]"
              : "border-[rgba(255,59,59,0.35)] bg-[rgba(255,59,59,0.12)] text-[var(--signal-red)]"
          )}
        >
          <span
            className="pulse-dot"
            data-tone={online ? "emerald" : "red"}
            aria-hidden
          />
          {online ? "Scheduler online" : "Scheduler offline"}
        </span>
        {online && (
          <span className="hud-label ml-auto hidden sm:flex items-center gap-1">
            <Timer className="h-3 w-3" /> UP {fmtUptime(status?.startedAt ?? null)}
          </span>
        )}
      </div>

      <div className="grid gap-4 px-4 py-4 lg:grid-cols-2">
        {/* Job cards */}
        <div className="grid gap-3">
          {status === null && !statusError ? (
            <>
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </>
          ) : (
            <>
              <div className="overflow-hidden rounded-md border border-border bg-white/[0.02] p-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5 shrink-0 text-[var(--signal-amber)]" />
                  <p className="text-xs font-semibold">Fee reminder sweep</p>
                  <span className="hud-label ml-auto">DAILY</span>
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                  {lastRem ? `${lastRem.ok ? "✓" : "✗"} ${lastRem.summary}` : "No run recorded yet — the daemon sweeps once per day past the scheduled hour."}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="hud-label">LAST {hoursAgo(lastRem?.at).toUpperCase()}</span>
                  {status?.next.reminders && (
                    <span className="hud-label text-[var(--signal-cyan)]">NEXT {fmtWhen(status.next.reminders)}</span>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="ml-auto h-7 shrink-0 gap-1 px-2 text-[10px]"
                    disabled={running !== null || !online}
                    onClick={() => void runNow("reminders")}
                  >
                    {running === "reminders" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                    Run now
                  </Button>
                </div>
              </div>

              <div className="overflow-hidden rounded-md border border-border bg-white/[0.02] p-3">
                <div className="flex items-center gap-2">
                  <Coins className="h-3.5 w-3.5 shrink-0 text-[var(--signal-cyan)]" />
                  <p className="text-xs font-semibold">Deposit interest accrual</p>
                  <span className="hud-label ml-auto">MONTH-START</span>
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                  {lastInt ? `${lastInt.ok ? "✓" : "✗"} ${lastInt.summary}` : "No run recorded yet — accruals post at month-start with a catch-up window."}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="hud-label">LAST {hoursAgo(lastInt?.at).toUpperCase()}</span>
                  {status?.next.interest && (
                    <span className="hud-label text-[var(--signal-cyan)]">NEXT {fmtWhen(status.next.interest)}</span>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="ml-auto h-7 shrink-0 gap-1 px-2 text-[10px]"
                    disabled={running !== null || !online}
                    onClick={() => void runNow("interest")}
                  >
                    {running === "interest" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                    Run now
                  </Button>
                </div>
              </div>

              {status && status.history.length > 0 && (
                <div className="rounded-md border border-border bg-white/[0.02] p-3">
                  <p className="hud-label mb-2">RECENT RUNS</p>
                  <div className="hud-scroll max-h-36 overflow-y-auto">
                    <ul className="space-y-1.5">
                      {status.history.slice(0, 8).map((h, i) => (
                        <li key={`${h.at}-${i}`} className="flex items-start gap-2 text-[11px] leading-snug">
                          <span
                            className={cn(
                              "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                              h.ok ? "bg-[var(--signal-emerald)]" : "bg-[var(--signal-red)]"
                            )}
                          />
                          <span className="font-mono text-[10px] text-muted-foreground tnum">{fmtWhen(h.at)}</span>
                          <span className="min-w-0 flex-1 truncate text-muted-foreground" title={h.summary}>
                            <span className="mr-1.5 font-mono text-[9px] uppercase tracking-wider text-[var(--gold)]/80">
                              {h.trigger === "manual" ? "MANUAL" : "AUTO"}
                            </span>
                            {h.summary}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Schedule config — written to audited Settings */}
        <div className="rounded-md border border-border bg-white/[0.02] p-3.5">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-3.5 w-3.5 text-[var(--gold)]" />
            <p className="text-xs font-semibold">Schedule</p>
            <span className="hud-label ml-auto">AUDITED SETTINGS</span>
          </div>

          <div className="mt-3 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <Label className="text-[11.5px]">Daily fee reminder sweep</Label>
                <p className="text-[10px] text-muted-foreground">Idempotent — cooldown prevents double reminders.</p>
              </div>
              <Switch
                checked={remindersEnabled}
                onCheckedChange={(v) => {
                  dirty.current = true;
                  setRemindersEnabled(v);
                }}
                aria-label="Enable daily fee reminder sweep"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="auto-hour" className="text-[11px]">Sweep hour (0–23)</Label>
                <Input
                  id="auto-hour"
                  type="number"
                  min={0}
                  max={23}
                  value={reminderHour}
                  onChange={(e) => {
                    dirty.current = true;
                    setReminderHour(e.target.value);
                  }}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="auto-day" className="text-[11px]">Interest day (1–28)</Label>
                <Input
                  id="auto-day"
                  type="number"
                  min={1}
                  max={28}
                  value={interestDay}
                  onChange={(e) => {
                    dirty.current = true;
                    setInterestDay(e.target.value);
                  }}
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="auto-channel" className="text-[11px]">Sweep channel</Label>
              <Select
                value={reminderChannel}
                onValueChange={(v) => {
                  dirty.current = true;
                  setReminderChannel(v);
                }}
              >
                <SelectTrigger id="auto-channel" className="h-8 font-mono text-xs" aria-label="Automatic sweep channel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SMS">SMS — text message</SelectItem>
                  <SelectItem value="WHATSAPP">WHATSAPP — WhatsApp relay</SelectItem>
                  <SelectItem value="TEXT">TEXT — plain copy log</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <Label className="text-[11.5px]">Month-start deposit interest</Label>
                <p className="text-[10px] text-muted-foreground">Accrues prior month; queued to vouchers for approval.</p>
              </div>
              <Switch
                checked={interestEnabled}
                onCheckedChange={(v) => {
                  dirty.current = true;
                  setInterestEnabled(v);
                }}
                aria-label="Enable month-start deposit interest accrual"
              />
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
            <p className="flex-1 text-[10px] leading-relaxed text-muted-foreground">
              The daemon runs off-app and re-reads these keys every 30s. Runs are audited under the Institute Admin.
            </p>
            <Button size="sm" className="h-8 gap-1.5 px-3" disabled={saving || !online} onClick={() => void saveAutomation()}>
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save schedule
            </Button>
          </div>
        </div>
      </div>

      {/* Reminder gateway — pluggable delivery provider */}
      <div className="border-t border-border px-4 py-4">
        <div className="rounded-md border border-border bg-white/[0.02] p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Radio className="h-3.5 w-3.5 text-[var(--signal-cyan)]" />
            <p className="text-xs font-semibold">Reminder gateway</p>
            <span
              className={cn(
                "rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wider uppercase",
                gatewayMode === "webhook"
                  ? "border-[rgba(0,229,255,0.3)] bg-[rgba(0,229,255,0.08)] text-[var(--signal-cyan)]"
                  : "border-border bg-white/5 text-muted-foreground"
              )}
            >
              {gatewayMode}
            </span>
            <span className="hud-label ml-auto hidden sm:block">PLUGGABLE PROVIDER · BEST-EFFORT, NEVER BLOCKS THE SWEEP</span>
          </div>
          <div className="mt-3 grid gap-3 lg:grid-cols-[200px_1fr_auto] lg:items-end">
            <div className="grid gap-1.5">
              <Label htmlFor="gateway-mode" className="text-[11px]">Delivery mode</Label>
              <Select value={gatewayMode} onValueChange={setGatewayMode}>
                <SelectTrigger id="gateway-mode" className="h-8 font-mono text-xs" aria-label="Gateway mode"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sandbox">SANDBOX — log only</SelectItem>
                  <SelectItem value="webhook">WEBHOOK — JSON POST</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="gateway-url" className="text-[11px]">Gateway endpoint URL {gatewayMode === "sandbox" && <span className="font-normal text-muted-foreground">(used in webhook mode)</span>}</Label>
              <Input
                id="gateway-url"
                value={gatewayUrl}
                onChange={(e) => setGatewayUrl(e.target.value)}
                placeholder="https://sms-gateway.example/send"
                className="h-8 font-mono text-xs"
                type="url"
                disabled={gatewayLoaded.current === false}
              />
            </div>
            <Button size="sm" variant="outline" className="h-8 gap-1.5 px-3" disabled={gatewaySaving} onClick={() => void saveGateway()}>
              {gatewaySaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save gateway
            </Button>
          </div>
          <p className="mt-2.5 text-[10px] leading-relaxed text-muted-foreground">
            Webhook payloads are <code className="font-mono text-[9.5px] text-[var(--gold)]">{ "{ channel, to, message, institute }" }</code> with a 5s timeout — any JSON-POST provider fits (SMS relay, WhatsApp bridge).
            Sandbox mode logs delivery without calling out; a failed call marks the log FAILED with the verbatim error.
          </p>
        </div>
      </div>
    </HudPanel>
  );
}
