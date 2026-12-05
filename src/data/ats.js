const TECH_SKILLS = [
  ["Python", /\bpython\b/i],
  ["TypeScript", /\btypescript\b/i],
  ["JavaScript", /\bjavascript\b/i],
  ["React", /\breact(?:\.js)?\b/i],
  ["Node.js", /\bnode(?:\.js)?\b/i],
  ["Go", /\b(?:golang|go\s+1\.\d+|in\s+go)\b/i],
  ["Rust", /\brust\b/i],
  ["Java", /\bjava\b/i],
  ["C++", /\bc\+\+/i],
  ["SQL", /\bsql\b/i],
  ["PostgreSQL", /\bpostgres(?:ql)?\b/i],
  ["GraphQL", /\bgraphql\b/i],
  ["Kubernetes", /\b(?:kubernetes|k8s)\b/i],
  ["Docker", /\bdocker\b/i],
  ["Terraform", /\bterraform\b/i],
  ["AWS", /\baws\b/i],
  ["GCP", /\b(?:gcp|google\s+cloud)\b/i],
  ["Azure", /\bazure\b/i],
  ["PyTorch", /\bpytorch\b/i],
  ["TensorFlow", /\btensorflow\b/i],
  ["LLM / GenAI", /\b(?:llm|llms|large\s+language\s+model|gen\s*ai|generative\s+ai|rag)\b/i],
  ["CUDA", /\bcuda\b/i],
  ["Spark", /\b(?:apache\s+spark|pyspark|spark)\b/i],
  ["Kafka", /\bkafka\b/i],
  ["Snowflake", /\bsnowflake\b/i],
  ["dbt", /\bdbt\b/i],
  ["Airflow", /\bairflow\b/i],
  ["Databricks", /\bdatabricks\b/i],
  ["Salesforce", /\bsalesforce\b/i],
  ["HubSpot", /\bhubspot\b/i],
  ["Figma", /\bfigma\b/i],
  ["Next.js", /\bnext\.?js\b/i],
  ["Swift", /\bswift\b/i],
  ["Kotlin", /\bkotlin\b/i],
];

const INTENT_RULES = [
  ["ai_expansion", /\b(ai|ml|machine\s+learning|llm|generative\s+ai|inference|foundation\s+model|agent|genai)\b/i],
  ["sales_gtm", /\b(account\s+executive|sdr|bdr|sales|revenue\s+operations|revops|gtm|go-to-market|partnerships|customer\s+success)\b/i],
  ["security_compliance", /\b(security|soc\s*2|iso\s*27001|trust\s*&\s*safety|infosec|appsec|abuse|fraud|compliance|privacy)\b/i],
  ["data_infra", /\b(data\s+engineer|analytics\s+engineer|data\s+platform|warehouse|etl|streaming|telemetry|observability)\b/i],
  ["product_growth", /\b(growth|monetization|pricing|product\s+manager|product\s+marketing|experimentation|conversion)\b/i],
  ["international_expansion", /\b(emea|apac|latam|international|localization|london|tokyo|singapore|dublin|berlin)\b/i],
];

const HTML_ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

/**
 * Parses a career board URL, `provider:slug`, or bare company slug.
 * @param {string} raw
 * @returns {{ ats: "greenhouse" | "lever" | "ashby" | "auto", slug: string } | null}
 */
export function parseTarget(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;

  const prefixed = s.match(/^(greenhouse|lever|ashby)\s*:\s*([A-Za-z0-9._-]+)$/i);
  if (prefixed) {
    return { ats: prefixed[1].toLowerCase(), slug: prefixed[2].trim() };
  }

  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      const host = u.hostname.toLowerCase();
      const firstSeg = u.pathname.split("/").filter(Boolean)[0] || "";
      if (!firstSeg) return null;
      if (host.includes("greenhouse.io")) return { ats: "greenhouse", slug: firstSeg };
      if (host.includes("lever.co")) return { ats: "lever", slug: firstSeg };
      if (host.includes("ashbyhq.com")) return { ats: "ashby", slug: firstSeg };
    } catch {
      return null;
    }
  }

  if (/^[A-Za-z0-9._-]{2,80}$/.test(s)) {
    return { ats: "auto", slug: s };
  }
  return null;
}

/**
 * Decodes escaped HTML entities (including Greenhouse double-escaped markup) into plain text.
 */
