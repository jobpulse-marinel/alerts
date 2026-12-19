import { hasValidSession, jsonResponse, type AuthEnv, type KVNamespaceLike, type PagesFunction } from "../_shared/auth";

type JobsEnv = AuthEnv & { JOBS_CACHE_KV?: KVNamespaceLike };
type NormalizedJob = {
  id: string; title: string; company: string; platform: string; location: string;
  remote: boolean; type: string; salary: string; salarySort: number; postedMins: number;
  match: number; tags: string[]; desc: string; category: string;
  applyUrl: string; sourceUrl: string; postedAt: string | null;
};

const FEED_CACHE_KEY = "public-jobs-feed:v1";
const FEED_TTL_SECONDS = 900;
const MAX_PER_SOURCE = 100;
const SOURCE_URLS = {
  "Remote OK": "https://remoteok.com/api",
  "Jobicy": "https://jobicy.com/api/jobs?count=100",
  "We Work Remotely": "https://weworkremotely.com/remote-jobs.rss",
};

function safeSourceUrl(value: unknown, source: keyof typeof SOURCE_URLS): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    const allowed = source === "Remote OK" ? ["remoteok.com", "www.remoteok.com"]
      : source === "Jobicy" ? ["jobicy.com", "www.jobicy.com"]
      : ["weworkremotely.com", "www.weworkremotely.com"];
    if (url.protocol !== "https:" || !allowed.includes(url.hostname)) return null;
    return url.toString();
  } catch { return null; }
}

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

function plainText(value: unknown, max = 900) {
  if (typeof value !== "string") return "";
  return decodeEntities(value.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).slice(0, max);
}

