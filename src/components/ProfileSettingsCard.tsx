import { useEffect, useState, type FormEvent } from "react";
import { CheckIcon, LogOutIcon, UserIcon } from "./Icons";
import { Button } from "./ui";

export function getInitials(name: string, email: string): string {
  const source = name.trim() || email.split("@")[0]?.trim() || "";
  if (!source) return "";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function formatExpiry(unixSeconds: number | null): string | null {
  if (!unixSeconds) return null;
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export interface ProfileSettingsCardProps {
  accountEmail: string;
  sessionExpiresAt: number | null;
  profileName: string;
  profileRole: string;
  profileLocation: string;
  onSaveProfile: (next: { profileName: string; profileRole: string; profileLocation: string }) => void;
  onSignOutClick: () => void;
}

export function ProfileSettingsCard({
  accountEmail,
  sessionExpiresAt,
  profileName,
  profileRole,
  profileLocation,
  onSaveProfile,
  onSignOutClick,
}: ProfileSettingsCardProps) {
  const [name, setName] = useState(profileName);
  const [role, setRole] = useState(profileRole);
  const [location, setLocation] = useState(profileLocation);

  useEffect(() => {
    setName(profileName);
    setRole(profileRole);
    setLocation(profileLocation);
  }, [profileName, profileRole, profileLocation]);

  const dirty =
    name.trim() !== profileName.trim() ||
    role.trim() !== profileRole.trim() ||
    location.trim() !== profileLocation.trim();

  const initials = getInitials(name || profileName, accountEmail);
  const displayTitle = profileName.trim() || accountEmail.split("@")[0] || "Your profile";
  const expiryLabel = formatExpiry(sessionExpiresAt);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty) return;
    onSaveProfile({
      profileName: name.trim().slice(0, 80),
      profileRole: role.trim().slice(0, 80),
      profileLocation: location.trim().slice(0, 80),
    });
  }

  return (
    <section
      aria-label="Profile and account"
      className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]"
    >
      {/* Profile header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-mono text-[13px] font-medium text-white">
            {initials ? initials : <UserIcon size="md" />}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold text-[var(--ink)]">
              {displayTitle}
            </h2>
            <p className="truncate text-[12px] text-[var(--faint)]">
              {accountEmail || (profileRole.trim() ? profileRole.trim() : "Personal workspace")}
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-2 text-[12px] font-medium text-[var(--muted)]">
          <span aria-hidden="true" className="live-dot" />
          Signed in
        </span>
      </div>

      {/* Editable profile fields */}
      <form className="space-y-4 px-5 py-4" onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-[12px] font-medium text-[var(--muted)]">
            Display name
            <input
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="mt-1.5 h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-[13px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--faint)] focus:border-[var(--ink)] focus:bg-[var(--surface)]"
            />
          </label>

          <label className="block text-[12px] font-medium text-[var(--muted)]">
            Account email
            <input
              type="email"
              value={accountEmail}
              readOnly
              placeholder="Sign in to link an email"
              className="mt-1.5 h-9 w-full cursor-default rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)]/70 px-3 text-[13px] text-[var(--muted)] outline-none placeholder:text-[var(--faint)]"
            />
          </label>

          <label className="block text-[12px] font-medium text-[var(--muted)]">
            Role or focus
            <input
              type="text"
              maxLength={80}
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Software Engineer"
              className="mt-1.5 h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-[13px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--faint)] focus:border-[var(--ink)] focus:bg-[var(--surface)]"
            />
          </label>

          <label className="block text-[12px] font-medium text-[var(--muted)]">
            Location or timezone
            <input
              type="text"
              maxLength={80}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Manila, GMT+8"
              className="mt-1.5 h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-[13px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--faint)] focus:border-[var(--ink)] focus:bg-[var(--surface)]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {dirty && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setName(profileName);
                setRole(profileRole);
                setLocation(profileLocation);
              }}
            >
              Discard
            </Button>
          )}
          <Button type="submit" variant="primary" size="sm" disabled={!dirty}>
            <CheckIcon size="xs" />
            Save profile
          </Button>
        </div>
      </form>

      {/* Session & Sign out */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h3 className="text-[14px] font-semibold text-[var(--ink)]">Session</h3>
          <p className="mt-0.5 text-[12px] text-[var(--faint)]">
            {expiryLabel
              ? `Signed in on this browser · ends around ${expiryLabel}.`
              : "Signed in on this browser."}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onSignOutClick}>
          <LogOutIcon size="xs" />
          Sign out
        </Button>
      </div>
    </section>
  );
}
