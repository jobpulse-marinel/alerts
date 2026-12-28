import { hasValidSession, isSameOrigin, jsonResponse, resolveAuthEnv, type AuthEnv, type PagesFunction } from "../../_shared/auth";
import { renderTestEmail } from "../../_shared/emailTemplate";
import { clientIp, sha256Hex } from "../../_shared/otp";
import { hasSmtpConfig, isValidEmailAddress, resolveFromMailbox, sendSmtpEmail } from "../../_shared/smtp";

const MAX_BODY_BYTES = 8 * 1024;
const TEST_RATE_WINDOW_SECONDS = 15 * 60;
const TEST_MAX_PER_WINDOW = 5;

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  const authEnv = await resolveAuthEnv(env);
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Request not allowed" }, 403);
  }
  if (!authEnv.SESSION_SECRET || !authEnv.AUTH_KV || !await hasValidSession(request, authEnv.SESSION_SECRET, authEnv.AUTH_KV)) {
    return jsonResponse({ error: "Authentication required" }, 401);
  }
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return jsonResponse({ error: "Expected JSON request" }, 415);
  }

  const rawText = await request.text();
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ error: "Request payload too large" }, 413);
  }

  let body: { to?: unknown; dashboardUrl?: unknown };
  try {
    body = rawText.trim() ? (JSON.parse(rawText) as { to?: unknown; dashboardUrl?: unknown }) : {};
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  if (!hasSmtpConfig(authEnv)) {
    return jsonResponse({ error: "Email delivery isn't configured yet.", emailConfigured: false }, 503);
  }

  const requestedTo = typeof body?.to === "string" ? body.to.trim() : "";
  const defaultFrom = resolveFromMailbox(authEnv)?.address ?? "";
  const recipient = requestedTo || authEnv.ALERT_TO_EMAIL?.trim() || authEnv.ADMIN_EMAIL?.trim() || defaultFrom;
  if (!isValidEmailAddress(recipient)) {
    return jsonResponse({ error: "Provide a valid recipient email address." }, 400);
  }

  const rateKey = `email:test:rate:${await sha256Hex(clientIp(request))}`;
  try {
    const count = Number((await authEnv.AUTH_KV.get(rateKey)) ?? "0") || 0;
    if (count >= TEST_MAX_PER_WINDOW) {
      return jsonResponse({ error: "Too many test emails sent. Please wait and try again." }, 429);
    }
    await authEnv.AUTH_KV.put(rateKey, String(count + 1), { expirationTtl: TEST_RATE_WINDOW_SECONDS });
  } catch {
    // Non-fatal if KV rate write fails transiently
  }

  const dashboardUrl = typeof body?.dashboardUrl === "string" ? body.dashboardUrl : new URL(request.url).origin;
  const rendered = renderTestEmail({ recipient, dashboardUrl });
  const result = await sendSmtpEmail(authEnv, {
    to: recipient,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });

  if (!result.ok) {
    const status = result.code === "not_configured" ? 503 : result.code === "invalid_recipient" ? 400 : 502;
    return jsonResponse({ error: result.error }, status);
  }

  return jsonResponse({ ok: true, sent: true, to: recipient });
};
