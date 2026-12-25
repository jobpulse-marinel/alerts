import type { CSSProperties } from "react";
import { postedLabel, timelineBucket, type Job } from "../lib/types";
import {
  ArrowUpRightIcon,
  BellIcon,
  BookmarkIcon,
  CheckCircleIcon,
  PlatformMark,
} from "./Icons";
import { Button, IconButton } from "./ui";

const BUCKET_ORDER: ReturnType<typeof timelineBucket>[] = [
  "Last hour",
  "Today",
  "This week",
  "Earlier",
];

export function JobTimeline({
  jobs,
  savedIds,
  appliedIds,
  bellIds,
  newJobIds,
  alertMatchByJobId,
  onOpen,
  onApply,
  onToggleSave,
  onToggleApplied,
  onToggleBell,
  onTagClick,
}: {
  jobs: Job[];
  savedIds: Set<string>;
  appliedIds: Set<string>;
  bellIds: Set<string>;
  newJobIds: Set<string>;
  alertMatchByJobId: Record<string, string>;
  onOpen: (job: Job) => void;
  onApply: (job: Job) => void;
  onToggleSave: (job: Job) => void;
  onToggleApplied: (job: Job) => void;
  onToggleBell: (job: Job) => void;
  onTagClick: (tag: string) => void;
}) {
  const groups = BUCKET_ORDER.map((label) => ({
    label,
    items: jobs.filter((job) => timelineBucket(job.postedMins) === label),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <div className="mb-3 flex items-center gap-2.5">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--faint)]">
              {group.label}
            </h2>
            <span className="h-px flex-1 bg-[var(--line)]" />
            <span className="font-mono text-[11px] text-[var(--faint)] tabular-nums">
              {group.items.length}
            </span>
          </div>

          <div className="relative pl-10 sm:pl-14">
            {/* Continuous vertical timeline rail */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-5 left-[14px] top-5 w-px bg-[var(--line)] sm:left-[18px]"
            />

            <ol className="space-y-2.5">
              {group.items.map((job, idx) => {
                const isSaved = savedIds.has(job.id);
                const isApplied = appliedIds.has(job.id);
                const bellOn = bellIds.has(job.id);
                const isNew = newJobIds.has(job.id);
                const alertMatch = alertMatchByJobId[job.id];
                const delay = Math.min(idx, 10) * 32;

                return (
                  <li
                    key={job.id}
                    style={{ "--stagger": `${delay}ms` } as CSSProperties}
                    className="item-enter group/row relative"
                  >
                    {/* Platform SVG logo mounted directly on the timeline node */}
                    <button
                      type="button"
                      onClick={() => onOpen(job)}
                      aria-label={`${job.platform} — open ${job.title}`}
                      className="absolute -left-10 top-3.5 z-10 rounded-lg ring-4 ring-[var(--bg)] transition-transform duration-200 ease-out hover:scale-110 active:scale-95 group-hover/row:scale-105 group-hover/row:-rotate-2 sm:-left-14"
                    >
                      <span className="block sm:hidden">
                        <PlatformMark platform={job.platform} size={28} />
                      </span>
                      <span className="hidden sm:block">
                        <PlatformMark platform={job.platform} size={36} />
                      </span>
                    </button>

                    <article className="group card-interactive rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3.5 hover:border-[var(--line-strong)] sm:px-5 sm:py-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[var(--faint)]">
                            <span className="font-mono font-medium text-[var(--ink)] tabular-nums">
                              {postedLabel(job.postedMins)}
                            </span>
                            <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                            <span className="font-medium text-[var(--muted)]">{job.platform}</span>
                            <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                            <span>{job.location}</span>
                            {isNew && (
                              <>
                                <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                                <span className="font-medium text-[var(--ok)]">New</span>
                              </>
                            )}
                            {alertMatch && (
                              <>
                                <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                                <span className="font-medium text-[var(--ok)]">Alert: {alertMatch}</span>
                              </>
                            )}
                            {isApplied && (
                              <>
                                <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                                <span className="font-medium text-[var(--ok)]">Applied</span>
                              </>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpen(job)}
                            className="mt-1 block w-full text-left focus-visible:outline-none focus-visible:underline"
                          >
                            <h3 className="text-[15px] font-semibold leading-snug text-[var(--ink)] group-hover:underline group-hover:underline-offset-2 [overflow-wrap:anywhere]">
                              {job.title}
                            </h3>
                          </button>

                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--muted)]">
                            <span className="font-medium text-[var(--ink)]/85">{job.company}</span>
                            <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                            <span>{job.type}</span>
                            {job.salary !== "Not disclosed" && (
                              <>
                                <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                                <span className="font-mono font-medium text-[var(--ink)] tabular-nums">
                                  {job.salary}
                                </span>
                              </>
                            )}
                          </div>

                          <p className="mt-2 line-clamp-2 max-w-3xl text-[13px] leading-relaxed text-[var(--muted)]">
                            {job.desc}
                          </p>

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

                        <div className="flex w-full shrink-0 items-center gap-1.5 border-t border-[var(--line)] pt-2.5 sm:w-auto sm:border-t-0 sm:pt-0 sm:self-center">
                          <IconButton
                            label={isApplied ? "Mark as not applied" : "Mark as applied"}
                            aria-pressed={isApplied}
                            onClick={() => onToggleApplied(job)}
                            className={
                              isApplied
                                ? "border-emerald-200 bg-emerald-50 text-[var(--ok)] hover:border-emerald-300"
                                : ""
                            }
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
                            label={isSaved ? "Remove from saved" : "Save job"}
                            aria-pressed={isSaved}
                            active={isSaved}
                            onClick={() => onToggleSave(job)}
                          >
                            <span key={isSaved ? "on" : "off"} className={isSaved ? "pop-in inline-flex" : "inline-flex"}>
                              <BookmarkIcon size="sm" filled={isSaved} />
                            </span>
                          </IconButton>

                          <Button variant="primary" size="sm" onClick={() => onApply(job)} className="ml-auto sm:ml-0">
                            Apply
                            <ArrowUpRightIcon size="xs" />
                          </Button>
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      ))}
    </div>
  );
}
