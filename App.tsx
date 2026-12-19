import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Activity, Bell, Bookmark, Briefcase, Check, Clock, Globe, LayoutDashboard,
  LogOut, MapPin, Pause, Play, Plus, Radio, RefreshCw, Search, Settings, Sparkles,
  Trash2, X, Zap,
} from "lucide-react";

/* ---------- types ---------- */
type Job = {
  id: string; title: string; company: string; platform: string; location: string;
  remote: boolean; type: string; salary: string; salarySort: number; postedMins: number;
  match: number; tags: string[]; desc: string; category: string;
  applyUrl: string; sourceUrl: string; postedAt: string | null;
};
type AlertItem = { id: string; recordId?: string; keyword: string; category: string; platform: string; frequency: string; paused: boolean };
type Notif = { id: string; jobId: string; title: string; company: string; platform: string; when: string };
type Prefs = { platformsOff: string[]; bellIds: string[]; readIds: string[]; appliedIds: string[]; push: boolean; digest: boolean; minMatch: number; aboveOnly: boolean };
type View = "dashboard" | "live" | "saved" | "alerts" | "platforms" | "settings";

const CATEGORIES = ["All", "Technology", "Customer Support", "Digital Marketing", "Sales", "Administration & Operations", "Human Resources", "Finance", "Design", "Writing", "Other", "Remote"];
const PLATFORMS = ["Remote OK", "Jobicy", "We Work Remotely"];
const TYPES = ["All types", "Full-time", "Part-time", "Contract", "Freelance", "Internship"];
const PLATFORM_META: Record<string, { color: string; soft: string; fetched: number }> = {
  "Remote OK": { color: "#d94f30", soft: "#fdeee9", fetched: 0 },
  "Jobicy": { color: "#5c63d8", soft: "#eeefff", fetched: 0 },
  "We Work Remotely": { color: "#1d1d1f", soft: "#eeeeef", fetched: 0 },
};
const EXTERNAL_JOB_BOARDS = [
  { name: "LinkedIn", url: (q: string) => `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(q)}` },
  { name: "Indeed", url: (q: string) => `https://ph.indeed.com/jobs?q=${encodeURIComponent(q)}` },
  { name: "JobStreet Philippines", url: (q: string) => `https://ph.jobstreet.com/jobs?keywords=${encodeURIComponent(q)}` },
  { name: "Glassdoor", url: (q: string) => `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${encodeURIComponent(q)}` },
  { name: "Wellfound", url: (q: string) => `https://wellfound.com/jobs${q ? `?query=${encodeURIComponent(q)}` : ""}` },
  { name: "Upwork", url: (q: string) => `https://www.upwork.com/nx/search/jobs/?q=${encodeURIComponent(q)}` },
  { name: "OnlineJobs.ph", url: (q: string) => `https://www.onlinejobs.ph/jobseekers/jobsearch?jobkeyword=${encodeURIComponent(q)}` },
  { name: "Kalibrr", url: (_q: string) => "https://www.kalibrr.com/" },
  { name: "Bossjob Philippines", url: (q: string) => `https://bossjob.ph/en-us/jobs-hiring?keyword=${encodeURIComponent(q)}` },
  { name: "Google Jobs", url: (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q + " jobs")}` },
  { name: "Remote OK", url: (q: string) => `https://remoteok.com/remote-${encodeURIComponent(q.toLowerCase().replace(/\s+/g, "-"))}-jobs` },
  { name: "Jobicy", url: (q: string) => `https://jobicy.com/jobs?search=${encodeURIComponent(q)}` },
  { name: "We Work Remotely", url: (_q: string) => "https://weworkremotely.com/remote-jobs" },
  { name: "PhilJobNet", url: (q: string) => `https://philjobnet.gov.ph/` },
  { name: "WorkAbroad.ph", url: (_q: string) => "https://www.workabroad.ph/" },
  { name: "Jora Philippines", url: (q: string) => `https://ph.jora.com/j?sp=search&q=${encodeURIComponent(q)}` },
  { name: "Careerjet Philippines", url: (q: string) => `https://www.careerjet.ph/search/jobs?s=${encodeURIComponent(q)}` },
  { name: "Monster", url: (q: string) => `https://www.monster.com/jobs/search?q=${encodeURIComponent(q)}` },
];

const INITIAL_JOBS: Job[] = [];

function postedLabel(mins: number) {
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`;
  return `${Math.round(mins / 1440)}d ago`;
}
function nowTime() {
  return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/* ---------- records API ---------- */
async function api(action: string, args: Record<string, unknown>) {
  const endpoint = import.meta.env.VITE_API_BASE_URL;
  if (!endpoint) throw new Error("API endpoint is not configured");
  let res: Response;
  try {
    res = await fetch(`${endpoint.replace(/\/$/, "")}/actions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, args }),
    });
  } catch {
    throw new Error("Network connection failed. Check your connection and try again.");
  }
  let json: any = null;
  try { json = await res.json(); } catch { /* report an actionable error below */ }
  if (!res.ok) {
    const detail = json?.error ?? json?.message;
    throw new Error(typeof detail === "string" ? detail : `Request failed (HTTP ${res.status})`);
  }
  if (json?.error) throw new Error(String(json.error));
  if (!json || !Object.prototype.hasOwnProperty.call(json, "data")) {
    throw new Error("The server returned an unexpected response. Please try again.");
  }
  return json.data;
}

const TURNSTILE_SITE_KEY = "0x4AAAAAAG2MZ2lo10nKXmnQ";
type TurnstileApi = {
  render: (container: HTMLElement, options: {
    sitekey: string; action: string; callback: (token: string) => void;
    "expired-callback": () => void; "error-callback": () => void;
  }) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
};

const DEFAULT_PREFS: Prefs = { platformsOff: [], bellIds: [], readIds: [], appliedIds: [], push: true, digest: true, minMatch: 85, aboveOnly: false };

