import type { SmtpTransport } from "./smtp";

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface SecretsStoreSecretLike { get(): Promise<string>; }
type SecretValue = string | SecretsStoreSecretLike | undefined;

export type AuthEnv = {
  ADMIN_EMAIL?: SecretValue;
  ADMIN_PASSWORD?: SecretValue;
  ADMIN1_EMAIL?: SecretValue;
  ADMIN1_PASSWORD?: SecretValue;
  ADMIN1_NAME?: SecretValue;
  ADMIN2_EMAIL?: SecretValue;
  ADMIN2_PASSWORD?: SecretValue;
  ADMIN2_NAME?: SecretValue;
  ADMIN3_EMAIL?: SecretValue;
  ADMIN3_PASSWORD?: SecretValue;
  ADMIN3_NAME?: SecretValue;
  ADMIN4_EMAIL?: SecretValue;
  ADMIN4_PASSWORD?: SecretValue;
  ADMIN4_NAME?: SecretValue;
  ADMIN5_EMAIL?: SecretValue;
  ADMIN5_PASSWORD?: SecretValue;
  ADMIN5_NAME?: SecretValue;
  ADMIN6_EMAIL?: SecretValue;
  ADMIN6_PASSWORD?: SecretValue;
  ADMIN6_NAME?: SecretValue;
  ADMIN7_EMAIL?: SecretValue;
  ADMIN7_PASSWORD?: SecretValue;
  ADMIN7_NAME?: SecretValue;
  ADMIN8_EMAIL?: SecretValue;
  ADMIN8_PASSWORD?: SecretValue;
  ADMIN8_NAME?: SecretValue;
  ADMIN9_EMAIL?: SecretValue;
  ADMIN9_PASSWORD?: SecretValue;
  ADMIN9_NAME?: SecretValue;
  ADMIN10_EMAIL?: SecretValue;
  ADMIN10_PASSWORD?: SecretValue;
  ADMIN10_NAME?: SecretValue;
  SESSION_SECRET?: SecretValue;
  TURNSTILE_SECRET_KEY?: SecretValue;
  SMTP_SERVER?: SecretValue;
  SMTP_USERNAME?: SecretValue;
  SMTP_PASSWORD?: SecretValue;
  SMTP_PORT?: SecretValue;
  ALERT_FROM_EMAIL?: SecretValue;
  EMAIL_FROM?: SecretValue;
  ALERT_TO_EMAIL?: SecretValue;
  AUTH_KV?: KVNamespaceLike;
  JOBS_CACHE_KV?: KVNamespaceLike;
  __SMTP_TRANSPORT?: SmtpTransport;

};

export type PagesFunction<Env> = (context: {
  request: Request;
  env: Env;
}) => Response | Promise<Response>;

const SESSION_COOKIE = "__Host-jobpulse_session";
// Fixed, non-sliding one-year session. KV and the signed HttpOnly cookie share this expiry.
const SESSION_TTL_SECONDS = 365 * 24 * 60 * 60;
const LOGIN_WINDOW_SECONDS = 60;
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

type SecretFieldNames = "ADMIN_EMAIL" | "ADMIN_PASSWORD" | "SESSION_SECRET" | "TURNSTILE_SECRET_KEY" | "SMTP_SERVER" | "SMTP_USERNAME" | "SMTP_PASSWORD" | "SMTP_PORT" | "ALERT_FROM_EMAIL" | "EMAIL_FROM" | "ALERT_TO_EMAIL" | `ADMIN${1|2|3|4|5|6|7|8|9|10}_EMAIL` | `ADMIN${1|2|3|4|5|6|7|8|9|10}_PASSWORD` | `ADMIN${1|2|3|4|5|6|7|8|9|10}_NAME`;
export type ResolvedAuthEnv = Omit<AuthEnv, SecretFieldNames> & { [K in SecretFieldNames]?: string };

export type ConfiguredAuthEnv = ResolvedAuthEnv & {
  SESSION_SECRET: string;
  AUTH_KV: KVNamespaceLike;
};

export type AdminAccount = { email: string; password: string; name: string };

