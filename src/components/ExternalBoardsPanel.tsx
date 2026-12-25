import { useState } from "react";
import { EXTERNAL_JOB_BOARDS } from "../lib/types";
import { ArrowUpRightIcon, ChevronDownIcon, PlatformMark } from "./Icons";

export function ExternalBoardsPanel({
  query,
  defaultOpen = false,
}: {
  query: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const term = query.trim() || "remote";

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[var(--surface-subtle)]/50"
      >
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[var(--ink)]">
            Search more remote job boards
          </h2>
          <p className="mt-0.5 text-[12px] text-[var(--faint)]">
            Open “{term}” searches directly on {EXTERNAL_JOB_BOARDS.length} external job platforms
          </p>
        </div>
        <ChevronDownIcon
          size="sm"
          className={`text-[var(--faint)] transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="expand-in grid grid-cols-1 gap-px border-t border-[var(--line)] bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-3">
          {EXTERNAL_JOB_BOARDS.map((board) => (
            <a
              key={board.name}
              href={board.url(term)}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 bg-[var(--surface)] px-4 py-3 text-left transition-all duration-150 hover:bg-[var(--surface-subtle)] active:scale-[0.99]"
            >
              <PlatformMark
                platform={board.name}
                size={30}
                className="transition-transform duration-200 ease-out group-hover:scale-105"
              />
              <div className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-[var(--ink)]">
                  {board.name}
                </span>
                <span className="block truncate text-[11px] text-[var(--faint)]">
                  {board.region}
                </span>
              </div>
              <ArrowUpRightIcon
                size="xs"
                className="text-[var(--faint)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--ink)]"
              />
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
