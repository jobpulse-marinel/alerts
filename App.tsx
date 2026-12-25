import { useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent } from "react";
import {
  ArrowUpRightIcon,
  BellIcon,
  BookmarkIcon,
  BrandMark,
  ChevronDownIcon,
  CopyIcon,
  DashboardIcon,
  DownloadIcon,
  EditIcon,
  FeedIcon,
  GlobeIcon,
  ListIcon,
  LogOutIcon,
  MailIcon,
  PauseIcon,
  PlatformMark,
  PlayIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  TimelineIcon,
  TrashIcon,
  VolumeIcon,
  type IconProps,
} from "./src/components/Icons";
import { EmailPreviewModal } from "./src/components/EmailPreviewModal";
import { ExternalBoardsPanel } from "./src/components/ExternalBoardsPanel";
import { FilterBar } from "./src/components/FilterBar";
import { JobCard } from "./src/components/JobCard";
import { JobDetailModal } from "./src/components/JobDetailModal";
import { JobTimeline } from "./src/components/JobTimeline";
import { NotificationDrawer } from "./src/components/NotificationDrawer";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  MetricStrip,
  SkeletonList,
  Switch,
  Toast,
} from "./src/components/ui";
import {
  clearLocalData,
  exportSavedAsCsv,
  exportWorkspaceJson,
  getBrowserNotifPermission,
  hasRemoteRecordsApi,
  loadLocalAlerts,
  loadLocalPrefs,
  loadLocalSaved,
  loadSeenJobIds,
  remoteRecordsApi,
  requestBrowserNotifPermission,
  saveLocalAlerts,
  saveLocalPrefs,
  saveLocalSaved,
  saveSeenJobIds,
  sendBrowserNotification,
} from "./src/lib/storage";
import { initAudioUnlock, playNotificationSound, SOUND_TONES } from "./src/lib/sound";
import {
  buildNotifications,
  CATEGORIES,
  DEFAULT_PREFS,
  jobMatchesAlert,
  nowTime,
  PLATFORM_META,
  PLATFORMS,
  safeExternalUrl,
  SUGGESTED_ALERTS,
  TYPES,
  type AlertItem,
  type Job,
  type Notif,
  type Prefs,
  type SavedEntry,
  type SourceStatus,
  type View,
} from "./src/lib/types";

const TURNSTILE_SITE_KEY = "0x4AAAAAAG2MZ2lo10nKXmnQ";
const PAGE_SIZE = 30;

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
};

type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
};

const NAV_ITEMS: { id: View; label: string; shortLabel: string; icon: ComponentType<IconProps> }[] = [
  { id: "dashboard", label: "Overview", shortLabel: "Home", icon: DashboardIcon },
  { id: "live", label: "Timeline", shortLabel: "Feed", icon: FeedIcon },
  { id: "saved", label: "Saved", shortLabel: "Saved", icon: BookmarkIcon },
  { id: "alerts", label: "Alerts", shortLabel: "Alerts", icon: BellIcon },
  { id: "platforms", label: "Sources", shortLabel: "Sources", icon: GlobeIcon },
  { id: "settings", label: "Settings", shortLabel: "Settings", icon: SettingsIcon },
];

const VIEW_META: Record<View, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Remote job opportunities",
    subtitle: "Remote-only listings aggregated live from 8 public job APIs and RSS feeds.",
  },
  live: {
    title: "Live job timeline",
    subtitle: "Chronological feed with platform logos and real-time sync updates.",
  },
  saved: {
    title: "Saved jobs",
    subtitle: "Bookmarked remote listings and application status tracking.",
  },
  alerts: {
    title: "Alerts",
    subtitle: "Configure per-posting or digest alerts with in-app, desktop, and HTML email delivery.",
  },
  platforms: {
    title: "Sources & API endpoints",
    subtitle: "Live public remote-job APIs, response health, and external search boards.",
  },
  settings: {
    title: "Settings",
    subtitle: "Notification preferences, defaults, exports, and browser data.",
  },
};

