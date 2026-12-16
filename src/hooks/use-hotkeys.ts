"use client";

// ============================================================
// PHINE-ERP global keyboard system (lean edition)
// g-chords (g d / g i / g o) · single keys
// n new fee · e expense · v media
// Smart-skip: never fires while typing in inputs, never swallows
// OS combos, never fires while a modal is already open.
// ============================================================

import { useEffect, useRef } from "react";

export interface HotkeyHandlers {
  onMedia: () => void;
  onNavigate: (v: "dashboard" | "income" | "outgoing") => void;
  onNewIncome: () => void;
  onNewExpense: () => void;
  /** any modal open → single-key shortcuts sleep */
  suspended?: boolean;
}

function isTyping(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  const tag = t.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    t.isContentEditable ||
    t.getAttribute("role") === "combobox"
  );
}

export function useHotkeys(h: HotkeyHandlers) {
  const ref = useRef(h);
  useEffect(() => {
    ref.current = h;
  });

  useEffect(() => {
    let chordG = false;
    let chordTimer: ReturnType<typeof setTimeout> | null = null;

    const onKey = (e: KeyboardEvent) => {
      const H = ref.current;

      if (H.suspended) return;
      if (isTyping(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") return; // overlays handle their own escape

      const k = e.key.toLowerCase();

      // ---- g-chord (vim style) ----
      if (chordG) {
        chordG = false;
        if (chordTimer) clearTimeout(chordTimer);
        if (k === "d") return H.onNavigate("dashboard");
        if (k === "i") return H.onNavigate("income");
        if (k === "o") return H.onNavigate("outgoing");
        return; // unknown chord — swallow silently
      }
      if (k === "g" && !e.shiftKey) {
        chordG = true;
        if (chordTimer) clearTimeout(chordTimer);
        chordTimer = setTimeout(() => {
          chordG = false;
        }, 1100);
        return;
      }

      // ---- single keys ----
      if (k === "v") return H.onMedia();
      if (k === "n") return H.onNewIncome();
      if (k === "e") return H.onNewExpense();
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (chordTimer) clearTimeout(chordTimer);
    };
  }, []);
}
