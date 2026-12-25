import { useEffect } from "react";
import { postedLabel, type Job } from "../lib/types";
import {
  ArrowUpRightIcon,
  BellIcon,
  BookmarkIcon,
  BriefcaseIcon,
  CheckCircleIcon,
  ClockIcon,
  CloseIcon,
  MailIcon,
  MapPinIcon,
  PlatformMark,
} from "./Icons";
import { Button, IconButton } from "./ui";

export function JobDetailModal({
  job,
  isSaved,
  isApplied,
  bellOn,
  onClose,
  onApply,
  onToggleSave,
  onToggleApplied,
  onToggleBell,
  onEmail,
  onTagClick,
}: {
  job: Job;
  isSaved: boolean;
  isApplied: boolean;
  bellOn: boolean;
  onClose: () => void;
  onApply: (job: Job) => void;
  onToggleSave: (job: Job) => void;
  onToggleApplied: (job: Job) => void;
  onToggleBell: (job: Job) => void;
  onEmail?: (job: Job) => void;
  onTagClick: (tag: string) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="backdrop-in fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/30 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="job-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="surface-in my-auto flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start gap-3.5 border-b border-[var(--line)] px-5 py-5 sm:px-6">
          <PlatformMark platform={job.platform} size={40} />
          <div className="min-w-0 flex-1">
            <h2
              id="job-detail-title"
              className="text-[19px] font-semibold leading-snug tracking-tight text-[var(--ink)] [overflow-wrap:anywhere] sm:text-[21px]"
            >
              {job.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--muted)]">
              <span className="font-medium text-[var(--ink)]/85">{job.company}</span>
              <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
              <a
                href={job.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-[var(--ink)] hover:underline hover:underline-offset-2"
              >
                {job.platform}
                <ArrowUpRightIcon size="xs" />
              </a>
            </div>
          </div>
          <IconButton label="Close details" bordered={false} onClick={onClose}>
            <CloseIcon size="md" />
          </IconButton>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Structured details strip */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-[var(--line)] pb-5 text-[13px] sm:grid-cols-4">
            <div>
              <dt className="flex items-center gap-1.5 text-[12px] text-[var(--faint)]">
                <MapPinIcon size="xs" />
                Location
              </dt>
              <dd className="mt-1 font-medium text-[var(--ink)]">{job.location}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-[12px] text-[var(--faint)]">
                <BriefcaseIcon size="xs" />
                Type
              </dt>
              <dd className="mt-1 font-medium text-[var(--ink)]">{job.type}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-[12px] text-[var(--faint)]">
                <ClockIcon size="xs" />
                Posted
              </dt>
              <dd className="mt-1 font-mono font-medium text-[var(--ink)] tabular-nums">
                {postedLabel(job.postedMins)}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-[var(--faint)]">Compensation</dt>
              <dd className="mt-1 font-mono font-medium text-[var(--ink)] tabular-nums">
                {job.salary}
              </dd>
            </div>
          </dl>

          {/* Description */}
          <div className="mt-5">
            <h3 className="text-[13px] font-semibold text-[var(--ink)]">Summary</h3>
            <p className="mt-2 max-w-prose text-[14px] leading-relaxed text-[var(--muted)]">
              {job.desc}
            </p>
            <p className="mt-3 text-[12px] text-[var(--faint)]">
              Category: {job.category} · Full requirements and application form are hosted on {job.platform}.
            </p>
          </div>

          {/* Skills / tags */}
          {job.tags.length > 0 && (
            <div className="mt-5 border-t border-[var(--line)] pt-5">
              <h3 className="text-[13px] font-semibold text-[var(--ink)]">Skills & Topics</h3>
              <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5 text-[13px] text-[var(--muted)]">
                {job.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      onTagClick(tag);
                      onClose();
                    }}
                    className="underline decoration-[var(--line-strong)] underline-offset-4 transition-colors hover:text-[var(--ink)] hover:decoration-[var(--ink)]"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[var(--line)] bg-[var(--surface-subtle)]/50 px-5 py-3.5 sm:px-6">
          <Button variant="primary" size="md" onClick={() => onApply(job)} className="w-full sm:w-auto">
            Apply on {job.platform}
            <ArrowUpRightIcon size="sm" />
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => onToggleSave(job)}
            aria-pressed={isSaved}
          >
            <BookmarkIcon size="sm" filled={isSaved} />
            {isSaved ? "Saved" : "Save"}
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => onToggleApplied(job)}
            aria-pressed={isApplied}
            className={isApplied ? "border-emerald-200 bg-emerald-50 text-[var(--ok)]" : ""}
          >
            <CheckCircleIcon size="sm" />
            {isApplied ? "Applied" : "Mark applied"}
          </Button>
          <div className="ml-auto flex items-center gap-1.5">
            {onEmail && (
              <IconButton
                size="md"
                label="Preview or email this posting"
                onClick={() => onEmail(job)}
              >
                <MailIcon size="sm" />
              </IconButton>
            )}
            <IconButton
              size="md"
              label={bellOn ? "Stop watching similar roles" : "Watch similar roles"}
              aria-pressed={bellOn}
              active={bellOn}
              onClick={() => onToggleBell(job)}
            >
              <BellIcon size="sm" filled={bellOn} />
            </IconButton>
          </div>
        </div>
      </section>
    </div>
  );
}
