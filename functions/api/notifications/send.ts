import { hasValidSession, isSameOrigin, jsonResponse, resolveAuthEnv, type AuthEnv, type PagesFunction } from "../../_shared/auth";
import { renderAlertEmail, type EmailAlertContext, type EmailJob } from "../../_shared/emailTemplate";
import { hasSmtpConfig, isValidEmailAddress, resolveFromMailbox, sendSmtpEmail } from "../../_shared/smtp";

const MAX_BODY_BYTES = 64 * 1024;
const SENT_TTL_SECONDS = 7 * 24 * 60 * 60;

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

async function sha256Short(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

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

  let body: {
    jobs?: unknown;
    alert?: unknown;
    alertId?: unknown;
    to?: unknown;
    force?: unknown;
    dashboardUrl?: unknown;
  };
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const jobs = Array.isArray(body?.jobs) ? body.jobs.filter(isValidJob).slice(0, 20) : [];
  if (!jobs.length) {
    return jsonResponse({ error: "Provide at least one matching job posting." }, 400);
  }

  const alert = body?.alert && typeof body.alert === "object" && !Array.isArray(body.alert)
    ? (body.alert as EmailAlertContext)
    : undefined;
  const alertId = typeof body?.alertId === "string" && body.alertId.trim() ? body.alertId.trim().slice(0, 80) : "manual";
  const force = body?.force === true;
  const dashboardUrl = typeof body?.dashboardUrl === "string" ? body.dashboardUrl : null;

  if (!hasSmtpConfig(authEnv)) {
    return jsonResponse(
      {
        error: "Email delivery isn't configured yet.",
        emailConfigured: false,
      },
      503,
    );
  }

  const requestedTo = typeof body?.to === "string" ? body.to.trim() : "";
  const defaultFrom = resolveFromMailbox(authEnv)?.address ?? "";
  const recipient = requestedTo || authEnv.ALERT_TO_EMAIL?.trim() || authEnv.ADMIN_EMAIL?.trim() || defaultFrom;
  if (!recipient || !isValidEmailAddress(recipient)) {
    return jsonResponse({ error: "Provide a valid recipient email address." }, 400);
  }

  const kv = authEnv.JOBS_CACHE_KV ?? authEnv.AUTH_KV;
  const deliveryMode = alert?.deliveryMode === "digest" ? "digest" : "per_posting";

  // Deduplicate already-emailed postings per alert unless explicitly forced
  const toSend: EmailJob[] = [];
  for (const job of jobs) {
    if (force) {
      toSend.push(job);
      continue;
    }
    if (kv) {
      const dedupeKey = `email-sent:${await sha256Short(`${alertId}:${job.id}:${recipient.toLowerCase()}`)}`;
      const already = await kv.get(dedupeKey);
      if (already) continue;
    }
    toSend.push(job);
  }

  if (!toSend.length) {
    return jsonResponse({
      sent: 0,
      skipped: jobs.length,
      message: "All selected postings were already emailed for this alert.",
    });
  }

  const batches: EmailJob[][] = deliveryMode === "per_posting"
    ? toSend.slice(0, 5).map((j) => [j])
    : [toSend];

  const sentIds: string[] = [];
  let sentBatches = 0;
  let failed = 0;
  let lastError = "";

  for (const batch of batches) {
    const rendered = renderAlertEmail({
      jobs: batch,
      alert: { ...alert, deliveryMode },
      dashboardUrl,
    });

    const result = await sendSmtpEmail(authEnv, {
      to: recipient,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    if (!result.ok) {
      failed += batch.length;
      lastError = result.error;
      continue;
    }

    sentBatches += 1;
    for (const job of batch) {
      sentIds.push(job.id);
      if (kv) {
        const dedupeKey = `email-sent:${await sha256Short(`${alertId}:${job.id}:${recipient.toLowerCase()}`)}`;
        try {
          await kv.put(dedupeKey, "1", { expirationTtl: SENT_TTL_SECONDS });
        } catch {
          // Non-fatal
        }
      }
    }
  }

  if (!sentIds.length && failed > 0) {
    return jsonResponse(
      { error: lastError || "Could not deliver email right now. Check your email server settings." },
      502,
    );
  }

  return jsonResponse({
    sent: sentBatches,
    jobsIncluded: sentIds.length,
    skipped: jobs.length - toSend.length,
    failed,
    deliveryMode,
  });
};
