"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownRight,
  BadgeCheck,
  Check,
  Clock,
  FileLock2,
  Send,
  ShieldCheck,
  TrendingUp,
  X,
} from "lucide-react";
import { api, fmtStamp, type EditRequestRow, type Role, type ThemeTokens } from "@/lib/erp";

// ============================================================
// REQUESTS PANEL — one component, two faces:
// · MD — the permission inbox: approve / reject Account Office
//   edit requests. Approving mints a single-use edit grant.
// · ACCOUNT_OFFICE — "my requests": live status of everything
//   it asked permission for.
// ============================================================

const STATUS_CHIP: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Waiting for MD", cls: "bg-amber-500/15 text-amber-600 border-amber-500/30" },
  APPROVED: { label: "Approved — 1 edit ready", cls: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30" },
  REJECTED: { label: "Declined by MD", cls: "bg-red-500/10 text-red-600 border-red-500/25" },
  USED: { label: "Edit spent — locked again", cls: "bg-black/[0.05] text-neutral-500 border-black/10" },
};

function statusChip(status: string, dark: boolean) {
  const base = STATUS_CHIP[status] ?? STATUS_CHIP.USED;
  if (dark) {
    return base.cls
      .replace("text-amber-600", "text-amber-300")
      .replace("text-emerald-700", "text-emerald-300")
      .replace("text-red-600", "text-red-300")
      .replace("text-neutral-500", "text-amber-100/50");
  }
  return base.cls;
}

