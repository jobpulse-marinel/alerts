export type EmailJob = {
  id: string;
  title: string;
  company: string;
  platform: string;
  location: string;
  type: string;
  salary: string;
  postedLabel?: string;
  category?: string;
  tags?: string[];
  desc?: string;
  applyUrl: string;
  sourceUrl?: string;
};

export type EmailAlertContext = {
  keyword?: string;
  category?: string;
  platform?: string;
  jobType?: string;
  minSalary?: number;
  frequency?: string;
  deliveryMode?: "per_posting" | "digest";
};

const PLATFORM_COLORS: Record<string, { bg: string; fg: string }> = {
  "Remote OK": { bg: "#FEF2F2", fg: "#B91C1C" },
  "Jobicy": { bg: "#EEF2FF", fg: "#4338CA" },
  "We Work Remotely": { bg: "#F4F4F5", fg: "#18181B" },
  "Remotive": { bg: "#FFFBEB", fg: "#B45309" },
  "Arbeitnow": { bg: "#F0FDFA", fg: "#0F766E" },
  "Working Nomads": { bg: "#F0F9FF", fg: "#0369A1" },
  "Himalayas": { bg: "#F5F3FF", fg: "#6D28D9" },
  "NoDesk": { bg: "#EFF6FF", fg: "#1D4ED8" },
};

