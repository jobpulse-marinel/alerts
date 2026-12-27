import type { KVNamespaceLike } from "./auth";

export type OtpPurpose = "login" | "verify";

export const OTP_TTL_SECONDS = 10 * 60;
export const OTP_EXPIRES_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RATE_WINDOW_SECONDS = 15 * 60;
export const OTP_MAX_REQUESTS_PER_WINDOW = 5;
export const EMAIL_VERIFIED_TTL_SECONDS = 30 * 24 * 60 * 60;

const encoder = new TextEncoder();

export type OtpRecord = {
  hash: string;
  attempts: number;
  purpose: OtpPurpose;
  expiresAt: number;
};

/**
 * Generates an unbiased 6-digit one-time passcode using Web Crypto CSPRNG.
 */
export function generateOtpCode(): string {
  const limit = 1_000_000;
  // Largest multiple of 1,000,000 below 2^32 to avoid modulo bias
  const maxAccepted = Math.floor(0x1_0000_0000 / limit) * limit;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxAccepted) {
      return String(buf[0] % limit).padStart(6, "0");
    }
  }
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hmacOtpCode(
  secret: string,
  purpose: OtpPurpose,
  normalizedEmail: string,
  code: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const payload = encoder.encode(`otp:${purpose}:${normalizedEmail}:${code}`);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, payload));
  return Array.from(sig, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function otpChallengeKey(purpose: OtpPurpose, normalizedEmail: string): Promise<string> {
  const hash = await sha256Hex(`${purpose}:${normalizedEmail}`);
  return `otp:challenge:${hash}`;
}

export async function verifiedEmailKey(normalizedEmail: string): Promise<string> {
  const hash = await sha256Hex(normalizedEmail);
  return `email:verified:${hash}`;
}

async function otpRateKeys(purpose: OtpPurpose, normalizedEmail: string, ip: string): Promise<string[]> {
  const [ipHash, emailHash] = await Promise.all([sha256Hex(ip), sha256Hex(normalizedEmail)]);
  return [`otp:rate:${purpose}:ip:${ipHash}`, `otp:rate:${purpose}:email:${emailHash}`];
}

export async function isOtpRateLimited(
  kv: KVNamespaceLike,
  purpose: OtpPurpose,
  normalizedEmail: string,
  ip: string,
): Promise<boolean> {
  const keys = await otpRateKeys(purpose, normalizedEmail, ip);
  const values = await Promise.all(keys.map((key) => kv.get(key)));
  return values.some((value) => Number(value ?? "0") >= OTP_MAX_REQUESTS_PER_WINDOW);
}

export async function recordOtpRequest(
  kv: KVNamespaceLike,
  purpose: OtpPurpose,
  normalizedEmail: string,
  ip: string,
): Promise<void> {
  const keys = await otpRateKeys(purpose, normalizedEmail, ip);
  const values = await Promise.all(keys.map((key) => kv.get(key)));
  await Promise.all(
    keys.map((key, index) => {
      const count = Math.max(0, Number(values[index] ?? "0") || 0) + 1;
      return kv.put(key, String(count), { expirationTtl: OTP_RATE_WINDOW_SECONDS });
    }),
  );
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("CF-Connecting-IP")?.trim()
    || request.headers.get("X-Forwarded-For")?.split(",")[0].trim()
    || "unknown"
  );
}
