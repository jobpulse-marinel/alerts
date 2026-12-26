import type { SVGProps } from "react";
import { PLATFORM_META } from "../lib/types";

export type IconSize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_MAP: Record<IconSize, number> = {
  xs: 13,
  sm: 15,
  md: 17,
  lg: 20,
  xl: 24,
};

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "width" | "height"> {
  size?: IconSize | number;
  strokeWidth?: number;
}

function SvgBase({
  size = "md",
  strokeWidth = 1.6,
  className = "",
  children,
  ...props
}: IconProps) {
  const px = typeof size === "number" ? size : SIZE_MAP[size];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={px}
      height={px}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={props["aria-label"] ? undefined : true}
      className={`shrink-0 ${className}`}
      {...props}
    >
      {children}
    </svg>
  );
}

/* ---------- Repo SVG Asset Maps ---------- */
export const PLATFORM_LOGO_PATHS: Record<string, string> = {
  // Live remote-only APIs (8)
  "Remote OK": "/logos/remote-ok.svg",
  "Jobicy": "/logos/jobicy.svg",
  "We Work Remotely": "/logos/we-work-remotely.svg",
  "Remotive": "/logos/remotive.svg",
  "Arbeitnow": "/logos/arbeitnow.svg",
  "Working Nomads": "/logos/working-nomads.svg",
  "Himalayas": "/logos/himalayas.svg",
  "NoDesk": "/logos/nodesk.svg",
  // External job boards (15)
  "LinkedIn": "/logos/linkedin.svg",
  "Indeed": "/logos/indeed.svg",
  "JobStreet": "/logos/jobstreet.svg",
  "Glassdoor": "/logos/glassdoor.svg",
  "Wellfound": "/logos/wellfound.svg",
  "Upwork": "/logos/upwork.svg",
  "OnlineJobs.ph": "/logos/onlinejobs-ph.svg",
  "Kalibrr": "/logos/kalibrr.svg",
  "Bossjob": "/logos/bossjob.svg",
  "Google Jobs": "/logos/google-jobs.svg",
  "PhilJobNet": "/logos/philjobnet.svg",
  "WorkAbroad.ph": "/logos/workabroad-ph.svg",
  "Jora": "/logos/jora.svg",
  "Careerjet": "/logos/careerjet.svg",
  "Monster": "/logos/monster.svg",
};

export const UI_ICON_PATHS: Record<string, string> = {
  dashboard: "/icons/dashboard.svg",
  feed: "/icons/feed.svg",
  bookmark: "/icons/bookmark.svg",
  bell: "/icons/bell.svg",
  globe: "/icons/globe.svg",
  settings: "/icons/settings.svg",
  search: "/icons/search.svg",
  refresh: "/icons/refresh.svg",
  plus: "/icons/plus.svg",
  edit: "/icons/edit.svg",
  copy: "/icons/copy.svg",
  close: "/icons/close.svg",
  check: "/icons/check.svg",
  "check-circle": "/icons/check-circle.svg",
  trash: "/icons/trash.svg",
  pause: "/icons/pause.svg",
  play: "/icons/play.svg",
  "arrow-up-right": "/icons/arrow-up-right.svg",
  "chevron-down": "/icons/chevron-down.svg",
  logout: "/icons/logout.svg",
  download: "/icons/download.svg",
  alert: "/icons/alert.svg",
  "map-pin": "/icons/map-pin.svg",
  clock: "/icons/clock.svg",
  briefcase: "/icons/briefcase.svg",
  list: "/icons/list.svg",
  timeline: "/icons/timeline.svg",
  mail: "/icons/mail.svg",
  volume: "/icons/volume.svg",
  "volume-off": "/icons/volume-off.svg",
  eye: "/icons/eye.svg",
  "eye-off": "/icons/eye-off.svg",
  user: "/icons/user.svg",
};

/* ---------- Brand Mark ---------- */
export function BrandMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <img
      src="/brand/jobpulse-mark.svg"
      width={size}
      height={size}
      alt="JobPulse"
      draggable={false}
      className={`shrink-0 select-none ${className}`}
    />
  );
}

/* ---------- Platform & Job Board Logos (served from /public/logos/*.svg) ---------- */
export function PlatformMark({
  platform,
  size = 32,
  className = "",
  mono = false,
}: {
  platform: string;
  size?: number;
  className?: string;
  mono?: boolean;
}) {
  const logoSrc = PLATFORM_LOGO_PATHS[platform];

  if (logoSrc) {
    return (
      <img
        src={logoSrc}
        width={size}
        height={size}
        alt={`${platform} logo`}
        title={platform}
        loading="lazy"
        decoding="async"
        draggable={false}
        className={`shrink-0 select-none rounded-lg ${mono ? "grayscale opacity-85" : ""} ${className}`}
      />
    );
  }

  const meta = PLATFORM_META[platform];
  return (
    <span
      title={platform}
      aria-label={`${platform} logo`}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border font-mono text-[11px] font-semibold uppercase tracking-tight ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: mono ? "var(--surface-subtle)" : meta?.soft ?? "var(--surface-subtle)",
        color: mono ? "var(--ink)" : meta?.accent ?? "var(--ink)",
        borderColor: mono ? "var(--line)" : "rgba(0,0,0,0.06)",
      }}
    >
      {platform.slice(0, 2)}
    </span>
  );
}

