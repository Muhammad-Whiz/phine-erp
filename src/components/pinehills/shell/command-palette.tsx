"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard, BookOpenCheck, FileText, GraduationCap, ShieldCheck,
  Banknote, Wallet, Building2, Users, UserSquare2, BarChart3, ScrollText,
  Scale, Settings, Search, CornerDownLeft, Sparkles, Landmark,
} from "lucide-react";
import { CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandSeparator } from "@/components/ui/command";
import { usePineHills, type ViewKey } from "@/lib/store";
import { api } from "@/lib/api";
import { formatPKRCompact } from "@/components/pinehills/kit/core";

interface VoucherLite { id: string; voucherNo: string; narration: string; amount: number; type: string }
interface StudentLite { id: string; name: string; rollNo: string; program: string }
interface StaffLite { id: string; name: string; empNo: string; designation: string }

export function CommandPalette() {
  const { commandOpen, setCommandOpen, setView } = usePineHills();
  const [search, setSearch] = useState("");
  const [vouchers, setVouchers] = useState<VoucherLite[]>([]);
  const [students, setStudents] = useState<StudentLite[]>([]);
  const [staff, setStaff] = useState<StaffLite[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  // Load entity data when opened
  useEffect(() => {
    if (!commandOpen) return;
    api<{ vouchers: VoucherLite[] }>("/api/vouchers?limit=30").then((d) => setVouchers(d.vouchers)).catch(() => {});
    api<{ students: StudentLite[] }>("/api/students").then((d) => setStudents(d.students)).catch(() => {});
    api<{ staff: StaffLite[] }>("/api/staff").then((d) => setStaff(d.staff)).catch(() => {});
  }, [commandOpen]);

  // ⌘K listener
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCommandOpen(!commandOpen);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [commandOpen, setCommandOpen]);

  // Debounced search through API + AI
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setAiAnswer(null);
    if (search.trim().length < 3) return;
    debounceRef.current = setTimeout(async () => {
      setAiBusy(true);
      try {
        const res = await api<{ answer: string }>("/api/ai/query", {
          method: "POST",
          body: JSON.stringify({ question: search }),
        });
        setAiAnswer(res.answer);
      } catch {
        setAiAnswer(null);
      } finally {
        setAiBusy(false);
      }
    }, 700);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [search]);

  const go = useCallback(
    (v: ViewKey) => {
      setView(v);
      setCommandOpen(false);
      setSearch("");
      setAiAnswer(null);
    },
    [setView, setCommandOpen]
  );

  const pages = useMemo(
    () => [
      { key: "dashboard" as ViewKey, label: "Dashboard", icon: LayoutDashboard },
      { key: "accounts" as ViewKey, label: "Chart of Accounts", icon: BookOpenCheck },
      { key: "vouchers" as ViewKey, label: "Vouchers", icon: FileText },
      { key: "bank" as ViewKey, label: "Bank Reconciliation", icon: Landmark },
      { key: "fees" as ViewKey, label: "Fee Challans", icon: GraduationCap },
      { key: "deposits" as ViewKey, label: "Security Deposits", icon: ShieldCheck },
      { key: "expenses" as ViewKey, label: "Bills & Renewals", icon: Banknote },
      { key: "payroll" as ViewKey, label: "Payroll", icon: Wallet },
      { key: "assets" as ViewKey, label: "Fixed Assets", icon: Building2 },
      { key: "students" as ViewKey, label: "Students", icon: Users },
      { key: "staff" as ViewKey, label: "Staff", icon: UserSquare2 },
      { key: "reports" as ViewKey, label: "Reports", icon: BarChart3 },
      { key: "audit" as ViewKey, label: "Audit Trail", icon: ScrollText },
      { key: "compliance" as ViewKey, label: "Compliance", icon: Scale },
      { key: "settings" as ViewKey, label: "Settings", icon: Settings },
    ],
    []
  );

  return (
    <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
      <CommandInput
        placeholder="Search vouchers, students, staff — or ask the AI analyst…"
        value={search}
        onValueChange={setSearch}
      />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>No results. Try a question like “how much did we collect this month”.</CommandEmpty>

        {aiBusy && (
          <div className="flex items-center gap-2 px-4 py-3 text-xs text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 animate-pulse text-[var(--gold)]" />
            <span className="ai-shimmer-text font-semibold">Analyzing the ledger…</span>
          </div>
        )}
        {aiAnswer && (
          <CommandGroup heading="AI Analyst — from approved ledger">
            {/* value embeds the search string so cmdk's filter never hides the answer */}
            <CommandItem value={`ai analyst answer ${search}`} className="cursor-default">
              <div className="ai-narrative w-full rounded-lg px-3.5 py-3 text-[13px] leading-relaxed text-foreground/90">
                <span className="mb-1.5 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--gold)]" />
                  <span className="hud-label text-[var(--gold)]">AI ANALYST · APPROVED LEDGER</span>
                </span>
                {aiAnswer}
              </div>
            </CommandItem>
          </CommandGroup>
        )}

        <CommandGroup heading="Navigate">
          {pages.map((p) => (
            <CommandItem key={p.key} onSelect={() => go(p.key)} value={`page ${p.label}`}>
              <p.icon className="mr-2 h-4 w-4 text-muted-foreground" />
              {p.label}
              <CornerDownLeft className="ml-auto h-3 w-3 opacity-0 group-data-[selected=true]:opacity-50" />
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        {students.length > 0 && (
          <CommandGroup heading="Students">
            {students.slice(0, 8).map((s) => (
              <CommandItem key={s.id} onSelect={() => go("students")} value={`student ${s.name} ${s.rollNo} ${s.program}`}>
                <GraduationCap className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>{s.name}</span>
                <span className="ml-2 font-mono text-[10px] text-muted-foreground">{s.rollNo} · {s.program}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {staff.length > 0 && (
          <CommandGroup heading="Staff">
            {staff.slice(0, 8).map((s) => (
              <CommandItem key={s.id} onSelect={() => go("staff")} value={`staff ${s.name} ${s.empNo} ${s.designation}`}>
                <UserSquare2 className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>{s.name}</span>
                <span className="ml-2 font-mono text-[10px] text-muted-foreground">{s.empNo} · {s.designation}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {vouchers.length > 0 && (
          <CommandGroup heading="Recent vouchers">
            {vouchers.slice(0, 8).map((v) => (
              <CommandItem key={v.id} onSelect={() => go("vouchers")} value={`voucher ${v.voucherNo} ${v.narration}`}>
                <FileText className="mr-2 h-4 w-4 text-muted-foreground" />
                <span className="font-mono text-[11px]">{v.voucherNo}</span>
                <span className="ml-2 truncate text-muted-foreground">{v.narration}</span>
                <span className="ml-auto font-mono text-[11px] tnum">{formatPKRCompact(v.amount)}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
