import { renderOtpEmail } from "../../_shared/emailTemplate";
import { clientIp, generateOtpCode, hmacOtpCode, isOtpRateLimited, OTP_EXPIRES_MINUTES, OTP_TTL_SECONDS, otpChallengeKey, recordOtpRequest, type OtpRecord } from "../../_shared/otp";
import { hasSmtpConfig, sendSmtpEmail } from "../../_shared/smtp";
import {
  clearLoginFailures,
  constantTimeEqual,
  createSessionCookie,
  hasAuthConfig,
  isLoginRateLimited,
  isSameOrigin,
  jsonResponse,
  recordLoginFailure,
  getAdminAccounts,
  resolveAuthEnv,
  type AuthEnv,
  type PagesFunction,
} from "../../_shared/auth";

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  const authEnv = await resolveAuthEnv(env);
  if (!isSameOrigin(request)) return jsonResponse({ error: "Request not allowed" }, 403);
  if (!hasAuthConfig(authEnv)) {
    return jsonResponse({ code: "auth_not_configured", error: "Login security is not configured" }, 503);
  }
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return jsonResponse({ error: "Expected JSON request" }, 415);
  }

  const contentLength = Number(request.headers.get("Content-Length") ?? 0);
  if (contentLength > 4096) return jsonResponse({ error: "Request too large" }, 413);

  const reader = request.body?.getReader();
  if (!reader) return jsonResponse({ error: "Invalid request" }, 400);
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 4096) {
        await reader.cancel();
        return jsonResponse({ error: "Request too large" }, 413);
      }
      chunks.push(value);
    }
  } catch {
    return jsonResponse({ error: "Invalid request" }, 400);
  }

  const bodyBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bodyBytes));
  } catch {
    return jsonResponse({ error: "Invalid request" }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonResponse({ error: "Invalid request" }, 400);
  const { email, password, turnstileToken } = body as { email?: unknown; password?: unknown; turnstileToken?: unknown };
  if (
    typeof email !== "string"
    || typeof password !== "string"
    || !email.trim()
    || !password
    || email.length > 320
    || password.length > 1024
  ) return jsonResponse({ error: "Invalid email or password" }, 400);

  if (typeof turnstileToken !== "string" || !turnstileToken || turnstileToken.length > 2048) {
    return jsonResponse({ error: "Complete the security verification and try again" }, 400);
  }

  let verification: { success?: boolean; hostname?: string; action?: string };
  try {
    const verifyResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        secret: authEnv.TURNSTILE_SECRET_KEY,
        response: turnstileToken,
        remoteip: request.headers.get("CF-Connecting-IP") ?? undefined,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!verifyResponse.ok) return jsonResponse({ error: "Security verification is temporarily unavailable" }, 503);
    verification = await verifyResponse.json() as { success?: boolean; hostname?: string; action?: string };
  } catch {
    return jsonResponse({ error: "Security verification is temporarily unavailable" }, 503);
  }

  const requestHostname = new URL(request.url).hostname.toLowerCase();
  const verifiedHostname = typeof verification.hostname === "string" ? verification.hostname.toLowerCase() : "";
  if (!verification.success || verifiedHostname !== requestHostname || verification.action !== "login") {
    return jsonResponse({ error: "Security verification failed. Please try again." }, 403);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  try {
    if (await isLoginRateLimited(authEnv.AUTH_KV, normalizedEmail, ip)) {
      return jsonResponse(
        { error: "Too many unsuccessful sign-in attempts. Wait 15 minutes and try again." },
        429,
        { "Retry-After": "900" },
      );
    }

    const accounts = getAdminAccounts(authEnv);
    let matchedAccount: { email: string; password: string; name: string } | null = null;
    for (const account of accounts) {
      const emailMatches = constantTimeEqual(normalizedEmail, account.email.toLowerCase());
      const passwordMatches = constantTimeEqual(password, account.password);
      if (emailMatches && passwordMatches) matchedAccount = account;
    }
    if (!matchedAccount) {
      await recordLoginFailure(authEnv.AUTH_KV, normalizedEmail, ip);
      return jsonResponse({ error: "Incorrect email or password" }, 401);
    }

    if (!hasSmtpConfig(authEnv)) {
      return jsonResponse({ code: "smtp_not_configured", error: "Email verification is not configured" }, 503);
    }
    if (await isOtpRateLimited(authEnv.AUTH_KV, "login", normalizedEmail, ip)) {
      return jsonResponse({ error: "Too many verification requests. Wait and try again." }, 429);
    }
    await recordOtpRequest(authEnv.AUTH_KV, "login", normalizedEmail, ip);
    const code = generateOtpCode();
    const hash = await hmacOtpCode(authEnv.SESSION_SECRET, "login", normalizedEmail, code);
    const challenge: OtpRecord = { hash, attempts: 0, purpose: "login", expiresAt: Date.now() + OTP_TTL_SECONDS * 1000 };
    const key = await otpChallengeKey("login", normalizedEmail);
    await authEnv.AUTH_KV.put(key, JSON.stringify(challenge), { expirationTtl: OTP_TTL_SECONDS });
    const rendered = renderOtpEmail({ code, expiresMinutes: OTP_EXPIRES_MINUTES, purpose: "login", dashboardUrl: new URL(request.url).origin });
    const sent = await sendSmtpEmail(authEnv, { to: normalizedEmail, subject: rendered.subject, html: rendered.html, text: rendered.text });
    if (!sent.ok) {
      await authEnv.AUTH_KV.delete(key);
      return jsonResponse({ code: "otp_delivery_failed", error: "Couldn't send the sign-in verification code." }, 502);
    }
    await clearLoginFailures(authEnv.AUTH_KV, normalizedEmail, ip);
    return jsonResponse({ otpRequired: true, email: matchedAccount.email, expiresInSeconds: OTP_TTL_SECONDS });
  } catch {
    return jsonResponse({ error: "Login security storage is temporarily unavailable. Please try again." }, 503);
  }
};
