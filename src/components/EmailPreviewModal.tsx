import { useEffect, useState } from "react";
import { postedLabel, type AlertItem, type Job } from "../lib/types";
import { CloseIcon, CopyIcon, DownloadIcon, MailIcon, RefreshIcon } from "./Icons";
import { Button, IconButton } from "./ui";

export function EmailPreviewModal({
  jobs,
  alert,
  initialMode,
  onClose,
  onNotify,
}: {
  jobs: Job[];
  alert?: AlertItem;
  initialMode?: "per_posting" | "digest";
  onClose: () => void;
  onNotify: (message: string, tone?: "default" | "error") => void;
}) {
  const [mode, setMode] = useState<"per_posting" | "digest">(
    initialMode ?? (jobs.length === 1 ? "per_posting" : "digest"),
  );
  const [viewTab, setViewTab] = useState<"html" | "text">("html");
  const [subject, setSubject] = useState("");
  const [html, setHtml] = useState("");
  const [text, setText] = useState("");
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recipient, setRecipient] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const payloadJobs = (mode === "per_posting" ? jobs.slice(0, 1) : jobs.slice(0, 20)).map((j) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      platform: j.platform,
      location: j.location,
      type: j.type,
      salary: j.salary,
      postedLabel: postedLabel(j.postedMins),
      category: j.category,
      tags: j.tags,
      desc: j.desc,
      applyUrl: j.applyUrl,
      sourceUrl: j.sourceUrl,
    }));

    fetch("/api/notifications/preview", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jobs: payloadJobs,
        alert: alert
          ? {
              keyword: alert.keyword,
              category: alert.category,
              platform: alert.platform,
              jobType: alert.jobType,
              minSalary: alert.minSalary,
              frequency: alert.frequency,
              deliveryMode: mode,
            }
          : { deliveryMode: mode },
        dashboardUrl: window.location.origin,
      }),
    })
      .then(async (res) => {
        const data = (await res.json()) as {
          subject?: string;
          html?: string;
          text?: string;
          emailConfigured?: boolean;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || `Preview failed (HTTP ${res.status})`);
        if (active) {
          setSubject(data.subject ?? "");
          setHtml(data.html ?? "");
          setText(data.text ?? "");
          setEmailConfigured(Boolean(data.emailConfigured));
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load preview.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [jobs, alert, mode]);

  async function handleSend() {
    if (sending) return;
    setSending(true);
    try {
      const payloadJobs = (mode === "per_posting" ? jobs.slice(0, 5) : jobs.slice(0, 20)).map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        platform: j.platform,
        location: j.location,
        type: j.type,
        salary: j.salary,
        postedLabel: postedLabel(j.postedMins),
        category: j.category,
        tags: j.tags,
        desc: j.desc,
        applyUrl: j.applyUrl,
        sourceUrl: j.sourceUrl,
      }));
      const res = await fetch("/api/notifications/send", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobs: payloadJobs,
          alertId: alert?.id ?? "manual",
          to: recipient.trim() || undefined,
          force: true,
          alert: alert
            ? {
                keyword: alert.keyword,
                category: alert.category,
                platform: alert.platform,
                jobType: alert.jobType,
                minSalary: alert.minSalary,
                frequency: alert.frequency,
                deliveryMode: mode,
              }
            : { deliveryMode: mode },
          dashboardUrl: window.location.origin,
        }),
      });
      const data = (await res.json()) as {
        sent?: number;
        jobsIncluded?: number;
        error?: string;
        message?: string;
      };
      if (!res.ok) throw new Error(data.error || "Email could not be sent.");
      onNotify(
        data.message ||
          (mode === "per_posting"
            ? `Sent ${data.jobsIncluded ?? 1} individual job alert email(s)`
            : `Sent digest email with ${data.jobsIncluded ?? payloadJobs.length} listings`),
      );
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to send email.", "error");
    } finally {
      setSending(false);
    }
  }

  function handleCopyHtml() {
    if (!html || !navigator.clipboard?.writeText) {
      onNotify("Clipboard unavailable.", "error");
      return;
    }
    void navigator.clipboard.writeText(html).then(
      () => onNotify("Copied HTML email template"),
      () => onNotify("Could not copy HTML.", "error"),
    );
  }

  function handleDownloadHtml() {
    if (!html) return;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jobpulse-alert-${mode}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      className="backdrop-in fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/35 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="HTML email preview"
        onClick={(e) => e.stopPropagation()}
        className="surface-in my-auto flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <MailIcon size="md" className="text-[var(--ink)]" />
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold text-[var(--ink)]">
                Alert email preview
              </h2>
              {subject && (
                <p className="truncate text-[12px] text-[var(--faint)]">{subject}</p>
              )}
            </div>
          </div>
          <IconButton label="Close email preview" bordered={false} onClick={onClose}>
            <CloseIcon size="md" />
          </IconButton>
        </div>

        {/* Mode & View controls */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface-subtle)]/50 px-5 py-2.5">
          <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              onClick={() => setMode("per_posting")}
              className={`h-7 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                mode === "per_posting" ? "bg-[var(--ink)] text-white" : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              Per posting
            </button>
            <button
              type="button"
              disabled={jobs.length < 2 && !alert}
              onClick={() => setMode("digest")}
              className={`h-7 rounded-md px-2.5 text-[12px] font-medium transition-colors disabled:opacity-40 ${
                mode === "digest" ? "bg-[var(--ink)] text-white" : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              Digest ({Math.min(jobs.length, 20)})
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewTab("html")}
                className={`h-7 rounded-md px-2.5 text-[12px] font-medium ${
                  viewTab === "html" ? "bg-[var(--surface-subtle)] text-[var(--ink)]" : "text-[var(--faint)]"
                }`}
              >
                HTML
              </button>
              <button
                type="button"
                onClick={() => setViewTab("text")}
                className={`h-7 rounded-md px-2.5 text-[12px] font-medium ${
                  viewTab === "text" ? "bg-[var(--surface-subtle)] text-[var(--ink)]" : "text-[var(--faint)]"
                }`}
              >
                Plain text
              </button>
            </div>
            <IconButton label="Copy HTML" size="sm" onClick={handleCopyHtml}>
              <CopyIcon size="xs" />
            </IconButton>
            <IconButton label="Download HTML file" size="sm" onClick={handleDownloadHtml}>
              <DownloadIcon size="xs" />
            </IconButton>
          </div>
        </div>

        {/* Sandboxed Email Render */}
        <div className="min-h-[340px] flex-1 overflow-y-auto bg-[var(--bg)]">
          {loading ? (
            <div className="flex h-[340px] items-center justify-center gap-2 text-[13px] text-[var(--faint)]">
              <RefreshIcon size="sm" className="animate-spin" />
              Rendering template...
            </div>
          ) : error ? (
            <div className="p-6 text-center text-[13px] text-[var(--danger)]">{error}</div>
          ) : viewTab === "html" ? (
            <iframe
              title="JobPulse HTML email preview"
              sandbox=""
              srcDoc={html}
              className="h-[52dvh] min-h-[280px] max-h-[500px] w-full border-0 bg-[#FAFAFA]"
            />
          ) : (
            <pre className="whitespace-pre-wrap p-5 font-mono text-[12px] leading-relaxed text-[var(--ink)]">
              {text}
            </pre>
          )}
        </div>

        {/* Footer Send Controls */}
        <div className="shrink-0 space-y-2 border-t border-[var(--line)] bg-[var(--surface)] px-5 py-3.5">
          {emailConfigured === false && (
            <p className="text-[12px] text-[var(--faint)]">
              To send live emails, configure <code className="font-mono text-[var(--muted)]">RESEND_API_KEY</code> and{" "}
              <code className="font-mono text-[var(--muted)]">ALERT_FROM_EMAIL</code> in Cloudflare Pages secrets or{" "}
              <code className="font-mono text-[var(--muted)]">.env</code>. You can copy or download the HTML template anytime.
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="email"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="Recipient email (optional if ALERT_TO_EMAIL is set)"
              aria-label="Recipient email address"
              className="h-9 w-full min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-[13px] text-[var(--ink)] outline-none placeholder:text-[var(--faint)] focus:border-[var(--ink)] focus:bg-[var(--surface)]"
            />
            <Button
              variant="primary"
              size="sm"
              disabled={sending || loading || emailConfigured === false}
              onClick={() => void handleSend()}
              className="w-full sm:w-auto"
            >
              {sending ? <RefreshIcon size="xs" className="animate-spin" /> : <MailIcon size="xs" />}
              {sending
                ? "Sending..."
                : mode === "per_posting"
                  ? "Send email"
                  : "Send digest"}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
