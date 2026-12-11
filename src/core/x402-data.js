import { CHAINS, PRICING, TREASURY_ADDRESS } from "./config.js";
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

const PAID_QUERY_PARAMS = {
  "/api/tax-export": {
    address: { type: "string", description: "0x EVM wallet address(es), comma-separated (1-5 wallets)" },
    year: { type: "string", description: "Tax year (default 2026)" },
  },
  "/api/hl-tax-export": {
    address: { type: "string", description: "0x Hyperliquid wallet address(es), comma-separated (1-5 wallets)" },
    year: { type: "string", description: "Tax year (default 2026)" },
  },
  "/api/x402/yc-startups": {
    batches: { type: "string", description: "YC batches comma-separated or 'all' (default 2026)" },
    industries: { type: "string", description: "Comma-separated industry filter" },
    keywords: { type: "string", description: "Comma-separated keyword filter" },
    isHiringOnly: { type: "string", description: "1 or 0" },
    maxCompanies: { type: "string", description: "Max results (1-500, default 50)" },
    enrichContacts: { type: "string", description: "1 or 0 to enrich emails & ATS URLs" },
  },
  "/api/x402/ats-jobs": {
    targets: { type: "string", description: "Comma-separated provider:slug or ATS URLs (max 5)" },
    keywords: { type: "string", description: "Comma-separated job title/skill keywords" },
    locations: { type: "string", description: "Comma-separated location filter" },
    remoteOnly: { type: "string", description: "1 or 0" },
    maxJobsPerCompany: { type: "string", description: "Max jobs per company (1-100, default 25)" },
  },
  "/api/x402/shopify-products": {
    storeUrls: { type: "string", description: "Comma-separated Shopify store domains/URLs (max 5)" },
    keywords: { type: "string", description: "Comma-separated title/tag keywords" },
    inStockOnly: { type: "string", description: "1 or 0" },
    onSaleOnly: { type: "string", description: "1 or 0" },
    maxProductsPerStore: { type: "string", description: "Max products per store (1-150, default 50)" },
  },
  "/api/x402/appstore-reviews": {
    appIds: { type: "string", description: "Comma-separated Apple trackIds/URLs/names" },
    searchTerms: { type: "string", description: "Comma-separated App Store search queries" },
    countries: { type: "string", description: "Comma-separated 2-letter storefront codes (default us)" },
    maxRating: { type: "string", description: "Maximum star rating 1-5 (default 3)" },
    churnOnly: { type: "string", description: "1 or 0 to keep churn/cancellation signals only" },
  },
};

export function getPaidEndpointQueryParams(resourcePath) {
  return PAID_QUERY_PARAMS[String(resourcePath || "").trim()] || {};
}

function buildManifestServiceEntry({ path, description, priceUsd, maxAmountRequired, queryParams }) {
  const qpInfo = {};
  const qpSchema = {};
  for (const [key, meta] of Object.entries(queryParams || {})) {
    qpInfo[key] = meta.description || key;
    qpSchema[key] = { type: meta.type || "string", description: meta.description || key };
  }
  return {
    path,
    description,
    enabled: true,
    payment: {
      scheme: "exact",
      network: "eip155:8453",
      asset: CHAINS.base.defaultToken,
      payTo: TREASURY_ADDRESS,
      maxAmountRequired: String(maxAmountRequired),
      priceUsd,
    },
    extensions: {
      bazaar: {
        info: {
          input: { type: "http", method: "GET", queryParams: qpInfo },
          output: { type: "json", format: "application/json" },
        },
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          properties: {
            input: {
              type: "object",
              properties: {
                type: { type: "string", const: "http" },
                method: { type: "string", enum: ["GET"] },
                queryParams: { type: "object", properties: qpSchema },
              },
              required: ["type", "method"],
            },
            output: { type: "object" },
          },
          required: ["input"],
        },
      },
    },
  };
}

export function buildWellKnownX402Manifest(baseUrl = "https://polylens-zeta.vercel.app") {
  const cleanBase = String(baseUrl || "https://polylens-zeta.vercel.app").replace(/\/+$/, "");
  const services = [
    ...X402_DATA_ENDPOINTS.map((ep) =>
      buildManifestServiceEntry({
        path: ep.path,
        description: ep.description,
        priceUsd: ep.priceUsdc,
        maxAmountRequired: PRICING.x402DataAtomic.toString(),
        queryParams: getPaidEndpointQueryParams(ep.path),
      })
    ),
    buildManifestServiceEntry({
      path: "/api/tax-export",
      description:
        "Full 2026 Polymarket FIFO Koinly, IRS Form 8949, CoinLedger, CoinTracker, ZenLedger, CryptoTaxCalculator, TaxBit, Awaken, TurboTax TXF, Harvest CSV & CPA Summary exports (15 USDC single / 29 USDC up to 5 wallets).",
      priceUsd: PRICING.taxExportUsdc,
      maxAmountRequired: PRICING.taxExportAtomic.toString(),
      queryParams: getPaidEndpointQueryParams("/api/tax-export"),
    }),
    buildManifestServiceEntry({
      path: "/api/hl-tax-export",
      description:
        "Full 2026 Hyperliquid perpetuals Koinly, IRS Form 8949, CoinLedger, Awaken, TurboTax TXF, Harvest Sheet & CPA Summary exports (15 USDC single / 29 USDC up to 5 wallets).",
      priceUsd: PRICING.taxExportUsdc,
      maxAmountRequired: PRICING.taxExportAtomic.toString(),
      queryParams: getPaidEndpointQueryParams("/api/hl-tax-export"),
    }),
  ];

  return {
    version: 1,
    x402Version: 2,
    name: "PolyLens",
    description:
      "Zero-KYC Polymarket & Hyperliquid 2026 Crypto Tax Exports and Zero-Proxy B2B Data APIs (YC Startups, ATS Jobs, Shopify Products, App Store Reviews) payable in USDC on Base & Polygon.",
    treasury: TREASURY_ADDRESS,
    resources: services.map((s) => `${cleanBase}${s.path}`),
    services,
  };
}

