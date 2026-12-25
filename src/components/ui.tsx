import { useEffect, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { AlertIcon, CheckIcon, CloseIcon, RefreshIcon, TrashIcon } from "./Icons";

/* ---------- Button ---------- */
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--ink)] text-white hover:bg-[#27272A] border border-transparent",
  secondary:
    "bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-subtle)]",
  ghost:
    "bg-transparent text-[var(--muted)] border border-transparent hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)]",
  danger:
    "bg-[var(--danger)] text-white hover:bg-[#991B1B] border border-transparent",
};

const BTN_SIZE: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-10 px-4 text-[14px] gap-2",
};

export function Button({
  variant = "secondary",
  size = "sm",
  type = "button",
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg font-medium transition-all duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]/25 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100 ${BTN_VARIANT[variant]} ${BTN_SIZE[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------- IconButton ---------- */
export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  bordered?: boolean;
  size?: "sm" | "md";
  children: ReactNode;
}

export function IconButton({
  label,
  active = false,
  bordered = true,
  size = "sm",
  type = "button",
  className = "",
  children,
  ...props
}: IconButtonProps) {
  const dim = size === "sm" ? "h-9 w-9" : "h-10 w-10";
  const borderClass = bordered
    ? active
      ? "border border-[var(--ink)] bg-[var(--ink)] text-white"
      : "border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
    : active
      ? "bg-[var(--surface-subtle)] text-[var(--ink)]"
      : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]";

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg transition-all duration-150 ease-out active:scale-[0.92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]/25 disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100 ${dim} ${borderClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------- Switch ---------- */
export function Switch({
  checked,
  label,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink)]/25 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 ${
        checked ? "border-[var(--ink)] bg-[var(--ink)]" : "border-[var(--line-strong)] bg-[var(--surface-subtle)]"
      }`}
    >
      <span
        className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          checked ? "translate-x-[22px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}

/* ---------- MetricStrip ---------- */
export function MetricStrip({
  items,
}: {
  items: { label: string; value: string | number; hint?: string }[];
}) {
  return (
    <div
      className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4"
      aria-label="Workspace metrics"
    >
      {items.map((item, index) => (
        <div
          key={item.label}
          style={{ "--stagger": `${index * 45}ms` } as React.CSSProperties}
          className="item-enter bg-[var(--surface)] px-4 py-3.5 transition-colors duration-150 hover:bg-[var(--surface-subtle)]/55 sm:px-5 sm:py-4"
        >
          <p className="font-mono text-[22px] font-medium leading-none tracking-tight text-[var(--ink)] tabular-nums sm:text-[26px]">
            {item.value}
          </p>
          <p className="mt-1.5 text-[12px] text-[var(--faint)] sm:mt-2">{item.label}</p>
        </div>
      ))}
    </div>
  );
}

/* ---------- EmptyState ---------- */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-6 py-14 text-center">
      {icon && (
        <div className="mx-auto mb-3.5 flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--faint)]">
          {icon}
        </div>
      )}
      <p className="text-[15px] font-semibold text-[var(--ink)]">{title}</p>
      {description && (
        <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-[var(--faint)]">
          {description}
        </p>
      )}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/* ---------- SkeletonList ---------- */
export function SkeletonList({ count = 5 }: { count?: number }) {
  return (
    <div
      className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]"
      aria-label="Loading jobs"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-start gap-3.5 px-5 py-4">
          <div className="shimmer h-9 w-9 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="shimmer h-4 w-2/5 rounded" />
            <div className="shimmer h-3 w-3/5 rounded" />
            <div className="shimmer h-3 w-4/5 rounded" />
          </div>
          <div className="hidden shrink-0 gap-2 sm:flex">
            <div className="shimmer h-9 w-20 rounded-lg" />
            <div className="shimmer h-9 w-9 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- LoadingState ---------- */
export function LoadingState({
  label = "Loading...",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-3 py-12 text-center ${className}`}
    >
      <RefreshIcon size="md" className="animate-spin text-[var(--faint)]" />
      <p className="text-[13px] text-[var(--faint)]">{label}</p>
    </div>
  );
}

/* ---------- ErrorState ---------- */
export function ErrorState({
  title = "Couldn't load this right now",
  description = "Please try again in a moment.",
  actionLabel = "Try again",
  onAction,
  compact = false,
}: {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div
        role="alert"
        className="surface-in flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <AlertIcon size="sm" className="shrink-0 text-[var(--muted)]" />
          <p className="text-[13px] text-[var(--muted)]">{title}</p>
        </div>
        {onAction && (
          <Button variant="secondary" size="sm" onClick={onAction}>
            <RefreshIcon size="xs" />
            {actionLabel}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="surface-in rounded-xl border border-[var(--line)] bg-[var(--surface)] px-6 py-12 text-center"
    >
      <div className="mx-auto mb-3.5 flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--muted)]">
        <AlertIcon size="md" />
      </div>
      <p className="text-[15px] font-semibold text-[var(--ink)]">{title}</p>
      {description && (
        <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-[var(--faint)]">
          {description}
        </p>
      )}
      {onAction && (
        <div className="mt-5 flex justify-center">
          <Button variant="secondary" size="sm" onClick={onAction}>
            <RefreshIcon size="xs" />
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

/* ---------- ConfirmDialog ---------- */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="backdrop-in fixed inset-0 z-[70] flex items-center justify-center bg-black/30 px-4 py-6 backdrop-blur-[2px]"
      onClick={() => !busy && onCancel()}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-desc"
        onClick={(e) => e.stopPropagation()}
        className="surface-in w-full max-w-[400px] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl"
      >
        <div className="flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
              destructive
                ? "border-red-200 bg-red-50 text-[var(--danger)]"
                : "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]"
            }`}
          >
            {destructive ? <TrashIcon size="md" /> : <CheckIcon size="md" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="confirm-title" className="text-[15px] font-semibold text-[var(--ink)]">
              {title}
            </h2>
            <p id="confirm-desc" className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">
              {message}
            </p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "danger" : "primary"}
            size="sm"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy && <RefreshIcon size="sm" className="animate-spin" />}
            {busy ? "Working..." : confirmLabel}
          </Button>
        </div>
      </section>
    </div>
  );
}

/* ---------- Toast ---------- */
export function Toast({
  message,
  tone = "default",
  onDismiss,
}: {
  message: string;
  tone?: "default" | "error";
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className={`toast-in fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-[13px] font-medium shadow-lg sm:left-auto sm:right-5 sm:translate-x-0 lg:bottom-5 ${
        tone === "error"
          ? "border-red-200 bg-red-50 text-[var(--danger)]"
          : "border-[var(--ink)] bg-[var(--ink)] text-white"
      }`}
    >
      {tone === "error" ? (
        <AlertIcon size="sm" />
      ) : (
        <CheckIcon size="sm" className="text-white/80" />
      )}
      <p className="min-w-0 flex-1 leading-snug">{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className={`shrink-0 rounded p-0.5 transition-colors ${
          tone === "error" ? "text-[var(--danger)]/70 hover:text-[var(--danger)]" : "text-white/60 hover:text-white"
        }`}
      >
        <CloseIcon size="xs" />
      </button>
    </div>
  );
}