export function decodeHtmlToText(html = "") {
  let txt = String(html ?? "");
  for (let i = 0; i < 2; i++) {
    txt = txt.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/gi, (m) => HTML_ENTITIES[m.toLowerCase()] || m);
  }
  return txt
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function parseSalaryToken(raw, currencySymbol) {
  const cleaned = String(raw || "").replace(/,/g, "").trim();
  const isK = /k$/i.test(cleaned);
  let val = Number.parseFloat(cleaned.replace(/k$/i, ""));
  if (!Number.isFinite(val)) return null;
  if (isK) val *= 1000;
  // Ignore tiny non-annualized numbers (e.g. hourly $20 or percentages)
  if (val < 15000 || val > 2_000_000) return null;
  const currencyMap = { "$": "USD", "€": "EUR", "£": "GBP" };
  return { val: Math.round(val), currency: currencyMap[currencySymbol] || "USD" };
}

/**
 * Extracts structured or regex salary range from job text / Ashby compensation object.
 */
export function extractSalary(text = "", structuredComp = null) {
  const tier = structuredComp?.compensationTierSummary || structuredComp?.scrapeableCompensationSalarySummary;
  if (typeof tier === "string" && tier.trim()) {
    const parsedFromTier = extractSalary(tier, null);
    if (parsedFromTier.salarySummary) return parsedFromTier;
    return {
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salarySummary: tier.trim(),
    };
  }

  const rangeMatch = String(text || "").match(
    /([$€£])\s*(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d+)?k)\s*(?:-|–|—|to)\s*([$€£])?\s*(\d{2,3}(?:,\d{3})+|\d{2,3}(?:\.\d+)?k)/i
  );
  if (rangeMatch) {
    const p1 = parseSalaryToken(rangeMatch[2], rangeMatch[1]);
    const p2 = parseSalaryToken(rangeMatch[4], rangeMatch[3] || rangeMatch[1]);
    if (p1 && p2) {
      const min = Math.min(p1.val, p2.val);
      const max = Math.max(p1.val, p2.val);
      const cur = p1.currency;
      return {
        salaryMin: min,
        salaryMax: max,
        salaryCurrency: cur,
        salarySummary: `${rangeMatch[1]}${min.toLocaleString("en-US")} - ${rangeMatch[1]}${max.toLocaleString("en-US")} ${cur}`,
      };
    }
  }

  return {
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salarySummary: "",
  };
}

function inferSeniority(title = "") {
  const t = String(title || "");
  if (/\b(chief|ceo|cto|cfo|coo|ciso|cpo|cmo|vp|vice\s+president)\b/i.test(t)) return "Executive / VP";
  if (/\b(director|head\s+of)\b/i.test(t)) return "Director / Head";
  if (/\b(principal|distinguished|fellow)\b/i.test(t)) return "Principal";
  if (/\b(staff|architect)\b/i.test(t)) return "Staff";
  if (/\b(senior|sr\.?|lead|manager)\b/i.test(t)) return "Senior / Lead";
  if (/\b(intern|internship|co-op|new\s+grad|junior|jr\.?|entry)\b/i.test(t)) return "Junior / Intern";
  return "Mid / General";
}

function normalizeWorkplace({ workplaceType = "", isRemote = false, location = "", title = "" }) {
  const raw = `${workplaceType} ${location} ${title}`.toLowerCase();
  if (isRemote || /\bremote\b/.test(raw)) {
    return { workplaceType: "remote", isRemote: true };
  }
  if (/\bhybrid\b/.test(raw)) {
    return { workplaceType: "hybrid", isRemote: false };
  }
  if (/\b(on-?site|in-?person|office)\b/.test(raw)) {
    return { workplaceType: "onsite", isRemote: false };
  }
  return { workplaceType: "unspecified", isRemote: false };
}

/**
 * Enriches a job record with seniority, workplace normalization, salary, tech stack, and GTM/hiring intent tags.
 */
export function enrichJob({
  title = "",
  department = "",
  location = "",
  workplaceType = "",
  isRemote = false,
  descriptionPlain = "",
  structuredComp = null,
} = {}) {
  const fullText = `${title}\n${department}\n${descriptionPlain}`.trim();
  const workplace = normalizeWorkplace({ workplaceType, isRemote, location, title });
  const salary = extractSalary(descriptionPlain, structuredComp);
  const seniority = inferSeniority(title);

  const techSkills = [];
  for (const [label, regex] of TECH_SKILLS) {
    if (regex.test(fullText)) techSkills.push(label);
  }

  const hiringIntentTags = [];
  for (const [tag, regex] of INTENT_RULES) {
    if (regex.test(fullText)) hiringIntentTags.push(tag);
  }

  return {
    seniority,
    ...workplace,
    ...salary,
    techSkills,
    hiringIntentTags,
  };
}