const ALLOWED_JOB_HOSTS: Record<string, string[]> = {
  "Remote OK": ["remoteok.com", "www.remoteok.com"],
  "Jobicy": ["jobicy.com", "www.jobicy.com"],
  "We Work Remotely": ["weworkremotely.com", "www.weworkremotely.com"],
  "Remotive": ["remotive.com", "www.remotive.com", "remotive.io"],
  "Arbeitnow": ["arbeitnow.com", "www.arbeitnow.com"],
  "Working Nomads": ["workingnomads.com", "www.workingnomads.com"],
  "Himalayas": ["himalayas.app", "www.himalayas.app"],
  "NoDesk": ["nodesk.co", "www.nodesk.co"],
};

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeHttpsUrl(value: unknown, platform?: string): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return null;
    if (platform && ALLOWED_JOB_HOSTS[platform]) {
      if (!ALLOWED_JOB_HOSTS[platform].includes(parsed.hostname)) return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function summarizeAlertFilter(alert?: EmailAlertContext): string {
  if (!alert) return "All remote listings";
  const parts: string[] = [];
  if (alert.keyword?.trim()) parts.push(`"${alert.keyword.trim()}"`);
  if (alert.category && alert.category !== "All") parts.push(alert.category);
  if (alert.platform && alert.platform !== "All Platforms") parts.push(alert.platform);
  if (alert.jobType && alert.jobType !== "All types") parts.push(alert.jobType);
  if (alert.minSalary && alert.minSalary > 0) {
    parts.push(`$${Math.round(alert.minSalary).toLocaleString("en-US")}+`);
  }
  return parts.length ? parts.join(" · ") : "All remote listings";
}

function platformBadgeHtml(platform: string): string {
  const palette = PLATFORM_COLORS[platform] ?? { bg: "#F4F4F5", fg: "#18181B" };
  return `<span style="display:inline-block;padding:2px 8px;border-radius:6px;background:${palette.bg};color:${palette.fg};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11px;font-weight:600;line-height:1.5;letter-spacing:0.01em;">${escapeHtml(platform)}</span>`;
}

function buildSinglePostingHtml(job: EmailJob, alert: EmailAlertContext | undefined, dashboardUrl: string | null): string {
  const applyHref = safeHttpsUrl(job.applyUrl, job.platform);
  const metaItems = [job.company, job.location, job.type, job.postedLabel]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => escapeHtml(v));
  const salaryLine = job.salary && job.salary !== "Not disclosed"
    ? `<div style="margin-top:10px;font-family:'SFMono-Regular',Menlo,Monaco,Consolas,monospace;font-size:14px;font-weight:600;color:#18181B;">${escapeHtml(job.salary)}</div>`
    : "";
  const tagsLine = Array.isArray(job.tags) && job.tags.length > 0
    ? `<div style="margin-top:14px;font-size:12px;color:#71717A;line-height:1.6;">${job.tags.slice(0, 6).map((t) => escapeHtml(t)).join(" &nbsp;&middot;&nbsp; ")}</div>`
    : "";
  const desc = (job.desc ?? "").trim().slice(0, 520);
  const filterSummary = escapeHtml(summarizeAlertFilter(alert));

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(job.title)} — JobPulse</title>
</head>
<body style="margin:0;padding:0;background-color:#FAFAFA;color:#18181B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAFAFA;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
          <!-- Header -->
          <tr>
            <td style="padding:0 0 20px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <span style="display:inline-block;width:24px;height:24px;line-height:24px;text-align:center;border-radius:6px;background-color:#18181B;color:#FFFFFF;font-size:13px;font-weight:700;vertical-align:middle;">J</span>
                    <span style="display:inline-block;margin-left:8px;font-size:15px;font-weight:600;letter-spacing:-0.02em;color:#18181B;vertical-align:middle;">JobPulse</span>
                  </td>
                  <td align="right" style="vertical-align:middle;font-size:12px;color:#71717A;">
                    Remote job alert
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Card -->
          <tr>
            <td style="background-color:#FFFFFF;border:1px solid #E4E4E7;border-radius:12px;padding:28px;">
              <div style="margin-bottom:14px;">
                ${platformBadgeHtml(job.platform)}
                ${job.category ? `<span style="margin-left:8px;font-size:12px;color:#71717A;">${escapeHtml(job.category)}</span>` : ""}
              </div>

              <h1 style="margin:0;font-size:21px;font-weight:600;line-height:1.3;letter-spacing:-0.02em;color:#18181B;">
                ${escapeHtml(job.title)}
              </h1>

              <p style="margin:8px 0 0 0;font-size:13px;line-height:1.5;color:#52525B;">
                ${metaItems.join(" &nbsp;&middot;&nbsp; ")}
              </p>

              ${salaryLine}

              <div style="margin:20px 0;height:1px;background-color:#E4E4E7;"></div>

              ${desc ? `<p style="margin:0;font-size:14px;line-height:1.65;color:#3F3F46;">${escapeHtml(desc)}${(job.desc ?? "").length > 520 ? "&hellip;" : ""}</p>` : ""}

              ${tagsLine}

              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;">
                <tr>
                  ${applyHref ? `<td style="border-radius:8px;background-color:#18181B;">
                    <a href="${escapeHtml(applyHref)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 18px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">Apply on ${escapeHtml(job.platform)} &rarr;</a>
                  </td>` : ""}
                  ${dashboardUrl ? `<td style="padding-left:10px;">
                    <a href="${escapeHtml(dashboardUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 14px;font-size:13px;font-weight:500;color:#18181B;text-decoration:none;border:1px solid #E4E4E7;border-radius:8px;background-color:#FFFFFF;">Open JobPulse</a>
                  </td>` : ""}
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:18px 4px 0 4px;font-size:12px;line-height:1.6;color:#71717A;">
              Matched alert filter: <strong style="color:#52525B;font-weight:600;">${filterSummary}</strong><br />
              Applications open directly on the original publisher (${escapeHtml(job.platform)}). JobPulse only tracks verified remote-only feeds.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildDigestHtml(jobs: EmailJob[], alert: EmailAlertContext | undefined, dashboardUrl: string | null): string {
  const filterSummary = escapeHtml(summarizeAlertFilter(alert));
  const rows = jobs.slice(0, 20).map((job, idx) => {
    const applyHref = safeHttpsUrl(job.applyUrl, job.platform);
    const metaParts = [job.company, job.location, job.type, job.postedLabel]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => escapeHtml(v));
    const salary = job.salary && job.salary !== "Not disclosed"
      ? `<span style="font-family:'SFMono-Regular',Menlo,Monaco,Consolas,monospace;color:#18181B;font-weight:600;">${escapeHtml(job.salary)}</span>`
      : "";
    const borderTop = idx === 0 ? "" : "border-top:1px solid #E4E4E7;";
    return `<tr>
      <td style="padding:18px 24px;${borderTop}">
        <div style="margin-bottom:6px;">
          ${platformBadgeHtml(job.platform)}
          ${job.postedLabel ? `<span style="margin-left:8px;font-family:'SFMono-Regular',Menlo,Monaco,Consolas,monospace;font-size:11px;color:#71717A;">${escapeHtml(job.postedLabel)}</span>` : ""}
        </div>
        <div style="font-size:15px;font-weight:600;line-height:1.35;color:#18181B;">
          ${applyHref ? `<a href="${escapeHtml(applyHref)}" target="_blank" rel="noopener noreferrer" style="color:#18181B;text-decoration:none;">${escapeHtml(job.title)}</a>` : escapeHtml(job.title)}
        </div>
        <div style="margin-top:4px;font-size:12px;line-height:1.5;color:#52525B;">
          ${metaParts.join(" &nbsp;&middot;&nbsp; ")}${salary ? ` &nbsp;&middot;&nbsp; ${salary}` : ""}
        </div>
        ${applyHref ? `<div style="margin-top:10px;">
          <a href="${escapeHtml(applyHref)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:600;color:#18181B;text-decoration:underline;">Apply on ${escapeHtml(job.platform)} &rarr;</a>
        </div>` : ""}
      </td>
    </tr>`;
  }).join("");

  const extraCount = jobs.length > 20 ? jobs.length - 20 : 0;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${jobs.length} Remote Job Matches — JobPulse</title>
