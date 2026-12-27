import { hasValidSession, isSameOrigin, jsonResponse, type AuthEnv, type PagesFunction } from "../../_shared/auth";
import { renderAlertEmail, type EmailAlertContext, type EmailJob } from "../../_shared/emailTemplate";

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

function isValidEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

async function sha256Short(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) {
    return jsonResponse({ error: "Request not allowed" }, 403);
  }
  if (!env.SESSION_SECRET || !env.AUTH_KV || !await hasValidSession(request, env.SESSION_SECRET, env.AUTH_KV)) {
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

  const fromEmail = env.ALERT_FROM_EMAIL?.trim();
  const requestedTo = typeof body?.to === "string" ? body.to.trim() : "";
  const recipient = requestedTo || env.ALERT_TO_EMAIL?.trim() || env.ADMIN_EMAIL?.trim() || "";

  if (!env.RESEND_API_KEY || !fromEmail) {
    return jsonResponse(
      {
        error: "Email delivery is not configured yet. Set RESEND_API_KEY and ALERT_FROM_EMAIL in your server or Cloudflare Pages secrets.",
        emailConfigured: false,
      },
      503,
    );
  }
  if (!recipient || !isValidEmail(recipient)) {
    return jsonResponse({ error: "Provide a valid recipient email address." }, 400);
  }

  const kv = env.JOBS_CACHE_KV ?? env.AUTH_KV;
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
  let failed = 0;

  for (const batch of batches) {
    const rendered = renderAlertEmail({
      jobs: batch,
      alert: { ...alert, deliveryMode },
      dashboardUrl,
    });

    try {
      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipient],
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!resendRes.ok) {
        failed += batch.length;
        continue;
      }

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
    } catch {
      failed += batch.length;
    }
  }

  if (!sentIds.length && failed > 0) {
    return jsonResponse({ error: "Email provider could not deliver the message. Check your Resend sender domain and API key." }, 502);
  }

  return jsonResponse({
    sent: batches.length - (failed > 0 && sentIds.length === 0 ? batches.length : 0),
    jobsIncluded: sentIds.length,
    skipped: jobs.length - toSend.length,
    failed,
    deliveryMode,
  });
};
