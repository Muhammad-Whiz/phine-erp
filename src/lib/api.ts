"use client";

/**
 * Client fetch helper. Identity travels in the httpOnly session cookie —
 * no headers needed. Throws typed ApiError so screens can react to
 * 401 (expired session), 423 (one-edit-per-record lock) and field
 * validation problems uniformly.
 */
export class ApiError extends Error {
  status: number;
  code?: string;
  /** Structured payload for special flows (e.g. 423 EDIT_LOCKED details). */
  data?: Record<string, unknown> | null;
  constructor(message: string, status: number, code?: string, data?: Record<string, unknown> | null) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

/**
 * Dispatch the global "edit locked" signal. The single <EditRequestDialog />
 * mounted by the app shell listens for this CustomEvent and opens the
 * explanation dialog. Views never open dialogs themselves.
 */
export function emitEditLocked(detail: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("phine:edit-locked", { detail }));
}

export async function api<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers ?? {});
  if (!headers.has("Content-Type") && options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(path, { ...options, headers, credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const payload = data as { error?: string; message?: string };
    const totpRequired = payload.error === "TOTP_REQUIRED";
    const editLocked = res.status === 423 && payload.error === "EDIT_LOCKED";
    if (editLocked) {
      const detail = data as Record<string, unknown>;
      // Surface the lock to the global dialog (it is mounted once by the
      // shell — no view-level wiring needed for the request flow).
      emitEditLocked(detail);
      throw new ApiError(
        payload.message ?? payload.error ?? "This record is locked for further edits.",
        res.status,
        "EDIT_LOCKED",
        detail
      );
    }
    throw new ApiError(
      totpRequired ? (payload.message ?? "Enter your authenticator code.") : (payload.error ?? payload.message ?? `Request failed (${res.status})`),
      res.status,
      totpRequired ? "TOTP_REQUIRED" : undefined
    );
  }
  return data as T;
}