/* ---------- Navigation Icons ---------- */
export function DashboardIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </SvgBase>
  );
}

export function FeedIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M3.5 12h3.5l2.2-6 4 12 2.3-6h5" />
    </SvgBase>
  );
}

export function BookmarkIcon({ filled, ...props }: IconProps & { filled?: boolean }) {
  return (
    <SvgBase {...props}>
      <path
        d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V20l-5.5-3.4L6.5 20V4.5Z"
        fill={filled ? "currentColor" : "none"}
      />
    </SvgBase>
  );
}

export function BellIcon({ filled, ...props }: IconProps & { filled?: boolean }) {
  return (
    <SvgBase {...props}>
      <path
        d="M6 16.5h12l-1.5-2.2V10a4.5 4.5 0 0 0-9 0v4.3L6 16.5Z"
        fill={filled ? "currentColor" : "none"}
      />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </SvgBase>
  );
}

export function GlobeIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.8 12h16.4" />
      <path d="M12 3.5c2.6 2.3 3.9 5.3 3.9 8.5s-1.3 6.2-3.9 8.5c-2.6-2.3-3.9-5.3-3.9-8.5s1.3-6.2 3.9-8.5Z" />
    </SvgBase>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
      <circle cx="9" cy="7" r="2" fill="var(--surface)" />
      <circle cx="15.5" cy="12" r="2" fill="var(--surface)" />
      <circle cx="10.5" cy="17" r="2" fill="var(--surface)" />
    </SvgBase>
  );
}

/* ---------- Action & Affordance Icons ---------- */
export function SearchIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </SvgBase>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9" />
      <path d="M19.5 4.5V9H15" />
    </SvgBase>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 5v14M5 12h14" />
    </SvgBase>
  );
}

export function EditIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M14.5 5.5 18.5 9.5 9 19H5v-4l9.5-9.5Z" />
      <path d="m12.8 7.2 4 4" />
    </SvgBase>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
    </SvgBase>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />
    </SvgBase>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </SvgBase>
  );
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.6 12.2 2.3 2.3 4.6-4.8" />
    </SvgBase>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M4.5 7h15" />
      <path d="M9.5 4.5h5a1 1 0 0 1 1 1V7h-7V5.5a1 1 0 0 1 1-1Z" />
      <path d="M7 7l.8 11.5a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4L17 7" />
      <path d="M10.5 11v5M13.5 11v5" />
    </SvgBase>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="6.5" y="5" width="3.5" height="14" rx="1" />
      <rect x="14" y="5" width="3.5" height="14" rx="1" />
    </SvgBase>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M7 5.5v13l11-6.5L7 5.5Z" />
    </SvgBase>
  );
}

export function ArrowUpRightIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M7.5 16.5 16.5 7.5" />
      <path d="M9.5 7.5h7v7" />
    </SvgBase>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="m7 9.5 5 5 5-5" />
    </SvgBase>
  );
}

export function LogOutIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M10 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h4" />
      <path d="M15 8l4.5 4-4.5 4" />
      <path d="M19 12H9.5" />
    </SvgBase>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 4.5v10" />
      <path d="m8 10.8 4 4 4-4" />
      <path d="M5 19h14" />
    </SvgBase>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8.2v4.3" />
      <circle cx="12" cy="15.8" r="0.7" fill="currentColor" stroke="none" />
    </SvgBase>
  );
}

export function MapPinIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 20.5s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
      <circle cx="12" cy="10.5" r="2.2" />
    </SvgBase>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v4.8l3.2 1.9" />
    </SvgBase>
  );
}

export function BriefcaseIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="3.5" y="7.5" width="17" height="11.5" rx="2" />
      <path d="M8.5 7.5V6a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 6v1.5" />
      <path d="M3.5 12h17" />
    </SvgBase>
  );
}

export function ListIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11" />
      <circle cx="4.8" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="4.8" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="4.8" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
    </SvgBase>
  );
}

export function TimelineIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M6.5 4.5v15" />
      <circle cx="6.5" cy="7.5" r="2" fill="var(--surface)" />
      <circle cx="6.5" cy="16" r="2" fill="var(--surface)" />
      <path d="M11.5 7.5h8M11.5 16h6" />
    </SvgBase>
  );
}

export function MailIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="m4.2 6.8 7.8 5.7 7.8-5.7" />
    </SvgBase>
  );
}

export function VolumeIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M11 5.5 6.5 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2.5L11 18.5v-13Z" />
      <path d="M15.2 9.2a4 4 0 0 1 0 5.6" />
      <path d="M18 6.8a7.5 7.5 0 0 1 0 10.4" />
    </SvgBase>
  );
}

export function VolumeOffIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M11 5.5 6.5 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2.5L11 18.5v-13Z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </SvgBase>
  );
}

export function EyeIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.75" />
    </SvgBase>
  );
}

export function EyeOffIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M10.5 6A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17.2 17.2 0 0 1-2.5 3.4" />
      <path d="M14.2 14.2a3 3 0 0 1-4.4-4.1" />
      <path d="M6.3 6.8A16.5 16.5 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.8 0 3.4-.5 4.8-1.3" />
      <path d="m4 4 16 16" />
    </SvgBase>
  );
}

export function UserIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5a7 7 0 0 1 14 0" />
    </SvgBase>
  );
}