async function fetchJson(url, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(url, {
    headers: {
      "User-Agent": "Apify-ATS-Jobs-Intel/1.0",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

function toIsoDate(raw) {
  if (raw === null || raw === undefined || raw === "") return "";
  const d = typeof raw === "number" ? new Date(raw) : new Date(String(raw));
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

function normalizeJobRecord(base, { includeDescription = false } = {}) {
  const enriched = enrichJob({
    title: base.title,
    department: base.department,
    location: base.location,
    workplaceType: base.workplaceType,
    isRemote: base.isRemote,
    descriptionPlain: base.descriptionPlain,
    structuredComp: base.structuredComp,
  });

  const record = {
    jobId: String(base.jobId || ""),
    company: String(base.company || base.slug || ""),
    companySlug: String(base.slug || ""),
    ats: base.ats,
    title: String(base.title || ""),
    department: String(base.department || ""),
    team: String(base.team || ""),
    employmentType: String(base.employmentType || ""),
    location: String(base.location || ""),
    postedAt: toIsoDate(base.postedAt),
    jobUrl: String(base.jobUrl || ""),
    applyUrl: String(base.applyUrl || base.jobUrl || ""),
    ...enriched,
  };

  if (includeDescription) {
    record.descriptionText = base.descriptionPlain || "";
  }
  return record;
}

async function fetchProviderRaw(ats, slug, fetchImpl) {
  if (ats === "greenhouse") {
    const data = await fetchJson(
      `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`,
      fetchImpl
    );
    const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
    return jobs.map((j) => ({
      jobId: j.id,
      slug,
      company: j.company_name || slug,
      ats: "greenhouse",
      title: j.title,
      department: Array.isArray(j.departments) ? j.departments.map((d) => d.name).filter(Boolean).join(", ") : "",
      team: "",
      employmentType: "",
      location: j.location?.name || "",
      workplaceType: "",
      isRemote: false,
      postedAt: j.first_published || j.updated_at || "",
      jobUrl: j.absolute_url || "",
      applyUrl: j.absolute_url || "",
      descriptionPlain: decodeHtmlToText(j.content || ""),
      structuredComp: null,
    }));
  }

  if (ats === "lever") {
    const data = await fetchJson(
      `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`,
      fetchImpl
    );
    const jobs = Array.isArray(data) ? data : [];
    return jobs.map((j) => ({
      jobId: j.id,
      slug,
      company: slug,
      ats: "lever",
      title: j.text,
      department: j.categories?.department || j.categories?.team || "",
      team: j.categories?.team || "",
      employmentType: j.categories?.commitment || "",
      location: j.categories?.location || "",
      workplaceType: j.workplaceType || "",
      isRemote: String(j.workplaceType || "").toLowerCase() === "remote",
      postedAt: j.createdAt || "",
      jobUrl: j.hostedUrl || "",
      applyUrl: j.applyUrl || j.hostedUrl || "",
      descriptionPlain: [j.openingPlain, j.descriptionPlain, j.descriptionBodyPlain, j.additionalPlain]
        .filter(Boolean)
        .join("\n\n"),
      structuredComp: null,
    }));
  }

  if (ats === "ashby") {
    const data = await fetchJson(
      `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`,
      fetchImpl
    );
    const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
    return jobs.map((j) => ({
      jobId: j.id,
      slug,
      company: slug,
      ats: "ashby",
      title: j.title,
      department: j.department || "",
      team: j.team || "",
      employmentType: j.employmentType || "",
      location: j.location || "",
      workplaceType: j.workplaceType || "",
      isRemote: Boolean(j.isRemote),
      postedAt: j.publishedAt || "",
      jobUrl: j.jobUrl || "",
      applyUrl: j.applyUrl || j.jobUrl || "",
      descriptionPlain: j.descriptionPlain || decodeHtmlToText(j.descriptionHtml || ""),
      structuredComp: j.compensation || null,
    }));
  }

  throw new Error(`Unsupported ATS provider: ${ats}`);
}

/**
 * Fetches and filters live open jobs for one company target (supporting auto-detection across all 3 ATS providers).
 */
export async function fetchCompanyJobs({
  target,
  keywords = [],
  locations = [],
  remoteOnly = false,
  postedWithinDays = 0,
  maxJobsPerCompany = 25,
  includeDescription = false,
  nowMs = Date.now(),
  fetchImpl = globalThis.fetch,
} = {}) {
  const parsed = typeof target === "string" ? parseTarget(target) : target;
  if (!parsed) {
    return { slug: "", ats: "unknown", totalRaw: 0, jobs: [] };
  }

  let rawJobs = [];
  let resolvedAts = parsed.ats;

  if (parsed.ats === "auto") {
    const candidates = await Promise.all(
      ["greenhouse", "ashby", "lever"].map(async (provider) => {
        try {
          const rows = await fetchProviderRaw(provider, parsed.slug, fetchImpl);
          return { provider, rows };
        } catch {
          return { provider, rows: [] };
        }
      })
    );
    const winner = candidates.find((c) => c.rows.length > 0);
    if (winner) {
      resolvedAts = winner.provider;
      rawJobs = winner.rows;
    }
  } else {
    try {
      rawJobs = await fetchProviderRaw(parsed.ats, parsed.slug, fetchImpl);
    } catch {
      rawJobs = [];
    }
  }

  const kwTerms = (keywords || []).map((k) => String(k || "").trim().toLowerCase()).filter(Boolean);
  const locTerms = (locations || []).map((l) => String(l || "").trim().toLowerCase()).filter(Boolean);
  const maxAgeDays = Math.max(0, Number(postedWithinDays) || 0);
  const cutoffMs = maxAgeDays > 0 ? nowMs - maxAgeDays * 86_400_000 : 0;
  const limit = Math.max(1, Math.min(500, Number(maxJobsPerCompany) || 25));

  const matched = [];
  for (const raw of rawJobs) {
    const normalized = normalizeJobRecord(raw, { includeDescription });

    if (remoteOnly && !normalized.isRemote) continue;

    if (kwTerms.length > 0) {
      const hay = `${normalized.title} ${normalized.department} ${raw.descriptionPlain || ""}`.toLowerCase();
      if (!kwTerms.some((term) => hay.includes(term))) continue;
    }

    if (locTerms.length > 0) {
      const loc = normalized.location.toLowerCase();
      if (!locTerms.some((term) => loc.includes(term))) continue;
    }

    if (cutoffMs > 0 && normalized.postedAt) {
      const ts = Date.parse(normalized.postedAt);
      if (Number.isFinite(ts) && ts < cutoffMs) continue;
    }

    matched.push(normalized);
    if (matched.length >= limit) break;
  }

  return {
    slug: parsed.slug,
    ats: resolvedAts,
    totalRaw: rawJobs.length,
    jobs: matched,
  };
}

/**
 * Aggregates remote ratios, top skills, seniority mix, and hiring intent signals across companies.
 */
export function buildHiringSummary(companyResults = []) {
  const skillCounts = {};
  const intentCounts = {};
  const seniorityCounts = {};
  let totalJobs = 0;
  let remoteCount = 0;
  let withSalaryCount = 0;

  const companies = companyResults.map((c) => {
    const jobs = c.jobs || [];
    totalJobs += jobs.length;
    for (const j of jobs) {
      if (j.isRemote) remoteCount += 1;
      if (j.salarySummary) withSalaryCount += 1;
      seniorityCounts[j.seniority] = (seniorityCounts[j.seniority] || 0) + 1;
      for (const s of j.techSkills || []) skillCounts[s] = (skillCounts[s] || 0) + 1;
      for (const tag of j.hiringIntentTags || []) intentCounts[tag] = (intentCounts[tag] || 0) + 1;
    }
    return {
      slug: c.slug,
      ats: c.ats,
      totalOpenRolesOnBoard: c.totalRaw,
      exportedRoles: jobs.length,
    };
  });

  const sortDesc = (obj) =>
    Object.fromEntries(Object.entries(obj).sort((a, b) => b[1] - a[1]));

  return {
    totalExportedJobs: totalJobs,
    remoteSharePct: totalJobs > 0 ? Number(((remoteCount / totalJobs) * 100).toFixed(1)) : 0,
    jobsWithSalaryPct: totalJobs > 0 ? Number(((withSalaryCount / totalJobs) * 100).toFixed(1)) : 0,
    companies,
    seniorityMix: sortDesc(seniorityCounts),
    topTechSkills: sortDesc(skillCounts),
    hiringIntentBreakdown: sortDesc(intentCounts),
  };
}
