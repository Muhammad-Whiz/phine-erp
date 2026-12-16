"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { api, type SessionUser } from "@/lib/erp";
import { AppShell } from "@/components/erp/app-shell";
import { WelcomeBack } from "@/components/erp/welcome-back";

const GLYPHS = "█▓▒░<>/\\#$%&@XKZQWR01";

// decode-scramble: classified text resolving out of static
function Scramble({ text, className, speed = 46 }: { text: string; className?: string; speed?: number }) {
  const [out, setOut] = useState(text);

  useEffect(() => {
    let frame = 0;
    const total = 16;
    const t = setInterval(() => {
      frame++;
      const reveal = Math.floor((frame / total) * text.length);
      setOut(
        text
          .split("")
          .map((ch, i) =>
            i < reveal || ch === " " || ch === "—"
              ? ch
              : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
          )
          .join("")
      );
      if (frame >= total) clearInterval(t);
    }, speed);
    return () => clearInterval(t);
  }, [text, speed]);

  return <span className={className}>{out}</span>;
}

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    api<{ user: SessionUser }>("/api/auth/me")
      .then((d) => {
        setUser(d.user);
        setChecked(true);
      })
      .catch(() => {
        router.replace("/login");
      });
  }, [router]);

  if (!user) {
    // premium boot splash while the session is verified
    return (
      <div className="cream-canvas flex min-h-screen flex-col items-center justify-center text-neutral-800">
        <motion.div
          initial={{ y: -90, opacity: 0, rotate: -8, filter: "blur(10px)" }}
          animate={{ y: 0, opacity: 1, rotate: 0, filter: "blur(0px)" }}
          transition={{ type: "spring", stiffness: 120, damping: 13 }}
          className="relative"
        >
          <span className="flex h-[84px] w-[84px] items-center justify-center rounded-[26px] bg-white shadow-[0_24px_50px_-20px_rgba(158,22,45,0.35)] ring-1 ring-neutral-900/5">
            <img
              src="/brand/logo.png"
              alt="Pine Hills INAHS crest"
              className="h-[64px] w-[64px] object-contain"
            />
          </span>
          <motion.span
            className="absolute -inset-3 rounded-[30px] border border-dashed border-[#e4002b]/35"
            animate={{ rotate: 360 }}
            transition={{ duration: 9, repeat: Infinity, ease: "linear" }}
          />
          <motion.span
            className="absolute -inset-3 rounded-[30px] border border-[#e4002b]/25"
            animate={{ scale: [1, 1.3, 1], opacity: [0.55, 0.02, 0.55] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          />
        </motion.div>

        <Scramble
          text={checked ? "IDENTITY CONFIRMED — PREPARING YOUR COMMAND DECK" : "ESTABLISHING SECURE CHANNEL"}
          className="mt-9 font-candy text-[11px] font-bold tracking-[0.3em] text-[#c40024]"
        />

        <div className="mt-5 h-1 w-52 overflow-hidden rounded-full bg-[#ffe1e6]">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#ff7a59] to-[#e4002b]"
            initial={{ x: "-100%" }}
            animate={{ x: "100%" }}
            transition={{ duration: 1.15, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
          className="mt-4 font-candy text-[9px] font-semibold tracking-[0.3em] text-[#c2678f]"
        >
          PINE HILLS INAHS · RECORDS NEVER DIE
        </motion.p>
      </div>
    );
  }

  return (
    <>
      {/* CANDY KITTY WELCOME-BACK — sweet congratulations on every visit/refresh */}
      <WelcomeBack user={user} />
      {/* curtain lift — cinematic reveal without breaking fixed positioning */}
      <motion.div
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.9, ease: "easeOut", delay: 0.15 }}
        className="pointer-events-none fixed inset-0 z-[80] bg-[#fffaf7]"
        aria-hidden
      />
      <AppShell user={user} />
    </>
  );
}
