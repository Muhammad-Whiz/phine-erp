"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BadgeCheck, Heart, Sparkles } from "lucide-react";
import type { SessionUser } from "@/lib/erp";
import { playMeow, playPurr } from "@/lib/meow";

/**
 * WELCOME-BACK — the maison entrance.
 * Roast wallpaper × round-corner restraint × lattice watermark ×
 * tricolore stripe × Swiss precision, with Tokyo-drift light
 * streaks sweeping the stage. No emoji, no mascots — just
 * impeccable typography. Every mark in here is ours.
 * MD hears a soft purr roll into a proud "meow~".
 * Plays on EVERY app entry (login or plain refresh).
 */

const STREAKS = [
  { top: "18%", left: "-4%", w: 220, dur: "1.55s", delay: "0s" },
  { top: "30%", left: "18%", w: 300, dur: "1.9s", delay: "0.5s" },
  { top: "46%", left: "-8%", w: 260, dur: "1.65s", delay: "1.05s" },
  { top: "58%", left: "30%", w: 340, dur: "2.1s", delay: "0.3s" },
  { top: "70%", left: "6%", w: 240, dur: "1.75s", delay: "1.4s" },
  { top: "82%", left: "22%", w: 290, dur: "1.95s", delay: "0.8s" },
  { top: "24%", left: "48%", w: 210, dur: "1.6s", delay: "1.7s" },
];

// Kittu's celebration confetti — violet, pink, peach, gold
const KITTU_CONFETTI = [
  { left: "4%", w: 10, h: 14, dur: "5.6s", delay: "0s", color: "#a855f7" },
  { left: "12%", w: 8, h: 12, dur: "6.4s", delay: "1.2s", color: "#ec4899" },
  { left: "22%", w: 11, h: 15, dur: "5.1s", delay: "0.6s", color: "#c4b5fd" },
  { left: "31%", w: 9, h: 13, dur: "6.8s", delay: "2.1s", color: "#f9a8d4" },
  { left: "42%", w: 10, h: 12, dur: "5.9s", delay: "0.9s", color: "#fcd34d" },
  { left: "53%", w: 8, h: 14, dur: "6.2s", delay: "1.7s", color: "#a855f7" },
  { left: "63%", w: 12, h: 12, dur: "5.4s", delay: "0.3s", color: "#ec4899" },
  { left: "72%", w: 9, h: 15, dur: "6.6s", delay: "2.4s", color: "#fdba74" },
  { left: "81%", w: 10, h: 13, dur: "5.7s", delay: "1.1s", color: "#c4b5fd" },
  { left: "89%", w: 8, h: 12, dur: "6.1s", delay: "0.5s", color: "#f9a8d4" },
  { left: "95%", w: 11, h: 14, dur: "5.3s", delay: "1.9s", color: "#a855f7" },
  { left: "17%", w: 9, h: 13, dur: "6.3s", delay: "3.0s", color: "#fcd34d" },
  { left: "48%", w: 10, h: 14, dur: "5.8s", delay: "2.8s", color: "#fdba74" },
  { left: "77%", w: 8, h: 12, dur: "6.5s", delay: "3.4s", color: "#ec4899" },
];

// hearts rising gently across the stage
const KITTU_HEARTS = [
  { left: "7%", size: 18, dur: "9.5s", delay: "0.4s" },
  { left: "19%", size: 14, dur: "11s", delay: "3.2s" },
  { left: "36%", size: 20, dur: "10.2s", delay: "1.6s" },
  { left: "58%", size: 15, dur: "12s", delay: "4.4s" },
  { left: "71%", size: 19, dur: "9.8s", delay: "2.5s" },
  { left: "84%", size: 14, dur: "11.4s", delay: "0.9s" },
  { left: "93%", size: 17, dur: "10.6s", delay: "5.1s" },
];

// twinkling violet stars
const KITTU_TWINKLES = [
  { top: "12%", left: "10%", delay: "0s" },
  { top: "20%", left: "84%", delay: "0.7s" },
  { top: "34%", left: "4%", delay: "1.3s" },
  { top: "40%", left: "93%", delay: "0.4s" },
  { top: "58%", left: "12%", delay: "1.8s" },
  { top: "66%", left: "88%", delay: "1.0s" },
  { top: "80%", left: "20%", delay: "2.2s" },
  { top: "84%", left: "78%", delay: "0.9s" },
];

