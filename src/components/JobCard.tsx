import { postedLabel, type Job } from "../lib/types";
import {
  ArrowUpRightIcon,
  BellIcon,
  BookmarkIcon,
  CheckCircleIcon,
  PlatformMark,
} from "./Icons";
import { Button, IconButton } from "./ui";

export function JobCard({
  job,
  isSaved,
  isApplied,
  bellOn,
  isNew = false,
  alertMatch,
  onOpen,
  onApply,
  onToggleSave,
  onToggleApplied,
  onToggleBell,
  onTagClick,
}: {
  job: Job;
  isSaved: boolean;
  isApplied: boolean;
  bellOn: boolean;
  isNew?: boolean;
  alertMatch?: string;
  onOpen: (job: Job) => void;
  onApply: (job: Job) => void;
  onToggleSave: (job: Job) => void;
  onToggleApplied: (job: Job) => void;
  onToggleBell: (job: Job) => void;
  onTagClick: (tag: string) => void;
}) {
  return (
    <article className="group flex flex-col gap-3 px-4 py-4 transition-colors duration-150 hover:bg-[var(--surface-subtle)]/55 sm:flex-row sm:items-start sm:gap-4 sm:px-5 sm:py-4">
      <button
        type="button"
        onClick={() => onOpen(job)}
        aria-label={`Open ${job.title} details`}
        className="hidden sm:block sm:pt-0.5"
      >
        <PlatformMark
          platform={job.platform}
          size={36}
          className="transition-transform duration-200 ease-out group-hover:scale-105 group-hover:-rotate-2"
        />
      </button>

      <div className="min-w-0 flex-1">
        {/* Title & Company */}
        <div className="flex items-start gap-2.5">
          <div className="sm:hidden">
            <PlatformMark platform={job.platform} size={32} />
          </div>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpen(job)}
              className="block w-full text-left focus-visible:outline-none focus-visible:underline"
            >
              <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-[var(--ink)] [overflow-wrap:anywhere] group-hover:underline group-hover:underline-offset-2 sm:truncate">
                {job.title}
              </h3>
            </button>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--muted)]">
              <span className="font-medium text-[var(--ink)]/85">{job.company}</span>
              <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
              <span>{job.platform}</span>
              {isNew && (
                <>
                  <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                  <span className="font-medium text-[var(--ok)]">New</span>
                </>
              )}
              {alertMatch && (
                <>
                  <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                  <span className="font-medium text-[var(--ok)]">Matches “{alertMatch}”</span>
                </>
              )}
              {isApplied && (
                <>
                  <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                  <span className="font-medium text-[var(--ok)]">Applied</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Unboxed inline metadata row (zero-pill discipline) */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--faint)]">
          <span>{job.location}</span>
          <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
          <span>{job.type}</span>
          <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
          <span className="font-mono tabular-nums">{postedLabel(job.postedMins)}</span>
          {job.salary !== "Not disclosed" && (
            <>
              <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
              <span className="font-mono font-medium text-[var(--ink)] tabular-nums">{job.salary}</span>
            </>
          )}
        </div>

        {/* Compact description preview */}
        <p className="mt-2 line-clamp-2 max-w-3xl text-[13px] leading-relaxed text-[var(--muted)]">
          {job.desc}
        </p>

        {/* Quiet clickable inline tags */}
        {job.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[var(--faint)]">
            {job.tags.slice(0, 5).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onTagClick(tag)}
                className="transition-colors hover:text-[var(--ink)] hover:underline hover:underline-offset-2"
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Action cluster */}
      <div className="flex w-full shrink-0 items-center gap-1.5 border-t border-[var(--line)] pt-2.5 sm:w-auto sm:border-t-0 sm:pt-0 sm:self-center">
        <IconButton
          label={isApplied ? "Mark as not applied" : "Mark as applied"}
          aria-pressed={isApplied}
          active={false}
          onClick={() => onToggleApplied(job)}
          className={isApplied ? "border-emerald-200 bg-emerald-50 text-[var(--ok)] hover:border-emerald-300 hover:text-[var(--ok)]" : ""}
        >
          <span key={isApplied ? "on" : "off"} className={isApplied ? "pop-in inline-flex" : "inline-flex"}>
            <CheckCircleIcon size="sm" />
          </span>
        </IconButton>

        <IconButton
          label={bellOn ? "Stop watching similar roles" : "Watch similar roles"}
          aria-pressed={bellOn}
          active={bellOn}
          onClick={() => onToggleBell(job)}
        >
          <span key={bellOn ? "on" : "off"} className={bellOn ? "pop-in inline-flex" : "inline-flex"}>
            <BellIcon size="sm" filled={bellOn} />
          </span>
        </IconButton>

        <IconButton
          label={isSaved ? "Remove from saved jobs" : "Save job"}
          aria-pressed={isSaved}
          active={isSaved}
          onClick={() => onToggleSave(job)}
        >
          <span key={isSaved ? "on" : "off"} className={isSaved ? "pop-in inline-flex" : "inline-flex"}>
            <BookmarkIcon size="sm" filled={isSaved} />
          </span>
        </IconButton>

        <Button
          variant="primary"
          size="sm"
          onClick={() => onApply(job)}
          className="ml-auto sm:ml-0.5"
        >
          Apply
          <ArrowUpRightIcon size="xs" />
        </Button>
      </div>
    </article>
  );
}