export default function App() {
  const [view, setView] = useState<View>("dashboard");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [platformFilter, setPlatformFilter] = useState("All Platforms");
  const [typeFilter, setTypeFilter] = useState("All types");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [sort, setSort] = useState("newest");
  const [saved, setSaved] = useState<Record<string, string>>({}); // jobId -> recordId or "local"
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [prefsRecordId, setPrefsRecordId] = useState<string | null>(null);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [selected, setSelected] = useState<Job | null>(null);
  const [liveOn, setLiveOn] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState(nowTime());
  const [toast, setToast] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; confirmLabel: string; destructive?: boolean; onConfirm: () => void | Promise<void> } | null>(null);
  const [confirmationBusy, setConfirmationBusy] = useState(false);
  const [authStatus, setAuthStatus] = useState<"checking" | "signed-out" | "signed-in" | "error">("checking");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileStatus, setTurnstileStatus] = useState<"loading" | "ready" | "error">("loading");
  const turnstileContainer = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetId = useRef<string | null>(null);
  const [fetchLog, setFetchLog] = useState<string[]>([]);
  const [jobsError, setJobsError] = useState("");
  const [sourceStatus, setSourceStatus] = useState<{ name: string; status: string; count: number }[]>([]);
  const [form, setForm] = useState({ keyword: "", category: "All", platform: "All Platforms", frequency: "Instant" });
  const toastTimer = useRef<number | undefined>(undefined);

  function showToast(msg: string) {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 5200);
  }

  function requestConfirmation(options: { title: string; message: string; confirmLabel: string; destructive?: boolean; onConfirm: () => void | Promise<void> }) {
    setConfirmation(options);
  }

  async function runConfirmation() {
    if (!confirmation || confirmationBusy) return;
    setConfirmationBusy(true);
    try {
      await confirmation.onConfirm();
      setConfirmation(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "That action could not be completed. Please try again.");
    } finally {
      setConfirmationBusy(false);
    }
  }

  useEffect(() => {
    if (!confirmation) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !confirmationBusy) setConfirmation(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmation, confirmationBusy]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Login service is unavailable. Check the Cloudflare Pages secrets.");
        const result = await response.json() as { authenticated?: boolean };
        if (active) setAuthStatus(result.authenticated ? "signed-in" : "signed-out");
      })
      .catch(() => {
        if (active) {
          setAuthStatus("error");
          setLoginError("Could not reach the login service. Deploy the Pages Functions and configure the required secrets.");
        }
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (authStatus !== "signed-out") return;
    let cancelled = false;
    const renderWidget = () => {
      if (cancelled || !turnstileContainer.current) return;
      const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (!api) { setTurnstileStatus("error"); setLoginError("Security verification could not load. Refresh and try again."); return; }
      if (turnstileWidgetId.current) api.remove(turnstileWidgetId.current);
      turnstileWidgetId.current = api.render(turnstileContainer.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action: "login",
        callback: (token) => { setTurnstileToken(token); setTurnstileStatus("ready"); },
        "expired-callback": () => setTurnstileToken(""),
        "error-callback": () => { setTurnstileToken(""); setTurnstileStatus("error"); setLoginError("Security verification failed. Please try again."); },
      });
      setTurnstileStatus("ready");
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-jobpulse-turnstile="true"]');
    const script = existing ?? document.createElement("script");
    const onLoad = () => renderWidget();
    const onError = () => { if (!cancelled) { setTurnstileStatus("error"); setLoginError("Security verification could not load. Check your connection and retry."); } };
    if ((window as Window & { turnstile?: TurnstileApi }).turnstile) renderWidget();
    else {
      script.addEventListener("load", onLoad);
      script.addEventListener("error", onError);
      if (!existing) {
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        script.dataset.jobpulseTurnstile = "true";
        document.head.appendChild(script);
      }
    }
    return () => {
      cancelled = true;
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
      const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (turnstileWidgetId.current && api) api.remove(turnstileWidgetId.current);
      turnstileWidgetId.current = null;
      setTurnstileToken("");
    };
  }, [authStatus]);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginBusy) return;
    if (!turnstileToken) { setLoginError("Complete the security verification before signing in."); return; }
    setLoginBusy(true);
    setLoginError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword, turnstileToken }),
      });
      const result = await response.json() as { error?: string; authenticated?: boolean };
      if (!response.ok || !result.authenticated) throw new Error(result.error ?? "Login failed");
      setLoginPassword("");
      setAuthStatus("signed-in");
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Login failed");
      setTurnstileToken("");
      const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (turnstileWidgetId.current && api) api.reset(turnstileWidgetId.current);
    } finally {
      setLoginBusy(false);
    }
  }

  async function signOut() {
    const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    if (!response.ok) throw new Error("Could not sign out. Please try again.");
    setAuthStatus("signed-out");
    setView("dashboard");
    setLoginPassword("");
    setLoginError("");
  }

  /* load saved records */
  useEffect(() => {
    if (authStatus !== "signed-in") return;
    (async () => {
      try {
        const savedRes = await api("records.list", { collection: "saved_jobs" });
        const alertRes = await api("records.list", { collection: "alerts" });
        const prefRes = await api("records.list", { collection: "preferences" });
        const savedMap: Record<string, string> = {};
        const extraJobs: Job[] = [];
        for (const r of savedRes?.records ?? []) {
          if (r.value?.jobId) {
            savedMap[r.value.jobId] = r.id;
            if (r.value.job && !INITIAL_JOBS.some((j) => j.id === r.value.jobId)) extraJobs.push(r.value.job as Job);
          }
        }
        setSaved(savedMap);
        if (extraJobs.length) setJobs((prev) => [...extraJobs, ...prev]);
        setAlerts((alertRes?.records ?? []).map((r: any) => ({
          id: r.id, recordId: r.id, keyword: r.value.keyword ?? "", category: r.value.category ?? "All",
          platform: r.value.platform ?? "All Platforms", frequency: r.value.frequency ?? "Instant", paused: !!r.value.paused,
        })));
        const pref = prefRes?.records?.[0];
        if (pref) { setPrefsRecordId(pref.id); setPrefs({ ...DEFAULT_PREFS, ...pref.value }); }
      } catch {
        // API unavailable in preview: show sample alerts so the workspace is explorable.
        setAlerts([
          { id: "sample-1", keyword: "Klaviyo", category: "Email Marketing", platform: "All Platforms", frequency: "Instant", paused: false },
          { id: "sample-2", keyword: "Affiliate Manager", category: "Affiliate Marketing", platform: "LinkedIn", frequency: "Daily", paused: false },
        ]);
      }
    })();
  }, [authStatus]);

  async function loadJobs(force = false) {
    if (syncing) return;
    setSyncing(true);
    setJobsError("");
    try {
      const response = await fetch(`/api/jobs${force ? "?refresh=1" : ""}`, {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" },
      });
      const result = await response.json() as { jobs?: Job[]; sources?: { name: string; status: string; count: number }[]; error?: string; updatedAt?: string };
      if (!response.ok) throw new Error(result.error || `Job feed request failed (HTTP ${response.status})`);
      const liveJobs = Array.isArray(result.jobs) ? result.jobs.filter((job) =>
        typeof job.applyUrl === "string" && typeof job.sourceUrl === "string"
        && /^https:\/\//i.test(job.applyUrl) && /^https:\/\//i.test(job.sourceUrl)
      ) : [];
      setJobs(liveJobs);
      setSourceStatus(Array.isArray(result.sources) ? result.sources : []);
      setLastSync(result.updatedAt ? new Date(result.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : nowTime());
      setFetchLog((result.sources ?? []).map((source) => `${source.name}: ${source.status === "online" ? `${source.count} live listings` : "temporarily unavailable"}`));
      if (!liveJobs.length) setJobsError("No live listings were returned. Try refreshing or open one of the job boards below.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load live jobs.";
      setJobsError(message);
      showToast(message);
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    if (authStatus !== "signed-in") return;
    void loadJobs();
    if (!liveOn) return;
    const timer = window.setInterval(() => void loadJobs(), 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [authStatus, liveOn]);

  async function persistPrefs(next: Prefs): Promise<boolean> {
    const previous = prefs;
    setPrefs(next);
    try {
      if (prefsRecordId) {
        await api("records.replace", { collection: "preferences", id: prefsRecordId, value: { ...next } });
      } else {
        const rec = await api("records.create", { collection: "preferences", value: { ...next }, idempotency_key: `prefs-${Date.now()}` });
        if (rec?.id) setPrefsRecordId(rec.id);
      }
      return true;
    } catch (error) {
      setPrefs(previous);
      showToast(error instanceof Error ? `Could not save changes: ${error.message}` : "Could not save changes. Please try again.");
      return false;
    }
  }

  async function toggleSave(job: Job): Promise<boolean> {
    const recordId = saved[job.id];
    if (recordId) {
      try {
        if (recordId !== "local") await api("records.delete", { collection: "saved_jobs", id: recordId });
        setSaved((current) => { const next = { ...current }; delete next[job.id]; return next; });
        showToast(`Removed ${job.title} from saved jobs`);
        return true;
      } catch (error) {
        showToast(error instanceof Error ? `Could not remove saved job: ${error.message}` : "Could not remove saved job. Please try again.");
        return false;
      }
      return false;
    }
    try {
      const rec = await api("records.create", { collection: "saved_jobs", value: { jobId: job.id, job }, idempotency_key: `saved-${job.id}-${Date.now()}` });
      setSaved((current) => ({ ...current, [job.id]: rec?.id ?? "local" }));
      showToast(`Saved ${job.title} at ${job.company}`);
      return true;
    } catch (error) {
      setSaved((current) => ({ ...current, [job.id]: "local" }));
      showToast(error instanceof Error ? `Saved for this session only: ${error.message}` : "Saved for this session only; sync failed.");
      return false;
    }
  }

  async function toggleBell(job: Job) {
    const on = prefs.bellIds.includes(job.id);
    const ok = await persistPrefs({ ...prefs, bellIds: on ? prefs.bellIds.filter((x) => x !== job.id) : [...prefs.bellIds, job.id] });
    if (ok) showToast(on ? `Alerts off for ${job.title}` : `You will be notified about similar roles to ${job.title}`);
  }

  async function apply(job: Job) {
    if (prefs.appliedIds.includes(job.id)) { showToast(`Already applied to ${job.title}`); return; }
    const ok = await persistPrefs({ ...prefs, appliedIds: [...prefs.appliedIds, job.id] });
    if (ok) showToast(`Marked as applied: ${job.title} via ${job.platform}`);
  }

  function apply(job: Job) {
    let target: URL;
    try { target = new URL(job.applyUrl); } catch { showToast("The original application link is unavailable."); return; }
    const sourceHosts: Record<string, string[]> = {
      "Remote OK": ["remoteok.com", "www.remoteok.com"],
      "Jobicy": ["jobicy.com", "www.jobicy.com"],
      "We Work Remotely": ["weworkremotely.com", "www.weworkremotely.com"],
    };
    if (target.protocol !== "https:" || !sourceHosts[job.platform]?.includes(target.hostname)) {
      showToast("This listing does not have a verified original source link.");
      return;
    }
    window.open(target.toString(), "_blank", "noopener,noreferrer");
    showToast(`Opened the original ${job.platform} listing. Complete your application on that platform.`);
  }

  function refresh() {
    if (syncing) return;
    void loadJobs(true);
  }

  async function createAlert() {
    if (!form.keyword.trim()) { showToast("Add a keyword for your alert"); return; }
    const item: AlertItem = { id: `alert-${Date.now()}`, keyword: form.keyword.trim(), category: form.category, platform: form.platform, frequency: form.frequency, paused: false };
    setAlerts((prev) => [item, ...prev]);
    setForm({ ...form, keyword: "" });
    showToast(`Alert created for "${item.keyword}" (${item.frequency.toLowerCase()})`);
    try {
      const rec = await api("records.create", {
        collection: "alerts",
        value: { keyword: item.keyword, category: item.category, platform: item.platform, frequency: item.frequency, paused: false },
        idempotency_key: `alert-${item.id}`,
      });
      if (rec?.id) setAlerts((prev) => prev.map((a) => (a.id === item.id ? { ...a, id: rec.id, recordId: rec.id } : a)));
    } catch { /* local only */ }
  }

  async function toggleAlertPause(a: AlertItem) {
    const next = { ...a, paused: !a.paused };
    try {
      if (a.recordId) await api("records.replace", { collection: "alerts", id: a.recordId, value: { keyword: a.keyword, category: a.category, platform: a.platform, frequency: a.frequency, paused: next.paused } });
      setAlerts((prev) => prev.map((x) => (x.id === a.id ? next : x)));
      showToast(next.paused ? `Paused alert "${a.keyword}"` : `Resumed alert "${a.keyword}"`);
    } catch (error) {
      showToast(error instanceof Error ? `Could not update alert: ${error.message}` : "Could not update alert. Please try again.");
    }
  }

  async function deleteAlert(a: AlertItem) {
    if (a.recordId) await api("records.delete", { collection: "alerts", id: a.recordId });
    setAlerts((prev) => prev.filter((x) => x.id !== a.id));
    showToast(`Deleted alert "${a.keyword}"`);
  }

  async function togglePlatform(name: string): Promise<boolean> {
    const off = prefs.platformsOff.includes(name);
    const ok = await persistPrefs({ ...prefs, platformsOff: off ? prefs.platformsOff.filter((x) => x !== name) : [...prefs.platformsOff, name] });
    if (ok) showToast(off ? `${name} reconnected` : `${name} disconnected. Its jobs are hidden.`);
    return ok;
  }

  const unread = notifs.filter((n) => !prefs.readIds.includes(n.id)).length;

  const visibleJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = jobs.filter((j) => {
      if (prefs.platformsOff.includes(j.platform)) return false;
      if (category === "Remote" && !j.remote) return false;
      if (category !== "All" && category !== "Remote" && j.category !== category) return false;
      if (platformFilter !== "All Platforms" && j.platform !== platformFilter) return false;
      if (typeFilter !== "All types" && j.type !== typeFilter) return false;
      if (remoteOnly && !j.remote) return false;
      if (prefs.aboveOnly && j.match < prefs.minMatch) return false;
      if (q && !`${j.title} ${j.company} ${j.tags.join(" ")} ${j.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sort === "salary") return [...list].sort((a, b) => b.salarySort - a.salarySort);
    if (sort === "match") return [...list].sort((a, b) => b.match - a.match);
    return [...list].sort((a, b) => a.postedMins - b.postedMins);
  }, [jobs, search, category, platformFilter, typeFilter, remoteOnly, sort, prefs]);

  const stats = [
    { label: "New Today", value: jobs.filter((j) => j.postedMins < 1440 && !prefs.platformsOff.includes(j.platform)).length },
    { label: "Matching Jobs", value: jobs.filter((j) => j.match >= 85 && !prefs.platformsOff.includes(j.platform)).length },
    { label: "Saved", value: Object.keys(saved).length },
    { label: "Active Alerts", value: alerts.filter((a) => !a.paused).length },
    { label: "Live Job Sources", value: `${sourceStatus.filter((x) => x.status === "online" && !prefs.platformsOff.includes(x.name)).length} / ${PLATFORMS.length}` },
  ];

  const nav: { id: View; label: string; icon: any; badge?: number }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "live", label: "Live Feed", icon: Radio, badge: unread },
    { id: "saved", label: "Saved Jobs", icon: Bookmark, badge: Object.keys(saved).length },
    { id: "alerts", label: "Alerts", icon: Bell, badge: alerts.filter((a) => !a.paused).length },
    { id: "platforms", label: "Platforms / API Sources", icon: Globe },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const headings: Record<View, { title: string; sub: string }> = {
    dashboard: { title: "All Job Opportunities", sub: "Live listings from public job feeds and trusted job boards" },
    live: { title: "Live Feed", sub: "Recently published roles from connected job sources" },
    saved: { title: "Saved Jobs", sub: "Roles you bookmarked from the feed" },
    alerts: { title: "Alerts", sub: "Get notified when a matching role is posted" },
    platforms: { title: "Platforms / API Sources", sub: "Connected job platforms and sync status" },
    settings: { title: "Settings", sub: "Notification and matching preferences" },
  };

  function clearFilters() {
    setSearch(""); setCategory("All"); setPlatformFilter("All Platforms"); setTypeFilter("All types"); setRemoteOnly(false);
  }

  function JobCard({ job }: { job: Job }) {
    const meta = PLATFORM_META[job.platform] ?? { color: "#666666", soft: "#eeeeee", fetched: 0 };
    const isSaved = !!saved[job.id];
    const bellOn = prefs.bellIds.includes(job.id);
    return (
      <article className="rise rounded-3xl bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_rgba(0,0,0,0.04)] ring-1 ring-[var(--line)] transition hover:shadow-[0_2px_4px_rgba(0,0,0,0.05),0_16px_40px_rgba(0,0,0,0.07)]">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-[17px] font-bold" style={{ background: meta.soft, color: meta.color }}>
            {job.company.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <button type="button" onClick={() => setSelected(job)} className="min-w-0 text-left">
                <span className="block text-[17px] font-semibold leading-snug tracking-tight [overflow-wrap:anywhere] hover:text-[var(--accent)]">{job.title}</span>
                <span className="mt-0.5 block text-sm text-[var(--muted)] [overflow-wrap:anywhere]">{job.company}</span>
              </button>
              <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)]">{job.match}% match</span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-[var(--muted)]">
              <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: meta.soft, color: meta.color }}>{job.platform} ↗</a>
              <span className="inline-flex items-center gap-1"><MapPin size={13} />{job.location}</span>
              <span className="inline-flex items-center gap-1"><Briefcase size={13} />{job.type}</span>
              <span className="inline-flex items-center gap-1"><Clock size={13} />{postedLabel(job.postedMins)}</span>
              <span className="font-semibold text-[var(--ink)]">{job.salary}</span>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--muted)]">{job.desc}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {job.tags.map((t) => (
                <button key={t} type="button" onClick={() => setSearch(t)} className="rounded-full bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--muted)] ring-1 ring-[var(--line)] transition hover:text-[var(--accent)]">{t}</button>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {job.applyUrl && <button type="button" onClick={() => apply(job)} className="rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--accent)]">
                Apply now ↗
              </button>}
              <button type="button" onClick={() => isSaved ? requestConfirmation({ title: "Remove saved job?", message: `Remove “${job.title}” at ${job.company} from your saved jobs?`, confirmLabel: "Remove saved job", destructive: true, onConfirm: async () => { if (!(await toggleSave(job))) throw new Error("Could not remove the saved job. Please try again."); } }) : void toggleSave(job)} aria-pressed={isSaved} className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold ring-1 transition ${isSaved ? "bg-[var(--accent-soft)] text-[var(--accent)] ring-transparent" : "text-[var(--ink)] ring-[var(--line)] hover:ring-[var(--accent)]"}`}>
                <Bookmark size={15} fill={isSaved ? "currentColor" : "none"} />{isSaved ? "Saved" : "Save"}
              </button>
              <button type="button" onClick={() => toggleBell(job)} aria-pressed={bellOn} aria-label={`Job alerts for ${job.title}`} className={`inline-flex h-9 w-9 items-center justify-center rounded-full ring-1 transition ${bellOn ? "bg-[var(--accent-soft)] text-[var(--accent)] ring-transparent" : "text-[var(--muted)] ring-[var(--line)] hover:text-[var(--accent)]"}`}>
                <Bell size={16} fill={bellOn ? "currentColor" : "none"} />
              </button>
              <span className="ml-auto hidden text-xs text-[var(--faint)] sm:inline">Fetched via API · {job.platform}</span>
            </div>
          </div>
        </div>
      </article>
    );
  }

  function FilterBar() {
    return (
      <div className="space-y-3">
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" onClick={() => setCategory(c)} className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition ${category === c ? "bg-[var(--ink)] text-white" : "bg-[var(--surface)] text-[var(--muted)] ring-1 ring-[var(--line)] hover:text-[var(--ink)]"}`}>{c}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Platform" value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)} className="rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm font-medium ring-1 ring-[var(--line)] outline-none">
            {["All Platforms", ...PLATFORMS].map((p) => <option key={p}>{p}</option>)}
          </select>
          <select aria-label="Job type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm font-medium ring-1 ring-[var(--line)] outline-none">
            {TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select aria-label="Sort jobs" value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm font-medium ring-1 ring-[var(--line)] outline-none">
            <option value="newest">Sort: Newest</option>
            <option value="salary">Sort: Highest Salary</option>
            <option value="match">Sort: Best Match</option>
          </select>
          <button type="button" onClick={() => setRemoteOnly(!remoteOnly)} aria-pressed={remoteOnly} className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium ring-1 transition ${remoteOnly ? "bg-[var(--accent-soft)] text-[var(--accent)] ring-transparent" : "bg-[var(--surface)] text-[var(--muted)] ring-[var(--line)]"}`}>
            <span className={`h-2 w-2 rounded-full ${remoteOnly ? "bg-[var(--accent)]" : "bg-[var(--line)]"}`} />Remote only
          </button>
          {(search || category !== "All" || platformFilter !== "All Platforms" || typeFilter !== "All types" || remoteOnly) && (
            <button type="button" onClick={clearFilters} className="rounded-full px-3 py-2 text-sm font-medium text-[var(--accent)]">Clear filters</button>
          )}
        </div>
      </div>
    );
  }

  function JobFeed({ list }: { list: Job[] }) {
    if (syncing) {
      return (
        <div className="space-y-3" aria-label="Syncing jobs">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-3xl bg-[var(--surface)] p-5 ring-1 ring-[var(--line)]">
              <div className="flex gap-4"><div className="shimmer h-12 w-12 rounded-2xl" /><div className="flex-1 space-y-2.5"><div className="shimmer h-4 w-2/5 rounded-full" /><div className="shimmer h-3 w-3/5 rounded-full" /><div className="shimmer h-3 w-4/5 rounded-full" /></div></div>
            </div>
          ))}
          <p className="pt-1 text-center text-sm text-[var(--muted)]">Fetching latest roles from connected platforms...</p>
        </div>
      );
    }
    if (!list.length) {
      return (
        <div className="rounded-3xl bg-[var(--surface)] px-6 py-14 text-center ring-1 ring-[var(--line)]">
          <p className="text-[17px] font-semibold">No jobs match these filters</p>
          <button type="button" onClick={clearFilters} className="mt-4 rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-semibold text-white">Clear filters</button>
        </div>
      );
    }
    return <div className="space-y-3">{list.map((j) => <JobCard key={j.id} job={j} />)}</div>;
  }

  const savedList = visibleJobs.filter((j) => saved[j.id]);
  const allSavedList = jobs.filter((j) => saved[j.id] && !prefs.platformsOff.includes(j.platform));

  const authLoading = authStatus === "checking" || loginBusy;

  if (authStatus !== "signed-in") {
    return (
      <main
        className="flex min-h-screen items-center justify-center bg-[#fafafa] px-5 py-12 text-[#171717]"
        style={{ paddingTop: "max(3rem, var(--safe-area-inset-top))", paddingBottom: "max(3rem, env(safe-area-inset-bottom))" }}
      >
        <section className="w-full max-w-[400px]">
          <div className="mb-9 flex items-center justify-center gap-2.5" aria-label="JobPulse">
            <span className={`brand-mark flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#171717] text-white ${authLoading ? "brand-mark-loading" : ""}`} aria-hidden="true">
              <Zap size={19} fill="currentColor" />
            </span>
            <span className={`brand-title text-[21px] font-semibold tracking-[-0.7px] ${authLoading ? "brand-title-loading" : ""}`}>JobPulse</span>
          </div>

          <div className="rounded-2xl border border-[#e5e5e5] bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.035)] sm:p-8">
            {authStatus === "checking" ? (
              <div className="py-5 text-center">
                <span className="login-loader mx-auto mb-3 block" aria-hidden="true" />
                <p className="text-[15px] font-medium text-[#525252]" role="status">Checking your sign-in...</p>
              </div>
            ) : authStatus === "error" ? (
              <div>
                <h1 className="text-[21px] font-semibold tracking-[-0.6px]">Sign-in unavailable</h1>
                <p className="mt-2 text-sm leading-6 text-[#737373]">{loginError}</p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-6 w-full rounded-lg bg-[#171717] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#333333] focus:outline-none focus:ring-2 focus:ring-[#a3a3a3] focus:ring-offset-2"
                >
                  Try again
                </button>
              </div>
            ) : (
              <>
                <div className="mb-7 text-center">
                  <h1 className="text-[23px] font-semibold tracking-[-0.8px]">Log in to JobPulse</h1>
                  <p className="mt-2 text-sm leading-5 text-[#737373]">Welcome back. Enter your admin credentials to continue.</p>
                </div>

                <form className="space-y-5" onSubmit={submitLogin}>
                  <label className="block text-[13px] font-medium text-[#262626]" htmlFor="admin-email">
                    Email
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="username"
                      required
                      maxLength={320}
                      value={loginEmail}
                      onChange={(event) => setLoginEmail(event.target.value)}
                      placeholder="you@company.com"
                      className="mt-2 w-full rounded-lg border border-[#d4d4d4] bg-white px-3.5 py-3 text-[14px] text-[#171717] outline-none transition placeholder:text-[#a3a3a3] hover:border-[#a3a3a3] focus:border-[#525252] focus:ring-2 focus:ring-[#171717]/10"
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[#262626]" htmlFor="admin-password">
                    Password
                    <input
                      id="admin-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      maxLength={1024}
                      value={loginPassword}
                      onChange={(event) => setLoginPassword(event.target.value)}
                      placeholder="Enter your password"
                      className="mt-2 w-full rounded-lg border border-[#d4d4d4] bg-white px-3.5 py-3 text-[14px] text-[#171717] outline-none transition placeholder:text-[#a3a3a3] hover:border-[#a3a3a3] focus:border-[#525252] focus:ring-2 focus:ring-[#171717]/10"
                    />
                  </label>

                  <div className="flex justify-center py-1" aria-label="Security verification">
                    <div ref={turnstileContainer} />
                  </div>
                  {turnstileStatus === "loading" && (
                    <p className="text-center text-xs text-[#737373]" role="status">Loading security verification...</p>
                  )}
                  {loginError && (
                    <p className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-3 text-[13px] leading-5 text-[#b91c1c]" role="alert">{loginError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={loginBusy || !turnstileToken}
                    className="w-full rounded-lg bg-[#171717] px-4 py-3 text-[14px] font-semibold text-white transition hover:bg-[#333333] focus:outline-none focus:ring-2 focus:ring-[#a3a3a3] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {loginBusy ? "Signing in..." : "Log in"}
                  </button>
                </form>
              </>
            )}
          </div>

          <p className="mt-6 text-center text-[12px] leading-5 text-[#a3a3a3]">
            Secure administrator access · Protected by Cloudflare
          </p>
        </section>
      </main>
    );
  }

  return (
    <div data-safe-area-inset-root className="min-h-screen overflow-x-clip bg-[var(--bg)] text-[var(--ink)]" style={{ boxSizing: "border-box", paddingTop: "var(--safe-area-inset-top)" }}>
      <div className="mx-auto flex min-h-screen w-full max-w-[1440px]">
        {/* Sidebar */}
        <aside className="sticky hidden w-[248px] shrink-0 flex-col px-4 py-6 xl:flex" data-safe-area-sticky-top style={{ top: "var(--safe-area-inset-top)", height: "calc(100dvh - var(--safe-area-inset-top))" }}>
          <div className="flex items-center gap-2.5 px-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-white"><Zap size={18} fill="currentColor" /></span>
            <span className="text-[19px] font-bold tracking-tight">JobPulse</span>
          </div>
          <nav className="mt-8 space-y-1">
            {nav.map((n) => (
              <button key={n.id} type="button" onClick={() => setView(n.id)} className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-[15px] font-medium transition ${view === n.id ? "bg-[var(--surface)] shadow-sm ring-1 ring-[var(--line)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>
                <n.icon size={18} className={view === n.id ? "text-[var(--accent)]" : ""} />
                <span className="flex-1">{n.label}</span>
                {!!n.badge && <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-bold text-[var(--accent)]">{n.badge}</span>}
              </button>
            ))}
          </nav>
          <div className="mt-auto rounded-3xl bg-[var(--surface)] p-4 ring-1 ring-[var(--line)]">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <span className={`h-2.5 w-2.5 rounded-full ${liveOn ? "live-dot bg-[var(--green)]" : "bg-[var(--faint)]"}`} />
              {liveOn ? "Live feed on" : "Live feed paused"}
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]">Last synced {lastSync} across {PLATFORMS.length - prefs.platformsOff.length} platforms.</p>
            <button type="button" onClick={() => setLiveOn(!liveOn)} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg)] px-3.5 py-2 text-sm font-semibold ring-1 ring-[var(--line)]">
              {liveOn ? <Pause size={14} /> : <Play size={14} />}{liveOn ? "Pause" : "Resume"}
            </button>
          </div>
        </aside>

        {/* Main column */}
        <div className="min-w-0 flex-1 px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pt-6 xl:pb-16">
          {/* Top bar */}
          <header className="sticky z-30 -mx-1 bg-[var(--bg)]/85 px-1 py-2 backdrop-blur-xl" data-safe-area-sticky-top style={{ top: "var(--safe-area-inset-top)" }}>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white xl:hidden"><Zap size={17} fill="currentColor" /></span>
              <label className="relative min-w-0 flex-1 sm:max-w-md">
                <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--faint)]" />
                <input value={search} onChange={(e) => { setSearch(e.target.value); if (view !== "dashboard" && view !== "live" && view !== "saved") setView("dashboard"); }} placeholder="Search title, company or skill" className="w-full rounded-full bg-[var(--surface)] py-2.5 pl-10 pr-4 text-[15px] shadow-sm ring-1 ring-[var(--line)] outline-none placeholder:text-[var(--faint)] focus:ring-2 focus:ring-[var(--accent)]" />
              </label>
              <span className="ml-auto hidden items-center gap-2 rounded-full bg-[var(--surface)] px-3.5 py-2 text-[13px] font-semibold ring-1 ring-[var(--line)] md:inline-flex">
                <span className={`h-2 w-2 rounded-full ${liveOn ? "live-dot bg-[var(--green)]" : "bg-[var(--faint)]"}`} />
                API Connected · {liveOn ? "Live" : "Paused"}
              </span>
              <button type="button" onClick={refresh} aria-label="Refresh jobs" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm ring-1 ring-[var(--line)] transition hover:text-[var(--accent)] sm:h-10 sm:w-10">
                <RefreshCw size={17} className={syncing ? "animate-spin" : ""} />
              </button>
              <button type="button" onClick={() => setNotifOpen(true)} aria-label="Open notifications" className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] shadow-sm ring-1 ring-[var(--line)] transition hover:text-[var(--accent)] sm:h-10 sm:w-10">
                <Bell size={17} />
                {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[11px] font-bold text-white">{unread}</span>}
              </button>
              <button type="button" onClick={() => setView("settings")} aria-label="Your profile and settings" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[13px] font-bold text-white sm:h-10 sm:w-10">JP</button>
            </div>
          </header>

          {/* Heading */}
          <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[clamp(28px,5vw,40px)] font-bold leading-tight tracking-tight">{headings[view].title}</h1>
              <p className="mt-1 text-[15px] text-[var(--muted)]">{headings[view].sub} · Synced {lastSync}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={refresh} disabled={syncing} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60">
                <RefreshCw size={15} className={syncing ? "animate-spin" : ""} />Refresh live jobs
              </button>
              <button type="button" onClick={() => setLiveOn(!liveOn)} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 py-2.5 text-sm font-semibold ring-1 ring-[var(--line)]">
                {liveOn ? <Pause size={15} /> : <Play size={15} />}{liveOn ? "Pause live" : "Play live"}
              </button>
            </div>
          </div>

          {(view === "dashboard" || view === "live") && (
            <>
              <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" aria-label="Job stats">
                {stats.map((s) => (
                  <div key={s.label} className="last:col-span-2 rounded-3xl bg-[var(--surface)] p-4 shadow-sm ring-1 ring-[var(--line)] sm:last:col-span-1">
                    <p className="text-[clamp(24px,4vw,32px)] font-bold leading-none tracking-tight">{s.value}</p>
                    <p className="mt-2 text-[13px] font-medium text-[var(--muted)]">{s.label}</p>
                  </div>
                ))}
              </section>

              {view === "live" && (
                <section className="mt-4 rounded-3xl bg-[var(--ink)] p-5 text-white">
                  <div className="flex flex-wrap items-center gap-2">
                    <Activity size={18} className="text-emerald-300" />
                    <h2 className="text-[17px] font-semibold">API fetch activity</h2>
                    <span className="ml-auto text-[13px] text-white/60">{liveOn ? "Refreshes every 15 minutes" : "Automatic refresh is paused"}</span>
                  </div>
                  <ul className="mt-3 space-y-1.5 text-sm text-white/80">
                    {fetchLog.slice(0, 4).map((line, i) => <li key={`${line}-${i}`} className="[overflow-wrap:anywhere]">{line}</li>)}
                  </ul>
                </section>
              )}

              <div className="mt-6"><FilterBar /></div>
              <section className="mt-5 rounded-3xl bg-[var(--surface)] p-5 ring-1 ring-[var(--line)]" aria-label="Search more job boards">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold tracking-tight">Search more job boards</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">Open matching searches on external platforms. These are search links, not connected feeds.</p>
                  </div>
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)]">18 destinations</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {EXTERNAL_JOB_BOARDS.map((board) => {
                    const term = search.trim() || (category !== "All" ? category : "remote jobs");
                    return <a key={board.name} href={board.url(term)} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[var(--bg)] px-3.5 py-2 text-sm font-semibold ring-1 ring-[var(--line)] transition hover:text-[var(--accent)]">{board.name} ↗</a>;
                  })}
                </div>
              </section>
              <p className="mb-3 mt-5 text-sm text-[var(--muted)]">Showing {visibleJobs.length} of {jobs.length} verified live listings</p>
              {jobsError && <p className="mb-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{jobsError}</p>}
              <JobFeed list={visibleJobs} />
            </>
          )}

          {view === "saved" && (
            <div className="mt-6">
              <div className="mb-5"><FilterBar /></div>
              {allSavedList.length === 0 ? (
                <div className="rounded-3xl bg-[var(--surface)] px-6 py-14 text-center ring-1 ring-[var(--line)]">
                  <p className="text-[17px] font-semibold">No saved jobs yet</p>
                  <button type="button" onClick={() => setView("dashboard")} className="mt-4 rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-semibold text-white">Browse jobs</button>
                </div>
              ) : <JobFeed list={savedList} />}
            </div>
          )}

          {view === "alerts" && (
            <div className="mt-6 grid gap-4 xl:grid-cols-[380px_1fr]">
              <section className="h-fit rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--line)]">
                <h2 className="text-[19px] font-semibold tracking-tight">Create alert</h2>
                <label className="mt-4 block text-sm font-medium">Keyword
                  <input value={form.keyword} onChange={(e) => setForm({ ...form, keyword: e.target.value })} placeholder="e.g. Klaviyo, Affiliate Manager" className="mt-1.5 w-full rounded-2xl bg-[var(--bg)] px-4 py-3 text-[15px] ring-1 ring-[var(--line)] outline-none focus:ring-2 focus:ring-[var(--accent)]" />
                </label>
                <label className="mt-3 block text-sm font-medium">Category
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1.5 w-full rounded-2xl bg-[var(--bg)] px-4 py-3 text-[15px] ring-1 ring-[var(--line)] outline-none">
                    {CATEGORIES.slice(1).map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className="mt-3 block text-sm font-medium">Platform
                  <select value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} className="mt-1.5 w-full rounded-2xl bg-[var(--bg)] px-4 py-3 text-[15px] ring-1 ring-[var(--line)] outline-none">
                    {["All Platforms", ...PLATFORMS].map((p) => <option key={p}>{p}</option>)}
                  </select>
                </label>
                <div className="mt-4">
                  <p className="text-sm font-medium">Frequency</p>
                  <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-full bg-[var(--bg)] p-1 ring-1 ring-[var(--line)]">
                    {["Instant", "Daily", "Weekly"].map((f) => (
                      <button key={f} type="button" onClick={() => setForm({ ...form, frequency: f })} className={`rounded-full py-2 text-sm font-semibold transition ${form.frequency === f ? "bg-[var(--surface)] shadow-sm" : "text-[var(--muted)]"}`}>{f}</button>
                    ))}
                  </div>
                </div>
                <button type="button" onClick={createAlert} className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] py-3 text-[15px] font-semibold text-white transition hover:opacity-90">
                  <Plus size={16} />Create Alert
                </button>
              </section>
              <section className="space-y-3">
                {alerts.length === 0 && (
                  <div className="rounded-3xl bg-[var(--surface)] px-6 py-14 text-center ring-1 ring-[var(--line)]">
                    <p className="text-[17px] font-semibold">No alerts yet</p>
                  </div>
                )}
                {alerts.map((a) => (
                  <article key={a.id} className="flex flex-wrap items-center gap-3 rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--line)]">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${a.paused ? "bg-[var(--bg)] text-[var(--faint)]" : "bg-[var(--accent-soft)] text-[var(--accent)]"}`}><Bell size={19} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold [overflow-wrap:anywhere]">{a.keyword}</p>
                      <p className="mt-0.5 text-sm text-[var(--muted)] [overflow-wrap:anywhere]">{a.category} · {a.platform} · {a.frequency}{a.paused ? " · Paused" : ""}</p>
                    </div>
                    <button type="button" onClick={() => { setSearch(a.keyword); setView("dashboard"); }} className="rounded-full bg-[var(--bg)] px-3.5 py-2 text-sm font-semibold ring-1 ring-[var(--line)]">View matches</button>
                    <button type="button" onClick={() => toggleAlertPause(a)} className="rounded-full bg-[var(--bg)] px-3.5 py-2 text-sm font-semibold ring-1 ring-[var(--line)]">{a.paused ? "Resume" : "Pause"}</button>
                    <button type="button" onClick={() => requestConfirmation({ title: "Delete this alert?", message: `“${a.keyword}” will be permanently removed. This action cannot be undone.`, confirmLabel: "Delete alert", destructive: true, onConfirm: () => deleteAlert(a) })} aria-label={`Delete alert ${a.keyword}`} className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] ring-1 ring-[var(--line)] transition hover:text-red-600"><Trash2 size={16} /></button>
                  </article>
                ))}
              </section>
            </div>
          )}

          {view === "platforms" && (
            <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {PLATFORMS.map((p) => {
                const meta = PLATFORM_META[p];
                const off = prefs.platformsOff.includes(p);
                const inFeed = jobs.filter((j) => j.platform === p).length;
                const source = sourceStatus.find((item) => item.name === p);
                const sourceOnline = source?.status === "online";
                return (
                  <article key={p} className={`rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--line)] transition ${off ? "opacity-60" : ""}`}>
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl text-[16px] font-bold" style={{ background: meta.soft, color: meta.color }}>{p.charAt(0)}</span>
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate font-semibold">{p}</h2>
                        <p className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${off ? "text-[var(--faint)]" : sourceOnline ? "text-[var(--green)]" : "text-amber-600"}`}>
                          <span className={`h-2 w-2 rounded-full ${off ? "bg-[var(--faint)]" : sourceOnline ? "bg-[var(--green)]" : "bg-amber-500"}`} />{off ? "Disconnected" : sourceOnline ? "Online" : "Not yet verified"}
                        </p>
                      </div>
                      <button type="button" role="switch" aria-checked={!off} aria-label={`Toggle ${p}`} onClick={() => off ? void togglePlatform(p) : requestConfirmation({ title: `Disconnect ${p}?`, message: `Jobs from ${p} will be hidden from your feed until you reconnect this source.`, confirmLabel: "Disconnect source", destructive: true, onConfirm: async () => { if (!(await togglePlatform(p))) throw new Error(`Could not disconnect ${p}. Please try again.`); } })} className={`relative h-8 w-[52px] shrink-0 rounded-full transition ${off ? "bg-[var(--line)]" : "bg-[var(--green)]"}`}>
                        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${off ? "left-1" : "left-[24px]"}`} />
                      </button>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div><dt className="text-[var(--faint)]">Jobs fetched</dt><dd className="mt-0.5 font-semibold">{(meta.fetched + inFeed).toLocaleString()}</dd></div>
                      <div><dt className="text-[var(--faint)]">In your feed</dt><dd className="mt-0.5 font-semibold">{inFeed} roles</dd></div>
                      <div><dt className="text-[var(--faint)]">Last synced</dt><dd className="mt-0.5 font-semibold">{off ? "Paused" : lastSync}</dd></div>
                      <div><dt className="text-[var(--faint)]">Source</dt><dd className="mt-0.5 font-semibold">Fetched via API</dd></div>
                    </dl>
                    <button type="button" disabled={off} onClick={() => { setPlatformFilter(p); setView("dashboard"); }} className="mt-4 w-full rounded-full bg-[var(--bg)] py-2.5 text-sm font-semibold ring-1 ring-[var(--line)] transition enabled:hover:text-[var(--accent)] disabled:opacity-50">
                      View {p} jobs
                    </button>
                  </article>
                );
              })}
            </section>
          )}

          {view === "settings" && (
            <section className="mt-6 max-w-2xl space-y-3">
              {[
                { key: "push" as const, title: "Instant job notifications", sub: "Notify as soon as a matching role is fetched" },
                { key: "digest" as const, title: "Daily email digest", sub: "One summary of new marketing roles each morning" },
                { key: "aboveOnly" as const, title: "Only show strong matches", sub: "Hide roles below your match threshold in the feed" },
              ].map((row) => (
                <div key={row.key} className="flex items-center gap-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--line)]">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{row.title}</p>
                    <p className="mt-0.5 text-sm text-[var(--muted)]">{row.sub}</p>
                  </div>
                  <button type="button" role="switch" aria-checked={prefs[row.key]} aria-label={row.title} onClick={() => { persistPrefs({ ...prefs, [row.key]: !prefs[row.key] }); showToast(`${row.title} ${prefs[row.key] ? "off" : "on"}`); }} className={`relative h-8 w-[52px] shrink-0 rounded-full transition ${prefs[row.key] ? "bg-[var(--accent)]" : "bg-[var(--line)]"}`}>
                    <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${prefs[row.key] ? "left-[24px]" : "left-1"}`} />
                  </button>
                </div>
              ))}
              <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--line)]">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">Match threshold</p>
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-sm font-bold text-[var(--accent)]">{prefs.minMatch}%</span>
                </div>
                <input type="range" min={60} max={98} value={prefs.minMatch} aria-label="Match threshold" onChange={(e) => setPrefs({ ...prefs, minMatch: Number(e.target.value) })} onMouseUp={() => persistPrefs(prefs)} onTouchEnd={() => persistPrefs(prefs)} className="mt-4 w-full" />
                <p className="mt-2 text-sm text-[var(--muted)]">Roles at or above this score count as matching jobs.</p>
              </div>
              <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--line)]">
                <p className="font-semibold">Connected platforms</p>
                <p className="mt-1 text-sm text-[var(--muted)]">{PLATFORMS.length - prefs.platformsOff.length} of {PLATFORMS.length} sources online · Last synced {lastSync}</p>
                <button type="button" onClick={() => setView("platforms")} className="mt-3 rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-semibold text-white">Manage API sources</button>
              </div>
              <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--line)]">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Admin session</p>
                  <p className="mt-1 text-sm text-[var(--muted)]">Sign out of this browser session.</p>
                </div>
                <button type="button" onClick={() => requestConfirmation({ title: "Sign out of JobPulse?", message: "You will need to sign in again to access the admin dashboard on this browser.", confirmLabel: "Sign out", destructive: true, onConfirm: signOut })} className="inline-flex items-center gap-2 rounded-full bg-[var(--bg)] px-4 py-2.5 text-sm font-semibold ring-1 ring-[var(--line)] transition hover:text-[var(--accent)]">
                  <LogOut size={16} />Sign out
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      <nav aria-label="Primary navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--surface)]/95 px-1.5 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(29,29,31,0.06)] backdrop-blur-xl xl:hidden">
        <div className="mx-auto flex w-full max-w-[640px] items-stretch justify-between gap-0.5">
          {nav.map((n) => (
            <button key={n.id} type="button" onClick={() => setView(n.id)} aria-label={n.label} aria-current={view === n.id ? "page" : undefined} className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[10px] font-semibold leading-tight transition sm:text-[11px] ${view === n.id ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--muted)]"}`}>
              <span className="relative">
                <n.icon size={19} strokeWidth={view === n.id ? 2.4 : 1.8} />
                {!!n.badge && <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white">{n.badge}</span>}
              </span>
              <span className="max-w-full truncate">{n.id === "platforms" ? "Sources" : n.id === "dashboard" ? "Home" : n.id === "live" ? "Feed" : n.id === "saved" ? "Saved" : n.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Notification drawer */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/30 pt-[max(1rem,var(--safe-area-inset-top))] backdrop-blur-sm" onClick={() => setNotifOpen(false)}>
          <div className="flex min-h-full items-start justify-end px-3 pb-6 sm:px-5">
            <section className="rise w-full max-w-md rounded-[28px] bg-[var(--surface)] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()} aria-label="Notifications">
              <div className="flex items-center gap-2">
                <h2 className="flex-1 text-[20px] font-bold tracking-tight">Notifications</h2>
                {unread > 0 && (
                  <button type="button" onClick={() => { persistPrefs({ ...prefs, readIds: Array.from(new Set([...prefs.readIds, ...notifs.map((n) => n.id)])) }); showToast("All notifications marked as read"); }} className="rounded-full bg-[var(--bg)] px-3 py-1.5 text-[13px] font-semibold ring-1 ring-[var(--line)]">Mark all read</button>
                )}
                <button type="button" onClick={() => setNotifOpen(false)} aria-label="Close notifications" className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg)] ring-1 ring-[var(--line)]"><X size={16} /></button>
              </div>
              <div className="mt-4 space-y-2">
                {notifs.slice(0, 12).map((n) => {
                  const read = prefs.readIds.includes(n.id);
                  const job = jobs.find((j) => j.id === n.jobId);
                  return (
                    <button key={n.id} type="button" onClick={() => {
                      if (!read) persistPrefs({ ...prefs, readIds: [...prefs.readIds, n.id] });
                      if (job) { setSelected(job); setNotifOpen(false); }
                    }} className={`flex w-full items-start gap-3 rounded-2xl p-3.5 text-left ring-1 transition ${read ? "ring-[var(--line)]" : "bg-[var(--accent-soft)]/50 ring-transparent"}`}>
                      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${read ? "bg-[var(--line)]" : "bg-[var(--accent)]"}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold [overflow-wrap:anywhere]">{n.title}</span>
                        <span className="mt-0.5 block text-[13px] text-[var(--muted)] [overflow-wrap:anywhere]">{n.company} · via {n.platform} API · {n.when}</span>
                      </span>
                      {read && <Check size={15} className="mt-1 shrink-0 text-[var(--faint)]" />}
                    </button>
                  );
                })}
                {notifs.length === 0 && <p className="py-8 text-center text-sm text-[var(--muted)]">No notifications yet</p>}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Job detail modal */}
      {selected && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/30 px-3 pb-6 pt-[max(1rem,var(--safe-area-inset-top))] backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div className="flex min-h-full items-center justify-center">
            <section className="rise w-full max-w-2xl rounded-[28px] bg-[var(--surface)] p-6 shadow-2xl sm:p-8" onClick={(e) => e.stopPropagation()} aria-label="Job details">
              <div className="flex items-start gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[20px] font-bold" style={{ background: (PLATFORM_META[selected.platform] ?? { soft: "#eeeeee", color: "#666666" }).soft, color: (PLATFORM_META[selected.platform] ?? { soft: "#eeeeee", color: "#666666" }).color }}>{selected.company.charAt(0)}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[clamp(22px,4vw,28px)] font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">{selected.title}</h2>
                  <p className="mt-1 text-[15px] text-[var(--muted)] [overflow-wrap:anywhere]">{selected.company} · {selected.location}</p>
                  {selected.sourceUrl && <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex text-sm font-semibold text-[var(--accent)]">Original listing on {selected.platform} ↗</a>}
                </div>
                <button type="button" onClick={() => setSelected(null)} aria-label="Close job details" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg)] ring-1 ring-[var(--line)]"><X size={16} /></button>
              </div>
              <div className="mt-5 flex flex-wrap gap-2 text-[13px] font-medium">
                <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1.5 font-semibold text-[var(--accent)]">{selected.match}% match</span>
                <span className="rounded-full bg-[var(--bg)] px-3 py-1.5 ring-1 ring-[var(--line)]">{selected.type}</span>
                <span className="rounded-full bg-[var(--bg)] px-3 py-1.5 ring-1 ring-[var(--line)]">{selected.salary}</span>
                <span className="rounded-full bg-[var(--bg)] px-3 py-1.5 ring-1 ring-[var(--line)]">Posted {postedLabel(selected.postedMins)}</span>
                <span className="rounded-full bg-[var(--bg)] px-3 py-1.5 ring-1 ring-[var(--line)]">Source · {selected.platform}</span>
              </div>
              <h3 className="mt-6 font-semibold">About the role</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[var(--muted)]">{selected.desc}</p>
              <h3 className="mt-5 font-semibold">Responsibilities</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[15px] leading-relaxed text-[var(--muted)]">
                <li>Plan and run {selected.category.toLowerCase()} activity tied to clear revenue and growth targets</li>
                <li>Report weekly on performance, learnings and next experiments</li>
                <li>Work with design, content and product partners on campaigns</li>
                <li>Keep tracking, naming and dashboards clean and reliable</li>
              </ul>
              <h3 className="mt-5 font-semibold">Requirements</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[15px] leading-relaxed text-[var(--muted)]">
                <li>Hands on experience with {selected.tags.slice(0, 2).join(" and ")}</li>
                <li>Comfortable reading analytics and turning data into actions</li>
                <li>Clear written communication and a test and learn mindset</li>
              </ul>
              <h3 className="mt-5 font-semibold">Skills</h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selected.tags.map((t) => <span key={t} className="rounded-full bg-[var(--bg)] px-3 py-1.5 text-[13px] font-medium ring-1 ring-[var(--line)]">{t}</span>)}
              </div>
              <div className="mt-7 flex flex-wrap gap-2">
                {selected.applyUrl && <button type="button" onClick={() => apply(selected)} className="rounded-full bg-[var(--ink)] px-5 py-3 text-[15px] font-semibold text-white transition hover:bg-[var(--accent)]">
                  Apply now on {selected.platform} ↗
                </button>}
                <button type="button" onClick={() => saved[selected.id] ? requestConfirmation({ title: "Remove saved job?", message: `Remove “${selected.title}” at ${selected.company} from your saved jobs?`, confirmLabel: "Remove saved job", destructive: true, onConfirm: async () => { if (!(await toggleSave(selected))) throw new Error("Could not remove the saved job. Please try again."); } }) : void toggleSave(selected)} className={`inline-flex items-center gap-1.5 rounded-full px-5 py-3 text-[15px] font-semibold ring-1 transition ${saved[selected.id] ? "bg-[var(--accent-soft)] text-[var(--accent)] ring-transparent" : "ring-[var(--line)]"}`}>
                  <Bookmark size={16} fill={saved[selected.id] ? "currentColor" : "none"} />{saved[selected.id] ? "Saved" : "Save job"}
                </button>
                <button type="button" onClick={() => toggleBell(selected)} className={`inline-flex items-center gap-1.5 rounded-full px-5 py-3 text-[15px] font-semibold ring-1 transition ${prefs.bellIds.includes(selected.id) ? "bg-[var(--accent-soft)] text-[var(--accent)] ring-transparent" : "ring-[var(--line)]"}`}>
                  <Bell size={16} fill={prefs.bellIds.includes(selected.id) ? "currentColor" : "none"} />Similar job alerts
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Action confirmation */}
      {confirmation && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 px-4 py-6 backdrop-blur-sm" role="presentation">
          <section
            className="rise w-full max-w-[420px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl sm:p-6"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirmation-title"
            aria-describedby="confirmation-message"
          >
            <div className="flex items-start gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${confirmation.destructive ? "bg-red-50 text-red-700" : "bg-[var(--accent-soft)] text-[var(--accent)]"}`}>
                {confirmation.destructive ? <Trash2 size={18} /> : <Check size={18} />}
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="confirmation-title" className="text-[17px] font-semibold tracking-tight">{confirmation.title}</h2>
                <p id="confirmation-message" className="mt-1.5 text-sm leading-6 text-[var(--muted)] [overflow-wrap:anywhere]">{confirmation.message}</p>
              </div>
            </div>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={confirmationBusy}
                onClick={() => setConfirmation(null)}
                className="rounded-full bg-[var(--bg)] px-4 py-2.5 text-sm font-semibold ring-1 ring-[var(--line)] transition hover:bg-[var(--surface-2)] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmationBusy}
                onClick={runConfirmation}
                className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-white transition disabled:cursor-wait disabled:opacity-60 ${confirmation.destructive ? "bg-red-700 hover:bg-red-800" : "bg-[var(--ink)] hover:opacity-90"}`}
              >
                {confirmationBusy && <RefreshCw size={14} className="animate-spin" />}
                {confirmationBusy ? "Working..." : confirmation.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="toast-in fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-1/2 z-[60] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl bg-[var(--ink)] px-4 py-3.5 text-white shadow-2xl sm:left-auto sm:right-5 sm:translate-x-0 xl:bottom-5" role="status">
          <div className="flex items-start gap-2.5">
            <Bell size={17} className="mt-0.5 shrink-0 text-violet-300" />
            <p className="min-w-0 flex-1 text-sm font-medium leading-snug [overflow-wrap:anywhere]">{toast}</p>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss notification" className="shrink-0 text-white/60 hover:text-white"><X size={15} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
