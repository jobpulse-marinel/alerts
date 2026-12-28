import { hasValidSession, jsonResponse, resolveAuthEnv, type AuthEnv, type KVNamespaceLike, type PagesFunction } from "../_shared/auth";

type JobsEnv = AuthEnv & { JOBS_CACHE_KV?: KVNamespaceLike };

export type NormalizedJob = {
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

type SourceKey = keyof typeof SOURCE_URLS;

const FEED_CACHE_KEY = "public-jobs-feed:v2";
const FEED_TTL_SECONDS = 900;
const MAX_PER_SOURCE = 100;

export const SOURCE_URLS = {
  "Remote OK": "https://remoteok.com/api",
  "Jobicy": "https://jobicy.com/api/jobs?count=100",
  "We Work Remotely": "https://weworkremotely.com/remote-jobs.rss",
  "Remotive": "https://remotive.com/api/remote-jobs?limit=100",
  "Arbeitnow": "https://www.arbeitnow.com/api/job-board-api",
  "Working Nomads": "https://www.workingnomads.com/api/exposed_jobs/",
  "Himalayas": "https://himalayas.app/jobs/api?limit=50",
  "NoDesk": "https://nodesk.co/remote-jobs/index.xml",
} as const;

const ALLOWED_HOSTS: Record<SourceKey, string[]> = {
  "Remote OK": ["remoteok.com", "www.remoteok.com"],
  "Jobicy": ["jobicy.com", "www.jobicy.com"],
  "We Work Remotely": ["weworkremotely.com", "www.weworkremotely.com"],
  "Remotive": ["remotive.com", "www.remotive.com", "remotive.io"],
  "Arbeitnow": ["arbeitnow.com", "www.arbeitnow.com"],
  "Working Nomads": ["workingnomads.com", "www.workingnomads.com"],
  "Himalayas": ["himalayas.app", "www.himalayas.app"],
  "NoDesk": ["nodesk.co", "www.nodesk.co"],
};

const SOURCE_NAMES = Object.keys(SOURCE_URLS) as SourceKey[];

function safeSourceUrl(value: unknown, source: SourceKey): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !ALLOWED_HOSTS[source].includes(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n: string) => {
      const code = Number(n);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => {
      const code = parseInt(n, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    });
}

function plainText(value: unknown, max = 900) {
  if (typeof value !== "string") return "";
  return decodeEntities(
    value
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  ).slice(0, max);
}

function classify(value: string) {
  const text = value.toLowerCase();
  if (/customer support|customer service|call center|help desk|technical support|client success|support engineer/.test(text)) return "Customer Support";
  if (/affiliate marketing|affiliate manager|affiliate partnerships|publisher manager/.test(text)) return "Affiliate Marketing";
  if (/email marketing|klaviyo|mailchimp|lifecycle marketing|email campaign/.test(text)) return "Email Marketing";
  if (/search engine optimization|\bseo\b/.test(text)) return "SEO";
  if (/social media|community manager|social content/.test(text)) return "Social Media";
  if (/paid ads|ppc|google ads|meta ads|paid search|performance marketing/.test(text)) return "Paid Ads / PPC";
  if (/content marketing|content strategist|content manager/.test(text)) return "Content Marketing";
  if (/crm|marketing automation|hubspot|salesforce marketing|marketo/.test(text)) return "CRM / Automation";
  if (/influencer|creator partnerships|creator marketing/.test(text)) return "Influencer Marketing";
  if (/marketing|growth|brand manager|digital campaign/.test(text)) return "Digital Marketing";
  if (/sales|account executive|business development|lead generation|revenue/.test(text)) return "Sales";
  if (/data analyst|data scientist|data engineer|business intelligence|analytics engineer|bi analyst|snowflake/.test(text)) return "Data & Analytics";
  if (/software|developer|engineer|programming|devops|cloud|it support|systems administrator|frontend|backend|fullstack|full-stack|security|researcher/.test(text)) return "Technology";
  if (/design|ux|ui|graphic|product designer|brand designer/.test(text)) return "Design";
  if (/finance|accounting|bookkeep|payroll|audit/.test(text)) return "Finance";
  if (/human resources|recruit|talent acquisition|\bhr\b|people ops/.test(text)) return "Human Resources";
  if (/virtual assistant|administrative|data entry|back office|operations|project manager|logistics/.test(text)) return "Administration & Operations";
  if (/writing|editor|copywriter|journalist/.test(text)) return "Writing";
  if (/legal|attorney|lawyer|paralegal|compliance officer/.test(text)) return "Legal";
  if (/education|teacher|tutor|instructional designer|academic/.test(text)) return "Education";
  if (/healthcare|nurse|medical|clinical|pharmacy/.test(text)) return "Healthcare";
  return "Other";
}

function normalizeType(value: unknown) {
  const text = Array.isArray(value) ? value.join(" ") : String(value ?? "");
  const lower = text.toLowerCase();
  if (lower.includes("part")) return "Part-time";
  if (lower.includes("contract") || lower.includes("temporary")) return "Contract";
  if (lower.includes("freelance")) return "Freelance";
  if (lower.includes("intern")) return "Internship";
  return "Full-time";
}

function salaryText(min: unknown, max: unknown, fallback?: unknown, currency = "USD") {
  if (typeof fallback === "string" && fallback.trim()) return fallback.trim().slice(0, 100);
  const a = Number(min);
  const b = Number(max);
  if (Number.isFinite(a) && Number.isFinite(b) && (a > 0 || b > 0)) {
    const symbol = currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
    const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
    if (a > 0 && b > 0) return `${symbol}${fmt(a)} – ${symbol}${fmt(b)}`;
    return `${symbol}${fmt(a || b)}`;
  }
  return "Not disclosed";
}

function postedMinutes(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return 60 * 24 * 7;
  const date = typeof value === "number" ? new Date(value > 1e12 ? value : value * 1000) : new Date(value);
  const time = date.getTime();
  return Number.isFinite(time) ? Math.max(0, Math.floor((Date.now() - time) / 60000)) : 60 * 24 * 7;
}

function xmlValue(block: string, tag: string) {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  if (!match) return "";
  return decodeEntities(match[1].replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "").trim());
}

