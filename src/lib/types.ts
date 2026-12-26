export type Job = {
  id: string;
  title: string;
  company: string;
  platform: string;
  location: string;
  remote: boolean;
  type: string;
  salary: string;
  salarySort: number;
  postedMins: number;
  match: number;
  tags: string[];
  desc: string;
  category: string;
  applyUrl: string;
  sourceUrl: string;
  postedAt: string | null;
};

export type AlertItem = {
  id: string;
  recordId?: string;
  keyword: string;
  category: string;
  platform: string;
  jobType?: string;
  minSalary?: number;
  frequency: "Instant" | "Daily" | "Weekly" | string;
  deliveryMode?: "per_posting" | "digest";
  inAppEnabled?: boolean;
  emailEnabled?: boolean;
  desktopEnabled?: boolean;
  paused: boolean;
  createdAt?: string;
};

export type Notif = {
  id: string;
  jobId: string;
  alertId?: string;
  matchedJobs?: Job[];
  title: string;
  company: string;
  platform: string;
  when: string;
  reason: string;
  kind: "alert" | "watched" | "new";
};

export type SourceStatus = {
  name: string;
  status: string;
  count: number;
  endpoint?: string;
  latencyMs?: number;
  error?: string;
};

export type Prefs = {
  platformsOff: string[];
  bellIds: string[];
  readIds: string[];
  dismissedNotifIds: string[];
  appliedIds: string[];
  push: boolean;
  browserNotifs: boolean;
  soundEnabled: boolean;
  soundTone: "chime" | "ping" | "pulse";
  soundVolume: number;
  digest: boolean;
  defaultRemoteOnly: boolean;
  defaultSort: "newest" | "salary";
  minMatch: number;
  aboveOnly: boolean;
  profileName: string;
  profileRole: string;
  profileLocation: string;
};

export type SavedEntry = {
  recordId: string;
  savedAt: string;
  job: Job;
};

export type View = "dashboard" | "live" | "saved" | "alerts" | "platforms" | "settings";

export const CATEGORIES = [
  "All",
  "Technology",
  "Data & Analytics",
  "Customer Support",
  "Digital Marketing",
  "Affiliate Marketing",
  "Email Marketing",
  "SEO",
  "Social Media",
  "Paid Ads / PPC",
  "Content Marketing",
  "CRM / Automation",
  "Influencer Marketing",
  "Sales",
  "Administration & Operations",
  "Human Resources",
  "Finance",
  "Design",
  "Writing",
  "Legal",
  "Education",
  "Healthcare",
  "Other",
];

export const PLATFORMS = [
  "Remote OK",
  "Jobicy",
  "We Work Remotely",
  "Remotive",
  "Arbeitnow",
  "Working Nomads",
  "Himalayas",
  "NoDesk",
] as const;

export const PLATFORM_META: Record<
  string,
  { endpoint: string; format: "JSON" | "RSS"; site: string; accent: string; soft: string; description: string }
> = {
  "Remote OK": {
    endpoint: "https://remoteok.com/api",
    format: "JSON",
    site: "https://remoteok.com",
    accent: "#DC2626",
    soft: "#FEF2F2",
    description: "Global remote tech, product, design, and marketing roles.",
  },
  "Jobicy": {
    endpoint: "https://jobicy.com/api/jobs?count=100",
    format: "JSON",
    site: "https://jobicy.com",
    accent: "#4F46E5",
    soft: "#EEF2FF",
    description: "Curated remote roles with salary and region tags.",
  },
  "We Work Remotely": {
    endpoint: "https://weworkremotely.com/remote-jobs.rss",
    format: "RSS",
    site: "https://weworkremotely.com",
    accent: "#18181B",
    soft: "#F4F4F5",
    description: "Largest remote-first community job board.",
  },
  "Remotive": {
    endpoint: "https://remotive.com/api/remote-jobs?limit=100",
    format: "JSON",
    site: "https://remotive.com",
    accent: "#D97706",
    soft: "#FFFBEB",
    description: "Vetted remote startup positions across engineering and ops.",
  },
  "Arbeitnow": {
    endpoint: "https://www.arbeitnow.com/api/job-board-api",
    format: "JSON",
    site: "https://www.arbeitnow.com",
    accent: "#0D9488",
    soft: "#F0FDFA",
    description: "European and global listings filtered strictly to remote.",
  },
  "Working Nomads": {
    endpoint: "https://www.workingnomads.com/api/exposed_jobs/",
    format: "JSON",
    site: "https://www.workingnomads.com",
    accent: "#0284C7",
    soft: "#F0F9FF",
    description: "Remote listings curated for distributed digital professionals.",
  },
  "Himalayas": {
    endpoint: "https://himalayas.app/jobs/api?limit=50",
    format: "JSON",
    site: "https://himalayas.app",
    accent: "#6D28D9",
    soft: "#F5F3FF",
    description: "Remote companies with timezone and salary transparency.",
  },
  "NoDesk": {
    endpoint: "https://nodesk.co/remote-jobs/index.xml",
    format: "RSS",
    site: "https://nodesk.co/remote-jobs/",
    accent: "#2563EB",
    soft: "#EFF6FF",
    description: "Editorial selection of remote-only roles from distributed teams.",
  },
};

