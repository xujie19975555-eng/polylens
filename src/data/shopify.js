/**
 * Parses a Shopify store domain, store URL, or collection URL into normalized origin and handle parts.
 * @param {string} raw
 */
export function parseStoreTarget(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return null;

  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  let u;
  try {
    u = new URL(withProto);
  } catch {
    return null;
  }
  if (!u.hostname || !u.hostname.includes(".")) return null;

  const colMatch = u.pathname.match(/\/collections\/([A-Za-z0-9._-]+)/i);
  const collectionHandle = colMatch ? colMatch[1] : "";
  const storeDomain = u.hostname.replace(/^www\./i, "").toLowerCase();

  return {
    origin: u.origin,
    storeDomain,
    collectionHandle,
  };
}

function toNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Normalizes a raw Shopify `/products.json` product entry with price bands, discount %, and SKU stock metrics.
 */
export function normalizeProduct(rawProduct, { origin, storeDomain }) {
  const variants = Array.isArray(rawProduct?.variants) ? rawProduct.variants : [];
  const prices = [];
  const compareAtPrices = [];
  const skus = [];
  let inStockVariants = 0;
  let maxDiscountPct = 0;

  for (const v of variants) {
    const p = toNumber(v?.price);
    const cap = toNumber(v?.compare_at_price);
    if (p !== null) prices.push(p);
    if (cap !== null && cap > 0) compareAtPrices.push(cap);
    if (p !== null && cap !== null && cap > p && cap > 0) {
      const pct = Number((((cap - p) / cap) * 100).toFixed(1));
      if (pct > maxDiscountPct) maxDiscountPct = pct;
    }
    if (v?.available) inStockVariants += 1;
    if (v?.sku) skus.push(String(v.sku));
  }

  const totalVariants = variants.length;
  const outOfStockVariants = Math.max(0, totalVariants - inStockVariants);
  const minPrice = prices.length > 0 ? Math.min(...prices) : null;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : null;
  const compareAtPrice = compareAtPrices.length > 0 ? Math.max(...compareAtPrices) : null;
  const onSale = maxDiscountPct > 0;
  const available = totalVariants > 0 ? inStockVariants > 0 : Boolean(rawProduct?.available);
  const inStockRatePct =
    totalVariants > 0 ? Number(((inStockVariants / totalVariants) * 100).toFixed(1)) : available ? 100 : 0;

  const tags = Array.isArray(rawProduct?.tags)
    ? rawProduct.tags.map((t) => String(t).trim()).filter(Boolean)
    : String(rawProduct?.tags || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

  const imageUrl =
    rawProduct?.images?.[0]?.src ||
    (typeof rawProduct?.image === "string" ? rawProduct.image : rawProduct?.image?.src) ||
    "";

  const handle = String(rawProduct?.handle || "");
  const productUrl = handle ? `${origin}/products/${handle}` : origin;

  return {
    productId: String(rawProduct?.id || ""),
    storeDomain,
    handle,
    title: String(rawProduct?.title || ""),
    vendor: String(rawProduct?.vendor || ""),
    productType: String(rawProduct?.product_type || ""),
    minPrice,
    maxPrice,
    compareAtPrice,
    discountPct: maxDiscountPct,
    onSale,
    available,
    totalVariants,
    inStockVariants,
    outOfStockVariants,
    inStockRatePct,
    skus,
    tags,
    imageUrl: String(imageUrl || ""),
    productUrl,
    publishedAt: String(rawProduct?.published_at || ""),
    updatedAt: String(rawProduct?.updated_at || ""),
  };
}

function buildFlattenedVariantRows(rawProduct, baseProduct) {
  const variants = Array.isArray(rawProduct?.variants) ? rawProduct.variants : [];
  if (variants.length === 0) return [baseProduct];

  return variants.map((v) => {
    const price = toNumber(v?.price);
    const compareAt = toNumber(v?.compare_at_price);
    const discountPct =
      price !== null && compareAt !== null && compareAt > price && compareAt > 0
        ? Number((((compareAt - price) / compareAt) * 100).toFixed(1))
        : 0;
    return {
      productId: baseProduct.productId,
      variantId: String(v?.id || ""),
      sku: String(v?.sku || ""),
      storeDomain: baseProduct.storeDomain,
      handle: baseProduct.handle,
      title: baseProduct.title,
      variantTitle: String(v?.title || "Default Title"),
      vendor: baseProduct.vendor,
      productType: baseProduct.productType,
      minPrice: price,
      maxPrice: price,
      compareAtPrice: compareAt,
      discountPct,
      onSale: discountPct > 0,
      available: Boolean(v?.available),
      totalVariants: baseProduct.totalVariants,
      inStockVariants: v?.available ? 1 : 0,
      outOfStockVariants: v?.available ? 0 : 1,
      inStockRatePct: v?.available ? 100 : 0,
      tags: baseProduct.tags,
      imageUrl: v?.featured_image?.src || baseProduct.imageUrl,
      productUrl: baseProduct.productUrl,
      publishedAt: baseProduct.publishedAt,
      updatedAt: String(v?.updated_at || baseProduct.updatedAt),
    };
  });
}

async function fetchJsonWithRetry(url, fetchImpl = globalThis.fetch) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; ShopifyCatalogBot/1.0)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(12_000),
      });
      if ((res.status === 429 || res.status >= 500) && attempt === 0) {
        continue;
      }
      if (!res.ok) {
        return { ok: false, status: res.status, data: null };
      }
      const data = await res.json().catch(() => null);
      return { ok: Boolean(data), status: res.status, data };
    } catch {
      if (attempt === 1) return { ok: false, status: 0, data: null };
    }
  }
  return { ok: false, status: 0, data: null };
}

