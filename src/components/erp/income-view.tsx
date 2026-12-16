"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Clock,
  FileLock2,
  ImagePlus,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Stamp,
  Trash2,
  X,
} from "lucide-react";
import {
  api,
  FEE_SUGGESTIONS,
  fmtPKR,
  fmtStamp,
  PROGRAMS,
  SEMESTERS,
  resizeImageToDataUrl,
  vaultSeal,
  type IncomeEntry,
  type SessionUser,
  type ThemeTokens,
} from "@/lib/erp";
import { TokenModal } from "@/components/erp/token-receipt";

interface ItemRow {
  label: string;
  amount: string;
}

const emptyForm = {
  studentName: "",
  fatherName: "",
  program: PROGRAMS[0],
  semester: SEMESTERS[0],
  note: "",
  studentPhoto: null as string | null,
  items: [{ label: "Tuition Fee", amount: "" }] as ItemRow[],
};

export function IncomeView({
  user,
  t,
  onChanged,
}: {
  user: SessionUser;
  t: ThemeTokens;
  onChanged: () => void;
}) {
  const isMD = user.role === "MD";
  const isPrincipal = user.role === "PRINCIPAL"; // honoured observer — eyes only
  const [entries, setEntries] = useState<IncomeEntry[] | null>(null);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IncomeEntry | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [tokenEntry, setTokenEntry] = useState<IncomeEntry | null>(null);
  const [tokenTitle, setTokenTitle] = useState("Token Generated — Stamp Applied");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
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

  const load = useCallback(
    (q: string) => {
      api<{ entries: IncomeEntry[] }>(`/api/income${q ? `?q=${encodeURIComponent(q)}` : ""}`)
        .then((d) => setEntries(d.entries))
        .catch(() => setEntries((e) => e ?? []));
    },
    []
  );

  useEffect(() => {
    load(query);
    const i = setInterval(() => load(query), 10_000);
    return () => clearInterval(i);
  }, [load, query]);

  const total = useMemo(
    () => form.items.reduce((s, it) => s + (Math.round(Number(it.amount)) || 0), 0),
    [form.items]
  );

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  // keyboard quick-entry: ⌘K palette or "n" key dispatches this event
  useEffect(() => {
    const onQuick = (e: Event) => {
      if ((e as CustomEvent).detail?.type === "income") openCreate();
    };
    window.addEventListener("ph-quick-entry", onQuick);
    return () => window.removeEventListener("ph-quick-entry", onQuick);
  }, []);

  const openEdit = (e: IncomeEntry) => {
    setEditing(e);
    setForm({
      studentName: e.studentName,
      fatherName: e.fatherName ?? "",
      program: e.program,
      semester: e.semester,
      note: e.note ?? "",
      studentPhoto: e.studentPhoto,
      items: (Array.isArray(e.feeItemsJson) ? e.feeItemsJson : []).map((it) => ({
        label: it.label,
        amount: String(it.amount),
      })),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const onPhoto = async (f: File | null) => {
    if (!f) return;
    setPhotoBusy(true);
    try {
      const dataUrl = await resizeImageToDataUrl(f, 480, 0.78);
      setForm((s) => ({ ...s, studentPhoto: dataUrl }));
    } catch {
      setFormError("Could not read that photo — try another image.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const save = async () => {
    if (saving) return;
    setFormError(null);
    const items = form.items
      .map((it) => ({ label: it.label.trim(), amount: Math.round(Number(it.amount)) || 0 }))
      .filter((it) => it.label && it.amount > 0);
    if (!form.studentName.trim()) return setFormError("Student name is required.");
    if (items.length === 0) return setFormError("Add at least one fee head with an amount.");

    setSaving(true);
    try {
      if (editing) {
        const d = await api<{ entry: IncomeEntry }>(`/api/income/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({ ...form, feeItems: items }),
        });
        setModalOpen(false);
        setTokenTitle("Token Updated");
        setTokenEntry(d.entry);
        vaultSeal(
          isMD
            ? `${d.entry.tokenNo} silently perfected — original stamp untouched`
            : `${d.entry.tokenNo} re-stamped · MD approval spent`
        );
      } else {
        const d = await api<{ entry: IncomeEntry }>("/api/income", {
          method: "POST",
          body: JSON.stringify({ ...form, feeItems: items }),
        });
        setModalOpen(false);
        setTokenTitle("Token Generated — Stamp Applied");
        setTokenEntry(d.entry); // auto-generate token moment
        vaultSeal(`${d.entry.tokenNo} · ${d.entry.studentName} — stamped forever`);
      }
      load(query);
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
  const sendRequest = async (entry: IncomeEntry) => {
    if (requestBusy) return;
    setRequestBusy(true);
    try {
      await api("/api/edit-requests", {
        method: "POST",
        body: JSON.stringify({ targetType: "INCOME", targetId: entry.id, note: requestNote }),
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
      await api(`/api/income/${id}`, { method: "DELETE" });
      setConfirmDelete(null);
      vaultSeal("Token record removed from the live ledger");
      load(query);
      onChanged();
    } catch {
      setConfirmDelete(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* toolbar */}
      <motion.div
        initial={{ y: -70, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 110, damping: 14 }}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="relative">
          <Search className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${t.textFaint}`} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search student, token, program…"
            aria-label="Search income entries"
            className={`${t.input} w-full min-w-[240px] rounded-full py-2.5 pl-10 pr-4 text-[13px] outline-none transition sm:w-80`}
          />
        </div>
        {!isPrincipal && (
          <button
            onClick={openCreate}
            className={`flex items-center gap-2 px-5 py-2.5 text-[13px] transition ${t.accentBtn} ${t.dark ? "rounded-lg" : ""}`}
          >
            <Plus className="h-4 w-4" /> New Fee Entry
          </button>
        )}
      </motion.div>

      {/* list */}
      <div className="space-y-3">
        {entries === null &&
          [0, 1, 2].map((i) => <div key={i} className={`h-[86px] animate-pulse ${t.card}`} />)}
        {entries?.length === 0 && (
          <motion.div
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 110, damping: 14, delay: 0.1 }}
            className={`flex flex-col items-center gap-3 border-dashed py-14 text-center ${t.card}`}
          >
            <Stamp className={`h-8 w-8 ${t.textFaint}`} />
            <p className={`text-sm ${t.textSub}`}>No fee tokens yet. Create the first fee entry — the token is generated automatically.</p>
            {!isPrincipal && (
              <button onClick={openCreate} className={`mt-1 px-4 py-2.5 text-[13px] transition ${t.accentBtn} ${t.dark ? "rounded-lg" : ""}`}>
                <span className="flex items-center gap-2"><Plus className="h-4 w-4" /> New Fee Entry</span>
              </button>
            )}
          </motion.div>
        )}
        {entries?.map((e, i) => {
          const canEdit = isMD || !!e.editApproved;
          return (
            <motion.article
              key={e.id}
              initial={{ y: -90, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 100, damping: 13, delay: Math.min(i * 0.05, 0.4) }}
              className={`group p-4 sm:p-5 ${t.card} ${t.hoverCard} transition`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-x-5">
              {/* photo */}
              {e.studentPhoto ? (
                 
                <img src={e.studentPhoto} alt={`Photo of ${e.studentName}`} className="h-14 w-12 shrink-0 rounded-lg border object-cover" style={{ borderColor: t.dark ? "rgba(240,165,0,0.2)" : "rgba(0,0,0,0.08)" }} />
              ) : (
                <div className={`flex h-14 w-12 shrink-0 items-center justify-center rounded-lg text-lg font-bold ${t.dark ? "bg-amber-500/10 text-amber-300" : "bg-emerald-50 text-emerald-700"}`}>
                  {e.studentName.slice(0, 1)}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className={`text-[15px] font-bold ${t.textMain}`}>{e.studentName}</h3>
                  <span className={`rounded-full px-2 py-0.5 font-mono text-[9.5px] tracking-wider ${t.chip}`}>
                    {e.program} · {e.semester}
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
                <p className={`mt-0.5 break-words font-mono text-[10.5px] tracking-wider ${t.textFaint}`}>
                  {e.tokenNo} · stamped {fmtStamp(e.stampedAt)} · by {e.createdBy}
                </p>
                <p className={`mt-1 truncate text-[11.5px] ${t.textSub}`}>
                  {(Array.isArray(e.feeItemsJson) ? e.feeItemsJson : [])
                    .map((it) => `${it.label} ${fmtPKR(it.amount)}`)
                    .join("  ·  ")}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 sm:contents">
                <p className={`text-lg font-bold tnum sm:text-right ${t.dark ? "text-amber-300" : "text-emerald-700"}`}>
                  {fmtPKR(e.totalAmount)}
                </p>

                <div className="flex items-center gap-1.5">
                  {!isPrincipal && (
                    <button
                      onClick={() => {
                        setTokenTitle("Official Fee Receipt · Reprint");
                        setTokenEntry(e);
                      }}
                      title="Download / print the official fee receipt of this entry"
                      aria-label={`Download receipt for ${e.studentName} (${e.tokenNo})`}
                      className={`rounded-full p-2.5 transition ${t.iconGhostBtn}`}
                    >
                      <ReceiptText className="h-4 w-4" />
                    </button>
                  )}
                  {!isPrincipal && (
                    <button
                      onClick={() => (canEdit ? openEdit(e) : setRequestFor(requestFor === e.id ? null : e.id))}
                      title={canEdit ? (isMD ? "Edit — silently, stamp preserved" : "Edit — your approved one-time edit") : "Request edit permission from the MD"}
                      aria-label={canEdit ? "Edit entry" : "Request edit permission"}
                      className={`rounded-full p-2.5 transition disabled:cursor-not-allowed disabled:opacity-30 ${t.iconGhostBtn}`}
                    >
                      {canEdit ? <Pencil className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                    </button>
                  )}
                  {isMD && (
                    <button
                      onClick={() => setConfirmDelete(e.id)}
                      title="Delete (MD only)"
                      aria-label="Delete entry"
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
                    Delete token {e.tokenNo} for {e.studentName}? This cannot be undone.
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

      {/* ===== create / edit modal — portaled to <body> so the sticky navbar can never cover it ===== */}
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
              aria-label={editing ? "Edit fee entry" : "New fee entry"}
              className={`relative z-10 flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-[1.4rem] ${t.panel}`}
            >
              <header className={`flex items-center justify-between border-b px-6 py-4 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
                <div>
                  <h2 className={`text-[16px] font-bold ${t.textMain}`}>{editing ? "Edit Fee Entry" : "New Fee Entry"}</h2>
                  <p className={`text-[11px] ${t.textSub}`}>
                    {editing
                      ? isMD
                        ? "MD edit — silent, any number of times; the original stamp stays."
                        : "Your MD-approved edit — it re-stamps with today's date & time."
                      : "The official token is generated the moment you save."}
                  </p>
                </div>
                <button onClick={() => setModalOpen(false)} className={`${t.iconGhostBtn} rounded-full p-2 transition`} aria-label="Close">
                  <X className="h-4.5 w-4.5 h-[18px] w-[18px]" />
                </button>
              </header>

              <div className={`${t.scrollbar} flex-1 overflow-y-auto px-6 py-5`}>
                <div className="space-y-4">
                  {/* student + photo */}
                  <div className="flex gap-4">
                    <div className="flex-1 space-y-4">
                      <Field label="Student Name *" t={t}>
                        <input
                          value={form.studentName}
                          onChange={(e) => setForm((s) => ({ ...s, studentName: e.target.value }))}
                          placeholder="e.g. Ayesha Khan"
                          className={`${t.input} w-full px-4 py-2.5 text-sm outline-none transition`}
                        />
                      </Field>
                      <Field label="Father Name" t={t}>
                        <input
                          value={form.fatherName}
                          onChange={(e) => setForm((s) => ({ ...s, fatherName: e.target.value }))}
                          placeholder="Optional"
                          className={`${t.input} w-full px-4 py-2.5 text-sm outline-none transition`}
                        />
                      </Field>
                    </div>
                    <div className="shrink-0 pt-1">
                      <p className={`mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${t.textFaint}`}>Photo · optional</p>
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className={`flex h-24 w-20 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-2 border-dashed transition ${t.dark ? "border-amber-500/25 hover:border-amber-400/50" : "border-black/15 hover:border-emerald-500/60"}`}
                      >
                        {form.studentPhoto ? (
                           
                          <img src={form.studentPhoto} alt="Student preview" className="h-full w-full object-cover" />
                        ) : (
                          <>
                            {photoBusy ? (
                              <span className={`h-4 w-4 animate-spin rounded-full border-2 ${t.dark ? "border-amber-400/30 border-t-amber-300" : "border-emerald-600/30 border-t-emerald-600"}`} />
                            ) : (
                              <ImagePlus className={`h-5 w-5 ${t.textFaint}`} />
                            )}
                            <span className={`text-[9px] ${t.textFaint}`}>{photoBusy ? "Reading…" : "Upload"}</span>
                          </>
                        )}
                      </button>
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => onPhoto(e.target.files?.[0] ?? null)}
                      />
                      {form.studentPhoto && (
                        <button
                          type="button"
                          onClick={() => setForm((s) => ({ ...s, studentPhoto: null }))}
                          className={`mt-1 w-full text-center text-[9.5px] underline ${t.textFaint} hover:${t.textSub}`}
                        >
                          remove
                        </button>
                      )}
                    </div>
                  </div>

                  {/* program + semester */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Program / Department *" t={t}>
                      <select
                        value={form.program}
                        onChange={(e) => setForm((s) => ({ ...s, program: e.target.value }))}
                        className={`${t.input} w-full px-4 py-2.5 text-sm outline-none transition`}
                      >
                        {PROGRAMS.map((p) => (
                          <option key={p} value={p} className={t.dark ? "bg-[#141109]" : "bg-white"}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Semester *" t={t}>
                      <select
                        value={form.semester}
                        onChange={(e) => setForm((s) => ({ ...s, semester: e.target.value }))}
                        className={`${t.input} w-full px-4 py-2.5 text-sm outline-none transition`}
                      >
                        {SEMESTERS.map((s) => (
                          <option key={s} value={s} className={t.dark ? "bg-[#141109]" : "bg-white"}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  {/* fee heads */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <p className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${t.textFaint}`}>Fee Heads *</p>
                      <datalist id="fee-heads">
                        {FEE_SUGGESTIONS.map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    </div>
                    <div className="space-y-2.5">
                      {form.items.map((row, idx) => (
                        <div key={idx} className="flex gap-2.5">
                          <input
                            list="fee-heads"
                            value={row.label}
                            onChange={(e) =>
                              setForm((s) => ({
                                ...s,
                                items: s.items.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)),
                              }))
                            }
                            placeholder="Fee head — e.g. Tuition Fee"
                            className={`${t.input} flex-1 px-4 py-2.5 text-sm outline-none transition`}
                          />
                          <input
                            type="number"
                            min="0"
                            inputMode="numeric"
                            value={row.amount}
                            onChange={(e) =>
                              setForm((s) => ({
                                ...s,
                                items: s.items.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r)),
                              }))
                            }
                            placeholder="0"
                            className={`${t.input} w-32 px-4 py-2.5 text-right font-mono text-sm outline-none transition`}
                          />
                          {form.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setForm((s) => ({ ...s, items: s.items.filter((_, i) => i !== idx) }))}
                              aria-label="Remove fee head"
                              className={`${t.iconGhostBtn} rounded-full p-2 transition`}
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setForm((s) => ({ ...s, items: [...s.items, { label: "", amount: "" }] }))}
                      className={`mt-2.5 flex items-center gap-1.5 px-3 py-2 text-[12px] transition ${t.subtleBtn}`}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add another head
                    </button>
                  </div>

                  {/* note */}
                  <Field label="Note" t={t}>
                    <textarea
                      value={form.note}
                      onChange={(e) => setForm((s) => ({ ...s, note: e.target.value }))}
                      rows={2}
                      placeholder="Optional remark…"
                      className={`${t.input} w-full resize-none px-4 py-2.5 text-sm outline-none transition`}
                    />
                  </Field>
                </div>
              </div>

              <footer className={`space-y-3 border-t px-6 py-4 ${t.dark ? "border-amber-500/15" : "border-black/[0.06]"}`}>
                {formError && (
                  <p className={`rounded-lg px-3 py-2 text-[12px] ${t.dark ? "bg-red-500/10 text-red-300" : "bg-red-50 text-red-700"}`}>
                    {formError}
                  </p>
                )}
                <div className="flex items-center justify-between gap-4 border-t">
                  <div>
                    <p className={`text-[10px] font-semibold uppercase tracking-[0.18em] ${t.textFaint}`}>Total</p>
                    <p className={`text-xl font-bold tnum ${t.dark ? "gold-text" : "text-emerald-700"}`}>{fmtPKR(total)}</p>
                  </div>
                  <button
                    onClick={save}
                    disabled={saving}
                    className={`${t.accentBtn} flex items-center gap-2 px-6 py-3 text-[13px] transition disabled:opacity-60 ${t.dark ? "rounded-lg" : ""}`}
                  >
                    {saving ? (
                      <span className={`h-4 w-4 animate-spin rounded-full border-2 ${t.dark ? "border-black/20 border-t-black" : "border-white/30 border-t-white"}`} />
                    ) : (
                      <Stamp className="h-4 w-4" />
                    )}
                    {editing ? "Save Changes" : "Save & Generate Token"}
                  </button>
                </div>
              </footer>
            </motion.div>
          </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* ===== official token receipt — auto after save, or reprint of any entry ===== */}
      <TokenModal
        entry={tokenEntry}
        onClose={() => setTokenEntry(null)}
        t={t}
        title={tokenTitle}
      />
    </div>
  );
}

function Field({ label, t, children }: { label: string; t: ThemeTokens; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={`mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] ${t.textFaint}`}>
        {label}
      </span>
      {children}
    </label>
  );
}