</head>
<body style="margin:0;padding:0;background-color:#FAFAFA;color:#18181B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAFAFA;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
          <!-- Header -->
          <tr>
            <td style="padding:0 0 20px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <span style="display:inline-block;width:24px;height:24px;line-height:24px;text-align:center;border-radius:6px;background-color:#18181B;color:#FFFFFF;font-size:13px;font-weight:700;vertical-align:middle;">J</span>
                    <span style="display:inline-block;margin-left:8px;font-size:15px;font-weight:600;letter-spacing:-0.02em;color:#18181B;vertical-align:middle;">JobPulse</span>
                  </td>
                  <td align="right" style="vertical-align:middle;font-family:'SFMono-Regular',Menlo,Monaco,Consolas,monospace;font-size:12px;color:#71717A;">
                    ${jobs.length} ${jobs.length === 1 ? "match" : "matches"}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Summary Card -->
          <tr>
            <td style="background-color:#FFFFFF;border:1px solid #E4E4E7;border-radius:12px;overflow:hidden;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="padding:22px 24px;border-bottom:1px solid #E4E4E7;background-color:#FFFFFF;">
                    <h1 style="margin:0;font-size:19px;font-weight:600;letter-spacing:-0.02em;color:#18181B;">
                      ${jobs.length} new remote ${jobs.length === 1 ? "listing" : "listings"}
                    </h1>
                    <p style="margin:6px 0 0 0;font-size:13px;color:#52525B;">
                      Filter: <strong style="color:#18181B;font-weight:600;">${filterSummary}</strong>
                    </p>
                  </td>
                </tr>
                ${rows}
                ${extraCount > 0 || dashboardUrl ? `<tr>
                  <td style="padding:16px 24px;border-top:1px solid #E4E4E7;background-color:#FAFAFA;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="font-size:12px;color:#71717A;">
                          ${extraCount > 0 ? `+${extraCount} more matching listings in your feed` : "View all matching remote roles"}
                        </td>
                        ${dashboardUrl ? `<td align="right">
                          <a href="${escapeHtml(dashboardUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:8px 14px;background-color:#18181B;color:#FFFFFF;text-decoration:none;border-radius:7px;font-size:12px;font-weight:600;">Open JobPulse</a>
                        </td>` : ""}
                      </tr>
                    </table>
                  </td>
                </tr>` : ""}
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:18px 4px 0 4px;font-size:12px;line-height:1.6;color:#71717A;">
              You are receiving this email digest for your JobPulse alert (${escapeHtml(alert?.frequency || "Instant")}). Every link opens the original remote job posting directly.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderAlertEmail({
  jobs,
  alert,
  dashboardUrl,
}: {
  jobs: EmailJob[];
  alert?: EmailAlertContext;
  dashboardUrl?: string | null;
}): { subject: string; html: string; text: string; mode: "per_posting" | "digest" } {
  const safeDash = safeHttpsUrl(dashboardUrl ?? "");
  const isSingle = jobs.length === 1 && alert?.deliveryMode !== "digest";
  const filterLabel = summarizeAlertFilter(alert);

  if (isSingle) {
    const job = jobs[0];
    const subject = `[JobPulse] ${job.title} — ${job.company} (${job.platform})`;
    const text = [
      `${job.title} at ${job.company}`,
      `${job.platform} · ${job.location} · ${job.type}${job.salary && job.salary !== "Not disclosed" ? ` · ${job.salary}` : ""}`,
      "",
      (job.desc ?? "").slice(0, 600),
      "",
      `Apply: ${safeHttpsUrl(job.applyUrl, job.platform) ?? ""}`,
      "",
      `Matched filter: ${filterLabel}`,
    ].join("\n");
    return {
      subject,
      html: buildSinglePostingHtml(job, alert, safeDash),
      text,
      mode: "per_posting",
    };
  }

  const subject = `[JobPulse] ${jobs.length} remote ${jobs.length === 1 ? "match" : "matches"} — ${filterLabel}`;
  const text = [
    `${jobs.length} remote job matches for filter: ${filterLabel}`,
    "",
    ...jobs.slice(0, 20).map(
      (j, i) =>
        `${i + 1}. ${j.title} — ${j.company} (${j.platform}, ${j.location})\n   ${safeHttpsUrl(j.applyUrl, j.platform) ?? ""}`,
    ),
    ...(safeDash ? ["", `Dashboard: ${safeDash}`] : []),
  ].join("\n");

  return {
    subject,
    html: buildDigestHtml(jobs, alert, safeDash),
    text,
    mode: "digest",
  };
}