export default function App() {
  const [view, setView] = useState<View>("dashboard");
  const [layoutMode, setLayoutMode] = useState<"timeline" | "list">("timeline");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [newJobIds, setNewJobIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [platformFilter, setPlatformFilter] = useState("All Sources");
  const [typeFilter, setTypeFilter] = useState("All types");
  const [remoteOnly, setRemoteOnly] = useState(true);
  const [savedStatusFilter, setSavedStatusFilter] = useState<"all" | "pending" | "applied">("all");
  const [sort, setSort] = useState<"newest" | "salary">("newest");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [savedMap, setSavedMap] = useState<Record<string, SavedEntry>>({});
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [prefsRecordId, setPrefsRecordId] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [selected, setSelected] = useState<Job | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [emailPreview, setEmailPreview] = useState<{
    jobs: Job[];
    alert?: AlertItem;
    mode?: "per_posting" | "digest";
  } | null>(null);

  const [liveOn, setLiveOn] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string>("--");
  const [sourceStatus, setSourceStatus] = useState<SourceStatus[]>([]);
  const [fetchLog, setFetchLog] = useState<{ at: string; summary: string; ok: boolean }[]>([]);
  const [jobsError, setJobsError] = useState("");

  const [toast, setToast] = useState<{ message: string; tone: "default" | "error" } | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmState | null>(null);
  const [confirmationBusy, setConfirmationBusy] = useState(false);

  const [authStatus, setAuthStatus] = useState<"checking" | "signed-out" | "signed-in" | "error">("checking");
  const [authConfigured, setAuthConfigured] = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileStatus, setTurnstileStatus] = useState<"loading" | "ready" | "error">("loading");
  const turnstileContainer = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetId = useRef<string | null>(null);

  const [editingAlertId, setEditingAlertId] = useState<string | null>(null);
  const [form, setForm] = useState({
    keyword: "",
    category: "All",
    platform: "All Platforms",
    jobType: "All types",
    minSalary: "",
    frequency: "Instant",
    deliveryMode: "per_posting" as "per_posting" | "digest",
    inAppEnabled: true,
    emailEnabled: true,
    desktopEnabled: true,
  });

  const toastTimer = useRef<number | undefined>(undefined);
  const prefsHydrated = useRef(false);
  const seenInitialized = useRef(false);
  const alertsRef = useRef<AlertItem[]>([]);
  const prefsRef = useRef<Prefs>(DEFAULT_PREFS);

  alertsRef.current = alerts;
  prefsRef.current = prefs;

  function showToast(message: string, tone: "default" | "error" = "default") {
    setToast({ message, tone });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3800);
  }

  async function runConfirmation() {
    if (!confirmation || confirmationBusy) return;
    setConfirmationBusy(true);
    try {
      await confirmation.onConfirm();
      setConfirmation(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Action could not be completed.", "error");
    } finally {
      setConfirmationBusy(false);
    }
  }

  useEffect(() => {
    setBrowserPermission(getBrowserNotifPermission());
    return initAudioUnlock();
  }, []);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 420);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [view, search, category, platformFilter, typeFilter, remoteOnly, sort, savedStatusFilter, layoutMode]);

  /* Session check */
  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Sign-in service is unavailable.");
        const result = (await response.json()) as { authenticated?: boolean; authConfigured?: boolean };
        if (active) {
          setAuthConfigured(result.authConfigured !== false);
          setAuthStatus(result.authenticated ? "signed-in" : "signed-out");
        }
      })
      .catch(() => {
        if (active) {
          setAuthStatus("error");
          setLoginError("Could not reach the sign-in service. Please try again.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  /* Turnstile widget (only when auth secrets are configured) */
  useEffect(() => {
    if (authStatus !== "signed-out" || !authConfigured) return;
    let cancelled = false;
    const renderWidget = () => {
      if (cancelled || !turnstileContainer.current) return;
      const turnstile = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (!turnstile) {
        setTurnstileStatus("error");
        setLoginError("Security verification could not load. Refresh and try again.");
        return;
      }
      if (turnstileWidgetId.current) turnstile.remove(turnstileWidgetId.current);
      turnstileWidgetId.current = turnstile.render(turnstileContainer.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action: "login",
        callback: (token) => {
          setTurnstileToken(token);
          setTurnstileStatus("ready");
        },
        "expired-callback": () => setTurnstileToken(""),
        "error-callback": () => {
          setTurnstileToken("");
          setTurnstileStatus("error");
          setLoginError("Security verification failed. Please try again.");
        },
      });
      setTurnstileStatus("ready");
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-jobpulse-turnstile="true"]');
    const script = existing ?? document.createElement("script");
    const onLoad = () => renderWidget();
    const onError = () => {
      if (!cancelled) {
        setTurnstileStatus("error");
        setLoginError("Security verification could not load. Check your connection.");
      }
    };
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
      const turnstile = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (turnstileWidgetId.current && turnstile) turnstile.remove(turnstileWidgetId.current);
      turnstileWidgetId.current = null;
      setTurnstileToken("");
    };
  }, [authStatus, authConfigured]);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginBusy) return;
    if (authConfigured && !turnstileToken) {
      setLoginError("Complete the security verification before signing in.");
      return;
    }
    setLoginBusy(true);
    setLoginError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword, turnstileToken }),
      });
      const result = (await response.json()) as { error?: string; authenticated?: boolean };
      if (!response.ok || !result.authenticated) throw new Error(result.error ?? "Login failed");
      setLoginPassword("");
      setAuthStatus("signed-in");
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Login failed");
      setTurnstileToken("");
      const turnstile = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (turnstileWidgetId.current && turnstile) turnstile.reset(turnstileWidgetId.current);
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

  /* Hydrate persisted state */
  useEffect(() => {
    if (authStatus !== "signed-in") return;

    const localSaved = loadLocalSaved();
    const localAlerts = loadLocalAlerts();
    const localPrefs = loadLocalPrefs();
    setSavedMap(localSaved);
    setAlerts(localAlerts);
    setPrefs(localPrefs);
    if (!prefsHydrated.current) {
      setRemoteOnly(localPrefs.defaultRemoteOnly);
      setSort(localPrefs.defaultSort);
      prefsHydrated.current = true;
    }

    if (!hasRemoteRecordsApi()) return;

    (async () => {
      try {
        const [savedRes, alertRes, prefRes] = await Promise.all([
          remoteRecordsApi("records.list", { collection: "saved_jobs" }),
          remoteRecordsApi("records.list", { collection: "alerts" }),
          remoteRecordsApi("records.list", { collection: "preferences" }),
        ]);

        const mergedSaved: Record<string, SavedEntry> = { ...localSaved };
        for (const r of savedRes?.records ?? []) {
          if (r?.value?.jobId && r?.value?.job) {
            mergedSaved[r.value.jobId] = {
              recordId: r.id,
              savedAt: r.value.savedAt ?? new Date().toISOString(),
              job: r.value.job as Job,
            };
          }
        }
        setSavedMap(mergedSaved);
        saveLocalSaved(mergedSaved);

        if (Array.isArray(alertRes?.records) && alertRes.records.length > 0) {
          const remoteAlerts: AlertItem[] = alertRes.records.map((r: any) => ({
            id: r.id,
            recordId: r.id,
            keyword: r.value.keyword ?? "",
            category: r.value.category ?? "All",
            platform: r.value.platform ?? "All Platforms",
            frequency: r.value.frequency ?? "Instant",
            paused: !!r.value.paused,
          }));
          setAlerts(remoteAlerts);
          saveLocalAlerts(remoteAlerts);
        }

        const pref = prefRes?.records?.[0];
        if (pref) {
          setPrefsRecordId(pref.id);
          const mergedPrefs = { ...DEFAULT_PREFS, ...pref.value };
          setPrefs(mergedPrefs);
          saveLocalPrefs(mergedPrefs);
        }
      } catch {
        // Keep local state intact
      }
    })();
  }, [authStatus]);

  /* Fetch live remote jobs from all 8 public APIs */
  async function loadJobs(force = false) {
    if (syncing) return;
    setSyncing(true);
    setJobsError("");
    try {
      const response = await fetch(`/api/jobs${force ? "?refresh=1" : ""}`, {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const result = (await response.json()) as {
        jobs?: Job[];
        sources?: SourceStatus[];
        error?: string;
        updatedAt?: string;
      };
      if (!response.ok) throw new Error(result.error || `Feed request failed (HTTP ${response.status})`);
      const liveJobs = Array.isArray(result.jobs)
        ? result.jobs.filter(
            (job) =>
              job.remote === true &&
              typeof job.applyUrl === "string" &&
              typeof job.sourceUrl === "string" &&
              /^https:\/\//i.test(job.applyUrl) &&
              /^https:\/\//i.test(job.sourceUrl),
          )
        : [];

      // Detect genuinely new listings compared to stored seen IDs
      const previousSeen = loadSeenJobIds();
      const freshIds = new Set<string>();
      if (previousSeen.size > 0 || seenInitialized.current) {
        for (const job of liveJobs) {
          if (!previousSeen.has(job.id)) freshIds.add(job.id);
        }
      }
      seenInitialized.current = true;
      setNewJobIds((prev) => {
        if (freshIds.size === 0 && !force) return prev;
        const merged = new Set(prev);
        for (const id of freshIds) merged.add(id);
        return merged;
      });
      saveSeenJobIds(Array.from(new Set([...liveJobs.map((j) => j.id), ...previousSeen])));

      setJobs(liveJobs);
      const sources = Array.isArray(result.sources) ? result.sources : [];
      setSourceStatus(sources);
      const stamp = result.updatedAt
        ? new Date(result.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
        : nowTime();
      setLastSync(stamp);

      const onlineCount = sources.filter((s) => s.status === "online").length;
      const newLabel = freshIds.size > 0 ? ` · ${freshIds.size} new` : "";
      setFetchLog((prev) => [
        {
          at: stamp,
          summary: `${liveJobs.length} remote jobs from ${onlineCount}/${PLATFORMS.length} APIs${newLabel}`,
          ok: liveJobs.length > 0,
        },
        ...prev.slice(0, 14),
      ]);

      // Play notification sound & fire desktop notifications for newly arrived matches
      if (freshIds.size > 0 && prefsRef.current.push) {
        const activeAll = alertsRef.current.filter((a) => !a.paused);
        const hasNewAlertMatch = activeAll.some((a) =>
          liveJobs.some((j) => freshIds.has(j.id) && jobMatchesAlert(j, a)),
        );

        if (prefsRef.current.soundEnabled !== false) {
          playNotificationSound(
            hasNewAlertMatch ? (prefsRef.current.soundTone ?? "chime") : "ping",
            hasNewAlertMatch
              ? (prefsRef.current.soundVolume ?? 65)
              : Math.round((prefsRef.current.soundVolume ?? 65) * 0.6),
          );
        }

        if (prefsRef.current.browserNotifs) {
          const activeDesktop = activeAll.filter((a) => a.desktopEnabled !== false);
          const notifiedJobIds = new Set<string>();
          let sentCount = 0;

          for (const alert of activeDesktop) {
            const matches = liveJobs.filter((j) => freshIds.has(j.id) && jobMatchesAlert(j, alert));
            if (!matches.length) continue;

            if (alert.deliveryMode === "digest") {
              const first = matches[0];
              const label = alert.keyword.trim() || alert.category;
              sendBrowserNotification(
                `${matches.length} new ${matches.length === 1 ? "match" : "matches"} for ${label}`,
                `${first.company} · ${first.platform}${matches.length > 1 ? ` and ${matches.length - 1} more` : ""}`,
                () => setSelected(first),
              );
              sentCount += 1;
              if (sentCount >= 3) break;
            } else {
              for (const job of matches) {
                if (notifiedJobIds.has(job.id)) continue;
                notifiedJobIds.add(job.id);
                const label = alert.keyword.trim() || alert.category;
                sendBrowserNotification(
                  `${job.title} (${label})`,
                  `${job.company} · ${job.platform}${job.salary && job.salary !== "Salary unlisted" ? ` · ${job.salary}` : ""}`,
                  () => setSelected(job),
                );
                sentCount += 1;
                if (sentCount >= 3) break;
              }
            }
            if (sentCount >= 3) break;
          }
        }
      }

      if (force && liveJobs.length > 0) {
        showToast(
          freshIds.size > 0
            ? `Synced ${liveJobs.length} remote jobs (${freshIds.size} new)`
            : `Synced ${liveJobs.length} remote jobs from ${onlineCount} APIs`,
        );
      }

      if (!liveJobs.length) {
        setJobsError("No live remote listings returned. Try refreshing or search external boards below.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load remote jobs.";
      setJobsError(message);
      setFetchLog((prev) => [{ at: nowTime(), summary: message, ok: false }, ...prev.slice(0, 14)]);
      showToast(message, "error");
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authStatus, liveOn]);

  /* Persist preferences */
  function updatePrefs(next: Prefs) {
    setPrefs(next);
    saveLocalPrefs(next);
    if (hasRemoteRecordsApi()) {
      void (async () => {
        try {
          if (prefsRecordId) {
            await remoteRecordsApi("records.replace", {
              collection: "preferences",
              id: prefsRecordId,
              value: { ...next },
            });
          } else {
            const rec = await remoteRecordsApi("records.create", {
              collection: "preferences",
              value: { ...next },
              idempotency_key: `prefs-${Date.now()}`,
            });
            if (rec?.id) setPrefsRecordId(rec.id);
          }
        } catch {
          // Local copy preserved
        }
      })();
    }
  }

  async function enableBrowserNotifications() {
    const perm = await requestBrowserNotifPermission();
    setBrowserPermission(perm);
    if (perm === "granted") {
      updatePrefs({ ...prefs, browserNotifs: true });
      if (prefs.soundEnabled !== false) {
        playNotificationSound(prefs.soundTone ?? "chime", prefs.soundVolume ?? 65);
      }
      showToast("Desktop notifications enabled");
      sendBrowserNotification("JobPulse alerts active", "You'll be notified when new matching remote jobs arrive.");
    } else if (perm === "denied") {
      updatePrefs({ ...prefs, browserNotifs: false });
      showToast("Notifications blocked by your browser settings.", "error");
    }
  }

  function toggleSave(job: Job) {
    const existing = savedMap[job.id];
    if (existing) {
      const next = { ...savedMap };
      delete next[job.id];
      setSavedMap(next);
      saveLocalSaved(next);
      if (hasRemoteRecordsApi() && existing.recordId !== "local") {
        void remoteRecordsApi("records.delete", { collection: "saved_jobs", id: existing.recordId }).catch(() => {});
      }
      showToast(`Removed “${job.title}” from saved`);
      return;
    }
    const entry: SavedEntry = { recordId: "local", savedAt: new Date().toISOString(), job };
    const next = { ...savedMap, [job.id]: entry };
    setSavedMap(next);
    saveLocalSaved(next);
    showToast(`Saved “${job.title}”`);
    if (hasRemoteRecordsApi()) {
      void remoteRecordsApi("records.create", {
        collection: "saved_jobs",
        value: { jobId: job.id, savedAt: entry.savedAt, job },
        idempotency_key: `saved-${job.id}-${Date.now()}`,
      })
        .then((rec) => {
          if (rec?.id) {
            setSavedMap((curr) => {
              if (!curr[job.id]) return curr;
              const updated = { ...curr, [job.id]: { ...curr[job.id], recordId: rec.id } };
              saveLocalSaved(updated);
              return updated;
            });
          }
        })
        .catch(() => {});
    }
  }

  function toggleApplied(job: Job) {
    const isApplied = prefs.appliedIds.includes(job.id);
    const nextIds = isApplied
      ? prefs.appliedIds.filter((id) => id !== job.id)
      : [...prefs.appliedIds, job.id];
    updatePrefs({ ...prefs, appliedIds: nextIds });
    showToast(isApplied ? `Unmarked “${job.title}” as applied` : `Marked “${job.title}” as applied`);
  }

  function toggleBell(job: Job) {
    const isOn = prefs.bellIds.includes(job.id);
    updatePrefs({
      ...prefs,
      bellIds: isOn ? prefs.bellIds.filter((id) => id !== job.id) : [...prefs.bellIds, job.id],
    });
    showToast(isOn ? `Stopped watching ${job.category} roles` : `Watching similar ${job.category} roles`);
  }

  function apply(job: Job) {
    const target = safeExternalUrl(job.applyUrl, job.platform);
    if (!target) {
      showToast("This listing does not have a verified source link.", "error");
      return;
    }
    window.open(target, "_blank", "noopener,noreferrer");
    showToast(`Opened original listing on ${job.platform}`);
  }

  function copyEndpoint(url: string, name: string) {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(
        () => showToast(`Copied ${name} endpoint URL`),
        () => showToast("Could not copy URL", "error"),
      );
    } else {
      showToast("Clipboard unavailable", "error");
    }
  }

  function resetAlertForm() {
    setForm({
      keyword: "",
      category: "All",
      platform: "All Platforms",
      jobType: "All types",
      minSalary: "",
      frequency: "Instant",
      deliveryMode: "per_posting",
      inAppEnabled: true,
      emailEnabled: true,
      desktopEnabled: true,
    });
  }

  function saveAlertForm(event?: FormEvent) {
    event?.preventDefault();
    const keyword = form.keyword.trim();
    const parsedSalary = Number.parseInt(form.minSalary.trim(), 10);
    const minSalary = Number.isFinite(parsedSalary) && parsedSalary > 0 ? parsedSalary : undefined;
    const hasFilter =
      Boolean(keyword) ||
      form.category !== "All" ||
      form.platform !== "All Platforms" ||
      form.jobType !== "All types" ||
      Boolean(minSalary);
    if (!hasFilter) {
      showToast("Enter a keyword or narrow at least one filter.", "error");
      return;
    }

    const displayLabel = keyword || (form.category !== "All" ? form.category : form.platform !== "All Platforms" ? form.platform : "Filtered jobs");

    if (editingAlertId) {
      const next = alerts.map((a) =>
        a.id === editingAlertId
          ? {
              ...a,
              keyword,
              category: form.category,
              platform: form.platform,
              jobType: form.jobType,
              minSalary,
              frequency: form.frequency,
              deliveryMode: form.deliveryMode,
              inAppEnabled: form.inAppEnabled,
              emailEnabled: form.emailEnabled,
              desktopEnabled: form.desktopEnabled,
            }
          : a,
      );
      setAlerts(next);
      saveLocalAlerts(next);
      setEditingAlertId(null);
      resetAlertForm();
      showToast(`Updated alert “${displayLabel}”`);
      return;
    }

    const item: AlertItem = {
      id: `alert-${Date.now()}`,
      keyword,
      category: form.category,
      platform: form.platform,
      jobType: form.jobType,
      minSalary,
      frequency: form.frequency,
      deliveryMode: form.deliveryMode,
      inAppEnabled: form.inAppEnabled,
      emailEnabled: form.emailEnabled,
      desktopEnabled: form.desktopEnabled,
      paused: false,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...alerts];
    setAlerts(next);
    saveLocalAlerts(next);
    resetAlertForm();
    const count = jobs.filter((j) => jobMatchesAlert(j, item)).length;
    showToast(`Alert added for “${displayLabel}” (${count} current ${count === 1 ? "match" : "matches"})`);

    if (hasRemoteRecordsApi()) {
      void remoteRecordsApi("records.create", {
        collection: "alerts",
        value: {
          keyword: item.keyword,
          category: item.category,
          platform: item.platform,
          jobType: item.jobType,
          minSalary: item.minSalary,
          frequency: item.frequency,
          deliveryMode: item.deliveryMode,
          inAppEnabled: item.inAppEnabled,
          emailEnabled: item.emailEnabled,
          desktopEnabled: item.desktopEnabled,
          paused: false,
        },
        idempotency_key: item.id,
      })
        .then((rec) => {
          if (rec?.id) {
            setAlerts((curr) => {
              const updated = curr.map((a) => (a.id === item.id ? { ...a, id: rec.id, recordId: rec.id } : a));
              saveLocalAlerts(updated);
              return updated;
            });
          }
        })
        .catch(() => {});
    }
  }

  function quickAddAlert(keyword: string, cat: string) {
    if (alerts.some((a) => a.keyword.toLowerCase() === keyword.toLowerCase())) {
      showToast(`Alert for “${keyword}” already exists`);
      return;
    }
    const item: AlertItem = {
      id: `alert-${Date.now()}`,
      keyword,
      category: cat,
      platform: "All Platforms",
      jobType: "All types",
      frequency: "Instant",
      deliveryMode: "per_posting",
      inAppEnabled: true,
      emailEnabled: true,
      desktopEnabled: true,
      paused: false,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...alerts];
    setAlerts(next);
    saveLocalAlerts(next);
    const count = jobs.filter((j) => jobMatchesAlert(j, item)).length;
    showToast(`Added “${keyword}” alert (${count} ${count === 1 ? "match" : "matches"})`);
  }

  function toggleAlertPause(alert: AlertItem) {
    const updated = { ...alert, paused: !alert.paused };
    const next = alerts.map((a) => (a.id === alert.id ? updated : a));
    setAlerts(next);
    saveLocalAlerts(next);
    const label = alert.keyword.trim() || alert.category;
    showToast(updated.paused ? `Paused “${label}”` : `Resumed “${label}”`);
    if (hasRemoteRecordsApi() && alert.recordId) {
      void remoteRecordsApi("records.replace", {
        collection: "alerts",
        id: alert.recordId,
        value: {
          keyword: updated.keyword,
          category: updated.category,
          platform: updated.platform,
          jobType: updated.jobType,
          minSalary: updated.minSalary,
          frequency: updated.frequency,
          deliveryMode: updated.deliveryMode,
          inAppEnabled: updated.inAppEnabled,
          emailEnabled: updated.emailEnabled,
          desktopEnabled: updated.desktopEnabled,
          paused: updated.paused,
        },
      }).catch(() => {});
    }
  }

  function deleteAlert(alert: AlertItem) {
    const next = alerts.filter((a) => a.id !== alert.id);
    setAlerts(next);
    saveLocalAlerts(next);
    if (editingAlertId === alert.id) {
      setEditingAlertId(null);
      resetAlertForm();
    }
    if (hasRemoteRecordsApi() && alert.recordId) {
      void remoteRecordsApi("records.delete", { collection: "alerts", id: alert.recordId }).catch(() => {});
    }
    showToast(`Deleted alert “${alert.keyword.trim() || alert.category}”`);
  }

  function togglePlatform(name: string) {
    const off = prefs.platformsOff.includes(name);
    updatePrefs({
      ...prefs,
      platformsOff: off ? prefs.platformsOff.filter((p) => p !== name) : [...prefs.platformsOff, name],
    });
    showToast(off ? `${name} enabled` : `${name} hidden from feed`);
  }

  function clearFilters() {
    setSearch("");
    setCategory("All");
    setPlatformFilter("All Sources");
    setTypeFilter("All types");
    setRemoteOnly(true);
    setSavedStatusFilter("all");
  }

  /* Derived data */
  const notifications = useMemo(
    () => (prefs.push ? buildNotifications(jobs, alerts, prefs, newJobIds) : []),
    [jobs, alerts, prefs, newJobIds],
  );
  const unreadCount = useMemo(
    () => notifications.filter((n) => !prefs.readIds.includes(n.id)).length,
    [notifications, prefs.readIds],
  );

  const activeAlerts = useMemo(() => alerts.filter((a) => !a.paused), [alerts]);
  const savedIds = useMemo(() => new Set(Object.keys(savedMap)), [savedMap]);
  const appliedIds = useMemo(() => new Set(prefs.appliedIds), [prefs.appliedIds]);
  const bellIds = useMemo(() => new Set(prefs.bellIds), [prefs.bellIds]);

  const alertMatchByJobId = useMemo(() => {
    const map: Record<string, string> = {};
    if (!activeAlerts.length) return map;
    for (const job of jobs) {
      const hit = activeAlerts.find((a) => jobMatchesAlert(job, a));
      if (hit) map[job.id] = hit.keyword;
    }
    return map;
  }, [jobs, activeAlerts]);

  const draftMatchPreview = useMemo(() => {
    const kw = form.keyword.trim();
    const parsedSalary = Number.parseInt(form.minSalary.trim(), 10);
    const minSalary = Number.isFinite(parsedSalary) && parsedSalary > 0 ? parsedSalary : undefined;
    const hasFilter =
      Boolean(kw) ||
      form.category !== "All" ||
      form.platform !== "All Platforms" ||
      form.jobType !== "All types" ||
      Boolean(minSalary);
    if (!hasFilter) return null;
    const draft: AlertItem = {
      id: "draft",
      keyword: kw,
      category: form.category,
      platform: form.platform,
      jobType: form.jobType,
      minSalary,
      frequency: form.frequency,
      deliveryMode: form.deliveryMode,
      paused: false,
    };
    return jobs.filter((j) => jobMatchesAlert(j, draft)).length;
  }, [jobs, form]);

  const filterList = (source: Job[]) => {
    const q = search.trim().toLowerCase();
    const filtered = source.filter((j) => {
      if (view !== "saved" && prefs.platformsOff.includes(j.platform)) return false;
      if (category !== "All" && j.category !== category) return false;
      if (platformFilter !== "All Sources" && j.platform !== platformFilter) return false;
      if (typeFilter !== "All types" && j.type !== typeFilter) return false;
      if (remoteOnly && !j.remote) return false;
      if (q && !`${j.title} ${j.company} ${j.tags.join(" ")} ${j.category} ${j.location} ${j.platform}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return sort === "salary"
      ? [...filtered].sort((a, b) => b.salarySort - a.salarySort)
      : [...filtered].sort((a, b) => a.postedMins - b.postedMins);
  };

  const dashboardJobs = useMemo(
    () => filterList(jobs),
    [jobs, search, category, platformFilter, typeFilter, remoteOnly, sort, prefs.platformsOff, view],
  );
  const allSavedEntries = useMemo(
    () => Object.values(savedMap).sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1)),
    [savedMap],
  );
  const savedJobs = useMemo(() => {
    const base = filterList(allSavedEntries.map((e) => e.job));
    if (savedStatusFilter === "applied") return base.filter((j) => appliedIds.has(j.id));
    if (savedStatusFilter === "pending") return base.filter((j) => !appliedIds.has(j.id));
    return base;
  }, [allSavedEntries, savedStatusFilter, appliedIds, search, category, platformFilter, typeFilter, remoteOnly, sort, prefs.platformsOff, view]);

  const activeJobsCount = useMemo(
    () => jobs.filter((j) => !prefs.platformsOff.includes(j.platform)).length,
    [jobs, prefs.platformsOff],
  );
  const newTodayCount = useMemo(
    () => jobs.filter((j) => j.postedMins <= 1440 && !prefs.platformsOff.includes(j.platform)).length,
    [jobs, prefs.platformsOff],
  );
  const onlineSourcesCount = useMemo(
    () => sourceStatus.filter((s) => s.status === "online" && !prefs.platformsOff.includes(s.name)).length,
    [sourceStatus, prefs.platformsOff],
  );

  const hasActiveFilters = Boolean(
    search.trim() || category !== "All" || platformFilter !== "All Sources" || typeFilter !== "All types",
  );

  const handleSelectNotif = (notif: Notif) => {
    if (!prefs.readIds.includes(notif.id)) {
      updatePrefs({ ...prefs, readIds: [...prefs.readIds, notif.id] });
    }
    const found = jobs.find((j) => j.id === notif.jobId) ?? savedMap[notif.jobId]?.job;
    if (found) {
      setSelected(found);
      setNotifOpen(false);
    }
  };

  const handleDismissNotif = (notif: Notif) => {
    updatePrefs({
      ...prefs,
      dismissedNotifIds: Array.from(new Set([...(prefs.dismissedNotifIds ?? []), notif.id])),
    });
  };

  const handleClearAllNotifs = () => {
    updatePrefs({
      ...prefs,
      dismissedNotifIds: Array.from(
        new Set([...(prefs.dismissedNotifIds ?? []), ...notifications.map((n) => n.id)]),
      ),
    });
    showToast("Cleared all notifications");
  };

  const handleSaveToggle = (job: Job) => {
    if (savedMap[job.id]) {
      setConfirmation({
        title: "Remove saved job?",
        message: `Remove “${job.title}” at ${job.company} from your saved list?`,
        confirmLabel: "Remove",
        destructive: true,
        onConfirm: () => toggleSave(job),
      });
    } else {
      toggleSave(job);
    }
  };

  const navBadges: Partial<Record<View, number>> = {
    live: unreadCount,
    saved: allSavedEntries.length,
    alerts: activeAlerts.length,
  };

  function renderLayoutToggle() {
    return (
      <div
        className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--surface)] p-0.5"
        role="group"
        aria-label="Layout mode"
      >
        <button
          type="button"
          aria-pressed={layoutMode === "timeline"}
          onClick={() => setLayoutMode("timeline")}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
            layoutMode === "timeline"
              ? "bg-[var(--ink)] text-white"
              : "text-[var(--muted)] hover:text-[var(--ink)]"
          }`}
        >
          <TimelineIcon size="xs" />
          Timeline
        </button>
        <button
          type="button"
          aria-pressed={layoutMode === "list"}
          onClick={() => setLayoutMode("list")}
          className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors ${
            layoutMode === "list"
              ? "bg-[var(--ink)] text-white"
              : "text-[var(--muted)] hover:text-[var(--ink)]"
          }`}
        >
          <ListIcon size="xs" />
          List
        </button>
      </div>
    );
  }

  function renderJobCollection(
    list: Job[],
    mode: "timeline" | "list",
    emptyTitle: string,
    emptyDesc: string,
    showReset = true,
  ) {
    if (syncing && !list.length) return <SkeletonList count={6} />;
    if (!list.length) {
      return (
        <EmptyState
          icon={<SearchIcon size="md" />}
          title={emptyTitle}
          description={emptyDesc}
          action={
            showReset && hasActiveFilters ? (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Reset filters
              </Button>
            ) : undefined
          }
        />
      );
    }

    const slice = list.slice(0, visibleCount);
    const remaining = list.length - slice.length;

    return (
      <div className="space-y-4">
        {mode === "timeline" ? (
          <JobTimeline
            jobs={slice}
            savedIds={savedIds}
            appliedIds={appliedIds}
            bellIds={bellIds}
            newJobIds={newJobIds}
            alertMatchByJobId={alertMatchByJobId}
            onOpen={setSelected}
            onApply={apply}
            onToggleSave={handleSaveToggle}
            onToggleApplied={toggleApplied}
            onToggleBell={toggleBell}
            onTagClick={(tag) => {
              setSearch(tag);
              if (view !== "dashboard" && view !== "live" && view !== "saved") setView("dashboard");
            }}
          />
        ) : (
          <div className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
            {slice.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                isSaved={savedIds.has(job.id)}
                isApplied={appliedIds.has(job.id)}
                bellOn={bellIds.has(job.id)}
                isNew={newJobIds.has(job.id)}
                alertMatch={alertMatchByJobId[job.id]}
                onOpen={setSelected}
                onApply={apply}
                onToggleSave={handleSaveToggle}
                onToggleApplied={toggleApplied}
                onToggleBell={toggleBell}
                onTagClick={(tag) => {
                  setSearch(tag);
                  if (view !== "dashboard" && view !== "live" && view !== "saved") setView("dashboard");
                }}
              />
            ))}
          </div>
        )}

        {remaining > 0 && (
          <div className="flex justify-center pt-1">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            >
              Show more ({remaining} remaining)
            </Button>
          </div>
        )}
      </div>
    );
  }

  /* ---------- Auth Screen ---------- */
  if (authStatus !== "signed-in") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-5 py-12 text-[var(--ink)]">
        <section className="w-full max-w-[380px]">
          <div className="mb-8 flex items-center justify-center gap-2.5">
            <BrandMark size={30} className={authStatus === "checking" || loginBusy ? "brand-pulse" : ""} />
            <span className="text-[19px] font-semibold tracking-tight">JobPulse</span>
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-7">
            {authStatus === "checking" ? (
              <div className="py-6 text-center">
                <RefreshIcon size="lg" className="mx-auto animate-spin text-[var(--faint)]" />
                <p className="mt-3 text-[13px] text-[var(--muted)]" role="status">
                  Checking session...
                </p>
              </div>
            ) : authStatus === "error" ? (
              <div>
                <h1 className="text-[18px] font-semibold tracking-tight">Sign-in unavailable</h1>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--muted)]">{loginError}</p>
                <Button variant="primary" size="md" className="mt-5 w-full" onClick={() => window.location.reload()}>
                  Retry
                </Button>
              </div>
            ) : (
              <>
                <div className="mb-6">
                  <h1 className="text-[19px] font-semibold tracking-tight">Sign in</h1>
                  <p className="mt-1 text-[13px] text-[var(--muted)]">
                    Enter your credentials to open JobPulse.
                  </p>
                </div>

                <form className="space-y-4" onSubmit={submitLogin}>
                  <label className="block text-[13px] font-medium text-[var(--ink)]" htmlFor="admin-email">
                    Email
                    <input
                      id="admin-email"
                      type="email"
                      autoComplete="username"
                      required
                      maxLength={320}
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--faint)] focus:border-[var(--ink)]"
                    />
                  </label>

                  <label className="block text-[13px] font-medium text-[var(--ink)]" htmlFor="admin-password">
                    Password
                    <input
                      id="admin-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      maxLength={1024}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--faint)] focus:border-[var(--ink)]"
                    />
                  </label>

                  {authConfigured && (
                    <>
                      <div className="flex justify-center py-1" aria-label="Security verification">
                        <div ref={turnstileContainer} />
                      </div>
                      {turnstileStatus === "loading" && (
                        <p className="text-center text-[12px] text-[var(--faint)]" role="status">
                          Loading verification...
                        </p>
                      )}
                    </>
                  )}

                  {loginError && (
                    <p
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-[var(--danger)]"
                      role="alert"
                    >
                      {loginError}
                    </p>
                  )}

                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={loginBusy || (authConfigured && !turnstileToken)}
                    className="w-full"
                  >
                    {loginBusy ? "Signing in..." : "Sign in"}
                  </Button>
                </form>
              </>
            )}
          </div>
        </section>
      </main>
    );
  }

  /* ---------- Main Workspace ---------- */
  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col border-r border-[var(--line)] bg-[var(--surface)] px-3 py-5 lg:flex">
        <button
          type="button"
          onClick={() => setView("dashboard")}
          className="flex items-center gap-2.5 px-2.5 text-left"
        >
          <BrandMark size={26} />
          <span className="whitespace-nowrap text-[16px] font-semibold tracking-tight text-[var(--ink)]">
            JobPulse
          </span>
        </button>

        <nav aria-label="Sidebar navigation" className="mt-7 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            const badge = navBadges[item.id] ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                aria-current={active ? "page" : undefined}
                className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium transition-all duration-150 active:scale-[0.98] ${
                  active
                    ? "bg-[var(--surface-subtle)] text-[var(--ink)]"
                    : "text-[var(--muted)] hover:bg-[var(--surface-subtle)]/60 hover:text-[var(--ink)]"
                }`}
              >
                <Icon size="sm" strokeWidth={active ? 1.85 : 1.55} />
                <span className="flex-1 truncate">{item.label}</span>
                {badge > 0 && (
                  <span key={badge} className="pop-in font-mono text-[11px] text-[var(--faint)] tabular-nums">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-[var(--line)] px-2.5 pt-4">
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="inline-flex items-center gap-2 font-medium text-[var(--ink)]">
              {liveOn && <span aria-hidden="true" className="live-dot" />}
              {liveOn ? "Auto-refresh on" : "Auto-refresh off"}
            </span>
            <Switch
              checked={liveOn}
              label="Toggle automatic 15-minute feed refresh"
              onChange={() => setLiveOn((v) => !v)}
            />
          </div>
          <p className="mt-1.5 font-mono text-[11px] text-[var(--faint)] tabular-nums">
            Synced {lastSync} · {onlineSourcesCount}/{PLATFORMS.length} APIs
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--surface)]/95 px-4 backdrop-blur-md sm:gap-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setView("dashboard")}
              className="flex shrink-0 items-center gap-2 lg:hidden"
              aria-label="JobPulse home"
            >
              <BrandMark size={24} />
              <span className="hidden text-[14px] font-semibold tracking-tight text-[var(--ink)] sm:inline lg:hidden">
                JobPulse
              </span>
            </button>
            <span aria-hidden="true" className="hidden text-[var(--line-strong)] sm:inline lg:hidden">/</span>
            <span className="truncate whitespace-nowrap text-[14px] font-semibold text-[var(--ink)]">
              {NAV_ITEMS.find((n) => n.id === view)?.label}
            </span>
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            <label className="relative hidden w-full max-w-xs sm:block md:max-w-sm">
              <SearchIcon
                size="sm"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]"
              />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (view !== "dashboard" && view !== "live" && view !== "saved") {
                    setView("dashboard");
                  }
                }}
                placeholder="Search remote roles, skills, platforms..."
                aria-label="Search jobs"
                className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-9 pr-3 text-[13px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--faint)] focus:border-[var(--ink)] focus:bg-[var(--surface)]"
              />
            </label>

            <IconButton
              label="Refresh all remote job feeds"
              disabled={syncing}
              onClick={() => void loadJobs(true)}
            >
              <RefreshIcon size="sm" className={syncing ? "animate-spin" : ""} />
            </IconButton>

            <div className="relative">
              <IconButton label="Open notifications" onClick={() => setNotifOpen(true)}>
                <BellIcon size="sm" />
              </IconButton>
              {unreadCount > 0 && (
                <span
                  key={unreadCount}
                  aria-label={`${unreadCount} unread notifications`}
                  className="pop-in pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--ink)] px-1 font-mono text-[10px] font-medium text-white tabular-nums"
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
          {/* Page Header */}
          <div className="flex flex-col gap-3.5 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <h1 className="text-balance text-[22px] font-semibold leading-tight tracking-tight text-[var(--ink)] sm:text-[26px]">
                {VIEW_META[view].title}
              </h1>
              <p className="mt-1 text-[13px] text-[var(--muted)]">{VIEW_META[view].subtitle}</p>
            </div>
            {(view === "dashboard" || view === "live") && (
              <div className="flex flex-wrap items-center gap-2">
                {renderLayoutToggle()}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setLiveOn((v) => !v)}
                >
                  {liveOn ? <PauseIcon size="xs" /> : <PlayIcon size="xs" />}
                  {liveOn ? "Pause" : "Resume"}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={syncing}
                  onClick={() => void loadJobs(true)}
                >
                  <RefreshIcon size="xs" className={syncing ? "animate-spin" : ""} />
                  Sync
                </Button>
              </div>
            )}
            {view === "saved" && allSavedEntries.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  exportSavedAsCsv(allSavedEntries, prefs.appliedIds);
                  showToast("Exported saved jobs CSV");
                }}
              >
                <DownloadIcon size="xs" />
                Export CSV
              </Button>
            )}
          </div>

          {/* Mobile Search */}
          {(view === "dashboard" || view === "live" || view === "saved") && (
            <label className="relative mt-4 block sm:hidden">
              <SearchIcon
                size="sm"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search remote roles, skills, platforms..."
                aria-label="Search jobs"
                className="h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] pl-9 pr-3 text-[14px] text-[var(--ink)] outline-none placeholder:text-[var(--faint)] focus:border-[var(--ink)]"
              />
            </label>
          )}

          {/* ---------- DASHBOARD ---------- */}
          {view === "dashboard" && (
            <div key="dashboard" className="view-in mt-6 space-y-5">
              <MetricStrip
                items={[
                  { label: "Remote listings", value: activeJobsCount },
                  { label: "Posted today", value: newTodayCount },
                  { label: "Saved jobs", value: allSavedEntries.length },
                  { label: "APIs online", value: `${onlineSourcesCount}/${PLATFORMS.length}` },
                ]}
              />

              {/* Compact platform logo filter strip */}
              <div className="no-scrollbar -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5">
                <button
                  type="button"
                  onClick={() => setPlatformFilter("All Sources")}
                  className={`flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-[12px] font-medium transition-all duration-150 active:scale-[0.96] ${
                    platformFilter === "All Sources"
                      ? "border-[var(--ink)] bg-[var(--ink)] text-white shadow-sm"
                      : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
                  }`}
                >
                  All sources
                  <span className={`font-mono text-[11px] tabular-nums ${platformFilter === "All Sources" ? "text-white/75" : "text-[var(--faint)]"}`}>
                    {activeJobsCount}
                  </span>
                </button>
                {PLATFORMS.map((p) => {
                  const off = prefs.platformsOff.includes(p);
                  if (off) return null;
                  const count = jobs.filter((j) => j.platform === p).length;
                  const active = platformFilter === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPlatformFilter(active ? "All Sources" : p)}
                      className={`group flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border pl-1.5 pr-3 text-[12px] font-medium transition-all duration-150 active:scale-[0.96] ${
                        active
                          ? "border-[var(--ink)] bg-[var(--ink)] text-white shadow-sm"
                          : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)]"
                      }`}
                    >
                      <PlatformMark
                        platform={p}
                        size={22}
                        className="transition-transform duration-150 group-hover:scale-105"
                      />
                      <span>{p}</span>
                      <span className={`font-mono text-[11px] tabular-nums ${active ? "text-white/75" : "text-[var(--faint)]"}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <FilterBar
                category={category}
                onCategory={setCategory}
                platform={platformFilter}
                onPlatform={setPlatformFilter}
                jobType={typeFilter}
                onJobType={setTypeFilter}
                sort={sort}
                onSort={setSort}
                remoteOnly={remoteOnly}
                onRemoteOnly={() => setRemoteOnly((v) => !v)}
                hasActiveFilters={hasActiveFilters}
                onClear={clearFilters}
              />

              <div className="flex items-center justify-between text-[12px] text-[var(--faint)]">
                <span className="font-mono tabular-nums">
                  {dashboardJobs.length} remote {dashboardJobs.length === 1 ? "listing" : "listings"}
                  {newJobIds.size > 0 ? ` · ${newJobIds.size} new` : ""}
                </span>
                <span className="font-mono tabular-nums">Synced {lastSync}</span>
              </div>

              {jobsError && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-[var(--warn)]">
                  {jobsError}
                </p>
              )}

              {renderJobCollection(
                dashboardJobs,
                layoutMode,
                "No matching remote jobs",
                "Try adjusting your search or resetting filters to see all live remote listings.",
              )}

              <ExternalBoardsPanel query={search || (category !== "All" ? category : "remote")} />
            </div>
          )}

          {/* ---------- LIVE TIMELINE ---------- */}
          {view === "live" && (
            <div key="live" className="view-in mt-6 space-y-5">
              {/* Source health overview with logos */}
              <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-5 py-3">
                  <h2 className="text-[13px] font-semibold text-[var(--ink)]">Live API sources</h2>
                  <span className="inline-flex items-center gap-2 text-[12px] text-[var(--faint)]">
                    {liveOn && <span aria-hidden="true" className="live-dot" />}
                    {liveOn ? "Auto-syncs every 15 minutes" : "Auto-sync paused"}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-px bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-4">
                  {PLATFORMS.map((p) => {
                    const src = sourceStatus.find((s) => s.name === p);
                    const off = prefs.platformsOff.includes(p);
                    const label = off
                      ? "Hidden"
                      : src?.status === "online"
                        ? "Online"
                        : src?.status === "unavailable"
                          ? "Unavailable"
                          : "Pending";
                    const colorClass = off
                      ? "text-[var(--faint)]"
                      : src?.status === "online"
                        ? "text-[var(--ok)]"
                        : src?.status === "unavailable"
                          ? "text-[var(--warn)]"
                          : "text-[var(--muted)]";
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          if (!off) {
                            setPlatformFilter(platformFilter === p ? "All Sources" : p);
                          }
                        }}
                        className={`flex items-center justify-between gap-2 px-4 py-3 text-left text-[12px] transition-colors hover:bg-[var(--surface-subtle)] ${
                          platformFilter === p ? "bg-[var(--surface-subtle)]" : "bg-[var(--surface)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--ink)]">
                          <PlatformMark platform={p} size={26} />
                          <span className="truncate">{p}</span>
                        </span>
                        <span className={`shrink-0 font-mono text-[11px] tabular-nums ${colorClass}`}>
                          {!off && src?.status === "online" ? `${src.count}` : label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {fetchLog.length > 0 && (
                  <div className="border-t border-[var(--line)] bg-[var(--surface-subtle)]/40 px-5 py-2.5">
                    <p className="font-mono text-[11px] text-[var(--faint)] tabular-nums">
                      Latest sync ({fetchLog[0].at}): {fetchLog[0].summary}
                    </p>
                  </div>
                )}
              </section>

              <FilterBar
                category={category}
                onCategory={setCategory}
                platform={platformFilter}
                onPlatform={setPlatformFilter}
                jobType={typeFilter}
                onJobType={setTypeFilter}
                sort={sort}
                onSort={setSort}
                remoteOnly={remoteOnly}
                onRemoteOnly={() => setRemoteOnly((v) => !v)}
                hasActiveFilters={hasActiveFilters}
                onClear={clearFilters}
              />

              {renderJobCollection(
                dashboardJobs,
                layoutMode,
                "No listings in timeline",
                "Try clearing your filters or syncing the live remote feeds.",
              )}
            </div>
          )}

          {/* ---------- SAVED ---------- */}
          {view === "saved" && (
            <div key="saved" className="view-in mt-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--surface)] p-0.5"
                  role="tablist"
                  aria-label="Application status filter"
                >
                  {(
                    [
                      { id: "all", label: "All", count: allSavedEntries.length },
                      {
                        id: "pending",
                        label: "To apply",
                        count: allSavedEntries.filter((e) => !appliedIds.has(e.job.id)).length,
                      },
                      {
                        id: "applied",
                        label: "Applied",
                        count: allSavedEntries.filter((e) => appliedIds.has(e.job.id)).length,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = savedStatusFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSavedStatusFilter(tab.id)}
                        className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors ${
                          active
                            ? "bg-[var(--ink)] text-white"
                            : "text-[var(--muted)] hover:text-[var(--ink)]"
                        }`}
                      >
                        {tab.label}
                        <span className={`font-mono text-[11px] tabular-nums ${active ? "text-white/75" : "text-[var(--faint)]"}`}>
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {renderLayoutToggle()}
              </div>

              {allSavedEntries.length === 0 ? (
                <EmptyState
                  icon={<BookmarkIcon size="md" />}
                  title="No saved remote jobs yet"
                  description="Bookmark any role from the timeline to keep it here and track your application progress."
                  action={
                    <Button variant="primary" size="sm" onClick={() => setView("dashboard")}>
                      Browse remote jobs
                    </Button>
                  }
                />
              ) : (
                renderJobCollection(
                  savedJobs,
                  layoutMode,
                  "No saved jobs match these filters",
                  "Switch status tabs or clear your search query to view your bookmarks.",
                )
              )}
            </div>
          )}

          {/* ---------- ALERTS ---------- */}
          {view === "alerts" && (
            <div key="alerts" className="view-in mt-6 grid gap-6 lg:grid-cols-[340px_1fr]">
              <div className="space-y-4">
                <form
                  onSubmit={saveAlertForm}
                  className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-semibold text-[var(--ink)]">
                      {editingAlertId ? "Edit alert" : "Create alert"}
                    </h2>
                    {editingAlertId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingAlertId(null);
                          resetAlertForm();
                        }}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                  <p className="mt-1 text-[12px] text-[var(--faint)]">
                    Receive per-posting or digest notifications for every matching remote job.
                  </p>

                  <label className="mt-4 block text-[13px] font-medium text-[var(--ink)]">
                    Keyword
                    <input
                      value={form.keyword}
                      onChange={(e) => setForm({ ...form, keyword: e.target.value })}
                      placeholder="Optional, e.g. React, Support, SEO"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 text-[13px] text-[var(--ink)] outline-none placeholder:text-[var(--faint)] focus:border-[var(--ink)] focus:bg-[var(--surface)]"
                    />
                  </label>
                  {draftMatchPreview !== null && (
                    <p className="mt-1.5 font-mono text-[11px] text-[var(--faint)] tabular-nums">
                      {draftMatchPreview} current {draftMatchPreview === 1 ? "match" : "matches"} in live feeds
                    </p>
                  )}

                  <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-[13px] font-medium text-[var(--ink)]">
                      Category
                      <div className="relative mt-1.5">
                        <select
                          value={form.category}
                          onChange={(e) => setForm({ ...form, category: e.target.value })}
                          className="h-10 w-full appearance-none truncate rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-3 pr-7 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--ink)] focus:bg-[var(--surface)] sm:text-[12px]"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <ChevronDownIcon
                          size="xs"
                          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--faint)]"
                        />
                      </div>
                    </label>

                    <label className="block text-[13px] font-medium text-[var(--ink)]">
                      Source
                      <div className="relative mt-1.5">
                        <select
                          value={form.platform}
                          onChange={(e) => setForm({ ...form, platform: e.target.value })}
                          className="h-10 w-full appearance-none truncate rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-3 pr-7 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--ink)] focus:bg-[var(--surface)] sm:text-[12px]"
                        >
                          {["All Platforms", ...PLATFORMS].map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <ChevronDownIcon
                          size="xs"
                          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--faint)]"
                        />
                      </div>
                    </label>
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-[13px] font-medium text-[var(--ink)]">
                      Type
                      <div className="relative mt-1.5">
                        <select
                          value={form.jobType}
                          onChange={(e) => setForm({ ...form, jobType: e.target.value })}
                          className="h-10 w-full appearance-none truncate rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-3 pr-7 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--ink)] focus:bg-[var(--surface)] sm:text-[12px]"
                        >
                          {TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <ChevronDownIcon
                          size="xs"
                          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--faint)]"
                        />
                      </div>
                    </label>

                    <label className="block text-[13px] font-medium text-[var(--ink)]">
                      Min salary (USD)
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        inputMode="numeric"
                        value={form.minSalary}
                        onChange={(e) => setForm({ ...form, minSalary: e.target.value })}
                        placeholder="Any"
                        className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 font-mono text-[12px] text-[var(--ink)] outline-none placeholder:text-[var(--faint)] focus:border-[var(--ink)] focus:bg-[var(--surface)] tabular-nums"
                      />
                    </label>
                  </div>

                  <div className="mt-3.5">
                    <span className="block text-[13px] font-medium text-[var(--ink)]">Delivery mode</span>
                    <div className="mt-1.5 grid grid-cols-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
                      {(
                        [
                          { id: "per_posting", label: "Per posting" },
                          { id: "digest", label: "Digest" },
                        ] as const
                      ).map((opt) => {
                        const active = form.deliveryMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setForm({ ...form, deliveryMode: opt.id })}
                            className={`h-8 rounded-md text-[12px] font-medium transition-colors ${
                              active
                                ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                                : "text-[var(--muted)] hover:text-[var(--ink)]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-3.5">
                    <span className="block text-[13px] font-medium text-[var(--ink)]">Cadence</span>
                    <div className="mt-1.5 grid grid-cols-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5">
                      {["Instant", "Daily", "Weekly"].map((f) => {
                        const active = form.frequency === f;
                        return (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setForm({ ...form, frequency: f })}
                            className={`h-8 rounded-md text-[12px] font-medium transition-colors ${
                              active
                                ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                                : "text-[var(--muted)] hover:text-[var(--ink)]"
                            }`}
                          >
                            {f}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-[var(--line)] pt-3.5">
                    <span className="block text-[12px] font-medium text-[var(--muted)]">Channels</span>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 text-[12px] text-[var(--ink)]">
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={form.inAppEnabled}
                          onChange={(e) => setForm({ ...form, inAppEnabled: e.target.checked })}
                          className="h-3.5 w-3.5 accent-[var(--ink)]"
                        />
                        In-app
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={form.emailEnabled}
                          onChange={(e) => setForm({ ...form, emailEnabled: e.target.checked })}
                          className="h-3.5 w-3.5 accent-[var(--ink)]"
                        />
                        Email
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={form.desktopEnabled}
                          onChange={(e) => setForm({ ...form, desktopEnabled: e.target.checked })}
                          className="h-3.5 w-3.5 accent-[var(--ink)]"
                        />
                        Desktop
                      </label>
                    </div>
                  </div>

                  <Button type="submit" variant="primary" size="md" className="mt-5 w-full">
                    <PlusIcon size="sm" />
                    {editingAlertId ? "Save changes" : "Create alert"}
                  </Button>
                </form>

                {/* Quick-add suggested alerts */}
                <section className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
                  <h3 className="text-[12px] font-semibold text-[var(--ink)]">Quick add</h3>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {SUGGESTED_ALERTS.map((s) => (
                      <button
                        key={s.keyword}
                        type="button"
                        onClick={() => quickAddAlert(s.keyword, s.category)}
                        className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[12px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--ink)] hover:text-[var(--ink)]"
                      >
                        + {s.keyword}
                      </button>
                    ))}
                  </div>
                </section>
              </div>

              <section className="min-w-0 space-y-4">
                {browserPermission === "default" && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-5 py-3.5">
                    <div>
                      <h3 className="text-[13px] font-semibold text-[var(--ink)]">Desktop notifications</h3>
                      <p className="mt-0.5 text-[12px] text-[var(--faint)]">
                        Get a browser alert when newly fetched remote jobs match your keywords.
                      </p>
                    </div>
                    <Button variant="primary" size="sm" onClick={enableBrowserNotifications}>
                      Enable alerts
                    </Button>
                  </div>
                )}

                {alerts.length === 0 ? (
                  <EmptyState
                    icon={<BellIcon size="md" />}
                    title="No alerts configured"
                    description="Create a keyword or filter alert to start receiving per-posting or digest notifications."
                  />
                ) : (
                  <div className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
                    {alerts.map((alert) => {
                      const matchedJobs = jobs.filter((j) => jobMatchesAlert(j, alert));
                      const matchCount = matchedJobs.length;
                      const alertTitle = alert.keyword.trim() || (alert.category !== "All" ? alert.category : alert.platform);
                      const channels = [
                        alert.inAppEnabled !== false ? "In-app" : null,
                        alert.emailEnabled !== false ? "Email" : null,
                        alert.desktopEnabled !== false ? "Desktop" : null,
                      ]
                        .filter(Boolean)
                        .join(", ");
                      const details = [
                        alert.category,
                        alert.platform,
                        alert.jobType && alert.jobType !== "All types" ? alert.jobType : null,
                        alert.minSalary && alert.minSalary > 0 ? `$${alert.minSalary.toLocaleString()}+` : null,
                        alert.deliveryMode === "digest" ? "Digest" : "Per posting",
                        alert.frequency,
                        alert.paused ? "Paused" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      return (
                        <article
                          key={alert.id}
                          className={`flex flex-wrap items-center gap-3 px-5 py-4 transition-opacity ${
                            alert.paused ? "opacity-60" : ""
                          }`}
                        >
                          {alert.platform !== "All Platforms" ? (
                            <PlatformMark platform={alert.platform} size={32} />
                          ) : (
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]">
                              <BellIcon size="sm" />
                            </span>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <h3 className="text-[14px] font-semibold text-[var(--ink)] [overflow-wrap:anywhere]">
                                {alertTitle}
                              </h3>
                              <span className="font-mono text-[12px] text-[var(--faint)] tabular-nums">
                                {matchCount} {matchCount === 1 ? "match" : "matches"}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[12px] text-[var(--muted)]">{details}</p>
                            {channels && (
                              <p className="mt-0.5 font-mono text-[11px] text-[var(--faint)]">
                                Channels: {channels}
                              </p>
                            )}
                          </div>

                          <div className="flex w-full flex-wrap items-center justify-end gap-1.5 border-t border-[var(--line)] pt-3 sm:w-auto sm:border-t-0 sm:pt-0">
                            <Button
                              variant="secondary"
                              size="sm"
                              className="mr-auto sm:mr-0"
                              onClick={() => {
                                setSearch(alert.keyword);
                                setCategory(alert.category);
                                setPlatformFilter(
                                  alert.platform === "All Platforms" ? "All Sources" : alert.platform,
                                );
                                setTypeFilter(alert.jobType ?? "All types");
                                setView("dashboard");
                              }}
                            >
                              View
                            </Button>
                            <IconButton
                              label={`Preview email for ${alertTitle}`}
                              onClick={() => {
                                if (!matchedJobs.length) {
                                  showToast("No matching live jobs yet to preview.", "error");
                                  return;
                                }
                                setEmailPreview({
                                  jobs: matchedJobs,
                                  alert,
                                  mode: alert.deliveryMode ?? "per_posting",
                                });
                              }}
                            >
                              <MailIcon size="sm" />
                            </IconButton>
                            <IconButton
                              label={`Edit alert ${alertTitle}`}
                              onClick={() => {
                                setEditingAlertId(alert.id);
                                setForm({
                                  keyword: alert.keyword,
                                  category: alert.category,
                                  platform: alert.platform,
                                  jobType: alert.jobType ?? "All types",
                                  minSalary: alert.minSalary ? String(alert.minSalary) : "",
                                  frequency: alert.frequency,
                                  deliveryMode: alert.deliveryMode ?? "per_posting",
                                  inAppEnabled: alert.inAppEnabled !== false,
                                  emailEnabled: alert.emailEnabled !== false,
                                  desktopEnabled: alert.desktopEnabled !== false,
                                });
                              }}
                            >
                              <EditIcon size="sm" />
                            </IconButton>
                            <IconButton
                              label={alert.paused ? "Resume alert" : "Pause alert"}
                              onClick={() => toggleAlertPause(alert)}
                            >
                              {alert.paused ? <PlayIcon size="sm" /> : <PauseIcon size="sm" />}
                            </IconButton>
                            <IconButton
                              label={`Delete alert ${alertTitle}`}
                              onClick={() =>
                                setConfirmation({
                                  title: "Delete alert?",
                                  message: `Permanently delete the “${alertTitle}” alert?`,
                                  confirmLabel: "Delete",
                                  destructive: true,
                                  onConfirm: () => deleteAlert(alert),
                                })
                              }
                            >
                              <TrashIcon size="sm" />
                            </IconButton>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ---------- PLATFORMS / SOURCES & API ENDPOINTS ---------- */}
          {view === "platforms" && (
            <div key="platforms" className="view-in mt-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[13px] text-[var(--muted)]">
                  All {PLATFORMS.length} live sources return verified remote-only job postings via public endpoints.
                </p>
                <Button variant="primary" size="sm" disabled={syncing} onClick={() => void loadJobs(true)}>
                  <RefreshIcon size="xs" className={syncing ? "animate-spin" : ""} />
                  Refresh all APIs
                </Button>
              </div>

              <div className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
                {PLATFORMS.map((p) => {
                  const meta = PLATFORM_META[p];
                  const off = prefs.platformsOff.includes(p);
                  const src = sourceStatus.find((s) => s.name === p);
                  const inFeed = jobs.filter((j) => j.platform === p).length;
                  const endpoint = src?.endpoint || meta.endpoint;
                  const statusLabel = off
                    ? "Hidden"
                    : src?.status === "online"
                      ? "Online"
                      : src?.status === "unavailable"
                        ? "Unavailable"
                        : "Pending";
                  const statusColor = off
                    ? "text-[var(--faint)]"
                    : src?.status === "online"
                      ? "text-[var(--ok)]"
                      : src?.status === "unavailable"
                        ? "text-[var(--warn)]"
                        : "text-[var(--muted)]";

                  return (
                    <article
                      key={p}
                      className={`flex flex-col gap-3.5 px-5 py-4 lg:flex-row lg:items-center lg:justify-between ${
                        off ? "opacity-65" : ""
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <PlatformMark platform={p} size={40} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <h2 className="text-[15px] font-semibold text-[var(--ink)]">{p}</h2>
                            <span className="font-mono text-[11px] text-[var(--faint)]">{meta.format}</span>
                            <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                            <span className={`text-[12px] font-medium ${statusColor}`}>{statusLabel}</span>
                            <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                            <span className="font-mono text-[12px] text-[var(--muted)] tabular-nums">
                              {inFeed} jobs
                            </span>
                            {typeof src?.latencyMs === "number" && (
                              <>
                                <span aria-hidden="true" className="text-[var(--line-strong)]">·</span>
                                <span className="font-mono text-[11px] text-[var(--faint)] tabular-nums">
                                  {src.latencyMs}ms
                                </span>
                              </>
                            )}
                          </div>
                          <p className="mt-0.5 text-[12px] text-[var(--muted)]">{meta.description}</p>
                          <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
                            <code className="min-w-0 flex-1 truncate rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)] sm:flex-initial">
                              {endpoint}
                            </code>
                            <button
                              type="button"
                              aria-label={`Copy ${p} API URL`}
                              onClick={() => copyEndpoint(endpoint, p)}
                              className="shrink-0 rounded p-1 text-[var(--faint)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                            >
                              <CopyIcon size="xs" />
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between gap-2.5 pl-0 sm:justify-start sm:pl-[54px] lg:pl-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={off}
                          onClick={() => {
                            setPlatformFilter(p);
                            setView("dashboard");
                          }}
                        >
                          View jobs
                          <ArrowUpRightIcon size="xs" />
                        </Button>
                        <Switch
                          checked={!off}
                          label={`Toggle ${p} feed`}
                          onChange={() => togglePlatform(p)}
                        />
                      </div>
                    </article>
                  );
                })}
              </div>

              <ExternalBoardsPanel query={search || "remote"} defaultOpen />
            </div>
          )}

          {/* ---------- SETTINGS ---------- */}
          {view === "settings" && (
            <div key="settings" className="view-in mt-6 max-w-2xl space-y-6">
              <section className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
                <div className="flex items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <h2 className="text-[14px] font-semibold text-[var(--ink)]">In-app notifications</h2>
                    <p className="mt-0.5 text-[12px] text-[var(--faint)]">
                      Show alert matches, watched roles, and newly arrived jobs in the drawer.
                    </p>
                  </div>
                  <Switch
                    checked={prefs.push}
                    label="In-app notifications"
                    onChange={() => {
                      updatePrefs({ ...prefs, push: !prefs.push });
                      showToast(`In-app notifications ${prefs.push ? "disabled" : "enabled"}`);
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <h2 className="text-[14px] font-semibold text-[var(--ink)]">Desktop notifications</h2>
                    <p className="mt-0.5 text-[12px] text-[var(--faint)]">
                      {browserPermission === "unsupported"
                        ? "Not supported in this browser."
                        : browserPermission === "denied"
                          ? "Blocked in browser site settings."
                          : browserPermission === "granted"
                            ? "Permission granted — alerts fire when new matches arrive."
                            : "Request browser permission for new alert match popups."}
                    </p>
                  </div>
                  {browserPermission === "granted" ? (
                    <Switch
                      checked={prefs.browserNotifs}
                      label="Desktop notifications"
                      onChange={() => {
                        updatePrefs({ ...prefs, browserNotifs: !prefs.browserNotifs });
                        showToast(`Desktop notifications ${prefs.browserNotifs ? "paused" : "enabled"}`);
                      }}
                    />
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={browserPermission !== "default"}
                      onClick={enableBrowserNotifications}
                    >
                      {browserPermission === "denied" ? "Blocked" : "Enable"}
                    </Button>
                  )}
                </div>

                <div className="space-y-3.5 px-5 py-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="text-[14px] font-semibold text-[var(--ink)]">Notification sounds</h2>
                      <p className="mt-0.5 text-[12px] text-[var(--faint)]">
                        Play a subtle chime when new remote jobs or alert matches arrive.
                      </p>
                    </div>
                    <Switch
                      checked={prefs.soundEnabled !== false}
                      label="Notification sounds"
                      onChange={() => {
                        const nextEnabled = prefs.soundEnabled === false;
                        updatePrefs({ ...prefs, soundEnabled: nextEnabled });
                        if (nextEnabled) {
                          playNotificationSound(prefs.soundTone ?? "chime", prefs.soundVolume ?? 65);
                        }
                        showToast(`Notification sounds ${nextEnabled ? "enabled" : "muted"}`);
                      }}
                    />
                  </div>

                  {prefs.soundEnabled !== false && (
                    <div className="expand-in space-y-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--surface)] p-0.5">
                          {SOUND_TONES.map((tone) => {
                            const active = (prefs.soundTone ?? "chime") === tone.id;
                            return (
                              <button
                                key={tone.id}
                                type="button"
                                onClick={() => {
                                  updatePrefs({ ...prefs, soundTone: tone.id });
                                  playNotificationSound(tone.id, prefs.soundVolume ?? 65);
                                }}
                                className={`h-8 rounded-md px-3 text-[12px] font-medium transition-colors ${
                                  active
                                    ? "bg-[var(--ink)] text-white"
                                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                                }`}
                              >
                                {tone.label}
                              </button>
                            );
                          })}
                        </div>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => playNotificationSound(prefs.soundTone ?? "chime", prefs.soundVolume ?? 65)}
                        >
                          <VolumeIcon size="xs" />
                          Test
                        </Button>
                      </div>

                      <label className="flex items-center gap-3 text-[12px] text-[var(--muted)]">
                        <span className="shrink-0">Volume</span>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={5}
                          value={prefs.soundVolume ?? 65}
                          onChange={(e) => {
                            updatePrefs({ ...prefs, soundVolume: Number(e.target.value) });
                          }}
                          aria-label="Notification sound volume"
                          className="h-1.5 flex-1 cursor-pointer accent-[var(--ink)]"
                        />
                        <span className="w-9 shrink-0 text-right font-mono tabular-nums text-[var(--ink)]">
                          {prefs.soundVolume ?? 65}%
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <h2 className="text-[14px] font-semibold text-[var(--ink)]">Daily digest preference</h2>
                    <p className="mt-0.5 text-[12px] text-[var(--faint)]">
                      Save your preference for a daily remote-job summary.
                    </p>
                  </div>
                  <Switch
                    checked={prefs.digest}
                    label="Daily digest preference"
                    onChange={() => {
                      updatePrefs({ ...prefs, digest: !prefs.digest });
                      showToast(`Daily digest ${prefs.digest ? "disabled" : "enabled"}`);
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <h2 className="text-[14px] font-semibold text-[var(--ink)]">Default sort order</h2>
                    <p className="mt-0.5 text-[12px] text-[var(--faint)]">
                      Choose how job feeds are ordered when opening JobPulse.
                    </p>
                  </div>
                  <div className="relative">
                    <select
                      aria-label="Default sort order"
                      value={prefs.defaultSort}
                      onChange={(e) => {
                        const value = e.target.value as "newest" | "salary";
                        updatePrefs({ ...prefs, defaultSort: value });
                        setSort(value);
                        showToast("Saved default sort order");
                      }}
                      className="h-9 appearance-none rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-3 pr-8 text-[13px] font-medium text-[var(--ink)] outline-none focus:border-[var(--ink)]"
                    >
                      <option value="newest">Newest first</option>
                      <option value="salary">Highest salary</option>
                    </select>
                    <ChevronDownIcon
                      size="xs"
                      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--faint)]"
                    />
                  </div>
                </div>
              </section>

              <section className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <h2 className="text-[14px] font-semibold text-[var(--ink)]">Export workspace data</h2>
                    <p className="mt-0.5 font-mono text-[12px] text-[var(--faint)] tabular-nums">
                      {allSavedEntries.length} saved · {alerts.length} alerts · {prefs.appliedIds.length} applied
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={allSavedEntries.length === 0}
                      onClick={() => {
                        exportSavedAsCsv(allSavedEntries, prefs.appliedIds);
                        showToast("Downloaded CSV export");
                      }}
                    >
                      <DownloadIcon size="xs" />
                      CSV
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        exportWorkspaceJson(savedMap, alerts, prefs);
                        showToast("Downloaded JSON backup");
                      }}
                    >
                      <DownloadIcon size="xs" />
                      JSON
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <h2 className="text-[14px] font-semibold text-[var(--ink)]">Reset local data</h2>
                    <p className="mt-0.5 text-[12px] text-[var(--faint)]">
                      Clear saved jobs, alerts, seen history, and preferences in this browser.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setConfirmation({
                        title: "Reset local data?",
                        message: "This clears all saved jobs, alerts, and preferences saved in this browser.",
                        confirmLabel: "Reset data",
                        destructive: true,
                        onConfirm: () => {
                          clearLocalData();
                          setSavedMap({});
                          setAlerts([]);
                          setNewJobIds(new Set());
                          setPrefs(DEFAULT_PREFS);
                          setRemoteOnly(true);
                          setSort("newest");
                          showToast("Cleared local workspace data");
                        },
                      })
                    }
                  >
                    <TrashIcon size="xs" />
                    Reset
                  </Button>
                </div>
              </section>

              {authConfigured && (
                <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-5 py-4">
                  <div>
                    <h2 className="text-[14px] font-semibold text-[var(--ink)]">Session</h2>
                    <p className="mt-0.5 text-[12px] text-[var(--faint)]">
                      Sign out of this browser session.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setConfirmation({
                        title: "Sign out?",
                        message: "You will need to sign in again to access JobPulse on this browser.",
                        confirmLabel: "Sign out",
                        destructive: true,
                        onConfirm: signOut,
                      })
                    }
                  >
                    <LogOutIcon size="xs" />
                    Sign out
                  </Button>
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile & Tablet Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--surface)]/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto flex h-14 max-w-lg items-stretch justify-between">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            const badge = navBadges[item.id] ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setView(item.id)}
                className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-all duration-150 active:scale-[0.92] ${
                  active ? "text-[var(--ink)]" : "text-[var(--faint)]"
                }`}
              >
                <span className="relative">
                  <Icon size="md" strokeWidth={active ? 1.9 : 1.5} />
                  {badge > 0 && (
                    <span
                      key={badge}
                      className="pop-in absolute -right-2 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--ink)] px-0.5 font-mono text-[9px] text-white tabular-nums"
                    >
                      {badge > 9 ? "9+" : badge}
                    </span>
                  )}
                </span>
                <span className="truncate whitespace-nowrap">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Overlays */}
      {notifOpen && (
        <NotificationDrawer
          notifications={notifications}
          readIds={prefs.readIds}
          browserPermission={browserPermission}
          onEnableBrowserNotifs={enableBrowserNotifications}
          onMarkAllRead={() => {
            updatePrefs({
              ...prefs,
              readIds: Array.from(new Set([...prefs.readIds, ...notifications.map((n) => n.id)])),
            });
            showToast("Marked all notifications read");
          }}
          onClearAll={handleClearAllNotifs}
          onDismiss={handleDismissNotif}
          onSelect={handleSelectNotif}
          soundEnabled={prefs.soundEnabled !== false}
          onToggleSound={() => {
            const nextEnabled = prefs.soundEnabled === false;
            updatePrefs({ ...prefs, soundEnabled: nextEnabled });
            if (nextEnabled) {
              playNotificationSound(prefs.soundTone ?? "chime", prefs.soundVolume ?? 65);
            }
            showToast(`Notification sounds ${nextEnabled ? "enabled" : "muted"}`);
          }}
          onEmailNotif={(notif) => {
            const matched = notif.matchedJobs?.length
              ? notif.matchedJobs
              : jobs.filter((j) => j.id === notif.jobId);
            if (!matched.length) {
              showToast("Listing is no longer in the live feed.", "error");
              return;
            }
            const alert = notif.alertId ? alerts.find((a) => a.id === notif.alertId) : undefined;
            setNotifOpen(false);
            setEmailPreview({
              jobs: matched,
              alert,
              mode: notif.id.startsWith("digest:") ? "digest" : "per_posting",
            });
          }}
          onClose={() => setNotifOpen(false)}
        />
      )}

      {selected && (
        <JobDetailModal
          job={selected}
          isSaved={savedIds.has(selected.id)}
          isApplied={appliedIds.has(selected.id)}
          bellOn={bellIds.has(selected.id)}
          onClose={() => setSelected(null)}
          onApply={apply}
          onEmail={(job) => setEmailPreview({ jobs: [job], mode: "per_posting" })}
          onToggleSave={handleSaveToggle}
          onToggleApplied={toggleApplied}
          onToggleBell={toggleBell}
          onTagClick={(tag) => {
            setSearch(tag);
            setView("dashboard");
          }}
        />
      )}

      {emailPreview && (
        <EmailPreviewModal
          jobs={emailPreview.jobs}
          alert={emailPreview.alert}
          initialMode={emailPreview.mode}
          onClose={() => setEmailPreview(null)}
          onNotify={showToast}
        />
      )}

      {confirmation && (
        <ConfirmDialog
          title={confirmation.title}
          message={confirmation.message}
          confirmLabel={confirmation.confirmLabel}
          destructive={confirmation.destructive}
          busy={confirmationBusy}
          onCancel={() => !confirmationBusy && setConfirmation(null)}
          onConfirm={runConfirmation}
        />
      )}

      {showScrollTop && (
        <button
          type="button"
          aria-label="Back to top"
          title="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="surface-in fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)]/95 text-[var(--ink)] shadow-lg backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--line-strong)] active:scale-95 lg:bottom-6 lg:right-6"
        >
          <ChevronDownIcon size="sm" className="rotate-180" />
        </button>
      )}

      {toast && (
        <Toast
          message={toast.message}
          tone={toast.tone}
          onDismiss={() => setToast(null)}
        />
      )}
    </div>
  );
}
