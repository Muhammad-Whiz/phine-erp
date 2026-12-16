import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";

export const SESSION_COOKIE = "ph_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export type Role = "MD" | "ACCOUNT_OFFICE" | "PRINCIPAL";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

function secret(): string {
  return process.env.SESSION_SECRET || "ph-dev-secret-change-me";
}

// ---------- Passwords (scrypt, app format s1$<salt b64>$<hash b64>) ----------

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `s1$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [v, saltB64, hashB64] = stored.split("$");
    if (v !== "s1") return false;
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    const actual = scryptSync(password, salt, expected.length, { N: 16384, r: 8, p: 1 });
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

// ---------- Signed session token ----------

function b64url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function sign(data: string): string {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

export function createSessionToken(userId: string): string {
  const payload = b64url(JSON.stringify({ uid: userId, exp: Date.now() + SESSION_TTL_MS }));
  return `${payload}.${sign(payload)}`;
}

function readToken(token: string | undefined): string | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  if (sign(payload) !== sig) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof uid !== "string" || typeof exp !== "number" || Date.now() > exp) return null;
    return uid;
  } catch {
    return null;
  }
}

// ---------- Request helpers ----------

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}

export async function getSessionUser(req: Request): Promise<SessionUser | null> {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  const uid = readToken(match?.slice(SESSION_COOKIE.length + 1));
  if (!uid) return null;
  const user = await db.user.findUnique({ where: { id: uid } });
  if (!user) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role as Role };
}

export function unauthorized() {
  return Response.json({ error: "Unauthorized — secure session required." }, { status: 401 });
}

export function forbidden(message = "Forbidden — your clearance does not allow this action.") {
  return Response.json({ error: message }, { status: 403 });
}

// The Principal is an honoured observer: eyes on everything,
// hands on nothing. Every write route calls this first.
export function readOnlyBlock(user: SessionUser): Response | null {
  if (user.role === "PRINCIPAL") {
    return forbidden("VIEW ONLY — the Principal's clearance observes the vault but never changes it.");
  }
  return null;
}