export const TYPES = ["All types", "Full-time", "Part-time", "Contract", "Freelance", "Internship"] as const;

export const SOURCE_HOSTS: Record<string, string[]> = {
  "Remote OK": ["remoteok.com", "www.remoteok.com"],
  "Jobicy": ["jobicy.com", "www.jobicy.com"],
  "We Work Remotely": ["weworkremotely.com", "www.weworkremotely.com"],
  "Remotive": ["remotive.com", "www.remotive.com", "remotive.io"],
  "Arbeitnow": ["arbeitnow.com", "www.arbeitnow.com"],
  "Working Nomads": ["workingnomads.com", "www.workingnomads.com"],
  "Himalayas": ["himalayas.app", "www.himalayas.app"],
  "NoDesk": ["nodesk.co", "www.nodesk.co"],
};

export const EXTERNAL_JOB_BOARDS: { name: string; region: string; url: (q: string) => string }[] = [
  { name: "LinkedIn", region: "Global · Remote", url: (q) => `https://www.linkedin.com/jobs/search/?f_WT=2&keywords=${encodeURIComponent(q)}` },
  { name: "Indeed", region: "Philippines · Remote", url: (q) => `https://ph.indeed.com/jobs?q=${encodeURIComponent(q + " remote")}` },
  { name: "JobStreet", region: "Philippines · Remote", url: (q) => `https://ph.jobstreet.com/jobs?keywords=${encodeURIComponent(q + " remote")}` },
  { name: "Glassdoor", region: "Global · Remote", url: (q) => `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${encodeURIComponent(q + " remote")}` },
  { name: "Wellfound", region: "Startups · Remote", url: (q) => `https://wellfound.com/jobs${q ? `?query=${encodeURIComponent(q)}` : ""}` },
  { name: "Upwork", region: "Freelance · Remote", url: (q) => `https://www.upwork.com/nx/search/jobs/?q=${encodeURIComponent(q)}` },
  { name: "OnlineJobs.ph", region: "Philippines · Remote", url: (q) => `https://www.onlinejobs.ph/jobseekers/jobsearch?jobkeyword=${encodeURIComponent(q)}` },
  { name: "Kalibrr", region: "Philippines", url: () => "https://www.kalibrr.com/" },
  { name: "Bossjob", region: "Philippines", url: (q) => `https://bossjob.ph/en-us/jobs-hiring?keyword=${encodeURIComponent(q)}` },
  { name: "Google Jobs", region: "Global · Remote", url: (q) => `https://www.google.com/search?q=${encodeURIComponent(`${q} remote jobs`)}` },
  { name: "Remote OK", region: "Remote Feed", url: (q) => `https://remoteok.com/remote-${encodeURIComponent(q.toLowerCase().replace(/\s+/g, "-"))}-jobs` },
  { name: "Jobicy", region: "Remote Feed", url: (q) => `https://jobicy.com/jobs?search=${encodeURIComponent(q)}` },
  { name: "We Work Remotely", region: "Remote Feed", url: () => "https://weworkremotely.com/remote-jobs" },
  { name: "PhilJobNet", region: "Philippines", url: () => "https://philjobnet.gov.ph/" },
  { name: "WorkAbroad.ph", region: "Philippines", url: () => "https://www.workabroad.ph/" },
  { name: "Jora", region: "Philippines · Remote", url: (q) => `https://ph.jora.com/j?sp=search&q=${encodeURIComponent(q + " remote")}` },
  { name: "Careerjet", region: "Philippines · Remote", url: (q) => `https://www.careerjet.ph/search/jobs?s=${encodeURIComponent(q + " remote")}` },
  { name: "Monster", region: "Global · Remote", url: (q) => `https://www.monster.com/jobs/search?q=${encodeURIComponent(q + " remote")}` },
];

export const SUGGESTED_ALERTS = [
  { keyword: "React", category: "Technology" },
  { keyword: "Customer Support", category: "Customer Support" },
  { keyword: "Marketing", category: "Digital Marketing" },
  { keyword: "Data", category: "Data & Analytics" },
  { keyword: "Design", category: "Design" },
  { keyword: "SEO", category: "SEO" },
];

export const DEFAULT_PREFS: Prefs = {
  platformsOff: [],
  bellIds: [],
  readIds: [],
  dismissedNotifIds: [],
  appliedIds: [],
  push: true,
  browserNotifs: false,
  soundEnabled: true,
  soundTone: "chime",
  soundVolume: 65,
  digest: true,
  defaultRemoteOnly: true,
  defaultSort: "newest",
  minMatch: 85,
  aboveOnly: false,
  profileName: "",
  profileRole: "",
  profileLocation: "",
};

