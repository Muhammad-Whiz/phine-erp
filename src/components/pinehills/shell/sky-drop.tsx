"use client";

// ============================================================
// PHINE-ERP — SKY DROP ENTRANCE
// Armed by /login (sessionStorage flag), consumed here once the
// app shell mounts: a full-screen freefall dive with an altitude
// counter punches through, then every shell region (header,
// sidebar, main, panels, footer) falls from the sky and locks
// into place with staggered impact springs. Reduced-motion users
// skip everything via CSS overrides.
// ============================================================

import { useEffect, useMemo, useState } from "react";
import { usePineHills } from "@/lib/store";

const FLAG = "phine-skydrop";

export type SkyDropState = { stage: boolean; overlay: boolean; stamp: boolean };

/**
 * Reads (and clears) the arm flag around the shell lifecycle.
 * `stage` is armed one tick after mount — long before the shell
 * renders — so the very first paint of the app already has the
 * skydrop classes applied (no flash of un-animated content).
 */
export function useSkyDrop(gate: "loading" | "force-change" | "app"): SkyDropState {
  const [stage, setStage] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const [stamp, setStamp] = useState(false);

  useEffect(() => {
    let flag = false;
    try { flag = !!sessionStorage.getItem(FLAG); } catch { /* private mode */ }
    if (!flag) return;
    const t = setTimeout(() => setStage(true), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!stage || gate !== "app") return;
    try { sessionStorage.removeItem(FLAG); } catch { /* ignore */ }
    const t1 = setTimeout(() => setOverlay(true), 0);      // freefall overlay
    const t2 = setTimeout(() => setOverlay(false), 1650);  // punch-through complete
    const t3 = setTimeout(() => setStamp(true), 2150);     // touchdown stamp
    const t4 = setTimeout(() => {                          // fully settled
      setOverlay(false);
      setStamp(false);
      setStage(false);
    }, 3900);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
  }, [stage, gate]);

  return { stage, overlay, stamp };
}

const phaseFor = (alt: number) =>
  alt > 8000 ? "FULL DIVE — BRACE FOR DROP"
  : alt > 2500 ? "APPROACHING COMMAND DECK"
  : alt > 0 ? "GEAR DOWN · LOCKED"
  : "TOUCHDOWN — CLEAR";

/** Full-screen freefall overlay: streaking sky, altitude counter, reticle. */
export function SkyDiveOverlay() {
  const [alt, setAlt] = useState(12480);
  const [bye, setBye] = useState(false);

  useEffect(() => {
    const t0 = performance.now();
    const DUR = 1050;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / DUR);
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // easeInOutQuad
      setAlt(Math.round(12480 * (1 - eased)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const w = setTimeout(() => setBye(true), 1180); // punch through the cloud deck
    return () => { cancelAnimationFrame(raf); clearTimeout(w); };
  }, []);

  const streaks = useMemo(
    () =>
      Array.from({ length: 22 }, () => ({
        left: Math.random() * 100,
        w: 1 + Math.random() * 2.5,
        dur: 0.5 + Math.random() * 0.55,
        delay: Math.random() * 0.6,
      })),
    []
  );

  return (
    <div className={bye ? "sky-overlay bye" : "sky-overlay"} role="status" aria-label="Deploying command module">
      {streaks.map((s, i) => (
        <span
          key={i}
          className="sky-streak"
          style={{ left: `${s.left}%`, width: s.w, animationDuration: `${s.dur}s`, animationDelay: `${s.delay}s` }}
          aria-hidden="true"
        />
      ))}
      <div className="sky-reticle" aria-hidden="true"><i /><i /></div>
      <div className="sky-hud">
        <div className="sky-alt">
          <p className="num">
            {alt.toLocaleString("en-US")}
            <span className="unit ml-3">FT</span>
          </p>
          <p className="phase">{phaseFor(alt)}</p>
        </div>
      </div>
    </div>
  );
}

/** "ALL SYSTEMS NOMINAL" touchdown stamp. */
export function SkyStamp({ name }: { name?: string | null }) {
  return (
    <div className="sky-stamp" role="status">
      <span aria-hidden="true">✓</span>
      <span>
        ALL SYSTEMS NOMINAL{name ? <> — WELCOME, <b>{name.toUpperCase()}</b></> : null}
      </span>
    </div>
  );
}

/** Convenience selector for the stamp's greeting. */
export function useActingName(): string | null {
  return usePineHills((s) => s.actingUser?.name ?? null);
}
