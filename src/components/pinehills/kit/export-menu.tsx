"use client";

import { useState } from "react";
import { FileSpreadsheet, FileText, FileType2, FileCode, Presentation, Download, Loader2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

// ============================================================
// ExportMenu — one-click Excel / CSV / PDF / PPTX / TXT download
// for any register. Files are generated server-side from live
// data (logo-branded where the format allows); every download is
// audited.
// ============================================================

const FORMATS = [
  { key: "xlsx", label: "Excel Workbook", desc: ".xlsx · styled, filtered, logo", icon: FileSpreadsheet },
  { key: "csv", label: "CSV Data", desc: ".csv · clean, Excel-ready", icon: FileCode },
  { key: "pdf", label: "PDF Document", desc: ".pdf · print-grade, logo, paged", icon: FileType2 },
  { key: "pptx", label: "Presentation", desc: ".pptx · branded deck", icon: Presentation },
  { key: "txt", label: "TXT Sheet", desc: ".txt · fixed-width, no overlap", icon: FileText },
] as const;

export function ExportMenu({ type, label }: { type: string; label?: string }) {
  const [busy, setBusy] = useState<string | null>(null);

  const download = async (format: string) => {
    setBusy(format);
    try {
      const res = await fetch(`/api/export/${type}?format=${format}`);
      if (!res.ok) {
        let msg = "Export failed.";
        try {
          const j = (await res.json()) as { error?: string };
          if (j.error) msg = j.error;
        } catch { /* non-json */ }
        toast({ title: "Export failed", description: msg, variant: "destructive" });
        return;
      }
      const blob = await res.blob();
      const stamp = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `PHINE-ERP-${type}-${stamp}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast({ title: "Download ready", description: `${label ?? type} exported as ${format.toUpperCase()}.` });
    } catch {
      toast({ title: "Export failed", description: "Could not reach the export service.", variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 no-print" disabled={busy !== null}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          <span className="hidden sm:inline">Export</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="hud-label">Download {label ?? type}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {FORMATS.map((f) => (
          <DropdownMenuItem key={f.key} onClick={() => download(f.key)} disabled={busy !== null} className="gap-3 py-2.5">
            <f.icon className="h-4 w-4 text-[var(--signal-gold,#f0a500)]" />
            <span className="flex flex-col">
              <span className="text-[13px] font-medium leading-tight">{f.label}</span>
              <span className="text-[11px] text-muted-foreground leading-tight">{f.desc}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