export function RequestsPanel({
  open,
  onClose,
  role,
  t,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  role: Role;
  t: ThemeTokens;
  onChanged?: () => void;
}) {
  const isMD = role === "MD";
  const [rows, setRows] = useState<EditRequestRow[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const load = useCallback(() => {
    api<{ requests: EditRequestRow[] }>("/api/edit-requests")
      .then((d) => setRows(d.requests))
      .catch(() => setRows((r) => r ?? []));
  }, []);

  useEffect(() => {
    if (!open) return;
    load();
    const i = setInterval(load, 8_000);
    return () => clearInterval(i);
  }, [open, load, tick]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const decide = async (id: string, action: "APPROVE" | "REJECT") => {
    setBusyId(id);
    try {
      await api(`/api/edit-requests/${id}`, { method: "PATCH", body: JSON.stringify({ action }) });
      setTick((v) => v + 1);
      onChanged?.();
    } catch {
      setTick((v) => v + 1);
    } finally {
      setBusyId(null);
    }
  };

  const pending = (rows ?? []).filter((r) => r.status === "PENDING");
  const history = (rows ?? []).filter((r) => r.status !== "PENDING");

  return (
    typeof document !== "undefined" &&
    createPortal(
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[88] flex items-start justify-center px-4 pt-[8vh] sm:pt-[12vh]">
            <button aria-label="Close requests" onClick={onClose} className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[6px]" />
            <motion.div
              initial={{ opacity: 0, y: -18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 320, damping: 26 }}
              role="dialog"
              aria-modal="true"
              aria-label={isMD ? "Edit permission requests" : "My edit requests"}
              className={`relative w-full max-w-[560px] overflow-hidden rounded-3xl ${
                t.dark
                  ? "border border-amber-500/25 bg-[#12100a]/97 shadow-[0_40px_120px_rgba(0,0,0,0.8)]"
                  : "border border-black/[0.06] bg-white shadow-[0_40px_120px_rgba(120,8,28,0.3)]"
              }`}
            >
              {/* header */}
              <div className={`flex items-center gap-3 border-b px-5 py-4 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
                <span className={`flex h-10 w-10 items-center justify-center rounded-2xl border ${
                  t.dark ? "border-amber-500/30 bg-amber-500/10 text-amber-300" : "border-[#e4002b]/20 bg-[#e4002b]/[0.07] text-[#c40024]"
                }`}>
                  {isMD ? <ShieldCheck className="h-5 w-5" /> : <FileLock2 className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className={`font-display text-[16px] font-bold ${t.textMain}`}>
                    {isMD ? "Edit permission requests" : "My edit requests"}
                  </h3>
                  <p className={`text-[11px] ${t.textFaint}`}>
                    {isMD
                      ? "Account Office cannot edit until you approve. One approval = one edit."
                      : "You create records freely — editing needs one MD approval per record."}
                  </p>
                </div>
                {pending.length > 0 && (
                  <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold ${
                    t.dark ? "bg-amber-500/15 text-amber-300" : "bg-amber-50 text-amber-700"
                  }`}>
                    <Clock className="h-3 w-3" /> {pending.length} PENDING
                  </span>
                )}
                <button onClick={onClose} aria-label="Close" className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${t.iconGhostBtn}`}>
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className={`${t.scrollbar} max-h-[62vh] space-y-2.5 overflow-y-auto px-5 py-4`}>
                {rows === null &&
                  [0, 1, 2].map((i) => <div key={i} className={`h-[74px] animate-pulse rounded-2xl ${t.dark ? "bg-white/[0.04]" : "bg-black/[0.04]"}`} />)}

                {rows !== null && rows.length === 0 && (
                  <div className={`flex flex-col items-center gap-2 py-10 text-center`}>
                    <FileLock2 className={`h-8 w-8 ${t.textFaint}`} />
                    <p className={`text-[13px] ${t.textSub}`}>
                      {isMD ? "No requests yet — the vault is quiet." : "No requests yet. Open a record and ask for edit permission."}
                    </p>
                  </div>
                )}

                {/* pending first */}
                {pending.map((r) => (
                  <motion.div
                    key={r.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border p-3.5 ${
                      t.dark ? "border-amber-500/25 bg-amber-500/[0.05]" : "border-amber-300/60 bg-amber-50/70"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        r.targetType === "INCOME"
                          ? t.dark ? "bg-emerald-500/15 text-emerald-300" : "bg-emerald-50 text-emerald-700"
                          : t.dark ? "bg-rose-500/15 text-rose-300" : "bg-rose-50 text-rose-600"
                      }`}>
                        {r.targetType === "INCOME" ? <TrendingUp className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-[13px] font-semibold ${t.textMain}`}>{r.targetLabel}</p>
                        <p className={`mt-0.5 text-[11px] ${t.textSub}`}>
                          {r.requestedByName} · {r.targetType === "INCOME" ? "Fee token" : "Expense"} · asked {fmtStamp(r.createdAt)}
                        </p>
                        {r.note && <p className={`mt-1 rounded-lg px-2.5 py-1.5 text-[11.5px] italic ${t.dark ? "bg-black/30 text-amber-100/70" : "bg-white text-neutral-600"}`}>&ldquo;{r.note}&rdquo;</p>}
                      </div>
                      {isMD && (
                        <div className="flex shrink-0 gap-1.5">
                          <button
                            onClick={() => decide(r.id, "APPROVE")}
                            disabled={busyId === r.id}
                            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition disabled:opacity-50 ${
                              t.dark ? "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35" : "bg-emerald-600 text-white hover:bg-emerald-700"
                            }`}
                          >
                            {busyId === r.id ? <Clock className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Approve
                          </button>
                          <button
                            onClick={() => decide(r.id, "REJECT")}
                            disabled={busyId === r.id}
                            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition disabled:opacity-50 ${t.dangerBtn}`}
                          >
                            <X className="h-3.5 w-3.5" /> Decline
                          </button>
                        </div>
                      )}
                      {!isMD && (
                        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider ${statusChip(r.status, t.dark)}`}>
                          {STATUS_CHIP[r.status]?.label}
                        </span>
                      )}
                    </div>
                  </motion.div>
                ))}

                {/* history */}
                {history.length > 0 && (
                  <>
                    <p className={`pt-2 text-[9.5px] font-bold uppercase tracking-[0.24em] ${t.textFaint}`}>
                      {isMD ? "Decided" : "History"}
                    </p>
                    {history.map((r) => (
                      <div key={r.id} className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 ${t.dark ? "border-white/[0.06] bg-white/[0.02]" : "border-black/[0.05] bg-[#fafafa]"}`}>
                        <BadgeCheck className={`h-4 w-4 shrink-0 ${r.status === "APPROVED" ? (t.dark ? "text-emerald-300" : "text-emerald-600") : t.textFaint}`} />
                        <div className="min-w-0 flex-1">
                          <p className={`truncate text-[12.5px] font-medium ${t.textMain}`}>{r.targetLabel}</p>
                          <p className={`text-[10.5px] ${t.textFaint}`}>
                            {r.status === "USED"
                              ? `granted to ${r.requestedByName} · spent ${r.usedAt ? fmtStamp(r.usedAt) : ""}`
                              : `${r.resolvedBy ?? "MD"} · ${r.resolvedAt ? fmtStamp(r.resolvedAt) : ""}`}
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider ${statusChip(r.status, t.dark)}`}>
                          {STATUS_CHIP[r.status]?.label}
                        </span>
                      </div>
                    ))}
                  </>
                )}
              </div>

              {/* footer rule */}
              <div className={`border-t px-5 py-3 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
                <p className={`flex items-center gap-2 text-[10.5px] ${t.textFaint}`}>
                  <Send className="h-3 w-3" />
                  {isMD
                    ? "Approving lets the office edit that record exactly once — then it seals again."
                    : "Requests are answered here in real time — no need to call anyone."}
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body
    )
  );
}
