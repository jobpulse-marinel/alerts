import { DEFAULT_PREFS, type AlertItem, type Job, type Prefs, type SavedEntry } from "./types";

const STORAGE_KEYS = {
  saved: "jobpulse:saved:v1",
  alerts: "jobpulse:alerts:v1",
  prefs: "jobpulse:prefs:v1",
  seenJobs: "jobpulse:seen-jobs:v1",
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadLocalSaved(): Record<string, SavedEntry> {
  return readJson<Record<string, SavedEntry>>(STORAGE_KEYS.saved, {});
}

export function saveLocalSaved(map: Record<string, SavedEntry>) {
  writeJson(STORAGE_KEYS.saved, map);
}

export function loadLocalAlerts(): AlertItem[] {
  return readJson<AlertItem[]>(STORAGE_KEYS.alerts, []);
}

export function saveLocalAlerts(items: AlertItem[]) {
  writeJson(STORAGE_KEYS.alerts, items);
}

export function loadLocalPrefs(): Prefs {
  const stored = readJson<Partial<Prefs>>(STORAGE_KEYS.prefs, {});
  return { ...DEFAULT_PREFS, ...stored };
}

export function saveLocalPrefs(prefs: Prefs) {
  writeJson(STORAGE_KEYS.prefs, prefs);
}

export function loadSeenJobIds(): Set<string> {
  const list = readJson<string[]>(STORAGE_KEYS.seenJobs, []);
  return new Set(Array.isArray(list) ? list : []);
}

export function saveSeenJobIds(ids: string[]) {
  // Keep capped so localStorage stays lean
  writeJson(STORAGE_KEYS.seenJobs, ids.slice(0, 1200));
}

export function clearLocalData() {
  try {
    window.localStorage.removeItem(STORAGE_KEYS.saved);
    window.localStorage.removeItem(STORAGE_KEYS.alerts);
    window.localStorage.removeItem(STORAGE_KEYS.prefs);
    window.localStorage.removeItem(STORAGE_KEYS.seenJobs);
  } catch {
    // Ignore
  }
}

/* ---------- Browser Notification API helpers ---------- */
export function getBrowserNotifPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

export async function requestBrowserNotifPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof window === "undefined" || typeof Notification === "undefined") return "unsupported";
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}

export function sendBrowserNotification(title: string, body: string, onClick?: () => void) {
  if (getBrowserNotifPermission() !== "granted") return;
  try {
    const n = new Notification(title, {
      body,
      icon: "/favicon.svg",
      tag: `jobpulse-${Date.now()}`,
    });
    if (onClick) {
      n.onclick = () => {
        window.focus();
        onClick();
        n.close();
      };
    }
  } catch {
    // Ignore in restricted iframe contexts
  }
}

/* ---------- Optional Remote Records API ---------- */
export async function remoteRecordsApi(action: string, args: Record<string, unknown>) {
  const endpoint = import.meta.env.VITE_API_BASE_URL;
  if (!endpoint) return null;
  const res = await fetch(`${endpoint.replace(/\/$/, "")}/actions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args }),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    throw new Error(`Request failed (HTTP ${res.status})`);
  }
  if (!res.ok || json?.error) {
    throw new Error(String(json?.error ?? json?.message ?? `Request failed (HTTP ${res.status})`));
  }
  return json?.data ?? null;
}

export function hasRemoteRecordsApi(): boolean {
  return Boolean(import.meta.env.VITE_API_BASE_URL);
}

/* ---------- Exports ---------- */
export function exportSavedAsCsv(entries: SavedEntry[], appliedIds: string[]) {
  const applied = new Set(appliedIds);
  const escape = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [
    ["Title", "Company", "Platform", "Category", "Type", "Location", "Salary", "Applied", "Saved At", "Apply URL"],
    ...entries.map(({ job, savedAt }) => [
      job.title,
      job.company,
      job.platform,
      job.category,
      job.type,
      job.location,
      job.salary,
      applied.has(job.id) ? "Yes" : "No",
      savedAt,
      job.applyUrl,
    ]),
  ];
  const csv = rows.map((row) => row.map(escape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `jobpulse-saved-jobs-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportWorkspaceJson(saved: Record<string, SavedEntry>, alerts: AlertItem[], prefs: Prefs) {
  const payload = {
    exportedAt: new Date().toISOString(),
    savedJobs: Object.values(saved),
    alerts,
    preferences: prefs,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `jobpulse-export-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
