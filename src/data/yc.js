export const YC_ALL_URL = "https://yc-oss.github.io/api/companies/all.json";

const SEASON_MAP = {
  W: "winter",
  S: "summer",
  F: "fall",
  X: "spring",
};

const JUNK_EMAIL_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "sentry.io",
  "wixpress.com",
  "domain.com",
  "email.com",
  "yourdomain.com",
  "company.com",
]);

/**
 * Normalizes YC batch filters such as `W26`, `S26`, `F26`, `X26`, `2026`, or `Fall 2026`.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeBatchToken(raw) {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return "";

  const short = s.match(/^([wsfx])(\d{2})$/i);
  if (short) {
    const season = SEASON_MAP[short[1].toUpperCase()];
    const yy = Number(short[2]);
    if (season && yy >= 5 && yy <= 29) {
      return `${season} 20${short[2]}`;
    }
  }
  return s;
}

/**
 * Extracts clean domain name without leading `www.`.
 * @param {string} rawUrl
 * @returns {string}
 */
export function extractDomain(rawUrl) {
  const s = String(rawUrl ?? "").trim();
  if (!s) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Computes a 0-100 B2B lead quality score from company activity, hiring status, batch recency, and size.
 */
export function computeLeadScore(raw) {
  let score = 0;
  if (String(raw?.status || "").toLowerCase() === "active") score += 20;
  if (raw?.isHiring) score += 25;

  const batchStr = String(raw?.batch || "");
  if (/\b202[56]\b/.test(batchStr)) {
    score += 20;
  } else if (/\b202[234]\b/.test(batchStr)) {
    score += 10;
  }

  if (raw?.top_company) score += 15;
  if (extractDomain(raw?.website)) score += 10;
  if (Number(raw?.team_size) >= 5) score += 10;

  return Math.max(0, Math.min(100, score));
}

function toLaunchedIso(val) {
  if (val === null || val === undefined || val === "") return "";
  if (typeof val === "number" && Number.isFinite(val) && val > 0) {
    const ms = val > 1e12 ? val : val * 1000;
    return new Date(ms).toISOString();
  }
  const str = String(val).trim();
  const parsed = Date.parse(str);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : str;
}

/**
 * Normalizes a raw `yc-oss` company object into the actor's dataset schema.
 */
export function normalizeCompany(raw) {
  const website = String(raw?.website || "").trim();
  const teamSizeNum = Number(raw?.team_size);
  const teamSize = Number.isFinite(teamSizeNum) && teamSizeNum >= 0 ? teamSizeNum : null;
  const slug = String(raw?.slug || "").trim();
  const ycUrl = String(raw?.url || "").trim() || (slug ? `https://www.ycombinator.com/companies/${slug}` : "");

  return {
    ycId: raw?.id ?? "",
    name: String(raw?.name || "").trim(),
    slug,
    batch: String(raw?.batch || "").trim(),
    status: String(raw?.status || "").trim(),
    stage: String(raw?.stage || "").trim(),
    isHiring: Boolean(raw?.isHiring),
    topCompany: Boolean(raw?.top_company),
    teamSize,
    industry: String(raw?.industry || "").trim(),
    subindustry: String(raw?.subindustry || "").trim(),
    industries: Array.isArray(raw?.industries) ? raw.industries : [],
    tags: Array.isArray(raw?.tags) ? raw.tags : [],
    locations: String(raw?.all_locations || "").trim(),
    regions: Array.isArray(raw?.regions) ? raw.regions : [],
    oneLiner: String(raw?.one_liner || "").trim(),
    description: String(raw?.long_description || "").trim(),
    website,
    domain: extractDomain(website),
    ycUrl,
    logoUrl: String(raw?.small_logo_thumb_url || "").trim(),
    launchedAt: toLaunchedIso(raw?.launched_at),
    leadScore: computeLeadScore(raw),
    emails: [],
    linkedinUrl: "",
    twitterUrl: "",
    githubUrl: "",
    careersUrl: "",
    atsProvider: "",
  };
}

function matchesAnyToken(haystackList, filterTokens, { exactOrSub = "sub" } = {}) {
  if (!Array.isArray(filterTokens) || filterTokens.length === 0) return true;
  const normalizedHaystack = haystackList
    .map((h) => String(h ?? "").toLowerCase().trim())
    .filter(Boolean);
  if (normalizedHaystack.length === 0) return false;

  return filterTokens.some((tok) => {
    const t = String(tok ?? "").toLowerCase().trim();
    if (!t) return false;
    return normalizedHaystack.some((h) => (exactOrSub === "exact" ? h === t : h.includes(t)));
  });
}

/**
 * Filters, scores, sorts, and truncates the YC company catalog.
 */
export function filterAndScoreCompanies(rawList, opts = {}) {
  const list = Array.isArray(rawList) ? rawList : [];
  const batchTokens = (opts.batches || []).map(normalizeBatchToken).filter(Boolean);
  const industryTokens = (opts.industries || []).map((s) => String(s).trim()).filter(Boolean);
  const tagTokens = (opts.tags || []).map((s) => String(s).trim()).filter(Boolean);
  const keywordTokens = (opts.keywords || []).map((s) => String(s).trim()).filter(Boolean);
  const regionTokens = (opts.regions || []).map((s) => String(s).trim()).filter(Boolean);
  const statusTokens = (opts.statuses || []).map((s) => String(s).trim()).filter(Boolean);
  const isHiringOnly = Boolean(opts.isHiringOnly);
  const topCompanyOnly = Boolean(opts.topCompanyOnly);
  const minTeamSize =
    opts.minTeamSize !== null && opts.minTeamSize !== undefined && opts.minTeamSize !== ""
      ? Number(opts.minTeamSize)
      : null;
  const maxTeamSize =
    opts.maxTeamSize !== null && opts.maxTeamSize !== undefined && opts.maxTeamSize !== ""
      ? Number(opts.maxTeamSize)
      : null;
  const sortBy = String(opts.sortBy || "leadScore");
  const maxCompanies = Math.max(1, Math.min(6500, Number(opts.maxCompanies ?? 50)));

  const matched = [];

  for (const raw of list) {
    if (isHiringOnly && !raw?.isHiring) continue;
    if (topCompanyOnly && !raw?.top_company) continue;

    if (batchTokens.length > 0) {
      const b = String(raw?.batch || "").toLowerCase();
      if (!batchTokens.some((tok) => b.includes(tok))) continue;
    }

    if (statusTokens.length > 0) {
      if (!matchesAnyToken([raw?.status], statusTokens)) continue;
    }

    if (industryTokens.length > 0) {
      const indFields = [
        raw?.industry,
        raw?.subindustry,
        ...(Array.isArray(raw?.industries) ? raw.industries : []),
      ];
      if (!matchesAnyToken(indFields, industryTokens)) continue;
    }

    if (tagTokens.length > 0) {
      const tagFields = Array.isArray(raw?.tags) ? raw.tags : [];
      if (!matchesAnyToken(tagFields, tagTokens)) continue;
    }

    if (regionTokens.length > 0) {
      const regFields = [
        raw?.all_locations,
        ...(Array.isArray(raw?.regions) ? raw.regions : []),
      ];
      if (!matchesAnyToken(regFields, regionTokens)) continue;
    }

    const ts = Number(raw?.team_size);
    if (minTeamSize !== null && Number.isFinite(minTeamSize)) {
      if (!Number.isFinite(ts) || ts < minTeamSize) continue;
    }
    if (maxTeamSize !== null && Number.isFinite(maxTeamSize)) {
      if (Number.isFinite(ts) && ts > maxTeamSize) continue;
    }

    if (keywordTokens.length > 0) {
      const blob = [
        raw?.name,
        raw?.one_liner,
        raw?.long_description,
        raw?.industry,
        raw?.subindustry,
        ...(Array.isArray(raw?.tags) ? raw.tags : []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!keywordTokens.some((k) => blob.includes(k.toLowerCase()))) continue;
    }

    matched.push(normalizeCompany(raw));
  }

  matched.sort((a, b) => {
    if (sortBy === "name") return a.name.localeCompare(b.name);
    if (sortBy === "teamSize") return (b.teamSize ?? -1) - (a.teamSize ?? -1) || b.leadScore - a.leadScore;
    if (sortBy === "recent") {
      const da = Date.parse(a.launchedAt) || 0;
      const db = Date.parse(b.launchedAt) || 0;
      return db - da || b.leadScore - a.leadScore;
    }
    return b.leadScore - a.leadScore || (b.teamSize ?? 0) - (a.teamSize ?? 0);
  });

  return {
    totalCatalogSize: list.length,
    totalMatched: matched.length,
    companies: matched.slice(0, maxCompanies),
  };
}

function isValidPublicEmail(email) {
  const lower = String(email || "").trim().toLowerCase();
  const at = lower.lastIndexOf("@");
  if (at <= 0) return false;
  const local = lower.slice(0, at);
  const domain = lower.slice(at + 1);
  if (!domain.includes(".") || JUNK_EMAIL_DOMAINS.has(domain)) return false;
  if (/\.(png|jpg|jpeg|svg|webp|gif|css|js|woff2?)$/i.test(domain)) return false;
  if (/^(noreply|no-reply|donotreply|do-not-reply)$/i.test(local)) return false;
  return true;
}

/**
 * Extracts public emails, social profiles, careers link, and ATS provider from HTML markup.
 */
export function extractContactsFromHtml(html = "", baseUrl = "") {
  const source = String(html ?? "");
  const rawEmails = source.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}/g) || [];
  const emails = [...new Set(rawEmails.map((e) => e.toLowerCase()).filter(isValidPublicEmail))].slice(0, 5);

  const links = source.match(/https?:\/\/[^\s"'<>()]+/gi) || [];
  let linkedinUrl = "";
  let twitterUrl = "";
  let githubUrl = "";
  let careersUrl = "";
  let atsProvider = "";

  for (const link of links) {
    const clean = link.replace(/[),.;]+$/, "");
    const lower = clean.toLowerCase();
    if (!linkedinUrl && /linkedin\.com\/(?:company|in)\//i.test(lower)) {
      linkedinUrl = clean;
    } else if (
      !twitterUrl &&
      /(?:x\.com|twitter\.com)\/[A-Za-z0-9_]+/i.test(lower) &&
      !/\/(?:intent|share|home|search)\b/i.test(lower)
    ) {
      twitterUrl = clean;
    } else if (!githubUrl && /github\.com\/[A-Za-z0-9_.-]+/i.test(lower)) {
      githubUrl = clean;
    }

    if (!atsProvider) {
      if (lower.includes("greenhouse.io")) {
        atsProvider = "greenhouse";
        careersUrl = careersUrl || clean;
      } else if (lower.includes("lever.co")) {
        atsProvider = "lever";
        careersUrl = careersUrl || clean;
      } else if (lower.includes("ashbyhq.com")) {
        atsProvider = "ashby";
        careersUrl = careersUrl || clean;
      } else if (lower.includes("workable.com")) {
        atsProvider = "workable";
        careersUrl = careersUrl || clean;
      } else if (lower.includes("wellfound.com")) {
        atsProvider = "wellfound";
        careersUrl = careersUrl || clean;
      }
    }
  }

  if (!careersUrl) {
    const relCareer = source.match(/href=["']([^"']*\/(?:careers|jobs)\b[^"']*)["']/i);
    if (relCareer?.[1] && baseUrl) {
      try {
        careersUrl = new URL(relCareer[1], baseUrl).toString();
      } catch {
        careersUrl = "";
      }
    }
  }

  return { emails, linkedinUrl, twitterUrl, githubUrl, careersUrl, atsProvider };
}

async function fetchPageHtml(url, fetchImpl = globalThis.fetch) {
  try {
    const res = await fetchImpl(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; YcLeadIntelBot/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  }
}

/**
 * Fetches live website homepage (and `/contact` fallback) to enrich public contacts gracefully.
 */
export async function enrichCompanyContacts(company, fetchImpl = globalThis.fetch) {
  const site = String(company?.website || "").trim();
  if (!site) return company;

  const targetUrl = /^https?:\/\//i.test(site) ? site : `https://${site}`;
  let origin = "";
  try {
    origin = new URL(targetUrl).origin;
  } catch {
    return company;
  }

  const homeHtml = await fetchPageHtml(targetUrl, fetchImpl);
  let contacts = extractContactsFromHtml(homeHtml, origin);

  if (contacts.emails.length === 0) {
    const contactHtml = await fetchPageHtml(`${origin}/contact`, fetchImpl);
    if (contactHtml) {
      const sub = extractContactsFromHtml(contactHtml, origin);
      contacts = {
        emails: sub.emails.length > 0 ? sub.emails : contacts.emails,
        linkedinUrl: contacts.linkedinUrl || sub.linkedinUrl,
        twitterUrl: contacts.twitterUrl || sub.twitterUrl,
        githubUrl: contacts.githubUrl || sub.githubUrl,
        careersUrl: contacts.careersUrl || sub.careersUrl,
        atsProvider: contacts.atsProvider || sub.atsProvider,
      };
    }
  }

  return { ...company, ...contacts };
}

/**
 * Enriches contacts across a list of companies with bounded concurrency.
 */
export async function enrichBatchContacts(
  companies,
  { concurrency = 6, fetchImpl = globalThis.fetch } = {}
) {
  const items = Array.isArray(companies) ? companies : [];
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      results[idx] = await enrichCompanyContacts(items[idx], fetchImpl);
    }
  }

  const poolSize = Math.max(1, Math.min(concurrency, items.length || 1));
  await Promise.all(Array.from({ length: poolSize }, () => worker()));
  return results;
}

/**
 * Fetches the full `yc-oss` JSON catalog with 1 automatic retry.
 */
export async function fetchYcCatalog(fetchImpl = globalThis.fetch) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchImpl(YC_ALL_URL, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; YcLeadIntelBot/1.0)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        if ((res.status === 429 || res.status >= 500) && attempt === 0) continue;
        throw new Error(`YC catalog HTTP ${res.status}`);
      }
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("YC catalog response is not an array");
      return data;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function topCounts(values, limit = 8) {
  const counts = {};
  for (const v of values) {
    const key = String(v ?? "").trim();
    if (!key) continue;
    counts[key] = (counts[key] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

/**
 * Builds an aggregated summary report stored under Key-Value Store key `SUMMARY`.
 */
export function buildYcSummary({ totalCatalogSize = 0, totalMatched = 0, companies = [] }) {
  const list = Array.isArray(companies) ? companies : [];
  const totalExported = list.length;
  const hiringCount = list.filter((c) => c.isHiring).length;
  const emailsFoundCount = list.reduce(
    (sum, c) => sum + (Array.isArray(c.emails) && c.emails.length > 0 ? 1 : 0),
    0
  );
  const teamSizes = list.map((c) => c.teamSize).filter((n) => typeof n === "number" && Number.isFinite(n));
  const leadScores = list.map((c) => c.leadScore).filter((n) => typeof n === "number" && Number.isFinite(n));

  return {
    totalCatalogSize,
    totalMatched,
    totalExported,
    hiringCount,
    hiringRatePct: totalExported > 0 ? Number(((hiringCount / totalExported) * 100).toFixed(1)) : 0,
    emailsFoundCount,
    avgTeamSize:
      teamSizes.length > 0
        ? Number((teamSizes.reduce((a, b) => a + b, 0) / teamSizes.length).toFixed(1))
        : 0,
    avgLeadScore:
      leadScores.length > 0
        ? Number((leadScores.reduce((a, b) => a + b, 0) / leadScores.length).toFixed(1))
        : 0,
    topBatches: topCounts(list.map((c) => c.batch)),
    topIndustries: topCounts(list.map((c) => c.industry)),
    topTags: topCounts(list.flatMap((c) => c.tags || []), 10),
  };
}
