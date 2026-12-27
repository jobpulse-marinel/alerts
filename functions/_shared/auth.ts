import type { SmtpTransport } from "./smtp";

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export type AuthEnv = {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  SMTP_SERVER?: string;
  SMTP_USERNAME?: string;
  SMTP_PASSWORD?: string;
  SMTP_PORT?: string;
  ALERT_FROM_EMAIL?: string;
  ALERT_TO_EMAIL?: string;
  AUTH_KV?: KVNamespaceLike;
  JOBS_CACHE_KV?: KVNamespaceLike;
  __SMTP_TRANSPORT?: SmtpTransport;
};

export type PagesFunction<Env> = (context: {
  request: Request;
  env: Env;
}) => Response | Promise<Response>;

const SESSION_COOKIE = "__Host-jobpulse_session";
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const LOGIN_WINDOW_SECONDS = 15 * 60;
const LOGIN_MAX_FAILURES = 10;
const encoder = new TextEncoder();

export function jsonResponse(data: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "Pragma": "no-cache",
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

export type ConfiguredAuthEnv = AuthEnv & {
  ADMIN_EMAIL: string;
  ADMIN_PASSWORD: string;
  SESSION_SECRET: string;
  TURNSTILE_SECRET_KEY: string;
  AUTH_KV: KVNamespaceLike;
};

export function hasAuthConfig(env: AuthEnv): env is ConfiguredAuthEnv {
  return Boolean(
    env.ADMIN_EMAIL?.trim()
    && env.ADMIN_PASSWORD
    && env.SESSION_SECRET
    && env.SESSION_SECRET.length >= 32
    && env.TURNSTILE_SECRET_KEY
    && env.AUTH_KV,
  );
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get("Origin");
  if (!origin || origin !== new URL(request.url).origin) return false;
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  return !fetchSite || fetchSite === "same-origin" || fetchSite === "none";
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid token encoding");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function signingKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

type SessionClaims = { sid: string; issuedAt: number; expiresAt: number };

async function readSessionClaims(request: Request, secret: string): Promise<SessionClaims | null> {
  const cookieHeader = request.headers.get("Cookie") ?? "";
  const cookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) return null;

  const token = cookie.slice(SESSION_COOKIE.length + 1);
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  try {
    const key = await signingKey(secret);
    if (!await crypto.subtle.verify("HMAC", key, fromBase64Url(signature), encoder.encode(payload))) return null;

    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as Partial<SessionClaims>;
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (
      typeof claims.sid !== "string"
      || !/^[A-Za-z0-9_-]{43}$/.test(claims.sid)
      || !Number.isSafeInteger(claims.issuedAt)
      || !Number.isSafeInteger(claims.expiresAt)
      || (claims.issuedAt as number) > nowSeconds + 60
      || (claims.expiresAt as number) <= nowSeconds
      || (claims.expiresAt as number) - (claims.issuedAt as number) !== SESSION_TTL_SECONDS
    ) return null;

    return claims as SessionClaims;
  } catch {
    return null;
  }
}

export async function createSessionCookie(secret: string, kv: KVNamespaceLike) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const sidBytes = crypto.getRandomValues(new Uint8Array(32));
  const sid = toBase64Url(sidBytes);
  const claims: SessionClaims = { sid, issuedAt, expiresAt: issuedAt + SESSION_TTL_SECONDS };
  const payload = toBase64Url(encoder.encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload));

  await kv.put(`session:${sid}`, "1", { expirationTtl: SESSION_TTL_SECONDS });
  const token = `${payload}.${toBase64Url(new Uint8Array(signature))}`;
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}`;
}

export async function getSessionInfo(
  request: Request,
  secret: string,
  kv: KVNamespaceLike,
): Promise<{ issuedAt: number; expiresAt: number } | null> {
  const claims = await readSessionClaims(request, secret);
  if (!claims) return null;
  try {
    const active = (await kv.get(`session:${claims.sid}`)) === "1";
    if (!active) return null;
    return { issuedAt: claims.issuedAt, expiresAt: claims.expiresAt };
  } catch {
    return null;
  }
}

export async function hasValidSession(request: Request, secret: string, kv: KVNamespaceLike) {
  return (await getSessionInfo(request, secret, kv)) !== null;
}

export async function revokeSession(request: Request, secret: string, kv: KVNamespaceLike) {
  const claims = await readSessionClaims(request, secret);
  if (claims) await kv.delete(`session:${claims.sid}`);
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

async function hashKey(value: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function loginKeys(email: string, ip: string) {
  const [ipHash, accountHash] = await Promise.all([hashKey(ip), hashKey(email)]);
  return [`login:ip:${ipHash}`, `login:account:${accountHash}`];
}

export async function isLoginRateLimited(kv: KVNamespaceLike, email: string, ip: string) {
  const keys = await loginKeys(email, ip);
  const values = await Promise.all(keys.map((key) => kv.get(key)));
  return values.some((value) => Number(value ?? "0") >= LOGIN_MAX_FAILURES);
}

export async function recordLoginFailure(kv: KVNamespaceLike, email: string, ip: string) {
  const keys = await loginKeys(email, ip);
  const values = await Promise.all(keys.map((key) => kv.get(key)));
  await Promise.all(keys.map((key, index) => {
    const count = Math.max(0, Number(values[index] ?? "0") || 0) + 1;
    return kv.put(key, String(count), { expirationTtl: LOGIN_WINDOW_SECONDS });
  }));
}

export async function clearLoginFailures(kv: KVNamespaceLike, email: string, ip: string) {
  const keys = await loginKeys(email, ip);
  await Promise.all(keys.map((key) => kv.delete(key)));
}

export function constantTimeEqual(left: string, right: string) {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}