function matchesTextFilters(record, kwTerms, vendorTerms, typeTerms) {
  if (kwTerms.length > 0) {
    const hay = `${record.title} ${record.vendor} ${record.productType} ${(record.tags || []).join(" ")}`.toLowerCase();
    if (!kwTerms.some((k) => hay.includes(k))) return false;
  }
  if (vendorTerms.length > 0) {
    const v = record.vendor.toLowerCase();
    if (!vendorTerms.some((term) => v.includes(term))) return false;
  }
  if (typeTerms.length > 0) {
    const pt = record.productType.toLowerCase();
    if (!typeTerms.some((term) => pt.includes(term))) return false;
  }
  return true;
}

/**
 * Fetches paginated public Shopify `/products.json` data and applies filtering/normalization.
 */
export async function fetchStoreProducts({
  target,
  keywords = [],
  vendors = [],
  productTypes = [],
  inStockOnly = false,
  onSaleOnly = false,
  minPrice = null,
  maxPrice = null,
  maxProductsPerStore = 50,
  flattenVariants = false,
  fetchImpl = globalThis.fetch,
} = {}) {
  const parsed = typeof target === "string" ? parseStoreTarget(target) : target;
  if (!parsed) {
    return { storeDomain: "", ok: false, status: 0, products: [] };
  }

  const kwTerms = (keywords || []).map((k) => String(k || "").trim().toLowerCase()).filter(Boolean);
  const vendorTerms = (vendors || []).map((v) => String(v || "").trim().toLowerCase()).filter(Boolean);
  const typeTerms = (productTypes || []).map((t) => String(t || "").trim().toLowerCase()).filter(Boolean);
  const minP = toNumber(minPrice);
  const maxP = toNumber(maxPrice);
  const cap = Math.max(1, Math.min(1000, Number(maxProductsPerStore) || 50));

  const collected = [];
  let lastStatus = 200;
  let storeOk = true;
  const basePath = parsed.collectionHandle ? `/collections/${encodeURIComponent(parsed.collectionHandle)}` : "";
  const pageLimit = Math.min(250, cap);

  for (let page = 1; page <= 10 && collected.length < cap; page++) {
    const url = `${parsed.origin}${basePath}/products.json?limit=${pageLimit}&page=${page}`;
    const res = await fetchJsonWithRetry(url, fetchImpl);
    lastStatus = res.status;
    if (!res.ok) {
      if (page === 1) storeOk = false;
      break;
    }

    const rawList = Array.isArray(res.data?.products) ? res.data.products : [];
    if (rawList.length === 0) break;

    for (const rawProd of rawList) {
      const base = normalizeProduct(rawProd, parsed);
      const rows = flattenVariants ? buildFlattenedVariantRows(rawProd, base) : [base];

      for (const row of rows) {
        if (inStockOnly && !row.available) continue;
        if (onSaleOnly && !row.onSale) continue;
        if (minP !== null && (row.minPrice === null || row.minPrice < minP)) continue;
        if (maxP !== null && (row.minPrice === null || row.minPrice > maxP)) continue;
        if (!matchesTextFilters(row, kwTerms, vendorTerms, typeTerms)) continue;

        collected.push(row);
        if (collected.length >= cap) break;
      }
      if (collected.length >= cap) break;
    }

    if (rawList.length < pageLimit) break;
  }

  return {
    storeDomain: parsed.storeDomain,
    ok: storeOk,
    status: lastStatus,
    products: collected,
  };
}

/**
 * Computes per-store and global catalog, discount, and stock statistics.
 */
export function buildStoreSummary(storeResults = []) {
  const vendorCounts = {};
  const typeCounts = {};
  let totalExported = 0;
  let inStockCount = 0;
  let onSaleCount = 0;
  let priceSum = 0;
  let pricedCount = 0;

  const stores = storeResults.map((sr) => {
    const rows = sr.products || [];
    totalExported += rows.length;
    for (const r of rows) {
      if (r.available) inStockCount += 1;
      if (r.onSale) onSaleCount += 1;
      if (typeof r.minPrice === "number") {
        priceSum += r.minPrice;
        pricedCount += 1;
      }
      if (r.vendor) vendorCounts[r.vendor] = (vendorCounts[r.vendor] || 0) + 1;
      if (r.productType) typeCounts[r.productType] = (typeCounts[r.productType] || 0) + 1;
    }
    return {
      storeDomain: sr.storeDomain,
      ok: sr.ok,
      status: sr.status,
      exportedCount: rows.length,
    };
  });

  const sortDesc = (obj) =>
    Object.fromEntries(Object.entries(obj).sort((a, b) => b[1] - a[1]));

  return {
    totalExported,
    inStockPct: totalExported > 0 ? Number(((inStockCount / totalExported) * 100).toFixed(1)) : 0,
    onSalePct: totalExported > 0 ? Number(((onSaleCount / totalExported) * 100).toFixed(1)) : 0,
    avgMinPrice: pricedCount > 0 ? Number((priceSum / pricedCount).toFixed(2)) : 0,
    stores,
    topVendors: sortDesc(vendorCounts),
    topProductTypes: sortDesc(typeCounts),
  };
}