export function renderOtpEmail({
  code,
  expiresMinutes = 10,
  purpose = "verify",
  dashboardUrl,
}: {
  code: string;
  expiresMinutes?: number;
  purpose?: "login" | "verify";
  dashboardUrl?: string | null;
}): { subject: string; html: string; text: string } {
  const safeCode = code.replace(/[^0-9]/g, "").slice(0, 6);
  const safeDash = safeHttpsUrl(dashboardUrl ?? "");
  const isLogin = purpose === "login";
  const heading = isLogin ? "Sign in to JobPulse" : "Verify your email address";
  const intro = isLogin
    ? "Use the one-time verification code below to finish signing in to your JobPulse workspace."
    : "Use the one-time verification code below to confirm this email address for JobPulse alerts.";
  const subject = `${safeCode} is your JobPulse verification code`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAFAFA;color:#18181B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAFAFA;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
          <tr>
            <td style="padding:0 0 20px 0;">
              <span style="display:inline-block;width:24px;height:24px;line-height:24px;text-align:center;border-radius:6px;background-color:#18181B;color:#FFFFFF;font-size:13px;font-weight:700;vertical-align:middle;">J</span>
              <span style="display:inline-block;margin-left:8px;font-size:15px;font-weight:600;letter-spacing:-0.02em;color:#18181B;vertical-align:middle;">JobPulse</span>
            </td>
          </tr>
          <tr>
            <td style="background-color:#FFFFFF;border:1px solid #E4E4E7;border-radius:12px;padding:28px;">
              <h1 style="margin:0;font-size:20px;font-weight:600;line-height:1.3;letter-spacing:-0.02em;color:#18181B;">
                ${escapeHtml(heading)}
              </h1>
              <p style="margin:10px 0 0 0;font-size:14px;line-height:1.6;color:#52525B;">
                ${escapeHtml(intro)}
              </p>
              <div style="margin:24px 0;padding:18px 20px;border:1px solid #E4E4E7;border-radius:10px;background-color:#FAFAFA;text-align:center;">
                <span style="font-family:'SFMono-Regular',Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#18181B;">${escapeHtml(safeCode)}</span>
              </div>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#71717A;">
                This code expires in <strong style="color:#18181B;font-weight:600;">${Math.max(1, Math.round(expiresMinutes))} minutes</strong> and can only be used once.
              </p>
              ${safeDash ? `<div style="margin-top:20px;">
                <a href="${escapeHtml(safeDash)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:9px 14px;font-size:13px;font-weight:500;color:#18181B;text-decoration:none;border:1px solid #E4E4E7;border-radius:8px;background-color:#FFFFFF;">Open JobPulse</a>
              </div>` : ""}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 4px 0 4px;font-size:12px;line-height:1.6;color:#71717A;">
              If you didn&rsquo;t request this code, you can safely ignore this email. Never share verification codes with anyone.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    heading,
    "",
    intro,
    "",
    `Verification code: ${safeCode}`,
    "",
    `This code expires in ${Math.max(1, Math.round(expiresMinutes))} minutes and can only be used once.`,
    ...(safeDash ? ["", `Open JobPulse: ${safeDash}`] : []),
    "",
    "If you didn't request this code, you can safely ignore this email.",
  ].join("\n");

  return { subject, html, text };
}