function buildOpenApiOperation({ summary, description, queryParams = {}, isPaid = true, priceUsdc = 0 }) {
  const parameters = Object.entries(queryParams).map(([name, meta]) => ({
    name,
    in: "query",
    required: false,
    description: meta.description || name,
    schema: { type: meta.type || "string" },
  }));
  if (isPaid) {
    parameters.push({
      name: "tx",
      in: "query",
      required: false,
      description: `Base or Polygon USDC payment tx hash (${priceUsdc} USDC to ${TREASURY_ADDRESS})`,
      schema: { type: "string" },
    });
  }
  const responses = {
    200: {
      description: "JSON payload",
      content: { "application/json": { schema: { type: "object" } } },
    },
  };
  if (isPaid) {
    responses[402] = {
      description: `HTTP 402 Payment Required (${priceUsdc} USDC on Base or Polygon via x402 PAYMENT-REQUIRED header or tx hash)`,
      content: { "application/json": { schema: { type: "object" } } },
    };
  }
  return { get: { summary, description, parameters, responses } };
}

export function buildOpenApiSpec(baseUrl = "https://polylens-zeta.vercel.app") {
  const cleanBase = String(baseUrl || "https://polylens-zeta.vercel.app").replace(/\/+$/, "");
  const paths = {
    "/api/wallet": buildOpenApiOperation({
      summary: "Free Polymarket Wallet Audit",
      description: "Free Polymarket lifetime PnL, win rate, entry fees burned, and redeemable balance.",
      queryParams: { address: { type: "string", description: "0x EVM wallet address" } },
      isPaid: false,
    }),
    "/api/tax-preview": buildOpenApiOperation({
      summary: "Free Polymarket 2026 FIFO Tax Preview",
      description: "Free /v2/activity FIFO realized PnL and Pre-Dec 31 harvestable loss summary.",
      queryParams: getPaidEndpointQueryParams("/api/tax-export"),
      isPaid: false,
    }),
    "/api/hl-tax-preview": buildOpenApiOperation({
      summary: "Free Hyperliquid 2026 Perps Tax Preview",
      description: "Free Hyperliquid perps closed PnL, hourly funding, and underwater harvest preview.",
      queryParams: getPaidEndpointQueryParams("/api/hl-tax-export"),
      isPaid: false,
    }),
    "/api/x402/catalog": buildOpenApiOperation({
      summary: "List PolyLens x402 B2B Data APIs",
      description: "Catalog of zero-KYC $0.02 USDC/call data endpoints.",
      isPaid: false,
    }),
    "/api/tax-export": buildOpenApiOperation({
      summary: "Polymarket 2026 FIFO Tax & Harvest Export",
      description: "Full Koinly, IRS Form 8949, CoinLedger, Awaken, TurboTax TXF & Harvest CSV bundle (15 USDC single / 29 USDC up to 5 wallets).",
      queryParams: getPaidEndpointQueryParams("/api/tax-export"),
      isPaid: true,
      priceUsdc: PRICING.taxExportUsdc,
    }),
    "/api/hl-tax-export": buildOpenApiOperation({
      summary: "Hyperliquid 2026 Perps Tax & Harvest Export",
      description: "Full Koinly, IRS Form 8949, CoinLedger, Awaken, TurboTax TXF & Harvest CSV bundle (15 USDC single / 29 USDC up to 5 wallets).",
      queryParams: getPaidEndpointQueryParams("/api/hl-tax-export"),
      isPaid: true,
      priceUsdc: PRICING.taxExportUsdc,
    }),
  };

  for (const ep of X402_DATA_ENDPOINTS) {
    paths[ep.path] = buildOpenApiOperation({
      summary: ep.title,
      description: `${ep.description} Pass preview=1 for free 3-row sample.`,
      queryParams: {
        ...getPaidEndpointQueryParams(ep.path),
        preview: { type: "string", description: "Set preview=1 for a free 3-row sample" },
      },
      isPaid: true,
      priceUsdc: ep.priceUsdc,
    });
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "PolyLens API",
      version: "3.3.0",
      description:
        "Zero-KYC Polymarket & Hyperliquid 2026 Crypto Tax Exports and Zero-Proxy x402 B2B Data APIs payable in USDC on Base and Polygon.",
    },
    servers: [{ url: cleanBase }],
    paths,
  };
}
