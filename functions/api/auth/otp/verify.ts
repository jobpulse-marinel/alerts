import {
  clearLoginFailures,
  constantTimeEqual,
  createSessionCookie,
  hasValidSession,
  getAdminAccounts,
  isSameOrigin,
  jsonResponse,
  resolveAuthEnv,
  type AuthEnv,
  type PagesFunction,
} from "../../../_shared/auth";
import {
  clientIp,
  EMAIL_VERIFIED_TTL_SECONDS,
  hmacOtpCode,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_SECONDS,
  otpChallengeKey,
  verifiedEmailKey,
  type OtpPurpose,
  type OtpRecord,
} from "../../../_shared/otp";
import { isValidEmailAddress } from "../../../_shared/smtp";

const MAX_BODY_BYTES = 8 * 1024;
const OTP_CODE_RE = /^\d{6}$/;

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  const authEnv = await resolveAuthEnv(env);
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Request not allowed" }, 403);
  }
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return jsonResponse({ error: "Expected JSON request" }, 415);
  }

  const rawText = await request.text();
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ error: "Request payload too large" }, 413);
  }

  let body: { email?: unknown; code?: unknown; purpose?: unknown };
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const purpose: OtpPurpose = body?.purpose === "login" ? "login" : "verify";
  const normalizedEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";

  if (!isValidEmailAddress(normalizedEmail) || !OTP_CODE_RE.test(code)) {
    return jsonResponse({ error: "Enter a valid email address and 6-digit code." }, 400);
  }

  if (!authEnv.AUTH_KV || !authEnv.SESSION_SECRET || authEnv.SESSION_SECRET.length < 32) {
    return jsonResponse({ error: "Verification codes aren't ready yet.", code: "auth_not_configured" }, 503);
  }

  if (purpose === "verify" && !await hasValidSession(request, authEnv.SESSION_SECRET, authEnv.AUTH_KV)) {
    return jsonResponse({ error: "Authentication required" }, 401);
  }

  const key = await otpChallengeKey(purpose, normalizedEmail);
  let record: OtpRecord | null = null;
  try {
    const raw = await authEnv.AUTH_KV.get(key);
    if (raw) {
      record = JSON.parse(raw) as OtpRecord;
    }
  } catch {
    return jsonResponse({ error: "Verification is temporarily unavailable.", code: "auth_unavailable" }, 503);
  }

  if (!record || record.purpose !== purpose || typeof record.hash !== "string" || record.expiresAt <= Date.now()) {
    return jsonResponse({ error: "Invalid or expired verification code." }, 401);
  }

  if ((record.attempts ?? 0) >= OTP_MAX_ATTEMPTS) {
    try {
      await authEnv.AUTH_KV.delete(key);
    } catch {
      // Ignore cleanup error
    }
    return jsonResponse({ error: "Too many incorrect attempts. Request a new code." }, 429);
  }

  const candidateHash = await hmacOtpCode(authEnv.SESSION_SECRET, purpose, normalizedEmail, code);
  if (!constantTimeEqual(candidateHash, record.hash)) {
    const nextAttempts = (record.attempts ?? 0) + 1;
    try {
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        await authEnv.AUTH_KV.delete(key);
      } else {
        const remainingTtl = Math.max(30, Math.ceil((record.expiresAt - Date.now()) / 1000));
        await authEnv.AUTH_KV.put(
          key,
          JSON.stringify({ ...record, attempts: nextAttempts }),
          { expirationTtl: Math.min(OTP_TTL_SECONDS, remainingTtl) },
        );
      }
    } catch {
      // Ignore write error
    }
    return jsonResponse({ error: "Invalid or expired verification code." }, 401);
  }

  // Single-use: consume the challenge immediately
  try {
    await authEnv.AUTH_KV.delete(key);
  } catch {
    // Continue only after challenge is verified; surface failure if unable to invalidate
    return jsonResponse({ error: "Verification is temporarily unavailable.", code: "auth_unavailable" }, 503);
  }

  if (purpose === "login") {
    const adminAccount = getAdminAccounts(authEnv).find((account) => constantTimeEqual(normalizedEmail, account.email.toLowerCase()));
    const adminEmail = adminAccount?.email.toLowerCase() ?? "";
    if (!adminAccount) {
      return jsonResponse({ error: "Invalid or expired verification code." }, 401);
    }
    try {
      await clearLoginFailures(authEnv.AUTH_KV, normalizedEmail, clientIp(request));
      const cookie = await createSessionCookie(authEnv.SESSION_SECRET, authEnv.AUTH_KV, adminAccount.email);
      return jsonResponse(
        { authenticated: true, email: adminAccount.email, name: adminAccount.name },
        200,
        { "Set-Cookie": cookie },
      );
    } catch {
      return jsonResponse({ error: "Sign-in is temporarily unavailable.", code: "auth_unavailable" }, 503);
    }
  }

  try {
    const vKey = await verifiedEmailKey(normalizedEmail);
    await authEnv.AUTH_KV.put(vKey, new Date().toISOString(), { expirationTtl: EMAIL_VERIFIED_TTL_SECONDS });
  } catch {
    // Non-fatal
  }

  return jsonResponse({ verified: true, email: normalizedEmail });
};
