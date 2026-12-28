import { useEffect, useState, type CSSProperties } from "react";
import type { Job, Notif } from "../lib/types";
import { BellIcon, CheckIcon, CloseIcon, MailIcon, PlatformMark, TrashIcon, VolumeIcon, VolumeOffIcon } from "./Icons";
import { Button, IconButton } from "./ui";

type NotifTab = "all" | "unread" | "alert" | "new";

export function NotificationDrawer({
  notifications,
  readIds,
  browserPermission,
  onEnableBrowserNotifs,
  onMarkAllRead,
  onClearAll,
  onDismiss,
  onSelect,
  onEmailNotif,
  soundEnabled,
  onToggleSound,
  onClose,
}: {
  notifications: Notif[];
  readIds: string[];
  browserPermission: NotificationPermission | "unsupported";
  onEnableBrowserNotifs: () => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onDismiss: (notif: Notif) => void;
  onSelect: (notif: Notif, job?: Job) => void;
  onEmailNotif?: (notif: Notif) => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<NotifTab>("all");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;
  const alertCount = notifications.filter((n) => n.kind === "alert").length;
  const newCount = notifications.filter((n) => n.kind === "new").length;

  const visible = notifications.filter((n) => {
    if (tab === "unread") return !readIds.includes(n.id);
    if (tab === "alert") return n.kind === "alert";
    if (tab === "new") return n.kind === "new";
    return true;
  });

  return (
    <div
      className="backdrop-in fixed inset-0 z-50 flex justify-end bg-black/25 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Notifications"
        onClick={(e) => e.stopPropagation()}
        className="drawer-in flex h-dvh w-full max-w-md flex-col border-l border-[var(--line)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] shadow-2xl"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--line)] px-5">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold text-[var(--ink)]">Notifications</h2>
            {unreadCount > 0 && (
              <span className="font-mono text-[12px] text-[var(--faint)] tabular-nums">
                {unreadCount} unread
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onClick={onMarkAllRead}>
                Mark read
              </Button>
            )}
            {onToggleSound && (
              <IconButton
                label={soundEnabled ? "Mute notification sound" : "Unmute notification sound"}
                bordered={false}
                onClick={onToggleSound}
              >
                {soundEnabled ? <VolumeIcon size="sm" /> : <VolumeOffIcon size="sm" />}
              </IconButton>
            )}
            {notifications.length > 0 && (
              <IconButton label="Clear all notifications" bordered={false} onClick={onClearAll}>
                <TrashIcon size="sm" />
              </IconButton>
            )}
            <IconButton label="Close notifications" bordered={false} onClick={onClose}>
              <CloseIcon size="md" />
            </IconButton>
          </div>
        </div>

        {/* Desktop Notification opt-in bar */}
        {browserPermission === "default" && (
          <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--surface-subtle)]/70 px-5 py-3">
            <p className="text-[12px] leading-snug text-[var(--muted)]">
              Enable desktop notifications for new remote matches.
            </p>
            <Button variant="secondary" size="sm" onClick={onEnableBrowserNotifs}>
              Enable
            </Button>
          </div>
        )}

        {/* Filter tabs */}
        <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--line)] px-4 py-2" role="tablist">
          {(
            [
              { id: "all", label: "All", count: notifications.length },
              { id: "unread", label: "Unread", count: unreadCount },
              { id: "alert", label: "Alerts", count: alertCount },
              { id: "new", label: "New", count: newCount },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`flex h-7 items-center gap-1 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--ink)] text-white"
                    : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                }`}
              >
                <span>{item.label}</span>
                {item.count > 0 && (
                  <span className={`font-mono text-[10px] tabular-nums ${active ? "text-white/75" : "text-[var(--faint)]"}`}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto">
          {visible.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--faint)]">
                <BellIcon size="md" />
              </div>
              <p className="text-[14px] font-medium text-[var(--ink)]">
                {tab === "all" ? "All caught up" : `No ${tab} notifications`}
              </p>
              <p className="mt-1 text-[13px] text-[var(--faint)]">
                Create a keyword alert or watch a role to receive matching updates here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {visible.map((n, idx) => {
                const isRead = readIds.includes(n.id);
                return (
                  <li
                    key={n.id}
                    style={{ "--stagger": `${Math.min(idx, 10) * 28}ms` } as CSSProperties}
                    className={`item-enter group flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--surface-subtle)]/70 ${
                      isRead ? "opacity-70" : "bg-[var(--surface)]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelect(n, n.matchedJobs?.[0])}
                      className="flex w-full items-start gap-3 text-left"
                    >
                      <PlatformMark platform={n.platform} size={30} className="mt-0.5" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start gap-1.5">
                          <span className="min-w-0 flex-1 text-[13px] font-semibold leading-snug text-[var(--ink)] [overflow-wrap:anywhere]">
                            {n.title}
                          </span>
                          {!isRead && (
                            <span
                              aria-label="Unread"
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ink)]"
                            />
                          )}
                        </span>
                        <span className="mt-0.5 block text-[12px] text-[var(--muted)]">
                          {n.company} · {n.platform} · <span className="font-mono tabular-nums">{n.when}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--faint)]">
                          {isRead && <CheckIcon size="xs" />}
                          <span>{n.reason}</span>
                        </span>
                      </span>
                    </button>
                    {n.matchedJobs && n.matchedJobs.length > 1 && (
                      <div className="ml-10 mt-2 space-y-1 border-l-2 border-[var(--line)] pl-3">
                        {n.matchedJobs.map((job) => (
                          <button key={job.id} type="button" onClick={() => onSelect(n, job)} className="block w-full text-left text-[12px] text-[var(--ink)] hover:underline">
                            {job.title} · {job.company}
                          </button>
                        ))}
                      </div>
                    )}
                    </div>

                    <div className="mt-0.5 flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                      {onEmailNotif && (
                        <button
                          type="button"
                          aria-label={`Email preview for ${n.title}`}
                          onClick={() => onEmailNotif(n)}
                          className="rounded p-1 text-[var(--faint)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                        >
                          <MailIcon size="xs" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Dismiss ${n.title}`}
                        onClick={() => onDismiss(n)}
                        className="rounded p-1 text-[var(--faint)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                      >
                        <CloseIcon size="xs" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
