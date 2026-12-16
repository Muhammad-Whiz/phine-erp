"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { BadgeCheck, Fingerprint, Loader2, Printer, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/pinehills/kit/core";
import { api } from "@/lib/api";

/* ------------------------------------------------------------------ */
/* ID Card — ISO/IEC 7810 ID-1 ratio (85.6 × 54 mm), holo gradient,    */
/* QR resolving to /?verify=<token>, print-ready via @media print.     */
/* ------------------------------------------------------------------ */

export interface CardPayload {
  kind: "STUDENT" | "STAFF";
  name: string;
  fatherName: string | null;
  idNo: string;
  line1: string;
  line2?: string;
  bloodGroup?: string | null;
  phone?: string | null;
  photoUrl?: string | null;
  signatureUrl?: string | null;
  status: string;
  issued?: string | null;
  validUntil: string;
  qrDataUrl: string;
  verifyUrl: string;
}

interface CardResponse {
  entity: { name: string; shortName: string; city: string; logoUrl: string };
  card: CardPayload;
}

const KIND_LABEL: Record<string, string> = {
  STUDENT: "STUDENT IDENTITY CARD",
  STAFF: "STAFF IDENTITY CARD",
};

export function IdCardFace({ data, entity }: { data: CardPayload; entity: CardResponse["entity"] }) {
  const initials = data.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div
      id="pinehills-id-card"
      className="id-card relative overflow-hidden rounded-xl border border-[rgba(240,165,0,0.35)] bg-[#0d0f13] text-white shadow-[0_18px_50px_rgba(0,0,0,0.55)]"
      style={{ aspectRatio: "85.6 / 54", width: "100%", maxWidth: 560 }}
    >
      {/* holographic sheen */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            "linear-gradient(115deg, transparent 18%, rgba(240,165,0,0.16) 32%, rgba(0,229,255,0.10) 44%, transparent 56%), radial-gradient(120% 90% at 110% -10%, rgba(240,165,0,0.28), transparent 55%)",
        }}
      />
      {/* top brand strip */}
      <div className="relative flex items-center gap-2.5 border-b border-[rgba(240,165,0,0.3)] bg-gradient-to-r from-[rgba(240,165,0,0.16)] via-transparent to-transparent px-4 py-2.5">
        <span className="relative block h-8 w-8 shrink-0 overflow-hidden rounded-md bg-white p-0.5">
          <Image src={entity.logoUrl} alt="Institute logo" fill sizes="32px" className="object-contain" />
        </span>
        <div className="min-w-0 flex-1 leading-none">
          <p className="truncate text-[12px] font-bold tracking-wide">{entity.name}</p>
          <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.22em] text-white/55">
            {entity.city} · KMU Affiliated
          </p>
        </div>
        <Fingerprint className="h-4 w-4 text-[var(--gold)]" />
      </div>

      {/* body */}
      <div className="relative flex gap-4 px-4 py-3">
        {/* photo / initials */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="relative h-[74px] w-[62px] overflow-hidden rounded-md border border-[rgba(240,165,0,0.4)] bg-[rgba(240,165,0,0.08)]">
            {data.photoUrl ? (
              <Image src={data.photoUrl} alt={data.name} fill sizes="62px" className="object-cover" unoptimized />
            ) : (
              <span className="absolute inset-0 grid place-items-center font-mono text-lg font-bold text-[var(--gold)]">
                {initials}
              </span>
            )}
          </div>
          <span className="rounded-full border border-[rgba(0,229,138,0.4)] bg-[rgba(0,229,138,0.1)] px-1.5 py-0.5 font-mono text-[7px] tracking-wider text-[var(--signal-emerald)]">
            {data.status}
          </span>
        </div>

        {/* identity block */}
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[8px] uppercase tracking-[0.24em] text-[var(--gold)]">
            {KIND_LABEL[data.kind]}
          </p>
          <p className="mt-1 truncate text-[15px] font-bold leading-tight">{data.name}</p>
          {data.fatherName && (
            <p className="truncate text-[9.5px] text-white/60">S/D of {data.fatherName}</p>
          )}
          <div className="mt-1.5 grid grid-cols-[64px_1fr] gap-x-2 gap-y-[3px] text-[9px]">
            <span className="font-mono uppercase tracking-wider text-white/45">{data.kind === "STUDENT" ? "Roll No" : "Emp No"}</span>
            <span className="font-mono font-semibold text-[var(--gold)]">{data.idNo}</span>
            <span className="font-mono uppercase tracking-wider text-white/45">{data.kind === "STUDENT" ? "Program" : "Designation"}</span>
            <span className="truncate">{data.line1}</span>
            {data.line2 && (
              <>
                <span className="font-mono uppercase tracking-wider text-white/45">
                  {data.kind === "STUDENT" ? "Class" : "Department"}
                </span>
                <span className="truncate">{data.line2}</span>
              </>
            )}
            {data.bloodGroup && (
              <>
                <span className="font-mono uppercase tracking-wider text-white/45">Blood</span>
                <span className="font-mono">{data.bloodGroup}</span>
              </>
            )}
            <span className="font-mono uppercase tracking-wider text-white/45">Valid till</span>
            <span className="font-mono">{data.validUntil}</span>
          </div>
        </div>

        {/* QR */}
        <div className="flex flex-col items-center justify-between">
          <div className="rounded-md bg-white p-1">
            <img src={data.qrDataUrl} alt="Identity verification QR code" className="h-[58px] w-[58px]" />
          </div>
          <p className="mt-1 text-center font-mono text-[6.5px] uppercase tracking-[0.18em] text-white/50">
            Scan to verify
          </p>
        </div>
      </div>

      {/* signature + footer */}
      <div className="absolute inset-x-4 bottom-2 flex items-end justify-between">
        <div>
          {data.signatureUrl ? (
            <Image src={data.signatureUrl} alt="Holder signature" width={72} height={20} className="object-contain opacity-90" unoptimized />
          ) : (
            <span className="block h-[18px] w-[72px] border-b border-dashed border-white/35" />
          )}
          <p className="mt-0.5 font-mono text-[6.5px] uppercase tracking-[0.2em] text-white/45">Holder signature</p>
        </div>
        <div className="flex items-center gap-1 text-[var(--gold)]">
          <BadgeCheck className="h-3 w-3" />
          <span className="font-mono text-[7px] uppercase tracking-[0.2em]">PHINE-ERP Verified</span>
        </div>
      </div>
    </div>
  );
}

