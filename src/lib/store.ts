"use client";

import { create } from "zustand";

export type ViewKey =
  | "dashboard"
  | "console"
  | "accounts"
  | "vouchers"
  | "bank"
  | "fees"
  | "deposits"
  | "expenses"
  | "students"
  | "staff"
  | "payroll"
  | "assets"
  | "reports"
  | "audit"
  | "compliance"
  | "settings"
  | "ai-chat";

export interface ActingUser {
  id: string;
  name: string;
  email: string;
  role: string;
  department?: string | null;
  permissions?: Record<string, (string | string[])> | null;
  impersonated?: boolean;
  impersonatedBy?: string | null;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string | null;
  totpEnabled: boolean;
  mustChangePassword: boolean;
}

interface PineHillsState {
  view: ViewKey;
  sidebarCollapsed: boolean;
  commandOpen: boolean;
  actingUser: ActingUser | null;
  sessionUser: SessionUser | null;
  globalDateFrom: string | null;
  globalDateTo: string | null;
  setView: (v: ViewKey) => void;
  toggleSidebar: () => void;
  setCommandOpen: (open: boolean) => void;
  setActingUser: (u: ActingUser | null) => void;
  setSessionUser: (u: SessionUser | null) => void;
  setGlobalDate: (from: string | null, to: string | null) => void;
}

export const usePineHills = create<PineHillsState>((set) => ({
  view: "dashboard",
  sidebarCollapsed: false,
  commandOpen: false,
  actingUser: null,
  sessionUser: null,
  globalDateFrom: null,
  globalDateTo: null,
  // Per-view deep links: every navigation syncs the URL to /?view=<key>
  // so the active module is refreshable and shareable.
  setView: (view) => {
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("view", view);
        url.searchParams.delete("verify");
        window.history.replaceState(null, "", url.pathname + url.search);
      } catch {
        /* SSR / privacy mode — URL sync is best-effort */
      }
    }
    set({ view, commandOpen: false });
  },
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setActingUser: (actingUser) => set({ actingUser }),
  setSessionUser: (sessionUser) => set({ sessionUser }),
  setGlobalDate: (globalDateFrom, globalDateTo) => set({ globalDateFrom, globalDateTo }),
}));