/* ---------- Normalizers (strictly remote-only) ---------- */
function normalizeRemoteOk(raw: any): NormalizedJob | null {
  const url = safeSourceUrl(raw?.url || raw?.apply_url, "Remote OK");
  if (!url || !raw?.id || !raw?.position) return null;
  const tags = Array.isArray(raw.tags) ? raw.tags.filter((x: unknown) => typeof x === "string").slice(0, 10) : [];
  const title = plainText(raw.position, 180);
  const company = plainText(raw.company, 120) || "Company not listed";
  const description = plainText(raw.description, 900);
  return {
    id: `remoteok:${String(raw.id)}`,
    title,
    company,
    platform: "Remote OK",
    location: plainText(raw.location, 140) || "Remote (Worldwide)",
    remote: true,
    type: "Full-time",
    salary: salaryText(raw.salary_min, raw.salary_max, raw.salary),
    salarySort: Number(raw.salary_max || raw.salary_min || 0) || 0,
    postedMins: postedMinutes(raw.date || raw.epoch),
    match: 0,
    tags,
    desc: description || "Open the original Remote OK listing to review the full job description.",
    category: classify([title, ...tags].join(" ")),
    applyUrl: url,
    sourceUrl: url,
    postedAt: typeof raw.date === "string" ? raw.date : null,
  };
}

function normalizeJobicy(raw: any): NormalizedJob | null {
  const url = safeSourceUrl(raw?.url, "Jobicy");
  const title = plainText(raw?.jobTitle, 180);
  if (!url || !raw?.id || !title) return null;
  const industries = Array.isArray(raw.jobIndustry) ? raw.jobIndustry.map((x: unknown) => plainText(x, 80)) : [];
  const types = Array.isArray(raw.jobType) ? raw.jobType.map((x: unknown) => plainText(x, 60)) : [];
  const tags = [...industries, ...types].filter(Boolean).slice(0, 10);
  return {
    id: `jobicy:${String(raw.id)}`,
    title,
    company: plainText(raw.companyName, 120) || "Company not listed",
    platform: "Jobicy",
    location: plainText(raw.jobGeo, 140) || "Remote (Worldwide)",
    remote: true,
    type: normalizeType(raw.jobType),
    salary: salaryText(raw.salaryMin, raw.salaryMax, undefined, raw.salaryCurrency || "USD"),
    salarySort: Number(raw.salaryMax || raw.salaryMin || 0) || 0,
    postedMins: postedMinutes(raw.pubDate),
    match: 0,
    tags,
    desc: plainText(raw.jobExcerpt || raw.jobDescription, 900) || "Open the original Jobicy listing to review the full job description.",
    category: classify([title, ...industries].join(" ")),
    applyUrl: url,
    sourceUrl: url,
    postedAt: typeof raw.pubDate === "string" ? raw.pubDate : null,
  };
}

