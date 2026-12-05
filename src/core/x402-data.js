import { PRICING } from "./config.js";
import {
  buildYcSummary,
  enrichBatchContacts,
  fetchYcCatalog,
  filterAndScoreCompanies,
} from "../data/yc.js";
import { buildHiringSummary, fetchCompanyJobs } from "../data/ats.js";
import { buildStoreSummary, fetchStoreProducts } from "../data/shopify.js";
import {
  buildAppPainSummary,
  fetchAppReviews,
  resolveApps,
} from "../data/appstore.js";

function parseCsvParam(val) {
  return String(val || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseBoolParam(val) {
  const s = String(val ?? "").trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}

function parseOptNum(val) {
  if (val === null || val === undefined || String(val).trim() === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export const X402_DATA_ENDPOINTS = [
  {
    slug: "yc-startups",
    path: "/api/x402/yc-startups",
    previewPath: "/api/x402/yc-startups?batches=2026&isHiringOnly=1&preview=1",
    title: "Y Combinator Startups & B2B Leads API",
    priceUsdc: PRICING.x402DataUsdc,
    description:
      "Query 6,400+ YC companies (through 2026 batches) with lead scoring, batch/industry/hiring filters, and optional live website email & ATS enrichment.",
    params: [
      "batches (default 2026, or 'all' / empty for all batches)",
      "industries, tags, keywords, regions, statuses (comma-separated)",
      "isHiringOnly (1|0), topCompanyOnly (1|0), sortBy (leadScore|recent|teamSize|name)",
      "maxCompanies (1-500, default 50)",
      "enrichContacts (1|0, paid only, enriches up to top 25)",
      "preview=1 (free 3-row teaser)",
    ],
  },
  {
    slug: "ats-jobs",
    path: "/api/x402/ats-jobs",
    previewPath: "/api/x402/ats-jobs?targets=greenhouse:anthropic,ashby:linear&preview=1",
    title: "ATS Jobs & Hiring Intent API (Greenhouse, Lever & Ashby)",
    priceUsdc: PRICING.x402DataUsdc,
    description:
      "Extract live open roles, salary ranges, workplace flags, tech skills, and hiring-intent tags directly from Greenhouse, Lever, and Ashby JSON APIs.",
    params: [
      "targets (comma-separated URL, provider:slug, or slug; max 5; default greenhouse:anthropic,lever:palantir,ashby:linear)",
      "keywords, locations (comma-separated)",
      "remoteOnly (1|0), postedWithinDays, maxJobsPerCompany (1-100, default 25), includeDescription (1|0)",
      "preview=1 (free 3-row teaser)",
    ],
  },
  {
    slug: "shopify-products",
    path: "/api/x402/shopify-products",
    previewPath: "/api/x402/shopify-products?storeUrls=https://allbirds.com&preview=1",
    title: "Shopify Products, Pricing & Stock Monitor API",
    priceUsdc: PRICING.x402DataUsdc,
    description:
      "Extract live Shopify product catalogs, compare-at discount %, variant stock availability, and SKU inventory directly from /products.json feeds.",
    params: [
      "storeUrls (comma-separated domains/URLs/collections; max 5; default allbirds.com,gymshark.com)",
      "keywords, vendors, productTypes (comma-separated)",
      "inStockOnly (1|0), onSaleOnly (1|0), minPrice, maxPrice, maxProductsPerStore (1-150, default 50), flattenVariants (1|0)",
      "preview=1 (free 3-row teaser)",
    ],
  },
  {
    slug: "appstore-reviews",
    path: "/api/x402/appstore-reviews",
    previewPath: "/api/x402/appstore-reviews?appIds=1232780281&countries=us&preview=1",
    title: "App Store 1-3★ Pain-Point & Churn Reviews API",
    priceUsdc: PRICING.x402DataUsdc,
    description:
      "Extract 1-3 star Apple App Store complaints classified by pain categories, churn signals, competitor mentions, feature requests, and urgency severity.",
    params: [
      "appIds (comma-separated Apple trackIds/URLs/names; default 1232780281)",
      "searchTerms (comma-separated search queries)",
      "countries (comma-separated 2-letter codes; max 3; default us)",
      "maxRating (1-5, default 3), maxPagesPerApp (1-5, default 2), churnOnly (1|0)",
      "preview=1 (free 3-row teaser)",
    ],
  },
];

export function buildCanonicalQueryKey(searchParams) {
  const pairs = [];
  for (const [k, v] of searchParams.entries()) {
    const lk = k.toLowerCase();
    if (["tx", "chain", "preview", "source"].includes(lk)) continue;
    pairs.push([lk, String(v).trim()]);
  }
  pairs.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  return pairs.map(([k, v]) => `${k}=${v}`).join("&") || "default";
}

export async function executeX402DataQuery(
  slug,
  searchParams,
  { isPreview = false, deps = {} } = {}
) {
  if (slug === "yc-startups") {
    const rawBatches = searchParams.get("batches");
    const batches =
      rawBatches === null
        ? ["2026"]
        : ["all", "*"].includes(rawBatches.trim().toLowerCase())
          ? []
          : parseCsvParam(rawBatches);

    const reqMax = Number(searchParams.get("maxCompanies") || (isPreview ? 20 : 50));
    const maxCompanies = isPreview ? 10 : Math.max(1, Math.min(500, Number.isFinite(reqMax) ? reqMax : 50));
    const wantEnrich = !isPreview && parseBoolParam(searchParams.get("enrichContacts"));

    const catalogFn = deps.fetchYcCatalog || fetchYcCatalog;
    const enrichFn = deps.enrichBatchContacts || enrichBatchContacts;
    const catalog = await catalogFn();
    const filtered = filterAndScoreCompanies(catalog, {
      batches,
      industries: parseCsvParam(searchParams.get("industries")),
      tags: parseCsvParam(searchParams.get("tags")),
      keywords: parseCsvParam(searchParams.get("keywords")),
      regions: parseCsvParam(searchParams.get("regions")),
      statuses: parseCsvParam(searchParams.get("statuses")),
      isHiringOnly: parseBoolParam(searchParams.get("isHiringOnly")),
      topCompanyOnly: parseBoolParam(searchParams.get("topCompanyOnly")),
      minTeamSize: parseOptNum(searchParams.get("minTeamSize")),
      maxTeamSize: parseOptNum(searchParams.get("maxTeamSize")),
      sortBy: searchParams.get("sortBy") || "leadScore",
      maxCompanies,
    });

    let items = filtered.companies;
    if (wantEnrich && items.length > 0) {
      const head = await enrichFn(items.slice(0, 25), { concurrency: 6 });
      items = [...head, ...items.slice(25)];
    }

    const summary = buildYcSummary({
      totalCatalogSize: filtered.totalCatalogSize,
      totalMatched: filtered.totalMatched,
      companies: items,
    });

    return { summary, items, totalMatched: filtered.totalMatched };
  }

  if (slug === "ats-jobs") {
    const rawTargets = parseCsvParam(searchParams.get("targets"));
    const targets = (rawTargets.length > 0
      ? rawTargets
      : ["greenhouse:anthropic", "lever:palantir", "ashby:linear"]
    ).slice(0, isPreview ? 2 : 5);
    const reqMax = Number(searchParams.get("maxJobsPerCompany") || 25);
    const maxJobsPerCompany = isPreview
      ? 5
      : Math.max(1, Math.min(100, Number.isFinite(reqMax) ? reqMax : 25));

    const fetchJobsFn = deps.fetchCompanyJobs || fetchCompanyJobs;
    const companyResults = await Promise.all(
      targets.map((target) =>
        fetchJobsFn({
          target,
          keywords: parseCsvParam(searchParams.get("keywords")),
          locations: parseCsvParam(searchParams.get("locations")),
          remoteOnly: parseBoolParam(searchParams.get("remoteOnly")),
          postedWithinDays: Number(searchParams.get("postedWithinDays") || 0),
          maxJobsPerCompany,
          includeDescription: !isPreview && parseBoolParam(searchParams.get("includeDescription")),
        })
      )
    );

    const items = companyResults.flatMap((r) => r.jobs || []);
    const summary = buildHiringSummary(companyResults);
    return { summary, items, totalMatched: items.length };
  }

  if (slug === "shopify-products") {
    const rawStores = parseCsvParam(searchParams.get("storeUrls"));
    const stores = (rawStores.length > 0
      ? rawStores
      : ["https://allbirds.com", "https://gymshark.com"]
    ).slice(0, isPreview ? 1 : 5);
    const reqMax = Number(searchParams.get("maxProductsPerStore") || 50);
    const maxProductsPerStore = isPreview
      ? 10
      : Math.max(1, Math.min(150, Number.isFinite(reqMax) ? reqMax : 50));

    const fetchStoreFn = deps.fetchStoreProducts || fetchStoreProducts;
    const storeResults = await Promise.all(
      stores.map((target) =>
        fetchStoreFn({
          target,
          keywords: parseCsvParam(searchParams.get("keywords")),
          vendors: parseCsvParam(searchParams.get("vendors")),
          productTypes: parseCsvParam(searchParams.get("productTypes")),
          inStockOnly: parseBoolParam(searchParams.get("inStockOnly")),
          onSaleOnly: parseBoolParam(searchParams.get("onSaleOnly")),
          minPrice: parseOptNum(searchParams.get("minPrice")),
          maxPrice: parseOptNum(searchParams.get("maxPrice")),
          maxProductsPerStore,
          flattenVariants: parseBoolParam(searchParams.get("flattenVariants")),
        })
      )
    );

    const items = storeResults.flatMap((r) => r.products || []);
    const summary = buildStoreSummary(storeResults);
    return { summary, items, totalMatched: items.length };
  }

  if (slug === "appstore-reviews") {
    const rawAppIds = parseCsvParam(searchParams.get("appIds"));
    const searchTerms = parseCsvParam(searchParams.get("searchTerms")).slice(0, isPreview ? 1 : 2);
    const appIds =
      rawAppIds.length > 0 || searchTerms.length > 0 ? rawAppIds.slice(0, 3) : ["1232780281"];
    const rawCountries = parseCsvParam(searchParams.get("countries"));
    const countries = (rawCountries.length > 0 ? rawCountries : ["us"]).slice(0, isPreview ? 1 : 3);
    const maxRating = Math.max(1, Math.min(5, Number(searchParams.get("maxRating") || 3)));
    const maxPages = isPreview
      ? 1
      : Math.max(1, Math.min(5, Number(searchParams.get("maxPagesPerApp") || 2)));
    const churnOnly = parseBoolParam(searchParams.get("churnOnly"));

    const resolveFn = deps.resolveApps || resolveApps;
    const reviewsFn = deps.fetchAppReviews || fetchAppReviews;

    const allSummaries = [];
    const items = [];

    for (const country of countries) {
      const apps = await resolveFn({
        appIds,
        searchTerms,
        country,
        maxAppsPerSearch: isPreview ? 1 : 2,
      });
      for (const app of apps.slice(0, isPreview ? 1 : 5)) {
        const reviews = await reviewsFn({
          app,
          country,
          maxPages,
          maxRating,
          churnOnly,
        });
        items.push(...reviews);
        allSummaries.push({
          country: String(country).toLowerCase(),
          ...buildAppPainSummary(app, reviews),
        });
      }
    }

    return {
      summary: { totalReviewsReturned: items.length, apps: allSummaries },
      items,
      totalMatched: items.length,
    };
  }

  return null;
}