export function WelcomeBack({ user }: { user: SessionUser }) {
  const [show, setShow] = useState(true);
  const soundArmedRef = useRef(false);
  const isMD = user.role === "MD";
  const isPrincipal = user.role === "PRINCIPAL";

  // every visit, every refresh — the house welcomes again
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hide = setTimeout(
      () => setShow(false),
      reduced ? 0 : isMD ? 6800 : isPrincipal ? 7800 : 4400
    );
    if (!reduced && isMD) {
      const ok = playPurr() && playMeow(0.26, 1.15);
      soundArmedRef.current = !ok; // autoplay blocked → sound on first tap
    }
    if (!reduced && isPrincipal) {
      const ok = playMeow(0.3, 1.42); // Kittu's own meow — a register higher
      soundArmedRef.current = !ok;
    }
    return () => clearTimeout(hide);
  }, [isMD, isPrincipal]);

  const dismiss = () => {
    if (soundArmedRef.current && isMD) {
      playPurr();
      playMeow(0.26, 0.9);
    }
    if (soundArmedRef.current && isPrincipal) {
      playMeow(0.3, 1.42);
    }
    setShow(false);
  };

  const streaks = useMemo(() => STREAKS, []);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="lux-welcome"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04, filter: "blur(12px)" }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          onClick={dismiss}
          className={`fixed inset-0 z-[90] cursor-pointer overflow-y-auto light-scroll ${
            isMD
              ? "kfc-wallpaper text-white"
              : isPrincipal
                ? "kittu-canvas text-[#2b2140]"
                : "ao-canvas lv-monogram-red text-[#1d1d1f]"
          }`}
          role="status"
          aria-label={isMD ? "Welcome back celebration" : "Welcome back"}
        >
          {isMD && (
            <>
              {/* LV monogram quadrille */}
              <div className="lv-monogram pointer-events-none absolute inset-0" aria-hidden />
              {/* tokyo-drift streaks */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
                {streaks.map((s, i) => (
                  <span
                    key={i}
                    className="drift-streak"
                    style={
                      {
                        top: s.top,
                        left: s.left,
                        width: s.w,
                        "--dr-dur": s.dur,
                        "--dr-delay": s.delay,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
              {/* corner vignette for couture depth */}
              <div
                className="pointer-events-none absolute inset-0"
                aria-hidden
                style={{
                  background:
                    "radial-gradient(ellipse 90% 82% at 50% 44%, transparent 52%, rgba(60,0,10,0.5) 100%)",
                }}
              />
              {/* swiss precision plus-marks */}
              <span className="swiss-plus left-6 top-6" aria-hidden />
              <span className="swiss-plus right-6 top-6" aria-hidden />
              <span className="swiss-plus bottom-6 left-6" aria-hidden />
              <span className="swiss-plus bottom-6 right-6" aria-hidden />
            </>
          )}

          {/* ------- center stage ------- */}
          <div className="relative z-[5] flex min-h-full flex-col items-center justify-center px-6 py-10 text-center">
            {isMD ? (
              <>
                {/* crest in a frosted maison tile */}
                <motion.div
                  initial={{ scale: 0, rotate: -14, filter: "blur(10px)" }}
                  animate={{ scale: 1, rotate: 0, filter: "blur(0px)" }}
                  transition={{ type: "spring", stiffness: 160, damping: 14, delay: 0.1 }}
                  className="relative mb-8"
                >
                  <span className="flex h-[86px] w-[86px] items-center justify-center rounded-[28px] border border-white/25 bg-white/10 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.5)] backdrop-blur-md">
                    <img
                      src="/brand/logo.png"
                      alt="Pine Hills INAHS crest"
                      className="h-[62px] w-[62px] object-contain drop-shadow-[0_0_18px_rgba(255,220,160,0.45)]"
                    />
                  </span>
                  <motion.span
                    className="absolute -inset-3.5 rounded-[34px] border border-dashed border-white/30"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
                  />
                </motion.div>

                {/* maison eyebrow */}
                <motion.p
                  initial={{ opacity: 0, y: 14, letterSpacing: "0.6em" }}
                  animate={{ opacity: 1, y: 0, letterSpacing: "0.42em" }}
                  transition={{ duration: 0.9, delay: 0.3 }}
                  className="mb-4 text-[11px] font-bold uppercase text-white/80 sm:text-[12.5px]"
                >
                  Congratulations
                </motion.p>

                {/* WELCOME BACK — couture display */}
                <h1 className="font-display leading-[0.98]">
                  <motion.span
                    initial={{ scale: 1.7, opacity: 0, filter: "blur(14px)" }}
                    animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                    transition={{ type: "spring", stiffness: 190, damping: 17, delay: 0.48 }}
                    className="block text-[17vw] font-bold tracking-[0.01em] text-white sm:text-8xl md:text-[104px]"
                  >
                    WELCOME
                  </motion.span>
                  <motion.span
                    initial={{ scale: 1.7, opacity: 0, filter: "blur(14px)" }}
                    animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                    transition={{ type: "spring", stiffness: 190, damping: 17, delay: 0.68 }}
                    className="champagne-text block pb-2 text-[17vw] font-bold italic sm:text-8xl md:text-[104px]"
                    style={{ fontFamily: "var(--font-playfair), serif" }}
                  >
                    back
                  </motion.span>
                </h1>

                {/* tricolore stripe signature */}
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.9, delay: 1.05, ease: [0.22, 1, 0.36, 1] }}
                  className="gucci-stripe mt-5 h-[3px] w-44 rounded-full"
                />

                {/* personalized */}
                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 1.15 }}
                  className="mt-6 text-[13px] font-semibold tracking-[0.18em] text-white/90 sm:text-[15px]"
                >
                  {user.name.toUpperCase()} — SUPREME COMMAND RESTORED
                </motion.p>
                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 1.32 }}
                  className="mt-2 max-w-md text-[12.5px] font-medium leading-relaxed text-white/65 sm:text-[13.5px]"
                >
                  The vault is synced and every record eternal. Your command deck
                  awaits — precision-tuned, forever sealed.
                </motion.p>

                {/* CTA — cream white on maison red */}
                <motion.button
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 1.55, type: "spring", stiffness: 220, damping: 17 }}
                  whileHover={{ scale: 1.03, y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    dismiss();
                  }}
                  className="mt-8 inline-flex h-[52px] items-center gap-2.5 rounded-full bg-white px-8 font-display text-[15px] font-bold tracking-[0.02em] text-[#c40024] shadow-[0_18px_44px_-12px_rgba(0,0,0,0.5)] transition-transform"
                >
                  Enter Command Deck
                  <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
                </motion.button>
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.55 }}
                  transition={{ delay: 1.9 }}
                  className="mt-4 font-mono text-[9px] font-bold tracking-[0.34em] text-white/70"
                >
                  TAP ANYWHERE TO CONTINUE
                </motion.p>
              </>
            ) : isPrincipal ? (
              /* ---------- KITTU — the honoured observer's joyous entrance ---------- */
              <>
                {/* drifting pastel aurora blobs */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
                  <span
                    className="kittu-blob left-[-60px] top-[-40px] h-[300px] w-[300px]"
                    style={{ background: "rgba(196,181,253,0.5)", animationDuration: "18s" }}
                  />
                  <span
                    className="kittu-blob right-[-70px] top-[16%] h-[320px] w-[320px]"
                    style={{ background: "rgba(249,168,212,0.45)", animationDuration: "21s", animationDelay: "-6s" }}
                  />
                  <span
                    className="kittu-blob bottom-[-80px] left-[24%] h-[340px] w-[340px]"
                    style={{ background: "rgba(165,180,252,0.35)", animationDuration: "24s", animationDelay: "-11s" }}
                  />
                  <span
                    className="kittu-blob right-[30%] top-[52%] h-[220px] w-[220px]"
                    style={{ background: "rgba(253,186,116,0.28)", animationDuration: "20s", animationDelay: "-3s" }}
                  />
                </div>

                {/* confetti rain */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
                  {KITTU_CONFETTI.map((c, i) => (
                    <span
                      key={i}
                      className="kittu-confetti-piece"
                      style={{
                        left: c.left,
                        width: c.w,
                        height: c.h,
                        background: c.color,
                        animationDuration: c.dur,
                        animationDelay: c.delay,
                      }}
                    />
                  ))}
                </div>

                {/* rising hearts */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
                  {KITTU_HEARTS.map((h, i) => (
                    <Heart
                      key={i}
                      className="kittu-heart fill-pink-300/60 text-pink-400/70"
                      style={{ left: h.left, width: h.size, height: h.size, animationDuration: h.dur, animationDelay: h.delay }}
                    />
                  ))}
                </div>

                {/* twinkling stars */}
                <div className="pointer-events-none absolute inset-0" aria-hidden>
                  {KITTU_TWINKLES.map((tw, i) => (
                    <Sparkles
                      key={i}
                      className="kittu-twinkle absolute h-5 w-5 text-violet-400/70"
                      style={{ top: tw.top, left: tw.left, animationDelay: tw.delay }}
                    />
                  ))}
                </div>

                {/* ------- center stage ------- */}
                <div className="relative z-[5] flex min-h-full flex-col items-center justify-center px-6 py-10 text-center">
                  {/* mascot — Kittu herself, bobbing in a frosted squircle */}
                  <motion.div
                    initial={{ scale: 0, rotate: -14, y: 60, filter: "blur(10px)" }}
                    animate={{ scale: 1, rotate: 0, y: 0, filter: "blur(0px)" }}
                    transition={{ type: "spring", stiffness: 150, damping: 13, delay: 0.12 }}
                    className="relative mb-7"
                  >
                    <span className="kittu-float flex h-[118px] w-[118px] items-center justify-center overflow-hidden rounded-[36px] border border-white/70 bg-white/55 shadow-[0_24px_60px_-18px_rgba(168,85,247,0.45)] backdrop-blur-md sm:h-[132px] sm:w-[132px]">
                      <img
                        src="/kittu/kittu-hero.png"
                        alt="Kittu mascot celebrating"
                        className="kittu-wag h-[106px] w-[106px] rounded-[28px] object-cover sm:h-[118px] sm:w-[118px]"
                      />
                    </span>
                    <span className="kittu-ring absolute -inset-3.5 rounded-[42px]" aria-hidden />
                    <motion.span
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 1.05, type: "spring", stiffness: 260, damping: 12 }}
                      className="absolute -right-3 -top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-[0_10px_26px_-8px_rgba(168,85,247,0.5)] ring-2 ring-violet-200"
                    >
                      <Heart className="h-4 w-4 fill-pink-500 text-pink-500" aria-hidden />
                    </motion.span>
                  </motion.div>

                  {/* CONGRATULATIONS — letter by letter */}
                  <div className="mb-3 flex items-center justify-center gap-[0.14em]">
                    {"CONGRATULATIONS".split("").map((ch, i) => (
                      <motion.span
                        key={i}
                        initial={{ opacity: 0, y: 12, scale: 0.8 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ delay: 0.34 + i * 0.045, type: "spring", stiffness: 320, damping: 18 }}
                        className="text-[11px] font-bold uppercase tracking-[0.3em] text-violet-500 sm:text-[12.5px]"
                      >
                        {ch}
                      </motion.span>
                    ))}
                  </div>

                  {/* WELCOME BACK — candy gradient display */}
                  <h1 className="font-display leading-[0.98]">
                    <motion.span
                      initial={{ scale: 1.6, opacity: 0, filter: "blur(12px)" }}
                      animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                      transition={{ type: "spring", stiffness: 190, damping: 17, delay: 0.82 }}
                      className="kittu-gradient-text block text-[16vw] font-bold tracking-[0.01em] sm:text-8xl md:text-[100px]"
                    >
                      WELCOME
                    </motion.span>
                    <motion.span
                      initial={{ scale: 1.6, opacity: 0, filter: "blur(12px)" }}
                      animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                      transition={{ type: "spring", stiffness: 190, damping: 17, delay: 1.02 }}
                      className="block pb-2 text-[16vw] font-bold italic text-pink-400 sm:text-8xl md:text-[100px]"
                      style={{ fontFamily: "var(--font-playfair), serif" }}
                    >
                      back
                    </motion.span>
                  </h1>

                  {/* flowing gradient stripe */}
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.9, delay: 1.3, ease: [0.22, 1, 0.36, 1] }}
                    className="kittu-stripe mt-4 h-[3.5px] w-48 rounded-full"
                  />

                  {/* personalized */}
                  <motion.p
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.44 }}
                    className="mt-5 text-[13px] font-semibold tracking-[0.16em] text-[#4c3d78] sm:text-[15px]"
                  >
                    {user.name.toUpperCase()} — THE MOST HONOURED GUEST OF THE VAULT
                  </motion.p>
                  <motion.p
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.6 }}
                    className="mt-2 max-w-md text-[12.5px] font-medium leading-relaxed text-[#6b5f8c] sm:text-[13.5px]"
                  >
                    Everything visible, nothing changeable. Your observatory is
                    sparkling — come see every rupee, lovingly sealed.
                  </motion.p>

                  {/* CTA — violet gradient pill */}
                  <motion.button
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.8, type: "spring", stiffness: 220, damping: 17 }}
                    whileHover={{ scale: 1.04, y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      dismiss();
                    }}
                    className="kittu-btn mt-7 inline-flex h-[52px] items-center gap-2.5 rounded-full px-8 font-display text-[15px] font-bold tracking-[0.02em] text-white"
                  >
                    Enter your observatory
                    <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
                  </motion.button>
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.6 }}
                    transition={{ delay: 2.15 }}
                    className="mt-4 font-mono text-[9px] font-bold tracking-[0.34em] text-[#9b8ec4]"
                  >
                    TAP ANYWHERE TO CONTINUE
                  </motion.p>
                </div>
              </>
            ) : (
              /* ---------- ACCOUNT OFFICE — refined maison card ---------- */
              <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-[430px] rounded-[30px] border border-black/[0.05] bg-white p-8 text-center shadow-[0_30px_90px_-24px_rgba(150,20,40,0.28)]"
                onClick={(e) => e.stopPropagation()}
              >
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 220, damping: 14, delay: 0.15 }}
                  className="mx-auto flex h-[64px] w-[64px] items-center justify-center rounded-full bg-gradient-to-b from-[#ff5d6d] to-[#e4002b] shadow-[0_16px_36px_-12px_rgba(228,0,43,0.5)]"
                >
                  <BadgeCheck className="h-8 w-8 text-white" strokeWidth={2.2} />
                </motion.span>
                <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.34em] text-[#c40024]">
                  Congratulations
                </p>
                <h1 className="mt-2 font-display text-[34px] font-bold tracking-[-0.02em] text-[#17171a]">
                  Welcome back
                </h1>
                <div className="gucci-stripe mx-auto mt-4 h-[3px] w-24 rounded-full" />
                <p className="mt-4 text-[13.5px] font-medium leading-relaxed text-[#5f5f66]">
                  The vault is synced, {user.name} — every record eternal, every entry
                  sealed. {isPrincipal ? "Your observatory awaits — everything visible, nothing changeable." : "Your token desk awaits."}
                </p>
                <button
                  onClick={dismiss}
                  className="btn-kfc mt-6 inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-full font-display text-[15px] font-bold text-white"
                >
                  {isPrincipal ? "Enter the observatory" : "Enter token desk"}
                  <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
                </button>
                <p className="mt-3 font-mono text-[8.5px] font-bold tracking-[0.3em] text-[#a3a3ab]">
                  AUTO-CONTINUES IN A MOMENT
                </p>
              </motion.div>
            )}
          </div>

          <span className="sr-only">
            {isMD
              ? `Welcome back ${user.name} — congratulations, your command deck is ready. Tap anywhere to enter.`
              : `Welcome back ${user.name} — the vault is synced. Tap to enter.`}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