function classify(value: string) {
  const text = value.toLowerCase();
  if (/customer support|customer service|call center|help desk|technical support|client success/.test(text)) return "Customer Support";
  if (/affiliate marketing|affiliate manager|affiliate partnerships|publisher manager/.test(text)) return "Affiliate Marketing";
  if (/email marketing|klaviyo|mailchimp|lifecycle marketing|email campaign/.test(text)) return "Email Marketing";
  if (/search engine optimization|\bseo\b/.test(text)) return "SEO";
  if (/social media|community manager|social content/.test(text)) return "Social Media";
  if (/paid ads|ppc|google ads|meta ads|paid search|performance marketing/.test(text)) return "Paid Ads / PPC";
  if (/content marketing|content strategist|content manager/.test(text)) return "Content Marketing";
  if (/crm|marketing automation|hubspot|salesforce marketing|marketo/.test(text)) return "CRM / Automation";
  if (/influencer|creator partnerships|creator marketing/.test(text)) return "Influencer Marketing";
  if (/marketing|growth|brand manager|digital campaign/.test(text)) return "Digital Marketing";
  if (/sales|account executive|business development|lead generation/.test(text)) return "Sales";
  if (/data analyst|data scientist|business intelligence|analytics engineer|bi analyst/.test(text)) return "Data & Analytics";
  if (/software|developer|engineer|programming|devops|cloud|it support|systems administrator/.test(text)) return "Technology";
  if (/design|ux|ui|graphic|product designer/.test(text)) return "Design";
  if (/finance|accounting|bookkeep|payroll|audit/.test(text)) return "Finance";
  if (/human resources|recruit|talent acquisition|hr /.test(text)) return "Human Resources";
  if (/virtual assistant|administrative|data entry|back office|operations|project manager/.test(text)) return "Administration & Operations";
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

function salaryText(min: unknown, max: unknown, fallback?: unknown) {
  if (typeof fallback === "string" && fallback.trim()) return fallback.trim().slice(0, 100);
  const a = Number(min); const b = Number(max);
  if (Number.isFinite(a) && Number.isFinite(b) && (a > 0 || b > 0)) {
    const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
    if (a > 0 && b > 0) return `$${fmt(a)} – $${fmt(b)}`;
    return `$${fmt(a || b)}`;
  }
  return "Not disclosed";
}

function postedMinutes(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return 60 * 24 * 7;
  const date = typeof value === "number" ? new Date(value > 1e12 ? value : value * 1000) : new Date(value);
  const time = date.getTime();
  return Number.isFinite(time) ? Math.max(0, Math.floor((Date.now() - time) / 60000)) : 60 * 24 * 7;
}

function normalizeRemoteOk(raw: any): NormalizedJob | null {
  const url = safeSourceUrl(raw?.url || raw?.apply_url, "Remote OK");
  if (!url || !raw?.id || !raw?.position) return null;
  const tags = Array.isArray(raw.tags) ? raw.tags.filter((x: unknown) => typeof x === "string").slice(0, 10) : [];
  const title = plainText(raw.position, 180);
  const company = plainText(raw.company, 120) || "Company not listed";
  const description = plainText(raw.description, 900);
  const salary = salaryText(raw.salary_min, raw.salary_max, raw.salary);
  return {
    id: `remoteok:${String(raw.id)}`, title, company, platform: "Remote OK",
    location: plainText(raw.location, 140) || "Remote (check eligibility)",
    remote: true, type: "Full-time", salary,
    salarySort: Number(raw.salary_max || raw.salary_min || 0) || 0,
    postedMins: postedMinutes(raw.date || raw.epoch), match: 0, tags,
    desc: description || "Open the original Remote OK listing to review the full job description.",
    category: classify([title, ...tags].join(" ")), applyUrl: url, sourceUrl: url,
    postedAt: typeof raw.date === "string" ? raw.date : null,
  };
}

function normalizeJobicy(raw: any): NormalizedJob | null {
  const url = safeSourceUrl(raw?.url, "Jobicy");
  const id = raw?.id;
  const title = plainText(raw?.jobTitle, 180);
  if (!url || !id || !title) return null;
  const industries = Array.isArray(raw.jobIndustry) ? raw.jobIndustry.map((x: unknown) => plainText(x, 80)) : [];
  const tags = [...industries, ...(Array.isArray(raw.jobType) ? raw.jobType.map((x: unknown) => plainText(x, 60)) : [])].filter(Boolean).slice(0, 10);
  const location = plainText(raw.jobGeo, 140) || "Remote (check eligibility)";
  const company = plainText(raw.companyName, 120) || "Company not listed";
  const salary = salaryText(raw.salaryMin, raw.salaryMax);
  return {
    id: `jobicy:${String(id)}`, title, company, platform: "Jobicy", location,
    remote: true, type: normalizeType(raw.jobType), salary,
    salarySort: Number(raw.salaryMax || raw.salaryMin || 0) || 0,
    postedMins: postedMinutes(raw.pubDate), match: 0, tags,
    desc: plainText(raw.jobExcerpt || raw.jobDescription, 900) || "Open the original Jobicy listing to review the full job description.",
    category: classify([title, ...industries].join(" ")), applyUrl: url, sourceUrl: url,
    postedAt: typeof raw.pubDate === "string" ? raw.pubDate : null,
  };
}

function xmlValue(block: string, tag: string) {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  if (!match) return "";
  return decodeEntities(match[1].replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "").trim());
}

function parseWwr(xml: string): NormalizedJob[] {
  const items = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? [];
  return items.slice(0, MAX_PER_SOURCE).flatMap((item, index) => {
    const titleRaw = plainText(xmlValue(item, "title"), 260);
    const url = safeSourceUrl(xmlValue(item, "link").trim(), "We Work Remotely");
    if (!titleRaw || !url) return [];
    const split = titleRaw.match(/^(.+?)\s*:\s*(.+)$/);
    const company = split ? plainText(split[1], 120) : "Company not listed";
    const title = split ? plainText(split[2], 180) : titleRaw;
    const description = plainText(xmlValue(item, "description"), 900);
    const category = plainText(xmlValue(item, "category"), 100);
    const postedAt = plainText(xmlValue(item, "pubDate"), 100);
    return [{
      id: `wwr:${url}`, title, company, platform: "We Work Remotely",
      location: "Remote (check eligibility)", remote: true, type: "Full-time",
      salary: "Not disclosed", salarySort: 0, postedMins: postedMinutes(postedAt),
      match: 0, tags: category ? [category] : [],
      desc: description || "Open the original We Work Remotely listing to review the full job description.",
      category: classify(`${title} ${category}`), applyUrl: url, sourceUrl: url, postedAt: postedAt || null,
    }];
  });
}