/** Dialog wrapper: fetches card payload, renders the card + print action. */
export function IdCardDialog({
  open,
  onOpenChange,
  endpoint,
  title,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  endpoint: string; // /api/students/[id]/card
  title: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="id-card-dialog max-h-[90vh] overflow-y-auto border-border bg-popover sm:max-w-xl no-print">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--gold)]" /> {title}
          </DialogTitle>
          <DialogDescription>
            ISO ID-1 print-ready card. The QR resolves to a live verification of identity inside this system.
          </DialogDescription>
        </DialogHeader>
        {open && endpoint ? <IdCardBody endpoint={endpoint} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function IdCardBody({ endpoint }: { endpoint: string }) {
  const [data, setData] = useState<CardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<CardResponse>(endpoint)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError((e as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint]);

  const print = () => {
    window.print();
  };

  return (
    <div className="flex flex-col items-center gap-4">
      {error && <p className="text-xs text-[var(--signal-red)]">{error}</p>}
      {!data && !error && (
        <div className="w-full">
          <Skeleton className="aspect-[85.6/54] w-full max-w-[560px]" />
        </div>
      )}
      {data && (
        <>
          <IdCardFace data={data.card} entity={data.entity} />
          <div className="flex w-full max-w-[560px] items-center justify-between gap-2">
            <p className="font-mono text-[10px] text-muted-foreground">{data.card.verifyUrl}</p>
            <Button className="h-9 bg-primary text-primary-foreground hover:bg-primary/90" onClick={print}>
              <Printer className="h-3.5 w-3.5" /> Print card
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/** Print-only overlay: renders the card centered on an empty page. */
export function IdCardPrintPortal({ open, data }: { open: boolean; data: CardResponse | null }) {
  if (!open || !data) return null;
  return (
    <div className="hidden print:block print:absolute print:inset-0 print:grid print:place-items-center print:bg-white">
      <IdCardFace data={data.card} entity={data.entity} />
    </div>
  );
}

export function IdCardLoading() {
  return <Loader2 className="h-3.5 w-3.5 animate-spin" />;
}
