const ITUNES_BASE = "https://itunes.apple.com";

const STOREFRONTS = {
  us: "143441",
  gb: "143444",
  uk: "143444",
  ca: "143455",
  au: "143460",
  de: "143443",
  fr: "143442",
  it: "143450",
  es: "143454",
  nl: "143452",
  se: "143456",
  ch: "143459",
  jp: "143462",
  hk: "143463",
  sg: "143464",
  cn: "143465",
  kr: "143466",
  in: "143467",
  mx: "143468",
  tw: "143470",
  br: "143472",
};

const PAIN_RULES = [
  {
    category: "pricing_paywall",
    weight: 22,
    pattern: /\b(paywall|subscription|subscribe|expensive|overpriced|price|pricing|fee|fees|billing|charged|charge|trial|free\s*tier|greedy|money\s*grab|pay\s*to|cost)\b/i,
  },
  {
    category: "bugs_crashes",
    weight: 24,
    pattern: /\b(crash|crashes|crashing|bug|bugs|glitch|glitches|freeze|freezing|frozen|broken|error|blank\s*screen|won'?t\s*open|lost\s*data|data\s*loss|corrupt)\b/i,
  },
  {
    category: "sync_performance",
    weight: 18,
    pattern: /\b(sync|syncing|offline|slow|lag|laggy|sluggish|battery|drain|loading|load\s*time|timeout|latency|stuck)\b/i,
  },
  {
    category: "ux_redesign",
    weight: 14,
    pattern: /\b(redesign|ui|ux|clunky|confusing|unusable|navigation|hard\s*to\s*use|layout|update\s*ruined|bloated\s*ui|interface)\b/i,
  },
  {
    category: "auth_account",
    weight: 18,
    pattern: /\b(login|log\s*in|sign\s*in|signin|password|account|locked\s*out|verification|2fa|otp|banned|suspended)\b/i,
  },
  {
    category: "customer_support",
    weight: 16,
    pattern: /\b(support|customer\s*service|no\s*response|reply|ignored|bot\s*support|refund|helpdesk|ticket)\b/i,
  },
  {
    category: "ads_bloat",
    weight: 14,
    pattern: /\b(ads|advert|advertisement|popup|pop-up|spam|notification\s*spam|notifications|bloat|nagging|prompt)\b/i,
  },
  {
    category: "missing_feature",
    weight: 12,
    pattern: /\b(missing|wish\s*it\s*had|need\s*a\s*way|please\s*add|no\s*export|export|dark\s*mode|widget|offline\s*mode|feature\s*request|removed\s*feature)\b/i,
  },
];

const CHURN_PATTERN = /\b(cancel|cancelled|canceled|canceling|cancelling|uninstall|uninstalled|delete\s*(my\s*)?account|deleting|deleted|switching\s*to|switched\s*to|moved\s*to|moving\s*to|going\s*back\s*to|refund|done\s*with|leaving|quitting|stop\s*using|waste\s*of\s*(time|money))\b/i;

const FEATURE_REQUEST_PATTERN = /\b(please\s*add|wish\s*(it|you|they)\s*(had|would|could)|would\s*love\s*(to\s*see|if)|need(s)?\s*(a|an|to\s*add|support\s*for)|should\s*(add|allow|support|include)|bring\s*back|feature\s*request)\b/i;

const SWITCH_PREPOSITION_PATTERN = /\b(?:switched?\s*to|moving\s*to|moved\s*to|using|trying|back\s*to|unlike|prefer|instead\s*of|alternative\s*to)\s+([A-Z][A-Za-z0-9+&.]{2,}(?:\s+[A-Z][A-Za-z0-9+&.]{2,})?)/g;

const KNOWN_COMPETITORS = [
  "Notion", "Obsidian", "Evernote", "OneNote", "Todoist", "TickTick", "Things",
  "Asana", "Trello", "ClickUp", "Linear", "Jira", "Monday", "Coda", "Airtable",
  "Apple Notes", "Google Keep", "Google Calendar", "Fantastical", "Bear",
  "QuickBooks", "FreshBooks", "Wave", "Xero", "Stripe", "Shopify",
  "MyFitnessPal", "Lose It", "MacroFactor", "Strava", "Whoop", "Oura",
  "Duolingo", "Babbel", "Anki", "Spotify", "Apple Music", "YouTube",
  "Slack", "Discord", "Teams", "Zoom", "Dropbox", "Google Drive", "iCloud",
  "1Password", "Bitwarden", "Dashlane", "LastPass", "YNAB", "Monarch", "Mint",
];

const SWITCH_STOPWORDS = new Set([
  "Apple", "App", "Store", "Support", "Settings", "Version", "Update", "This",
  "That", "Another", "Something", "Nothing", "Everything", "Pro", "Premium", "Plus",
  "Free", "Paid", "Monthly", "Annual", "Yearly", "Cancel", "Delete", "Account",
]);

/**
 * Extracts a numeric Apple App Store trackId from an ID string or App Store URL.
 * @param {string|number} raw
 * @returns {string|null}
 */
export function extractAppIdFromInput(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  if (/^\d{5,15}$/.test(s)) return s;
  const urlMatch = s.match(/(?:\/id|[?&]id=)(\d{5,15})/i);
  if (urlMatch) return urlMatch[1];
  return null;
}

async function fetchJson(url, fetchImpl = globalThis.fetch, extraHeaders = {}) {
  const res = await fetchImpl(url, {
    headers: {
      "User-Agent": "Apify-AppStore-PainPoint-Intel/1.0",
      Accept: "application/json",
      ...extraHeaders,
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

function normalizeTrackMeta(item) {
  return {
    trackId: String(item.trackId),
    trackName: String(item.trackName || ""),
    artistName: String(item.artistName || ""),
    bundleId: String(item.bundleId || ""),
    primaryGenreName: String(item.primaryGenreName || ""),
    averageUserRating: Number(item.averageUserRating || 0),
    userRatingCount: Number(item.userRatingCount || 0),
    price: Number(item.price || 0),
    formattedPrice: String(item.formattedPrice || ""),
    trackViewUrl: String(item.trackViewUrl || ""),
  };
}

/**
 * Resolves numeric IDs, URLs, app names, and search terms into normalized iTunes app metadata.
 */
export async function resolveApps({
  appIds = [],
  searchTerms = [],
  country = "us",
  maxAppsPerSearch = 3,
  fetchImpl = globalThis.fetch,
} = {}) {
  const cc = String(country || "us").trim().toLowerCase() || "us";
  const resolvedMap = new Map();
  const numericIds = [];
  const nameQueries = [];

  for (const item of appIds || []) {
    const clean = String(item ?? "").trim();
    if (!clean) continue;
    const id = extractAppIdFromInput(clean);
    if (id) {
      numericIds.push(id);
    } else {
      nameQueries.push(clean);
    }
  }

  if (numericIds.length > 0) {
    const uniqueIds = [...new Set(numericIds)];
    for (let i = 0; i < uniqueIds.length; i += 25) {
      const batch = uniqueIds.slice(i, i + 25);
      const url = `${ITUNES_BASE}/lookup?id=${encodeURIComponent(batch.join(","))}&country=${encodeURIComponent(cc)}`;
      const payload = await fetchJson(url, fetchImpl).catch(() => ({ results: [] }));
      for (const r of payload?.results || []) {
        if (r?.trackId) {
          resolvedMap.set(String(r.trackId), normalizeTrackMeta(r));
        }
      }
      for (const id of batch) {
        if (!resolvedMap.has(id)) {
          resolvedMap.set(id, {
            trackId: id,
            trackName: `App ${id}`,
            artistName: "",
            bundleId: "",
            primaryGenreName: "",
            averageUserRating: 0,
            userRatingCount: 0,
            price: 0,
            formattedPrice: "",
            trackViewUrl: `https://apps.apple.com/${cc}/app/id${id}`,
          });
        }
      }
    }
  }

  const allSearchQueries = [
    ...nameQueries.map((term) => ({ term, limit: 1 })),
    ...(searchTerms || [])
      .map((t) => String(t ?? "").trim())
      .filter(Boolean)
      .map((term) => ({ term, limit: Math.max(1, Math.min(10, Number(maxAppsPerSearch) || 3)) })),
  ];

  for (const { term, limit } of allSearchQueries) {
    const url = `${ITUNES_BASE}/search?term=${encodeURIComponent(term)}&entity=software&country=${encodeURIComponent(cc)}&limit=${limit}`;
    const payload = await fetchJson(url, fetchImpl).catch(() => ({ results: [] }));
    for (const r of payload?.results || []) {
      if (r?.trackId && !resolvedMap.has(String(r.trackId))) {
        resolvedMap.set(String(r.trackId), normalizeTrackMeta(r));
      }
    }
  }

  return [...resolvedMap.values()];
}

function detectCompetitors(text, ownAppName = "") {
  const found = new Set();
  const ownLower = String(ownAppName || "").trim().toLowerCase();

  for (const name of KNOWN_COMPETITORS) {
    if (ownLower && name.toLowerCase() === ownLower) continue;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(text)) {
      found.add(name);
    }
  }

  let match;
  SWITCH_PREPOSITION_PATTERN.lastIndex = 0;
  while ((match = SWITCH_PREPOSITION_PATTERN.exec(text)) !== null) {
    const candidate = match[1].trim();
    const firstWord = candidate.split(/\s+/)[0];
    if (SWITCH_STOPWORDS.has(firstWord)) continue;
    if (ownLower && candidate.toLowerCase() === ownLower) continue;
    found.add(candidate);
  }

  return [...found];
}

/**
 * Classifies an App Store review into pain categories, churn signal, competitor switches,
 * feature request flag, and a 1-100 severity score.
 */
export function classifyPainPoint({ title = "", content = "", rating = 3, appName = "" } = {}) {
  const text = `${title}\n${content}`.trim();
  const stars = Number(rating) || 3;
  const painCategories = [];
  let weightSum = 0;

  for (const rule of PAIN_RULES) {
    if (rule.pattern.test(text)) {
      painCategories.push(rule.category);
      weightSum += rule.weight;
    }
  }

  const churnSignal = CHURN_PATTERN.test(text);
  const featureRequest = FEATURE_REQUEST_PATTERN.test(text);
  const competitorsMentioned = detectCompetitors(text, appName);

  const ratingBase = stars <= 1 ? 42 : stars === 2 ? 28 : stars === 3 ? 16 : 5;
  const churnBonus = churnSignal ? 20 : 0;
  const competitorBonus = competitorsMentioned.length > 0 ? 12 : 0;
  const severityScore = Math.max(1, Math.min(100, ratingBase + Math.min(35, weightSum) + churnBonus + competitorBonus));

  return {
    painCategories,
    churnSignal,
    competitorsMentioned,
    featureRequest,
    severityScore,
  };
}

function pushNormalizedReview(
  reviews,
  seenIds,
  { app, cc, ratingCeiling, churnOnly, raw }
) {
  const reviewId = String(raw?.reviewId || "");
  if (!reviewId || seenIds.has(reviewId)) return;
  seenIds.add(reviewId);

  const rating = Number(raw?.rating || 0);
  if (!Number.isFinite(rating) || rating < 1 || rating > ratingCeiling) return;

  const title = String(raw?.title || "");
  const content = String(raw?.content || "");
  const classification = classifyPainPoint({
    title,
    content,
    rating,
    appName: app.trackName,
  });

  if (churnOnly && !classification.churnSignal) return;

  reviews.push({
    reviewId,
    appId: String(app.trackId),
    appName: String(app.trackName || ""),
    developer: String(app.artistName || ""),
    primaryGenre: String(app.primaryGenreName || ""),
    country: cc,
    rating,
    title,
    content,
    author: String(raw?.author || ""),
    version: String(raw?.version || ""),
    voteCount: Number(raw?.voteCount || 0),
    updatedAt: String(raw?.updatedAt || ""),
    appStoreUrl: String(app.trackViewUrl || ""),
    ...classification,
  });
}

/**
 * Fetches paginated iTunes Customer Reviews (RSS JSON first, falling back to MZStore userReviewsRow when RSS returns empty).
 */
export async function fetchAppReviews({
  app,
  country = "us",
  maxPages = 3,
  maxRating = 3,
  churnOnly = false,
  fetchImpl = globalThis.fetch,
} = {}) {
  const cc = String(country || "us").trim().toLowerCase() || "us";
  const pages = Math.max(1, Math.min(10, Number(maxPages) || 3));
  const ratingCeiling = Math.max(1, Math.min(5, Number(maxRating) || 3));
  const seenIds = new Set();
  const reviews = [];
  let needMzFallback = false;

  for (let page = 1; page <= pages; page++) {
    const url = `${ITUNES_BASE}/${encodeURIComponent(cc)}/rss/customerreviews/page=${page}/id=${encodeURIComponent(app.trackId)}/sortby=mostrecent/json`;
    let payload;
    try {
      payload = await fetchJson(url, fetchImpl);
    } catch {
      if (page === 1) needMzFallback = true;
      break;
    }

    const rawEntry = payload?.feed?.entry;
    const entries = Array.isArray(rawEntry) ? rawEntry : rawEntry ? [rawEntry] : [];
    const reviewEntries = entries.filter((e) => e && e["im:rating"]);
    if (reviewEntries.length === 0) {
      if (page === 1) needMzFallback = true;
      break;
    }

    for (const entry of reviewEntries) {
      pushNormalizedReview(reviews, seenIds, {
        app,
        cc,
        ratingCeiling,
        churnOnly,
        raw: {
          reviewId: entry?.id?.label,
          rating: entry?.["im:rating"]?.label,
          title: entry?.title?.label,
          content: entry?.content?.label,
          author: entry?.author?.name?.label,
          version: entry?.["im:version"]?.label,
          voteCount: entry?.["im:voteCount"]?.label,
          updatedAt: entry?.updated?.label,
        },
      });
    }
  }

  if (needMzFallback) {
    const storefrontId = STOREFRONTS[cc] || "143441";
    const mzHeaders = {
      "X-Apple-Store-Front": `${storefrontId}-1,29`,
      "User-Agent": "iTunes/12.12.2 (Macintosh; OS X 10.15.7) AppleWebKit/605.1.15",
    };

    for (let page = 1; page <= pages; page++) {
      const startIndex = (page - 1) * 50;
      const endIndex = page * 50;
      const mzUrl = `${ITUNES_BASE}/WebObjects/MZStore.woa/wa/userReviewsRow?id=${encodeURIComponent(app.trackId)}&displayable-kind=11&startIndex=${startIndex}&endIndex=${endIndex}&sort=4`;
      let payload;
      try {
        payload = await fetchJson(mzUrl, fetchImpl, mzHeaders);
      } catch {
        break;
      }

      const list = Array.isArray(payload?.userReviewList) ? payload.userReviewList : [];
      if (list.length === 0) break;

      for (const item of list) {
        pushNormalizedReview(reviews, seenIds, {
          app,
          cc,
          ratingCeiling,
          churnOnly,
          raw: {
            reviewId: item?.userReviewId,
            rating: item?.rating,
            title: item?.title,
            content: item?.body,
            author: item?.name,
            version: "",
            voteCount: item?.voteCount,
            updatedAt: item?.date,
          },
        });
      }
    }
  }

  return reviews;
}

/**
 * Aggregates review counts, category frequencies, churn rate, and top competitors for an app.
 */
export function buildAppPainSummary(app, reviews = []) {
  const categoryCounts = {};
  const competitorCounts = {};
  let churnCount = 0;
  let featureRequestCount = 0;
  let severitySum = 0;

  for (const r of reviews) {
    if (r.churnSignal) churnCount += 1;
    if (r.featureRequest) featureRequestCount += 1;
    severitySum += Number(r.severityScore || 0);
    for (const cat of r.painCategories || []) {
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    }
    for (const comp of r.competitorsMentioned || []) {
      competitorCounts[comp] = (competitorCounts[comp] || 0) + 1;
    }
  }

  const sortDesc = (obj) =>
    Object.fromEntries(Object.entries(obj).sort((a, b) => b[1] - a[1]));

  const total = reviews.length;
  return {
    appId: String(app.trackId),
    appName: String(app.trackName || ""),
    primaryGenre: String(app.primaryGenreName || ""),
    averageStoreRating: Number(app.averageUserRating || 0),
    totalStoreRatings: Number(app.userRatingCount || 0),
    matchedPainReviews: total,
    churnSignalsCount: churnCount,
    churnRatePct: total > 0 ? Number(((churnCount / total) * 100).toFixed(1)) : 0,
    featureRequestsCount: featureRequestCount,
    avgSeverityScore: total > 0 ? Number((severitySum / total).toFixed(1)) : 0,
    topPainCategories: sortDesc(categoryCounts),
    topCompetitorsMentioned: sortDesc(competitorCounts),
  };
}
