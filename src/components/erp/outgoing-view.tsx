"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownRight,
  Clock,
  Coffee,
  FileLock2,
  Fuel,
  KeyRound,
  Lock,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import {
  api,
  CATEGORIES,
  categoryMeta,
  fmtPKR,
  fmtStamp,
  vaultSeal,
  type ExpenseEntry,
  type SessionUser,
  type Stats,
  type ThemeTokens,
} from "@/lib/erp";
import { VoucherModal } from "@/components/erp/voucher-doc";

const CAT_ICONS: Record<string, typeof Coffee> = {
  FOOD_TEA: Coffee,
  MISCELLANEOUS: Package,
  FUEL: Fuel,
  MAINTENANCE: Wrench,
  SALARY: Wallet,
  BILLS: ReceiptText,
};

const emptyForm = {
  category: "FOOD_TEA",
  itemName: "",
  amount: "",
  note: "",
  spentOn: new Date().toISOString().slice(0, 10),
};

export function OutgoingView({
  user,
  t,
  stats,
  onChanged,
}: {
  user: SessionUser;
  t: ThemeTokens;
  stats: Stats | null;
  onChanged: () => void;
}) {
  const isMD = user.role === "MD";
  const isPrincipal = user.role === "PRINCIPAL"; // honoured observer — eyes only
  const [entries, setEntries] = useState<ExpenseEntry[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [voucherEntry, setVoucherEntry] = useState<ExpenseEntry | null>(null);
  const [editing, setEditing] = useState<ExpenseEntry | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  // edit-permission request flow (Account Office)
  const [requestFor, setRequestFor] = useState<string | null>(null);
  const [requestNote, setRequestNote] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);

  // escape closes the modal — window-level so it works even when focus is in a field
  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const load = useCallback(() => {
    api<{ entries: ExpenseEntry[] }>("/api/expenses")
      .then((d) => setEntries(d.entries))
      .catch(() => setEntries((e) => e ?? []));
  }, []);

  useEffect(() => {
    load();
    const i = setInterval(load, 10_000);
    return () => clearInterval(i);
  }, [load]);

  const visible = useMemo(
    () => (entries ?? []).filter((e) => (selected ? e.category === selected : true)),
    [entries, selected]
  );

  const catTotal = useCallback(
    (key: string) => stats?.byCategory.find((c) => c.category === key)?.total ?? 0,
    [stats]
  );
  const catCount = useCallback(
    (key: string) => stats?.byCategory.find((c) => c.category === key)?.count ?? 0,
    [stats]
  );

  const openCreate = (category?: string) => {
    setEditing(null);
    setForm({ ...emptyForm, category: category ?? selected ?? "FOOD_TEA" });
    setFormError(null);
    setModalOpen(true);
  };

  // keyboard quick-entry: ⌘K palette or "e" key dispatches this event
  useEffect(() => {
    const onQuick = (e: Event) => {
      if ((e as CustomEvent).detail?.type === "expense") openCreate();
    };
    window.addEventListener("ph-quick-entry", onQuick);
    return () => window.removeEventListener("ph-quick-entry", onQuick);
  }, []);

  const openEdit = (e: ExpenseEntry) => {
    setEditing(e);
    setForm({
      category: e.category,
      itemName: e.itemName,
      amount: String(e.amount),
      note: e.note ?? "",
      spentOn: e.spentOn.slice(0, 10),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const save = async () => {
    if (saving) return;
    setFormError(null);
    if (!form.itemName.trim()) return setFormError("Give the item a name.");
    if ((Math.round(Number(form.amount)) || 0) <= 0) return setFormError("Enter a valid amount.");

    setSaving(true);
    try {
      const payload = {
        category: form.category,
        itemName: form.itemName,
        amount: Math.round(Number(form.amount)),
        note: form.note,
        spentOn: new Date(`${form.spentOn}T12:00:00`).toISOString(),
      };
      if (editing) {
        await api(`/api/expenses/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        vaultSeal(
          isMD
            ? `${form.itemName.trim()} silently perfected — original stamp untouched`
            : `${form.itemName.trim()} re-stamped · MD approval spent`
        );
      } else {
        await api("/api/expenses", { method: "POST", body: JSON.stringify(payload) });
        vaultSeal(`${form.itemName.trim()} · ${fmtPKR(payload.amount)} — stamped forever`);
      }
      setModalOpen(false);
      load();
      onChanged();
    } catch (e) {
      const status = (e as Error & { status?: number }).status;
      if (status === 423 && editing) {
        // approval missing/spent — flip the row into the request flow
        setModalOpen(false);
        setRequestFor(editing.id);
        vaultSeal("Edit locked — ask the MD for edit permission");
      } else {
        setFormError(e instanceof Error ? e.message : "Could not save.");
      }
    } finally {
      setSaving(false);
    }
  };

  // Account Office → MD: file a single-record edit permission request
  const sendRequest = async (entry: ExpenseEntry) => {
    if (requestBusy) return;
    setRequestBusy(true);
    try {
      await api("/api/edit-requests", {
        method: "POST",
        body: JSON.stringify({ targetType: "EXPENSE", targetId: entry.id, note: requestNote }),
      });
      setEntries((list) =>
        (list ?? []).map((row) => (row.id === entry.id ? { ...row, myRequestStatus: "PENDING" } : row))
      );
      setRequestFor(null);
      setRequestNote("");
      vaultSeal("Edit request sent — the MD's inbox just lit up");
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 403) {
        setRequestFor(null);
      } else {
        vaultSeal("Could not send the request — try again.");
      }
    } finally {
      setRequestBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await api(`/api/expenses/${id}`, { method: "DELETE" });
      setConfirmDelete(null);
      vaultSeal("Expense record removed from the live ledger");
      load();
      onChanged();
    } catch {
      setConfirmDelete(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* heads grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {CATEGORIES.map((meta, i) => {
          const Icon = CAT_ICONS[meta.key] ?? Package;
          const active = selected === meta.key;
          return (
            <motion.button
              key={meta.key}
              initial={{ y: -100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 105, damping: 13, delay: i * 0.06 }}
              onClick={() => setSelected(active ? null : meta.key)}
              aria-pressed={active}
              className={`${t.card} ${t.hoverCard} p-4 text-left transition ${active ? (t.dark ? "!border-amber-400/60 !shadow-[0_0_28px_rgba(240,165,0,0.18)]" : "!border-emerald-500/70 !shadow-[0_10px_30px_rgba(16,185,129,0.18)]") : ""}`}
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl border ${t.dark ? meta.mdTint : meta.aoTint}`}>
                <Icon className="h-4.5 w-4.5 h-[18px] w-[18px]" />
              </span>
              <p className={`mt-3 text-[13.5px] font-bold leading-tight ${t.textMain}`}>{meta.label}</p>
              <p className={`mt-1 line-clamp-2 text-[10.5px] leading-snug ${t.textFaint}`}>{meta.desc}</p>
              <p className={`mt-2.5 text-[14px] font-bold tnum ${t.dark ? "text-amber-300" : "text-rose-600"}`}>
                {fmtPKR(catTotal(meta.key))}
              </p>
              <p className={`text-[9.5px] ${t.textFaint}`}>{catCount(meta.key)} entries</p>
            </motion.button>
          );
        })}
      </div>

      {/* toolbar */}
      <motion.div
        initial={{ y: -70, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 110, damping: 14 }}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <p className={`text-[13px] ${t.textSub}`}>
          {selected ? (
            <>
              Showing <span className={`font-bold ${t.textMain}`}>{categoryMeta(selected).label}</span> —{" "}
              <button onClick={() => setSelected(null)} className={`underline ${t.textFaint} hover:underline`}>
                show all heads
              </button>
            </>
          ) : (
            "All out-going heads"
          )}
        </p>
        {!isPrincipal && (
          <button
            onClick={() => openCreate(selected ?? undefined)}
            className={`flex items-center gap-2 px-5 py-2.5 text-[13px] transition ${t.accentBtn} ${t.dark ? "rounded-lg" : ""}`}
          >
            <Plus className="h-4 w-4" /> Add Expense{selected ? ` — ${categoryMeta(selected).short}` : ""}
          </button>
        )}
      </motion.div>

      {/* list */}
      <div className="space-y-3">
        {entries === null &&
          [0, 1, 2].map((i) => <div key={i} className={`h-[74px] animate-pulse ${t.card}`} />)}
        {entries?.length === 0 && (
          <motion.div
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 110, damping: 14, delay: 0.1 }}
            className={`flex flex-col items-center gap-3 border-dashed py-14 text-center ${t.card}`}
          >
            <ArrowDownRight className={`h-8 w-8 ${t.textFaint}`} />
            <p className={`text-sm ${t.textSub}`}>No out-going recorded yet. Pick a head above and add the first expense.</p>
          </motion.div>
        )}
        {visible.map((e, i) => {
          const meta = categoryMeta(e.category);
          const Icon = CAT_ICONS[e.category] ?? Package;
          const canEdit = isMD || !!e.editApproved;
          return (
            <motion.article
              key={e.id}
              initial={{ y: -80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 100, damping: 13, delay: Math.min(i * 0.04, 0.35) }}
              className={`group p-4 sm:p-5 ${t.card} ${t.hoverCard} transition`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-x-5">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${t.dark ? meta.mdTint : meta.aoTint}`}>
                <Icon className="h-4.5 w-4.5 h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className={`text-[15px] font-bold ${t.textMain}`}>{e.itemName}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${t.dark ? meta.mdTint : meta.aoTint}`}>
                    {meta.short}
                  </span>
                  {e.editApproved && !isMD && (
                    <span className="flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-emerald-600">
                      <KeyRound className="h-2.5 w-2.5" /> MD approved · 1 edit
                    </span>
                  )}
                  {!e.editApproved && e.myRequestStatus === "PENDING" && !isMD && (
                    <span className={`flex items-center gap-1 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${t.lockChip} ${t.dark ? "" : "rounded-full"}`}>
                      <Clock className="h-2.5 w-2.5" /> Request pending
                    </span>
                  )}
                  {e.editedOnce && !e.editApproved && e.myRequestStatus !== "PENDING" && !isMD && (
                    <span className={`flex items-center gap-1 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${t.lockChip} ${t.dark ? "" : "rounded-full"}`}>
                      <Lock className="h-2.5 w-2.5" /> Locked · MD only
                    </span>
                  )}
                </div>
                <p className={`mt-0.5 break-words text-[11px] ${t.textFaint}`}>
                  stamped {fmtStamp(e.stampedAt)} · by {e.createdBy}
                  {e.note ? ` · ${e.note}` : ""}
                </p>
              </div>
              <div className="flex items-center justify-between gap-3 sm:contents">
                <p className={`text-lg font-bold tnum sm:text-right ${t.dark ? "text-rose-300" : "text-rose-600"}`}>
                  −{fmtPKR(e.amount)}
                </p>
                <div className="flex items-center gap-1.5">
                  {!isPrincipal && (
                    <button
                      onClick={() => setVoucherEntry(e)}
                      title="Download / print the official payment voucher of this entry"
                      aria-label={`Download voucher for ${e.itemName}`}
                      className={`rounded-full p-2.5 transition ${t.iconGhostBtn}`}
                    >
                      <ReceiptText className="h-4 w-4" />
                    </button>
                  )}
                  {!isPrincipal && (
                    <button
                      onClick={() => (canEdit ? openEdit(e) : setRequestFor(requestFor === e.id ? null : e.id))}
                      title={canEdit ? (isMD ? "Edit — silently, stamp preserved" : "Edit — your approved one-time edit") : "Request edit permission from the MD"}
                      aria-label={canEdit ? "Edit expense" : "Request edit permission"}
                      className={`rounded-full p-2.5 transition disabled:cursor-not-allowed disabled:opacity-30 ${t.iconGhostBtn}`}
                    >
                      {canEdit ? <Pencil className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                    </button>
                  )}
                  {isMD && (
                    <button
                      onClick={() => setConfirmDelete(e.id)}
                      title="Delete (MD only)"
                      aria-label="Delete expense"
                      className={`rounded-full p-2.5 transition ${t.dangerBtn}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
              </div>

              {/* edit-permission request panel — Account Office only */}
              {requestFor === e.id && !canEdit && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className={`mt-3 w-full rounded-xl border p-4 ${
                    t.dark ? "border-amber-500/25 bg-amber-500/[0.06]" : "border-amber-300/70 bg-amber-50/80"
                  }`}
                >
                  {e.myRequestStatus === "PENDING" ? (
                    <div className="flex items-start gap-3">
                      <Clock className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${t.dark ? "text-amber-300" : "text-amber-600"}`} />
                      <div>
                        <p className={`text-[13px] font-semibold ${t.textMain}`}>Request sent — waiting for the MD</p>
                        <p className={`mt-0.5 text-[11.5px] ${t.textSub}`}>
                          The moment it&apos;s approved, the edit button unlocks for exactly one change.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <FileLock2 className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${t.dark ? "text-amber-300" : "text-amber-600"}`} />
                      <div className="min-w-0 flex-1">
                        <p className={`text-[13px] font-semibold ${t.textMain}`}>
                          {e.myRequestStatus === "REJECTED"
                            ? "The MD declined the last request"
                            : "This record is sealed for Account Office"}
                        </p>
                        <p className={`mt-0.5 text-[11.5px] ${t.textSub}`}>
                          Ask for permission — one approval unlocks exactly one edit of this record.
                        </p>
                        {e.myRequestStatus === "REJECTED" && (
                          <input
                            value={requestNote}
                            onChange={(ev) => setRequestNote(ev.target.value)}
                            placeholder="Add a note for the MD (optional)…"
                            className={`${t.input} mt-2.5 w-full px-3.5 py-2 text-[12.5px] outline-none transition`}
                          />
                        )}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => sendRequest(e)}
                            disabled={requestBusy}
                            className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold transition disabled:opacity-50 ${t.accentBtn}`}
                          >
                            {requestBusy ? (
                              <Clock className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <KeyRound className="h-3.5 w-3.5" />
                            )}
                            {e.myRequestStatus === "REJECTED" ? "Send a new request" : "Request edit permission"}
                          </button>
                          {e.myRequestStatus !== "REJECTED" && (
                            <input
                              value={requestNote}
                              onChange={(ev) => setRequestNote(ev.target.value)}
                              placeholder="Why do you need to edit it? (optional)"
                              className={`${t.input} min-w-[180px] flex-1 px-3.5 py-2 text-[12.5px] outline-none transition`}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}

              {confirmDelete === e.id && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-4 py-2.5 ${t.dark ? "bg-red-500/10 border border-red-500/30" : "bg-red-50 border border-red-100"}`}
                >
                  <p className={`text-[12.5px] ${t.dark ? "text-red-300" : "text-red-700"}`}>
                    Delete “{e.itemName}” ({fmtPKR(e.amount)})? This cannot be undone.
                  </p>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => setConfirmDelete(null)} className={`px-3 py-1.5 text-[12px] ${t.subtleBtn}`}>
                      Cancel
                    </button>
                    <button onClick={() => remove(e.id)} className={`px-3 py-1.5 text-[12px] font-semibold ${t.dangerBtn}`}>
                      Delete forever
                    </button>
                  </div>
                </motion.div>
              )}
            </motion.article>
          );
        })}
      </div>

      {/* ===== add / edit modal — portaled to <body> so the sticky navbar can never cover it ===== */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {modalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6">
            <div className={`absolute inset-0 backdrop-blur-sm ${t.dark ? "bg-black/70" : "bg-black/40"}`} onClick={() => setModalOpen(false)} aria-hidden />
            <motion.div
              initial={{ y: 28, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 18, opacity: 0, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 210, damping: 23 }}
              role="dialog"
              aria-modal="true"
              aria-label={editing ? "Edit expense" : "Add expense"}
              className={`relative z-10 flex max-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col overflow-hidden rounded-[1.4rem] ${t.panel}`}
            >
              <header className={`flex items-center justify-between border-b px-6 py-4 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
                <div>
                  <h2 className={`text-[16px] font-bold ${t.textMain}`}>{editing ? "Edit Expense" : "Add Expense"}</h2>
                  <p className={`text-[11px] ${t.textSub}`}>
                    {editing
                      ? isMD
                        ? "MD edit — silent, any number of times; the original stamp stays."
                        : "Your MD-approved edit — it re-stamps with today's date & time."
                      : "It will be stamped with date & time the moment you save."}
                  </p>
                </div>
                <button onClick={() => setModalOpen(false)} className={`${t.iconGhostBtn} rounded-full p-2 transition`} aria-label="Close">
                  <X className="h-[18px] w-[18px]" />
                </button>
              </header>

              <div className={`${t.scrollbar} max-h-[70vh] overflow-y-auto px-6 py-5`}>
                <div className="space-y-4">
                  <label className="block">
                    <span className={`mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] ${t.textFaint}`}>Head *</span>
                    <select
                      value={form.category}
                      onChange={(e) => setForm((s) => ({ ...s, category: e.target.value }))}
                      className={`${t.input} w-full px-4 py-2.5 text-sm outline-none transition`}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.key} value={c.key} className={t.dark ? "bg-[#141109]" : "bg-white"}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className={`mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] ${t.textFaint}`}>
                      {form.category === "SALARY" ? "Person Name *" : "Item Name *"}
                    </span>
                    <input
                      list="expense-items"
                      value={form.itemName}
                      onChange={(e) => setForm((s) => ({ ...s, itemName: e.target.value }))}
                      placeholder={
                        form.category === "SALARY"
                          ? "e.g. Muhammad Ilyas — Month of January"
                          : "Type the exact name…"
                      }
                      className={`${t.input} w-full px-4 py-2.5 text-sm outline-none transition`}
                    />
                    <datalist id="expense-items">
                      {categoryMeta(form.category).suggestions.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                    {categoryMeta(form.category).suggestions.length > 0 && (
                      <span className={`mt-1.5 block text-[10px] ${t.textFaint}`}>
                        Common: {categoryMeta(form.category).suggestions.slice(0, 4).join(" · ")}…
                      </span>
                    )}
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className={`mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] ${t.textFaint}`}>Amount (PKR) *</span>
                      <input
                        type="number"
                        min="0"
                        inputMode="numeric"
                        value={form.amount}
                        onChange={(e) => setForm((s) => ({ ...s, amount: e.target.value }))}
                        placeholder="0"
                        className={`${t.input} w-full px-4 py-2.5 text-right font-mono text-sm outline-none transition`}
                      />
                    </label>
                    <label className="block">
                      <span className={`mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] ${t.textFaint}`}>Spent On</span>
                      <input
                        type="date"
                        value={form.spentOn}
                        onChange={(e) => setForm((s) => ({ ...s, spentOn: e.target.value }))}
                        className={`${t.input} w-full px-4 py-2.5 text-sm outline-none transition ${t.dark ? "[color-scheme:dark]" : ""}`}
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className={`mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] ${t.textFaint}`}>Note</span>
                    <textarea
                      value={form.note}
                      onChange={(e) => setForm((s) => ({ ...s, note: e.target.value }))}
                      rows={2}
                      placeholder="Optional details…"
                      className={`${t.input} w-full resize-none px-4 py-2.5 text-sm outline-none transition`}
                    />
                  </label>

                  {formError && (
                    <p className={`rounded-lg px-3 py-2 text-[12px] ${t.dark ? "bg-red-500/10 text-red-300" : "bg-red-50 text-red-700"}`}>
                      {formError}
                    </p>
                  )}
                </div>
              </div>

              <footer className={`border-t px-6 py-4 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
                <button
                  onClick={save}
                  disabled={saving}
                  className={`${t.accentBtn} flex w-full items-center justify-center gap-2 py-3 text-[13px] transition disabled:opacity-60`}
                >
                  {saving ? (
                    <span className={`h-4 w-4 animate-spin rounded-full border-2 ${t.dark ? "border-black/20 border-t-black" : "border-white/30 border-t-white"}`} />
                  ) : (
                    <ReceiptText className="h-4 w-4" />
                  )}
                  {editing ? "Save Changes" : "Save & Stamp"}
                </button>
              </footer>
            </motion.div>
          </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* ===== official payment voucher — downloadable for ANY entry ===== */}
      <VoucherModal
        entry={voucherEntry}
        onClose={() => setVoucherEntry(null)}
        t={t}
        title="Official Payment Voucher"
      />
    </div>
  );
}
