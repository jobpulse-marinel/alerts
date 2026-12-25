import { CATEGORIES, PLATFORMS, TYPES } from "../lib/types";
import { ChevronDownIcon, CloseIcon } from "./Icons";

export function FilterBar({
  category,
  onCategory,
  platform,
  onPlatform,
  jobType,
  onJobType,
  sort,
  onSort,
  remoteOnly,
  onRemoteOnly,
  hasActiveFilters,
  onClear,
  availablePlatforms,
}: {
  category: string;
  onCategory: (value: string) => void;
  platform: string;
  onPlatform: (value: string) => void;
  jobType: string;
  onJobType: (value: string) => void;
  sort: "newest" | "salary";
  onSort: (value: "newest" | "salary") => void;
  remoteOnly: boolean;
  onRemoteOnly: () => void;
  hasActiveFilters: boolean;
  onClear: () => void;
  availablePlatforms?: string[];
}) {
  const platformOptions = availablePlatforms ?? [...PLATFORMS];

  return (
    <div className="space-y-3">
      {/* Category selector row */}
      <div
        className="no-scrollbar -mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-0.5"
        role="tablist"
        aria-label="Filter by category"
      >
        {CATEGORIES.map((c) => {
          const active = category === c;
          return (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onCategory(c)}
              className={`h-8 shrink-0 whitespace-nowrap rounded-md px-2.5 text-[13px] font-medium transition-all duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]/20 ${
                active
                  ? "bg-[var(--ink)] text-white shadow-sm"
                  : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>

      {/* Secondary filter controls */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <SelectControl
          label="Source"
          value={platform}
          onChange={onPlatform}
          options={["All Sources", ...platformOptions]}
        />
        <SelectControl
          label="Type"
          value={jobType}
          onChange={onJobType}
          options={[...TYPES]}
        />
        <div className="relative min-w-0">
          <select
            aria-label="Sort jobs"
            value={sort}
            onChange={(e) => onSort(e.target.value as "newest" | "salary")}
            className="h-9 w-full appearance-none truncate rounded-lg border border-[var(--line)] bg-[var(--surface)] pl-3 pr-8 text-[13px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--line-strong)] focus:border-[var(--ink)] focus:outline-none sm:w-auto"
          >
            <option value="newest">Newest first</option>
            <option value="salary">Highest salary</option>
          </select>
          <ChevronDownIcon
            size="xs"
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--faint)]"
          />
        </div>

        <button
          type="button"
          aria-pressed={remoteOnly}
          onClick={onRemoteOnly}
          className={`inline-flex h-9 w-full shrink-0 items-center justify-center whitespace-nowrap rounded-lg border px-3 text-[13px] font-medium transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]/20 sm:w-auto ${
            remoteOnly
              ? "border-[var(--ink)] bg-[var(--surface-subtle)] text-[var(--ink)]"
              : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
          }`}
        >
          Remote only
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClear}
            className="col-span-2 inline-flex h-9 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-transparent px-2.5 text-[13px] font-medium text-[var(--faint)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] sm:col-span-1 sm:w-auto sm:justify-start"
          >
            <CloseIcon size="xs" />
            Reset filters
          </button>
        )}
      </div>
    </div>
  );
}

function SelectControl({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <div className="relative min-w-0">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full appearance-none truncate rounded-lg border border-[var(--line)] bg-[var(--surface)] pl-3 pr-8 text-[13px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--line-strong)] focus:border-[var(--ink)] focus:outline-none sm:w-auto"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        size="xs"
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--faint)]"
      />
    </div>
  );
}
