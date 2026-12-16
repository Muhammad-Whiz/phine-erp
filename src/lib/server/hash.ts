import { createHash } from "crypto";

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Deterministic canonical JSON: sorted keys, no whitespace. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

export function hashPayload(payload: unknown, prevHash: string): string {
  return sha256(`${prevHash}|${canonicalJson(payload)}`);
}

export function verifyChain<T extends { hash: string; prevHash: string | null }>(
  items: T[]
): boolean {
  for (let i = 0; i < items.length; i++) {
    const prev = i === 0 ? "GENESIS" : items[i - 1].hash;
    if (items[i].prevHash !== prev) return false;
  }
  return true;
}