function parseWwr(xml: string): NormalizedJob[] {
  const items = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? [];
  return items.slice(0, MAX_PER_SOURCE).flatMap((item) => {
    const titleRaw = plainText(xmlValue(item, "title"), 260);
    const url = safeSourceUrl(xmlValue(item, "link").trim(), "We Work Remotely");
    if (!titleRaw || !url) return [];
    const split = titleRaw.match(/^(.+?)\s*:\s*(.+)$/);
    const company = split ? plainText(split[1], 120) : "Company not listed";
    const title = split ? plainText(split[2], 180) : titleRaw;
    const category = plainText(xmlValue(item, "category"), 100);
    const region = plainText(xmlValue(item, "region"), 100);
    const postedAt = plainText(xmlValue(item, "pubDate"), 100);
    return [{
      id: `wwr:${url}`,
      title,
      company,
      platform: "We Work Remotely",
      location: region || "Remote (Worldwide)",
      remote: true,
      type: "Full-time",
      salary: "Not disclosed",
      salarySort: 0,
      postedMins: postedMinutes(postedAt),
      match: 0,
      tags: category ? [category] : [],
      desc: plainText(xmlValue(item, "description"), 900) || "Open the original We Work Remotely listing to review the full job description.",
      category: classify(`${title} ${category}`),
      applyUrl: url,
      sourceUrl: url,
      postedAt: postedAt || null,
    }];
  });
}

function normalizeRemotive(raw: any): NormalizedJob | null {
  const url = safeSourceUrl(raw?.url, "Remotive");
  const title = plainText(raw?.title, 180);
  if (!url || !raw?.id || !title) return null;
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((x: unknown) => typeof x === "string").map((x: string) => x.trim()).filter(Boolean).slice(0, 10)
    : [];
  const category = plainText(raw.category, 80);
  return {
    id: `remotive:${String(raw.id)}`,
    title,
    company: plainText(raw.company_name, 120) || "Company not listed",
    platform: "Remotive",
    location: plainText(raw.candidate_required_location, 140) || "Remote (Worldwide)",
    remote: true,
    type: normalizeType(raw.job_type),
    salary: salaryText(undefined, undefined, raw.salary),
    salarySort: 0,
    postedMins: postedMinutes(raw.publication_date),
    match: 0,
    tags: category ? [category, ...tags].slice(0, 10) : tags,
    desc: plainText(raw.description, 900) || "Open the original Remotive listing to review the full job description.",
    category: classify(`${title} ${category} ${tags.join(" ")}`),
    applyUrl: url,
    sourceUrl: url,
    postedAt: typeof raw.publication_date === "string" ? raw.publication_date : null,
  };
}

function normalizeArbeitnow(raw: any): NormalizedJob | null {
  // Strictly remote-only filter
  if (raw?.remote !== true) return null;
  const url = safeSourceUrl(raw?.url, "Arbeitnow");
  const title = plainText(raw?.title, 180);
  if (!url || !raw?.slug || !title) return null;
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((x: unknown) => typeof x === "string").slice(0, 10)
    : [];
  const loc = plainText(raw.location, 120);
  return {
    id: `arbeitnow:${String(raw.slug)}`,
    title,
    company: plainText(raw.company_name, 120) || "Company not listed",
    platform: "Arbeitnow",
    location: loc ? (/remote/i.test(loc) ? loc : `Remote · ${loc}`) : "Remote",
    remote: true,
    type: normalizeType(raw.job_types),
    salary: "Not disclosed",
    salarySort: 0,
    postedMins: postedMinutes(raw.created_at),
    match: 0,
    tags,
    desc: plainText(raw.description, 900) || "Open the original Arbeitnow listing to review the full job description.",
    category: classify(`${title} ${tags.join(" ")}`),
    applyUrl: url,
    sourceUrl: url,
    postedAt: typeof raw.created_at === "number" ? new Date(raw.created_at * 1000).toISOString() : null,
  };
}