export function renderTestEmail({
  recipient,
  dashboardUrl,
}: {
  recipient: string;
  dashboardUrl?: string | null;
}): { subject: string; html: string; text: string } {
  const safeDash = safeHttpsUrl(dashboardUrl ?? "");
  const subject = "[JobPulse] Email delivery is working";
  const sentAt = new Date().toUTCString();

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAFAFA;color:#18181B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAFAFA;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
          <tr>
            <td style="padding:0 0 20px 0;">
              <span style="display:inline-block;width:24px;height:24px;line-height:24px;text-align:center;border-radius:6px;background-color:#18181B;color:#FFFFFF;font-size:13px;font-weight:700;vertical-align:middle;">J</span>
              <span style="display:inline-block;margin-left:8px;font-size:15px;font-weight:600;letter-spacing:-0.02em;color:#18181B;vertical-align:middle;">JobPulse</span>
            </td>
          </tr>
          <tr>
            <td style="background-color:#FFFFFF;border:1px solid #E4E4E7;border-radius:12px;padding:28px;">
              <h1 style="margin:0;font-size:20px;font-weight:600;line-height:1.3;letter-spacing:-0.02em;color:#18181B;">
                Email notifications are ready
              </h1>
              <p style="margin:10px 0 0 0;font-size:14px;line-height:1.6;color:#52525B;">
                This test message confirms JobPulse can deliver job alerts, digests, and verification codes to <strong style="color:#18181B;font-weight:600;">${escapeHtml(recipient)}</strong>.
              </p>
              <div style="margin:20px 0;height:1px;background-color:#E4E4E7;"></div>
              <p style="margin:0;font-family:'SFMono-Regular',Menlo,Monaco,Consolas,monospace;font-size:12px;color:#71717A;">
                Sent: ${escapeHtml(sentAt)}
              </p>
              ${safeDash ? `<div style="margin-top:20px;">
                <a href="${escapeHtml(safeDash)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 16px;font-size:13px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;background-color:#18181B;">Open JobPulse</a>
              </div>` : ""}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 4px 0 4px;font-size:12px;line-height:1.6;color:#71717A;">
              JobPulse &middot; Remote job feed &amp; alerts
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    "Email notifications are ready",
    "",
    `This test message confirms JobPulse can deliver job alerts, digests, and verification codes to ${recipient}.`,
    `Sent: ${sentAt}`,
    ...(safeDash ? ["", `Open JobPulse: ${safeDash}`] : []),
  ].join("\n");

  return { subject, html, text };
}

