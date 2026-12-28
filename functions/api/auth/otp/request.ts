import { constantTimeEqual, getAdminAccounts, hasValidSession, isSameOrigin, jsonResponse, resolveAuthEnv, type AuthEnv, type PagesFunction } from "../../../_shared/auth";
import { renderOtpEmail } from "../../../_shared/emailTemplate";
import {
  clientIp,
  generateOtpCode,
  hmacOtpCode,
  isOtpRateLimited,
  OTP_EXPIRES_MINUTES,
  OTP_TTL_SECONDS,
  otpChallengeKey,
  recordOtpRequest,
  type OtpPurpose,
  type OtpRecord,
} from "../../../_shared/otp";
import { hasSmtpConfig, isValidEmailAddress, sendSmtpEmail } from "../../../_shared/smtp";

const MAX_BODY_BYTES = 8 * 1024;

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

  let body: { email?: unknown; purpose?: unknown; dashboardUrl?: unknown };
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const purpose: OtpPurpose = body?.purpose === "login" ? "login" : "verify";
  const normalizedEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!isValidEmailAddress(normalizedEmail)) {
    return jsonResponse({ error: "Provide a valid email address." }, 400);
  }

  if (!authEnv.AUTH_KV || !authEnv.SESSION_SECRET || authEnv.SESSION_SECRET.length < 32) {
    return jsonResponse({ error: "Verification codes aren't ready yet.", code: "auth_not_configured" }, 503);
  }

  if (purpose === "verify") {
    if (!await hasValidSession(request, authEnv.SESSION_SECRET, authEnv.AUTH_KV)) {
      return jsonResponse({ error: "Authentication required" }, 401);
    }
  } else if (getAdminAccounts(authEnv).length === 0) {
    return jsonResponse({ error: "Sign-in isn't ready yet.", code: "auth_not_configured" }, 503);
  }

  if (!hasSmtpConfig(authEnv)) {
    return jsonResponse({ error: "Email delivery isn't configured yet.", code: "smtp_not_configured" }, 503);
  }

  const ip = clientIp(request);
  try {
    if (await isOtpRateLimited(authEnv.AUTH_KV, purpose, normalizedEmail, ip)) {
      return jsonResponse({ error: "Too many code requests. Please wait and try again." }, 429);
    }
    await recordOtpRequest(authEnv.AUTH_KV, purpose, normalizedEmail, ip);
  } catch {
    return jsonResponse({ error: "Verification codes are temporarily unavailable.", code: "auth_unavailable" }, 503);
  }

  // Prevent account enumeration and open email relaying on unauthenticated login requests
  if (purpose === "login" && !getAdminAccounts(authEnv).some((account) => constantTimeEqual(normalizedEmail, account.email.toLowerCase()))) {
    return jsonResponse({ ok: true, sent: true, expiresInSeconds: OTP_TTL_SECONDS });
  }

  const code = generateOtpCode();
  const hash = await hmacOtpCode(authEnv.SESSION_SECRET, purpose, normalizedEmail, code);
  const record: OtpRecord = {
    hash,
    attempts: 0,
    purpose,
    expiresAt: Date.now() + OTP_TTL_SECONDS * 1000,
  };

  try {
    const key = await otpChallengeKey(purpose, normalizedEmail);
    await authEnv.AUTH_KV.put(key, JSON.stringify(record), { expirationTtl: OTP_TTL_SECONDS });
  } catch {
    return jsonResponse({ error: "Verification codes are temporarily unavailable.", code: "auth_unavailable" }, 503);
  }

  const dashboardUrl = typeof body?.dashboardUrl === "string" ? body.dashboardUrl : new URL(request.url).origin;
  const rendered = renderOtpEmail({
    code,
    expiresMinutes: OTP_EXPIRES_MINUTES,
    purpose,
    dashboardUrl,
  });

  const result = await sendSmtpEmail(authEnv, {
    to: normalizedEmail,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });

  if (!result.ok) {
    try {
      const key = await otpChallengeKey(purpose, normalizedEmail);
      await authEnv.AUTH_KV.delete(key);
    } catch {
      // Ignore cleanup error
    }
    const status = result.code === "not_configured" ? 503 : 502;
    return jsonResponse({ error: "Couldn't send verification code right now." }, status);
  }

  return jsonResponse({ ok: true, sent: true, expiresInSeconds: OTP_TTL_SECONDS });
};