function normalizeWorkingNomads(raw: any): NormalizedJob | null {
  const url = safeSourceUrl(raw?.url, "Working Nomads");
  const title = plainText(raw?.title, 180);
  if (!url || !title) return null;
  const rawTags = typeof raw.tags === "string" ? raw.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [];
  const category = plainText(raw.category_name, 80);
  return {
    id: `wn:${url}`,
    title,
    company: plainText(raw.company_name, 120) || "Company not listed",
    platform: "Working Nomads",
    location: plainText(raw.location, 140) || "Remote (Worldwide)",
    remote: true,
    type: "Full-time",
    salary: "Not disclosed",
    salarySort: 0,
    postedMins: postedMinutes(raw.pub_date),
    match: 0,
    tags: category ? [category, ...rawTags].slice(0, 10) : rawTags.slice(0, 10),
    desc: plainText(raw.description, 900) || "Open the original Working Nomads listing to review the full job description.",
    category: classify(`${title} ${category} ${rawTags.join(" ")}`),
    applyUrl: url,
    sourceUrl: url,
    postedAt: typeof raw.pub_date === "string" ? raw.pub_date : null,
  };
}

function normalizeHimalayas(raw: any): NormalizedJob | null {
  const url = safeSourceUrl(raw?.applicationLink || raw?.guid, "Himalayas");
  const title = plainText(raw?.title, 180);
  if (!url || !title) return null;
  const restrictions = Array.isArray(raw.locationRestrictions)
    ? raw.locationRestrictions.filter((x: unknown) => typeof x === "string")
    : [];
  const cats = Array.isArray(raw.categories)
    ? raw.categories.map((x: unknown) => plainText(String(x).replace(/-/g, " "), 60))
    : [];
  const location = restrictions.length ? `Remote (${restrictions.slice(0, 3).join(", ")})` : "Remote (Worldwide)";
  const pubIso = typeof raw.pubDate === "number" ? new Date(raw.pubDate * 1000).toISOString() : null;
  return {
    id: `himalayas:${raw.guid || url}`,
    title,
    company: plainText(raw.companyName, 120) || "Company not listed",
    platform: "Himalayas",
    location,
    remote: true,
    type: normalizeType(raw.employmentType),
    salary: salaryText(raw.minSalary, raw.maxSalary, undefined, raw.currency || "USD"),
    salarySort: Number(raw.maxSalary || raw.minSalary || 0) || 0,
    postedMins: postedMinutes(raw.pubDate),
    match: 0,
    tags: cats.filter(Boolean).slice(0, 8),
    desc: plainText(raw.excerpt || raw.description, 900) || "Open the original Himalayas listing to review the full job description.",
    category: classify(`${title} ${cats.join(" ")} ${(raw.parentCategories ?? []).join(" ")}`),
    applyUrl: url,
    sourceUrl: safeSourceUrl(raw?.guid, "Himalayas") || url,
    postedAt: pubIso,
  };
}

function parseNoDesk(xml: string): NormalizedJob[] {
  const items = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? [];
  return items.slice(0, MAX_PER_SOURCE).flatMap((item) => {
    const titleRaw = plainText(xmlValue(item, "title"), 240);
    const linkRaw = xmlValue(item, "link").trim() || xmlValue(item, "guid").trim();
    const url = safeSourceUrl(linkRaw, "NoDesk");
    if (!titleRaw || !url) return [];
    const split = titleRaw.match(/^(.+?)\s+at\s+(.+)$/i);
    const title = split ? plainText(split[1], 180) : titleRaw;
    const company = split ? plainText(split[2], 120) : "Company not listed";
    const postedAt = plainText(xmlValue(item, "pubDate"), 100);
    return [{
      id: `nodesk:${url}`,
      title,
      company,
      platform: "NoDesk",
      location: "Remote",
      remote: true,
      type: "Full-time",
      salary: "Not disclosed",
      salarySort: 0,
      postedMins: postedMinutes(postedAt),
      match: 0,
      tags: ["Remote"],
      desc: plainText(xmlValue(item, "description"), 900) || "Open the original NoDesk listing to review the full job description.",
      category: classify(title),
      applyUrl: url,
      sourceUrl: url,
      postedAt: postedAt || null,
    }];
  });
}