export function postedLabel(mins: number): string {
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`;
  const days = Math.round(mins / 1440);
  return `${days}d ago`;
}

export function timelineBucket(mins: number): "Last hour" | "Today" | "This week" | "Earlier" {
  if (mins <= 60) return "Last hour";
  if (mins <= 1440) return "Today";
  if (mins <= 1440 * 7) return "This week";
  return "Earlier";
}

export function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function safeExternalUrl(url: string, platform: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    const allowed = SOURCE_HOSTS[platform];
    if (allowed && !allowed.includes(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function jobMatchesAlert(job: Job, alert: AlertItem): boolean {
  if (alert.platform !== "All Platforms" && job.platform !== alert.platform) return false;
  if (alert.category !== "All" && job.category !== alert.category) return false;
  if (alert.jobType && alert.jobType !== "All types" && job.type !== alert.jobType) return false;
  if (alert.minSalary && alert.minSalary > 0 && job.salarySort < alert.minSalary) return false;
  const kw = alert.keyword.trim().toLowerCase();
  if (!kw) return true;
  const haystack = `${job.title} ${job.company} ${job.category} ${job.tags.join(" ")} ${job.desc}`.toLowerCase();
  return haystack.includes(kw);
}

export function buildNotifications(
  jobs: Job[],
  alerts: AlertItem[],
  prefs: Prefs,
  newJobIds: Set<string>,
): Notif[] {
  const activeAlerts = alerts.filter((a) => !a.paused && a.inAppEnabled !== false);
  const bellCategories = new Set(
    jobs.filter((j) => prefs.bellIds.includes(j.id)).map((j) => j.category),
  );
  const dismissed = new Set(prefs.dismissedNotifIds ?? []);
  const results: Notif[] = [];
  const seen = new Set<string>();
  const matchedByAlert = new Set<string>();

  // 1. Grouped digest notifications for alerts set to "digest"
  for (const alert of activeAlerts) {
    if (alert.deliveryMode !== "digest") continue;
    const matches = jobs.filter((j) => !prefs.platformsOff.includes(j.platform) && jobMatchesAlert(j, alert));
    if (!matches.length) continue;
    const id = `digest:${alert.id}:${matches.length}:${matches[0].id}`;
    matches.forEach((j) => matchedByAlert.add(j.id));
    if (!seen.has(id) && !dismissed.has(id)) {
      seen.add(id);
      const label = alert.keyword.trim() || (alert.category !== "All" ? alert.category : "Remote jobs");
      results.push({
        id,
        jobId: matches[0].id,
        alertId: alert.id,
        matchedJobs: matches.slice(0, 20),
        title: `${matches.length} remote ${matches.length === 1 ? "match" : "matches"} for ${label}`,
        company: `${new Set(matches.map((m) => m.platform)).size} sources`,
        platform: matches[0].platform,
        when: postedLabel(matches[0].postedMins),
        reason: `Digest alert · ${alert.frequency}`,
        kind: "alert",
      });
    }
  }

  // 2. Per-posting notifications for every matching alert rule
  for (const alert of activeAlerts) {
    if (alert.deliveryMode === "digest") continue;
    const matches = jobs.filter((j) => !prefs.platformsOff.includes(j.platform) && jobMatchesAlert(j, alert));
    for (const job of matches.slice(0, 12)) {
      const id = `alert:${alert.id}:${job.id}`;
      matchedByAlert.add(job.id);
      if (!seen.has(id) && !dismissed.has(id)) {
        seen.add(id);
        const label = alert.keyword.trim() || alert.category;
        results.push({
          id,
          jobId: job.id,
          alertId: alert.id,
          matchedJobs: [job],
          title: job.title,
          company: job.company,
          platform: job.platform,
          when: postedLabel(job.postedMins),
          reason: `Alert: ${label}`,
          kind: "alert",
        });
      }
      if (results.length >= 60) break;
    }
    if (results.length >= 60) break;
  }

  // 3. Watched similar roles & newly arrived remote postings
  for (const job of jobs) {
    if (results.length >= 60) break;
    if (prefs.platformsOff.includes(job.platform) || matchedByAlert.has(job.id)) continue;

    if (
      bellCategories.has(job.category) &&
      !prefs.bellIds.includes(job.id) &&
      job.postedMins <= 1440
    ) {
      const id = `similar:${job.id}`;
      if (!seen.has(id) && !dismissed.has(id)) {
        seen.add(id);
        results.push({
          id,
          jobId: job.id,
          matchedJobs: [job],
          title: job.title,
          company: job.company,
          platform: job.platform,
          when: postedLabel(job.postedMins),
          reason: `Similar to watched ${job.category} role`,
          kind: "watched",
        });
      }
      continue;
    }

    if (newJobIds.has(job.id) && job.postedMins <= 1440) {
      const id = `new:${job.id}`;
      if (!seen.has(id) && !dismissed.has(id)) {
        seen.add(id);
        results.push({
          id,
          jobId: job.id,
          matchedJobs: [job],
          title: job.title,
          company: job.company,
          platform: job.platform,
          when: postedLabel(job.postedMins),
          reason: `New remote listing on ${job.platform}`,
          kind: "new",
        });
      }
    }
  }

  return results;
}
