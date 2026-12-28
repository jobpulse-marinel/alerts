import { hasValidSession, jsonResponse, resolveAuthEnv, type AuthEnv, type PagesFunction } from "../../_shared/auth";
import { renderAlertEmail, type EmailAlertContext, type EmailJob } from "../../_shared/emailTemplate";
import { hasSmtpConfig, resolveFromMailbox } from "../../_shared/smtp";

const MAX_BODY_BYTES = 64 * 1024;

function isValidJob(value: unknown): value is EmailJob {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string"
    && typeof v.title === "string"
    && typeof v.company === "string"
    && typeof v.platform === "string"
    && typeof v.applyUrl === "string"
  );
}

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  const authEnv = await resolveAuthEnv(env);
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

  let body: { jobs?: unknown; alert?: unknown; dashboardUrl?: unknown };
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const jobs = Array.isArray(body?.jobs) ? body.jobs.filter(isValidJob).slice(0, 20) : [];
  if (!jobs.length) {
    return jsonResponse({ error: "Provide at least one job listing to preview." }, 400);
  }

  const alert = body?.alert && typeof body.alert === "object" && !Array.isArray(body.alert)
    ? (body.alert as EmailAlertContext)
    : undefined;
  const dashboardUrl = typeof body?.dashboardUrl === "string" ? body.dashboardUrl : null;

  const rendered = renderAlertEmail({ jobs, alert, dashboardUrl });
  const emailConfigured = hasSmtpConfig(authEnv);

  return jsonResponse({
    ...rendered,
    emailConfigured,
    defaultRecipientConfigured: Boolean(authEnv.ALERT_TO_EMAIL?.trim() || authEnv.ADMIN_EMAIL?.trim() || resolveFromMailbox(authEnv)),
  });
};