async function fetchSource(source: SourceKey): Promise<{ jobs: NormalizedJob[]; latencyMs: number }> {
  const url = SOURCE_URLS[source];
  const isXml = source === "We Work Remotely" || source === "NoDesk";
  const start = Date.now();
  const response = await fetch(url, {
    headers: {
      "User-Agent": "JobPulse/1.0 (+https://alerts-dzx.pages.dev)",
      Accept: isXml ? "application/rss+xml, application/xml, text/xml" : "application/json",
    },
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const latencyMs = Date.now() - start;

  if (source === "We Work Remotely") {
    return { jobs: parseWwr(await response.text()).slice(0, MAX_PER_SOURCE), latencyMs };
  }
  if (source === "NoDesk") {
    return { jobs: parseNoDesk(await response.text()).slice(0, MAX_PER_SOURCE), latencyMs };
  }

  const body = (await response.json()) as any;
  let parsed: NormalizedJob[] = [];
  if (source === "Remote OK") {
    parsed = (Array.isArray(body) ? body.slice(1) : []).map(normalizeRemoteOk).filter(Boolean) as NormalizedJob[];
  } else if (source === "Jobicy") {
    parsed = (Array.isArray(body?.jobs) ? body.jobs : []).map(normalizeJobicy).filter(Boolean) as NormalizedJob[];
  } else if (source === "Remotive") {
    parsed = (Array.isArray(body?.jobs) ? body.jobs : []).map(normalizeRemotive).filter(Boolean) as NormalizedJob[];
  } else if (source === "Arbeitnow") {
    parsed = (Array.isArray(body?.data) ? body.data : []).map(normalizeArbeitnow).filter(Boolean) as NormalizedJob[];
  } else if (source === "Working Nomads") {
    parsed = (Array.isArray(body) ? body : []).map(normalizeWorkingNomads).filter(Boolean) as NormalizedJob[];
  } else if (source === "Himalayas") {
    parsed = (Array.isArray(body?.jobs) ? body.jobs : []).map(normalizeHimalayas).filter(Boolean) as NormalizedJob[];
  }

  return { jobs: parsed.slice(0, MAX_PER_SOURCE), latencyMs };
}

export const onRequestGet: PagesFunction<JobsEnv> = async ({ request, env }) => {
  const authEnv = await resolveAuthEnv(env);
  if (!authEnv.SESSION_SECRET || !authEnv.AUTH_KV || !await hasValidSession(request, authEnv.SESSION_SECRET, authEnv.AUTH_KV)) {
    return jsonResponse({ error: "Authentication required" }, 401);
  }

  const force = new URL(request.url).searchParams.get("refresh") === "1";
  let cachedPayload: { jobs?: NormalizedJob[]; sources?: unknown[]; updatedAt?: string } | null = null;
  if (authEnv.JOBS_CACHE_KV) {
    try {
      const cached = await authEnv.JOBS_CACHE_KV.get(FEED_CACHE_KEY);
      if (cached) {
        cachedPayload = JSON.parse(cached);
        const ageSeconds = cachedPayload?.updatedAt
          ? (Date.now() - new Date(cachedPayload.updatedAt).getTime()) / 1000
          : Number.POSITIVE_INFINITY;
        if (!force || ageSeconds < 60) {
          return jsonResponse(cachedPayload, 200, { "X-JobPulse-Cache": force ? "RECENT" : "HIT" });
        }
      }
    } catch {
      cachedPayload = null;
    }
  }

  const results = await Promise.allSettled(SOURCE_NAMES.map((name) => fetchSource(name)));
  const jobs: NormalizedJob[] = [];
  const sources = SOURCE_NAMES.map((name, index) => {
    const result = results[index];
    if (result.status === "fulfilled") {
      jobs.push(...result.value.jobs);
      return {
        name,
        status: "online",
        count: result.value.jobs.length,
        endpoint: SOURCE_URLS[name],
        latencyMs: result.value.latencyMs,
      };
    }
    return {
      name,
      status: "unavailable",
      count: 0,
      endpoint: SOURCE_URLS[name],
      error: "Source temporarily unavailable",
    };
  });

  const seen = new Set<string>();
  const deduped = jobs
    .filter((job) => {
      if (!job.remote) return false;
      const key = `${job.company.toLowerCase()}|${job.title.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.postedMins - b.postedMins);

  const payload = {
    jobs: deduped,
    sources,
    updatedAt: new Date().toISOString(),
    cachedForSeconds: FEED_TTL_SECONDS,
    remoteOnly: true,
  };

  if (authEnv.JOBS_CACHE_KV && deduped.length) {
    try {
      await authEnv.JOBS_CACHE_KV.put(FEED_CACHE_KEY, JSON.stringify(payload), { expirationTtl: FEED_TTL_SECONDS });
    } catch {
      // Cache failure does not prevent returning live data
    }
  }

  if (!deduped.length && sources.every((s) => s.status === "unavailable")) {
    if (cachedPayload?.jobs?.length) {
      return jsonResponse({ ...cachedPayload, stale: true }, 200, { "X-JobPulse-Cache": "STALE" });
    }
    return jsonResponse({ error: "All remote job sources are temporarily unavailable", sources, jobs: [] }, 503);
  }

  return jsonResponse(payload, 200, { "X-JobPulse-Cache": "MISS" });
};