async function fetchSource<T>(url: string, parser: (data: any) => T[], source: keyof typeof SOURCE_URLS) {
  const response = await fetch(url, {
    headers: { "Accept": source === "We Work Remotely" ? "application/rss+xml, application/xml, text/xml" : "application/json" },
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = source === "We Work Remotely" ? await response.text() : await response.json();
  return parser(body).slice(0, MAX_PER_SOURCE);
}

export const onRequestGet: PagesFunction<JobsEnv> = async ({ request, env }) => {
  if (!env.SESSION_SECRET || !env.AUTH_KV || !await hasValidSession(request, env.SESSION_SECRET, env.AUTH_KV)) {
    return jsonResponse({ error: "Authentication required" }, 401);
  }

  const force = new URL(request.url).searchParams.get("refresh") === "1";
  let cachedPayload: { jobs?: NormalizedJob[]; sources?: unknown[]; updatedAt?: string } | null = null;
  if (env.JOBS_CACHE_KV) {
    try {
      const cached = await env.JOBS_CACHE_KV.get(FEED_CACHE_KEY);
      if (cached) {
        cachedPayload = JSON.parse(cached);
        const ageSeconds = cachedPayload?.updatedAt ? (Date.now() - new Date(cachedPayload.updatedAt).getTime()) / 1000 : Number.POSITIVE_INFINITY;
        if (!force || ageSeconds < 60) {
          return jsonResponse(cachedPayload, 200, { "X-JobPulse-Cache": force ? "RECENT" : "HIT" });
        }
      }
    } catch { cachedPayload = null; /* upstream refresh below */ }
  }

  const tasks = [
    fetchSource(SOURCE_URLS["Remote OK"], (body) => (Array.isArray(body) ? body.slice(1) : []).map(normalizeRemoteOk).filter(Boolean) as NormalizedJob[], "Remote OK"),
    fetchSource(SOURCE_URLS["Jobicy"], (body) => (Array.isArray(body?.jobs) ? body.jobs : []).map(normalizeJobicy).filter(Boolean) as NormalizedJob[], "Jobicy"),
    fetchSource(SOURCE_URLS["We Work Remotely"], (body) => parseWwr(String(body)), "We Work Remotely"),
  ];
  const results = await Promise.allSettled(tasks);
  const names = ["Remote OK", "Jobicy", "We Work Remotely"] as const;
  const jobs: NormalizedJob[] = [];
  const sources = names.map((name, index) => {
    const result = results[index];
    if (result.status === "fulfilled") {
      jobs.push(...result.value);
      return { name, status: "online", count: result.value.length };
    }
    return { name, status: "unavailable", count: 0, error: "Source temporarily unavailable" };
  });

  const seen = new Set<string>();
  const deduped = jobs.filter((job) => {
    const key = `${job.company.toLowerCase()}|${job.title.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => a.postedMins - b.postedMins);

  const payload = { jobs: deduped, sources, updatedAt: new Date().toISOString(), cachedForSeconds: FEED_TTL_SECONDS };
  if (env.JOBS_CACHE_KV && deduped.length) {
    try { await env.JOBS_CACHE_KV.put(FEED_CACHE_KEY, JSON.stringify(payload), { expirationTtl: FEED_TTL_SECONDS }); } catch { /* feed remains usable */ }
  }
  if (!deduped.length && sources.every((source) => source.status === "unavailable")) {
    if (cachedPayload?.jobs?.length) {
      return jsonResponse({ ...cachedPayload, stale: true }, 200, { "X-JobPulse-Cache": "STALE" });
    }
    return jsonResponse({ error: "All job sources are temporarily unavailable", sources, jobs: [] }, 503);
  }
  return jsonResponse(payload, 200, { "X-JobPulse-Cache": "MISS" });
};