export function getAdminAccounts(env: ResolvedAuthEnv): AdminAccount[] {
  const accounts: AdminAccount[] = [];
  for (let index = 1; index <= 10; index += 1) {
    const email = env[`ADMIN${index}_EMAIL` as keyof AuthEnv];
    const password = env[`ADMIN${index}_PASSWORD` as keyof AuthEnv];
    const name = env[`ADMIN${index}_NAME` as keyof AuthEnv];
    if (typeof email === "string" && email.trim() && typeof password === "string" && password.trim()) {
      // Secret Store values can contain accidental surrounding whitespace from copy/paste.
      // Normalize only the stored secret; never log or return it.
      accounts.push({ email: email.trim(), password: password.trim(), name: typeof name === "string" && name.trim() ? name.trim() : `Admin ${index}` });
    }
  }
  // Backward compatibility while migrating the original single-admin deployment.
  const legacyEmail = typeof env.ADMIN_EMAIL === "string" ? env.ADMIN_EMAIL.trim() : "";
  const legacyPassword = typeof env.ADMIN_PASSWORD === "string" ? env.ADMIN_PASSWORD : "";
  if (accounts.length === 0 && legacyEmail && legacyPassword) {
    accounts.push({ email: legacyEmail, password: legacyPassword, name: "Administrator" });
  }
  return accounts;
}

export function hasAuthConfig(env: ResolvedAuthEnv): env is ConfiguredAuthEnv {
  return Boolean(
    getAdminAccounts(env).length > 0
    && typeof env.SESSION_SECRET === "string"
    && env.SESSION_SECRET.length >= 32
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

export async function createSessionCookie(secret: string, kv: KVNamespaceLike, accountEmail: string) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const sidBytes = crypto.getRandomValues(new Uint8Array(32));
  const sid = toBase64Url(sidBytes);
  const claims: SessionClaims = { sid, issuedAt, expiresAt: issuedAt + SESSION_TTL_SECONDS };
  const payload = toBase64Url(encoder.encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload));

  await kv.put(`session:${sid}`, accountEmail, { expirationTtl: SESSION_TTL_SECONDS });
  const token = `${payload}.${toBase64Url(new Uint8Array(signature))}`;
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}`;
}

export async function getSessionInfo(
  request: Request,
  secret: string,
  kv: KVNamespaceLike,
): Promise<{ issuedAt: number; expiresAt: number; email: string } | null> {
  const claims = await readSessionClaims(request, secret);
  if (!claims) return null;
  try {
    const accountEmail = await kv.get(`session:${claims.sid}`);
    if (!accountEmail) return null;
    return { issuedAt: claims.issuedAt, expiresAt: claims.expiresAt, email: accountEmail === "1" ? "" : accountEmail };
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


/** Resolve Cloudflare Secrets Store bindings once per request. Values remain server-side. */
export async function resolveAuthEnv(env: AuthEnv): Promise<ResolvedAuthEnv> {
  const keys = [
    "ADMIN_EMAIL", "ADMIN_PASSWORD",
    ...Array.from({ length: 10 }, (_, i) => `ADMIN${i + 1}_EMAIL`),
    ...Array.from({ length: 10 }, (_, i) => `ADMIN${i + 1}_PASSWORD`),
    ...Array.from({ length: 10 }, (_, i) => `ADMIN${i + 1}_NAME`),
    "SESSION_SECRET", "TURNSTILE_SECRET_KEY", "SMTP_SERVER", "SMTP_USERNAME",
    "SMTP_PASSWORD", "SMTP_PORT", "ALERT_FROM_EMAIL", "EMAIL_FROM", "ALERT_TO_EMAIL",
  ] as const;
  const resolved: Record<string, unknown> = { ...env };
  await Promise.all(keys.map(async (key) => {
    const value = (env as unknown as Record<string, unknown>)[key];
    if (value && typeof value === "object" && "get" in value && typeof value.get === "function") {
      resolved[key] = await (value as SecretsStoreSecretLike).get();
    }
  }));
  return resolved as ResolvedAuthEnv;
}
