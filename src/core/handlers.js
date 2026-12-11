import { CHAINS, PRICING, TREASURY_ADDRESS } from "./config.js";
import {
  buildPaymentRequiredHeader,
  buildPaymentRequiredResponse,
  verifyUsdcPayment,
} from "./payment.js";
import {
  analyzeWallet,
  fetchLeaderboard,
  fetchWhaleTape,
  isValidEvmAddress,
} from "./polymarket.js";
import { fetchHyperliquidFunding } from "./hyperliquid.js";
import {
  buildPolymarketBuilderHeaders,
  fetchPolymarketOrderbook,
  getBuilderStatus,
} from "./builder.js";
import {
  buildAwakenCsv,
  buildCoinLedgerCsv,
  buildCoinTrackerCsv,
  buildCpaSummaryTxt,
  buildCryptoTaxCalculatorCsv,
  buildFifoTaxReport,
  buildForm8949Csv,
  buildKoinlyCsv,
  buildTaxBitCsv,
  buildTurboTaxTxf,
  buildZenLedgerCsv,
  computeFifoTaxLedger,
} from "./tax-fifo.js";
import {
  buildHlCpaSummaryTxt,
  buildHlTaxSampleCsv,
  buildHyperliquidTaxReport,
} from "./hl-tax.js";
import {
  X402_DATA_ENDPOINTS,
  buildCanonicalQueryKey,
  buildOpenApiSpec,
  buildWellKnownX402Manifest,
  executeX402DataQuery,
  getPaidEndpointQueryParams,
} from "./x402-data.js";
import {
  claimTxHash,
  getRecentMetrics,
  incrementMetric,
} from "./replay-store.js";

function parseTaxWallets(rawAddress, maxWallets = PRICING.maxBundleWallets || 5) {
  const parts = String(rawAddress || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return {
      ok: false,
      error: "invalid_address",
      message: "Please enter a valid 42-character 0x EVM wallet address.",
    };
  }
  for (const addr of parts) {
    if (!isValidEvmAddress(addr)) {
      return {
        ok: false,
        error: "invalid_address",
        message: "Please enter valid 42-character 0x EVM wallet address(es), comma-separated (max 5).",
      };
    }
  }
  const unique = [];
  const seen = new Set();
  for (const addr of parts) {
    const lower = addr.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      unique.push(lower);
    }
  }
  if (unique.length > maxWallets) {
    return {
      ok: false,
      error: "too_many_wallets",
      message: `Maximum ${maxWallets} wallet addresses allowed per bundle export.`,
    };
  }
  return { ok: true, addresses: unique };
}

function buildTaxSampleCsv(format) {
  // Deterministic synthetic Polymarket events (zero network calls) run through the real FIFO ledger
  const baseEvents = [
    // 1) Multi-lot trade across two UTC dates (BUY 2026-01-05 + BUY 2026-01-08 -> SELL 2026-02-14)
    {
      type: "TRADE",
      side: "BUY",
      token_id: "sample_tok_btc",
      size: 100,
      usdc_size: 40,
      timestamp: Date.UTC(2026, 0, 5, 14, 20, 0) / 1000,
      transaction_hash: "0x1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa",
      title: "Will BTC exceed $120k in Q1 2026?",
      outcome: "Yes",
    },
    {
      type: "TRADE",
      side: "BUY",
      token_id: "sample_tok_btc",
      size: 100,
      usdc_size: 50,
      timestamp: Date.UTC(2026, 0, 8, 9, 15, 0) / 1000,
      transaction_hash: "0x2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb",
      title: "Will BTC exceed $120k in Q1 2026?",
      outcome: "Yes",
    },
    {
      type: "TRADE",
      side: "SELL",
      token_id: "sample_tok_btc",
      size: 150,
      usdc_size: 105,
      timestamp: Date.UTC(2026, 1, 14, 18, 30, 0) / 1000,
      transaction_hash: "0x3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc",
      title: "Will BTC exceed $120k in Q1 2026?",
      outcome: "Yes",
    },
    // 2) Losing REDEEM ($0 proceeds -> capital loss preserved)
    {
      type: "TRADE",
      side: "BUY",
      token_id: "sample_tok_fed",
      size: 200,
      usdc_size: 120.5,
      timestamp: Date.UTC(2026, 1, 20, 11, 0, 0) / 1000,
      transaction_hash: "0x4444dddd4444dddd4444dddd4444dddd4444dddd4444dddd4444dddd4444dddd",
      title: "Fed rate cut in March 2026?",
      outcome: "Yes",
    },
    {
      type: "REDEEM",
      token_id: "sample_tok_fed",
      size: 200,
      usdc_size: 0,
      timestamp: Date.UTC(2026, 2, 19, 19, 5, 0) / 1000,
      transaction_hash: "0x5555eeee5555eeee5555eeee5555eeee5555eeee5555eeee5555eeee5555eeee",
      title: "Fed rate cut in March 2026?",
      outcome: "Yes",
    },
    // 3) Winning SELL (single lot)
    {
      type: "TRADE",
      side: "BUY",
      token_id: "sample_tok_eth",
      size: 100,
      usdc_size: 55,
      timestamp: Date.UTC(2026, 3, 2, 8, 45, 0) / 1000,
      transaction_hash: "0x6666ffff6666ffff6666ffff6666ffff6666ffff6666ffff6666ffff6666ffff",
      title: "ETH spot ETF inflows > $1B in April?",
      outcome: "No",
    },
    {
      type: "TRADE",
      side: "SELL",
      token_id: "sample_tok_eth",
      size: 100,
      usdc_size: 88.25,
      timestamp: Date.UTC(2026, 3, 28, 16, 10, 0) / 1000,
      transaction_hash: "0x7777aaaa7777aaaa7777aaaa7777aaaa7777aaaa7777aaaa7777aaaa7777aaaa",
      title: "ETH spot ETF inflows > $1B in April?",
      outcome: "No",
    },
    // 4) Liquidity / holding REWARD (included in Koinly as reward, excluded from Form 8949)
    {
      type: "REWARD",
      size: 12.5,
      usdc_size: 12.5,
      timestamp: Date.UTC(2026, 4, 1, 0, 0, 0) / 1000,
      transaction_hash: "0x8888bbbb8888bbbb8888bbbb8888bbbb8888bbbb8888bbbb8888bbbb8888bbbb",
      title: "Polymarket Liquidity Reward",
      outcome: "-",
    },
  ];

  if (format === "form8949" || format === "txf") {
    // Add a 4th capital disposal (Long-Term >365d) so Form 8949 / TXF samples yield 4 capital disposal rows
    // after excluding the REWARD row.
    baseEvents.push(
      {
        type: "TRADE",
        side: "BUY",
        token_id: "sample_tok_lt",
        size: 80,
        usdc_size: 32,
        timestamp: Date.UTC(2025, 0, 15, 10, 0, 0) / 1000,
        transaction_hash: "0x9999cccc9999cccc9999cccc9999cccc9999cccc9999cccc9999cccc9999cccc",
        title: "US Debt Ceiling Raised Before Mid-2026?",
        outcome: "Yes",
      },
      {
        type: "TRADE",
        side: "SELL",
        token_id: "sample_tok_lt",
        size: 80,
        usdc_size: 64,
        timestamp: Date.UTC(2026, 4, 10, 12, 0, 0) / 1000,
        transaction_hash: "0xaaaaddddaaaaddddaaaaddddaaaaddddaaaaddddaaaaddddaaaaddddaaaadddd",
        title: "US Debt Ceiling Raised Before Mid-2026?",
        outcome: "Yes",
      }
    );
  }

  const ledger = computeFifoTaxLedger(baseEvents, { year: "2026" });
  if (format === "form8949") return buildForm8949Csv(ledger.events);
  if (format === "coinledger") return buildCoinLedgerCsv(ledger.events);
  if (format === "cointracker") return buildCoinTrackerCsv(ledger.events);
  if (format === "zenledger") return buildZenLedgerCsv(ledger.events);
  if (format === "cryptotaxcalculator") return buildCryptoTaxCalculatorCsv(ledger.events);
  if (format === "taxbit") return buildTaxBitCsv(ledger.events);
  if (format === "awaken") return buildAwakenCsv(ledger.events);
  if (format === "txf") return buildTurboTaxTxf(ledger.events);
  return buildKoinlyCsv(ledger.events);
}

function escapeXml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function formatCardUsd(n, signed = false) {
  const num = Number(n || 0);
  const abs = Math.abs(num);
  const formatted =
    abs >= 1_000_000
      ? `$${(abs / 1_000_000).toFixed(2)}M`
      : abs >= 1000
      ? `$${abs.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
      : `$${abs.toFixed(2)}`;
  if (num < 0) return `-${formatted}`;
  if (signed && num > 0) return `+${formatted}`;
  return formatted;
}

export function buildTraderCardSvg(report) {
  const summary = report?.summary || {};
  const archetype = report?.archetype || {};
  const address = String(summary.address || "0x0000000000000000000000000000000000000000");
  const shortAddr =
    address.length >= 14 ? `${address.slice(0, 8)}...${address.slice(-6)}` : address;
  const displayName = String(summary.displayName || shortAddr).slice(0, 32);
  const grade = String(archetype.grade || "B").slice(0, 3);
  const badge = String(archetype.badge || "Polymarket Trader").slice(0, 36);
  const roast = String(archetype.roast || "Audited on-chain Polymarket performance.").slice(0, 90);

  const netPnl = Number(summary.netPnl || 0);
  const pnlColor = netPnl >= 0 ? "#10b981" : "#f43f5e";
  const pnlLabel = summary.isOfficialPnl ? "OFFICIAL LIFETIME NET PNL" : "NET PNL (SAMPLED)";
  const pnlText = formatCardUsd(netPnl, true);

  const rankText = summary.rankPnl ? `#${Number(summary.rankPnl)}` : "Unranked";
  const rankSub =
    Number(summary.lifetimeVolume || 0) > 0
      ? `Vol ${formatCardUsd(summary.lifetimeVolume)}`
      : `Open ${formatCardUsd(summary.openValue || 0)}`;

  const winRateText = `${Number(summary.winRate || 0).toFixed(1)}%`;
  const wlSub = `${Number(summary.wins || 0)}W / ${Number(summary.losses || 0)}L`;

  const feesText = formatCardUsd(summary.totalFees || 0);
  const pfSub = `Profit Factor ${Number(summary.profitFactor || 0).toFixed(2)}x`;
  const taxCtaUrl = `https://polylens-zeta.vercel.app/tax-export?w=${encodeURIComponent(address)}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="PolyLens Trader Card">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#090d18" />
      <stop offset="55%" stop-color="#111936" />
      <stop offset="100%" stop-color="#0b1322" />
    </linearGradient>
    <linearGradient id="ctaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#4f46e5" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#06b6d4" stop-opacity="0.22" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bgGrad)" />
  <rect x="24" y="24" width="1152" height="582" rx="18" fill="none" stroke="#6366f1" stroke-opacity="0.45" stroke-width="3" />

  <text x="64" y="80" fill="#22d3ee" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700" letter-spacing="1.2">POLYLENS · POLYMARKET TRADER SCORECARD</text>

  <rect x="1010" y="52" width="120" height="120" rx="16" fill="#6366f1" fill-opacity="0.24" stroke="#818cf8" stroke-width="2" />
  <text x="1070" y="130" text-anchor="middle" fill="#eef2ff" font-family="system-ui, -apple-system, sans-serif" font-size="56" font-weight="800">${escapeXml(grade)}</text>

  <text x="64" y="146" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="42" font-weight="800">${escapeXml(badge)}</text>
  <text x="64" y="186" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="20" font-weight="500">${escapeXml(displayName)} (${escapeXml(shortAddr)})</text>

  <text x="64" y="248" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="600" letter-spacing="1">${escapeXml(pnlLabel)}</text>
  <text x="64" y="324" fill="${pnlColor}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="72" font-weight="800">${escapeXml(pnlText)}</text>

  <rect x="64" y="366" width="340" height="124" rx="12" fill="#ffffff" fill-opacity="0.04" stroke="#ffffff" stroke-opacity="0.1" stroke-width="1.5" />
  <text x="86" y="398" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="600">LEADERBOARD RANK</text>
  <text x="86" y="444" fill="#eef2ff" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="36" font-weight="800">${escapeXml(rankText)}</text>
  <text x="86" y="474" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15" font-weight="500">${escapeXml(rankSub)}</text>

  <rect x="430" y="366" width="340" height="124" rx="12" fill="#ffffff" fill-opacity="0.04" stroke="#ffffff" stroke-opacity="0.1" stroke-width="1.5" />
  <text x="452" y="398" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="600">WIN RATE</text>
  <text x="452" y="444" fill="#22d3ee" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="36" font-weight="800">${escapeXml(winRateText)}</text>
  <text x="452" y="474" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15" font-weight="500">${escapeXml(wlSub)}</text>

  <rect x="796" y="366" width="340" height="124" rx="12" fill="#ffffff" fill-opacity="0.04" stroke="#ffffff" stroke-opacity="0.1" stroke-width="1.5" />
  <text x="818" y="398" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="600">FEES BURNED</text>
  <text x="818" y="444" fill="#f59e0b" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="36" font-weight="800">${escapeXml(feesText)}</text>
  <text x="818" y="474" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15" font-weight="500">${escapeXml(pfSub)}</text>

  <text x="64" y="528" fill="#cbd5e1" font-family="system-ui, -apple-system, sans-serif" font-size="19" font-weight="500">${escapeXml(roast)}</text>

  <rect x="64" y="544" width="1072" height="44" rx="10" fill="url(#ctaGrad)" stroke="#22d3ee" stroke-opacity="0.35" stroke-width="1" />
  <text x="84" y="572" fill="#e0f2fe" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700">2026 FIFO Tax CSV (Koinly · Form 8949 · TXF): ${escapeXml(taxCtaUrl)}</text>
</svg>`;
}

function jsonResp(status, data, extraHeaders = {}) {
  return {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers":
        "Content-Type, X-Payment-Tx, X-Payment-Chain, PAYMENT-SIGNATURE, X-PAYMENT",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      ...extraHeaders,
    },
    body: JSON.stringify(data, null, 2),
  };
}

export async function handleApiRequest({
  pathname,
  searchParams,
  method = "GET",
  headers = {},
  body = "",
  deps = {},
}) {
  if (method === "OPTIONS") {
    return jsonResp(204, {});
  }

  const getHeader = (name) => {
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? headers[key] : "";
  };

  const verifyFn = deps.verifyUsdcPayment || verifyUsdcPayment;
  const claimFn = deps.claimTxHash || claimTxHash;
  const taxFn = deps.buildFifoTaxReport || buildFifoTaxReport;
  const hlTaxFn = deps.buildHyperliquidTaxReport || buildHyperliquidTaxReport;
  const analyzeFn = deps.analyzeWallet || analyzeWallet;
  const metricFn = deps.incrementMetric || incrementMetric;
  const getMetricsFn = deps.getRecentMetrics || getRecentMetrics;
  const builderStatusFn = deps.getBuilderStatus || getBuilderStatus;
  const polyBookFn = deps.fetchPolymarketOrderbook || fetchPolymarketOrderbook;
  const runtimeEnv = deps.env || process.env;

  async function requirePaidTx({
    resource,
    description,
    unpaidDescription,
    priceUsdc,
    priceAtomic,
    scopeKey,
    queryParams,
  }) {
    const txHash = searchParams.get("tx") || getHeader("x-payment-tx") || "";
    const chain = searchParams.get("chain") || getHeader("x-payment-chain") || "auto";
    const resolvedQueryParams = queryParams || getPaidEndpointQueryParams(resource);
    const resolvedDescription = unpaidDescription || description;
    const x402Headers = {
      "PAYMENT-REQUIRED": buildPaymentRequiredHeader({
        resource,
        description: resolvedDescription,
        priceAtomic,
        queryParams: resolvedQueryParams,
      }),
      "Access-Control-Expose-Headers":
        "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    };
    if (!txHash) {
      return {
        errorResp: jsonResp(
          402,
          buildPaymentRequiredResponse({
            resource,
            description: resolvedDescription,
            priceUsdc,
            priceAtomic,
            queryParams: resolvedQueryParams,
          }),
          x402Headers
        ),
      };
    }

    const verification = await verifyFn({
      txHash,
      chain,
      minAmountAtomic: priceAtomic,
      maxAgeSeconds: 30 * 24 * 3600,
    });
    if (!verification.ok) {
      return {
        errorResp: jsonResp(
          402,
          {
            ...buildPaymentRequiredResponse({
              resource,
              description: "Payment verification failed.",
              priceUsdc,
              priceAtomic,
              queryParams: resolvedQueryParams,
            }),
            verification,
          },
          x402Headers
        ),
      };
    }

    const claim = await claimFn({ txHash, scopeKey });
    if (!claim.ok) {
      if (claim.reason === "payment_store_unconfigured") {
        return {
          errorResp: jsonResp(503, {
            error: "payment_store_unconfigured",
            message: claim.message,
          }),
        };
      }
      return {
        errorResp: jsonResp(
          402,
          {
            ...buildPaymentRequiredResponse({
              resource,
              description: "Transaction hash already redeemed.",
              priceUsdc,
              priceAtomic,
              queryParams: resolvedQueryParams,
            }),
            error: "tx_already_used",
            verification: {
              ok: false,
              reason: claim.reason,
              message: claim.message,
            },
          },
          x402Headers
        ),
      };
    }

    if (!claim.idempotent) {
      await metricFn("tx_verified");
    }
    return { verification, claim };
  }

  try {
    if (pathname === "/.well-known/x402") {
      return jsonResp(
        200,
        buildWellKnownX402Manifest(),
        { "Cache-Control": "public, max-age=120" }
      );
    }

    if (pathname === "/openapi.json") {
      return jsonResp(
        200,
        buildOpenApiSpec(),
        { "Cache-Control": "public, max-age=120" }
      );
    }

    if (pathname === "/api/health" || pathname === "/.well-known/x402.json") {
      return jsonResp(200, {
        service: "PolyLens Crypto Tax & Zero-Proxy x402 Data API",
        status: "ok",
        version: "3.3.0",
        commitSha: runtimeEnv.VERCEL_GIT_COMMIT_SHA || runtimeEnv.GIT_COMMIT_SHA || null,
        treasury: TREASURY_ADDRESS,
        chains: {
          base: { chainId: CHAINS.base.chainId, usdc: CHAINS.base.defaultToken },
          polygon: {
            chainId: CHAINS.polygon.chainId,
            usdc: CHAINS.polygon.defaultToken,
            usdcBridged: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174",
          },
        },
        endpoints: [
          {
            path: "/api/wallet?address=0x...",
            priceUsdc: 0,
            description: "Free Polymarket wallet PnL, win-rate, fees & Trader Card",
          },
          {
            path: "/api/trader-card?address=0x...",
            priceUsdc: 0,
            description: "Free 1200x630 deterministic SVG Trader Card with PnL, rank, win-rate & tax CTA",
          },
          {
            path: "/api/whale-tape?minUsd=5000&sort=recent",
            priceUsdc: 0,
            description: "Free top-15 live Polymarket whale trades above minUsd",
          },
          {
            path: "/api/tax-preview?address=0x...&year=2026",
            priceUsdc: 0,
            description: "Free /v2/activity FIFO taxable event count & direction preview (1–5 comma-separated wallets)",
          },
          {
            path: "/api/tax-sample?format=koinly|form8949|coinledger|cointracker|zenledger|cryptotaxcalculator|taxbit|awaken|txf",
            priceUsdc: 0,
            description: "Free deterministic 4-row sample (Koinly, IRS Form 8949, CoinLedger, CoinTracker, ZenLedger, CryptoTaxCalculator, TaxBit, Awaken CSV, or TurboTax TXF)",
          },
          {
            path: "/api/tax-export?address=0x...&year=2026&tx=0x...",
            priceUsdc: PRICING.taxExportUsdc,
            bundlePriceUsdc: PRICING.taxBundleUsdc,
            maxBundleWallets: PRICING.maxBundleWallets,
            description: `Full 2026 Polymarket FIFO Koinly, IRS Form 8949, CoinLedger, CoinTracker, ZenLedger, CryptoTaxCalculator, TaxBit, Awaken, TurboTax TXF, Harvest Scanner & CPA Summary exports (${PRICING.taxExportUsdc} USDC single / ${PRICING.taxBundleUsdc} USDC up to 5 wallets, replay-protected)`,
          },
          {
            path: "/api/hl-tax-preview?address=0x...&year=2026",
            priceUsdc: 0,
            description: "Free Hyperliquid perpetuals realized PnL, funding & underwater harvest preview",
          },
          {
            path: "/api/hl-tax-sample?format=koinly|form8949|coinledger|awaken|txf|harvest",
            priceUsdc: 0,
            description: "Free Hyperliquid perpetuals sample export (Koinly, Form 8949, CoinLedger, Awaken, TurboTax TXF, Harvest CSV)",
          },
          {
            path: "/api/hl-tax-export?address=0x...&year=2026&tx=0x...",
            priceUsdc: PRICING.taxExportUsdc,
            bundlePriceUsdc: PRICING.taxBundleUsdc,
            maxBundleWallets: PRICING.maxBundleWallets,
            description: `Full 2026 Hyperliquid Perps Koinly, IRS Form 8949, CoinLedger, Awaken, TurboTax TXF, Harvest Sheet & CPA Summary exports (${PRICING.taxExportUsdc} USDC single / ${PRICING.taxBundleUsdc} USDC up to 5 wallets)`,
          },
          ...X402_DATA_ENDPOINTS.map((ep) => ({
            path: ep.path,
            previewPath: ep.previewPath,
            priceUsdc: ep.priceUsdc,
            description: `${ep.description} (${ep.priceUsdc} USDC/call on Base/Polygon or free ?preview=1)`,
          })),
        ],
      });
    }

    if (pathname === "/api/event" && (method === "POST" || method === "GET")) {
      const ev = String(searchParams.get("event") || "").trim();
      if (
        [
          "wallet_audit",
          "tax_preview",
          "hl_tax_preview",
          "x402_preview",
          "pay_click",
          "copy_cta_click",
          "hl_ticket_click",
          "share_x_click",
          "tax_sample_click",
        ].includes(ev)
      ) {
        await metricFn(ev);
      }
      return jsonResp(200, { ok: true, event: ev });
    }

    if (pathname === "/api/metrics") {
      const days = Math.min(30, Math.max(1, Number(searchParams.get("days") || 7)));
      const metrics = await getMetricsFn(days);
      return jsonResp(200, metrics, { "Cache-Control": "no-store" });
    }

    if (pathname === "/api/leaderboard") {
      const limit = Math.min(20, Math.max(1, Number(searchParams.get("limit") || 6)));
      const traders = await fetchLeaderboard(limit);
      return jsonResp(200, { traders }, { "Cache-Control": "public, max-age=120" });
    }

    if (pathname === "/api/wallet") {
      const address = searchParams.get("address") || "";
      if (!isValidEvmAddress(address)) {
        return jsonResp(400, {
          error: "invalid_address",
          message: "Please enter a valid 42-character 0x EVM wallet address.",
        });
      }
      const report = await analyzeFn(address, { deep: false });
      await metricFn("wallet_audit");
      return jsonResp(200, report, { "Cache-Control": "public, max-age=30" });
    }

    if (pathname === "/api/trader-card") {
      const address = searchParams.get("address") || "";
      if (!isValidEvmAddress(address)) {
        return jsonResp(400, {
          error: "invalid_address",
          message: "Please enter a valid 42-character 0x EVM wallet address.",
        });
      }
      const report = await analyzeFn(address, { deep: false });
      return {
        status: 200,
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=120",
        },
        body: buildTraderCardSvg(report),
      };
    }

    if (pathname === "/api/whale-tape") {
      const minUsd = Number(searchParams.get("minUsd") || 5000);
      const sort = searchParams.get("sort") === "size" ? "size" : "recent";
      const trades = await fetchWhaleTape({ minUsd, limit: 15, sort });
      return jsonResp(
        200,
        {
          minUsd,
          sort,
          generatedAt: new Date().toISOString(),
          trades,
        },
        { "Cache-Control": "public, max-age=15" }
      );
    }

    if (pathname === "/api/tax-sample") {
      const rawFormat = String(searchParams.get("format") || "koinly").trim().toLowerCase();
      const format = ["form8949", "coinledger", "cointracker", "zenledger", "cryptotaxcalculator", "taxbit", "awaken", "txf"].includes(rawFormat) ? rawFormat : "koinly";
      const payload = buildTaxSampleCsv(format);
      const isTxf = format === "txf";
      return {
        status: 200,
        headers: {
          "Content-Type": isTxf ? "text/plain; charset=utf-8" : "text/csv; charset=utf-8",
          "Content-Disposition": isTxf
            ? 'attachment; filename="polylens-sample-turbotax.txf"'
            : `attachment; filename="polylens-sample-${format}.csv"`,
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=300",
        },
        body: payload,
      };
    }

    if (pathname === "/api/tax-preview") {
      const parsed = parseTaxWallets(searchParams.get("address") || "");
      if (!parsed.ok) {
        return jsonResp(400, {
          error: parsed.error,
          message: parsed.message,
        });
      }
      const year = searchParams.get("year") || "2026";
      const isBundle = parsed.addresses.length > 1;
      const targetArg = isBundle ? parsed.addresses : parsed.addresses[0];
      const report = await taxFn(targetArg, { year, full: false });
      if (searchParams.get("source") !== "internal") {
        await metricFn("tax_preview");
      }
      return jsonResp(
        200,
        {
          walletCount: parsed.addresses.length,
          isBundle,
          priceUsdc: isBundle ? PRICING.taxBundleUsdc : PRICING.taxExportUsdc,
          ...report,
        },
        { "Cache-Control": "public, max-age=30" }
      );
    }

    if (pathname === "/api/tax-export") {
      const rawAddress = String(searchParams.get("address") || "").trim();
      const hasTx = Boolean(searchParams.get("tx") || getHeader("x-payment-tx"));
      if (!rawAddress && !hasTx) {
        const year = searchParams.get("year") || "2026";
        const gate = await requirePaidTx({
          resource: "/api/tax-export",
          unpaidDescription: `Full ${year} Polymarket FIFO Koinly CSV & detailed accountant ledger`,
          priceUsdc: PRICING.taxExportUsdc,
          priceAtomic: PRICING.taxExportAtomic,
          scopeKey: "tax-export:probe",
        });
        return gate.errorResp;
      }
      const parsed = parseTaxWallets(rawAddress);
      if (!parsed.ok) {
        return jsonResp(400, {
          error: parsed.error,
          message: parsed.message,
        });
      }
      const year = searchParams.get("year") || "2026";
      const isBundle = parsed.addresses.length > 1;
      const priceUsdc = isBundle ? PRICING.taxBundleUsdc : PRICING.taxExportUsdc;
      const priceAtomic = isBundle ? PRICING.taxBundleAtomic : PRICING.taxExportAtomic;
      const sortedWallets = [...parsed.addresses].sort().join(",");
      const scopeKey = `tax-export:${sortedWallets}:${String(year).trim().toLowerCase()}`;

      const gate = await requirePaidTx({
        resource: "/api/tax-export",
        unpaidDescription: isBundle
          ? `Full ${year} Polymarket Multi-Wallet Bundle (${parsed.addresses.length} wallets) FIFO Tax CSVs`
          : `Full ${year} Polymarket FIFO Koinly CSV & detailed accountant ledger`,
        priceUsdc,
        priceAtomic,
        scopeKey,
      });
      if (gate.errorResp) return gate.errorResp;

      const targetArg = isBundle ? parsed.addresses : parsed.addresses[0];
      const report = await taxFn(targetArg, { year, full: true });
      const cpaSummaryTxt =
        report.cpaSummaryTxt ||
        buildCpaSummaryTxt(report, {
          address: report.address || parsed.addresses[0],
          addresses: report.addresses || parsed.addresses,
          year: report.year ?? year,
          harvestableCount: report.harvestableCount,
          harvestableLossUsdc: report.harvestableLossUsdc,
        });
      return jsonResp(200, {
        paymentVerified: gate.verification,
        idempotent: gate.claim.idempotent,
        walletCount: parsed.addresses.length,
        isBundle,
        priceUsdc,
        ...report,
        cpaSummaryTxt,
      });
    }

    if (pathname === "/api/hl-tax-sample") {
      const rawFormat = String(searchParams.get("format") || "koinly").trim().toLowerCase();
      const format = ["form8949", "coinledger", "awaken", "txf", "harvest"].includes(rawFormat)
        ? rawFormat
        : "koinly";
      const payload = buildHlTaxSampleCsv(format);
      const isTxf = format === "txf";
      return {
        status: 200,
        headers: {
          "Content-Type": isTxf ? "text/plain; charset=utf-8" : "text/csv; charset=utf-8",
          "Content-Disposition": isTxf
            ? 'attachment; filename="polylens-hl-sample-turbotax.txf"'
            : `attachment; filename="polylens-hl-sample-${format}.csv"`,
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, max-age=300",
        },
        body: payload,
      };
    }

    if (pathname === "/api/hl-tax-preview") {
      const parsed = parseTaxWallets(searchParams.get("address") || "");
      if (!parsed.ok) {
        return jsonResp(400, {
          error: parsed.error,
          message: parsed.message,
        });
      }
      const year = searchParams.get("year") || "2026";
      const isBundle = parsed.addresses.length > 1;
      const targetArg = isBundle ? parsed.addresses : parsed.addresses[0];
      const report = await hlTaxFn(targetArg, { year, full: false });
      if (searchParams.get("source") !== "internal") {
        await metricFn("hl_tax_preview");
      }
      return jsonResp(
        200,
        {
          walletCount: parsed.addresses.length,
          isBundle,
          priceUsdc: isBundle ? PRICING.taxBundleUsdc : PRICING.taxExportUsdc,
          ...report,
        },
        { "Cache-Control": "public, max-age=30" }
      );
    }

    if (pathname === "/api/hl-tax-export") {
      const rawAddress = String(searchParams.get("address") || "").trim();
      const hasTx = Boolean(searchParams.get("tx") || getHeader("x-payment-tx"));
      if (!rawAddress && !hasTx) {
        const year = searchParams.get("year") || "2026";
        const gate = await requirePaidTx({
          resource: "/api/hl-tax-export",
          unpaidDescription: `Full ${year} Hyperliquid Perps Koinly, Form 8949, CoinLedger, Awaken & TXF Tax Exports`,
          priceUsdc: PRICING.taxExportUsdc,
          priceAtomic: PRICING.taxExportAtomic,
          scopeKey: "hl-tax-export:probe",
        });
        return gate.errorResp;
      }
      const parsed = parseTaxWallets(rawAddress);
      if (!parsed.ok) {
        return jsonResp(400, {
          error: parsed.error,
          message: parsed.message,
        });
      }
      const year = searchParams.get("year") || "2026";
      const isBundle = parsed.addresses.length > 1;
      const priceUsdc = isBundle ? PRICING.taxBundleUsdc : PRICING.taxExportUsdc;
      const priceAtomic = isBundle ? PRICING.taxBundleAtomic : PRICING.taxExportAtomic;
      const sortedWallets = [...parsed.addresses].sort().join(",");
      const scopeKey = `hl-tax-export:${sortedWallets}:${String(year).trim().toLowerCase()}`;

      const gate = await requirePaidTx({
        resource: "/api/hl-tax-export",
        unpaidDescription: isBundle
          ? `Full ${year} Hyperliquid Multi-Wallet Bundle (${parsed.addresses.length} wallets) Perps Tax CSVs`
          : `Full ${year} Hyperliquid Perps Koinly, Form 8949, CoinLedger, Awaken & TXF Tax Exports`,
        priceUsdc,
        priceAtomic,
        scopeKey,
      });
      if (gate.errorResp) return gate.errorResp;

      const targetArg = isBundle ? parsed.addresses : parsed.addresses[0];
      const report = await hlTaxFn(targetArg, { year, full: true });
      const cpaSummaryTxt =
        report.cpaSummaryTxt ||
        buildHlCpaSummaryTxt(report, {
          addresses: report.addresses || parsed.addresses,
        });
      return jsonResp(200, {
        paymentVerified: gate.verification,
        idempotent: gate.claim.idempotent,
        walletCount: parsed.addresses.length,
        isBundle,
        priceUsdc,
        ...report,
        cpaSummaryTxt,
      });
    }

    if (pathname === "/api/x402/catalog") {
      return jsonResp(
        200,
        {
          service: "PolyLens Zero-KYC B2B x402 Data APIs",
          treasury: TREASURY_ADDRESS,
          chains: ["base", "polygon"],
          priceUsdcPerCall: PRICING.x402DataUsdc,
          endpoints: X402_DATA_ENDPOINTS,
        },
        { "Cache-Control": "public, max-age=120" }
      );
    }

    if (pathname.startsWith("/api/x402/")) {
      const slug = pathname.slice("/api/x402/".length).replace(/\/+$/, "");
      const spec = X402_DATA_ENDPOINTS.find((e) => e.slug === slug);
      if (!spec) {
        return jsonResp(404, { error: "not_found", path: pathname });
      }
      const isPreview = ["1", "true", "yes"].includes(
        String(searchParams.get("preview") || "").trim().toLowerCase()
      );
      if (isPreview) {
        const result = await executeX402DataQuery(slug, searchParams, { isPreview: true, deps });
        if (searchParams.get("source") !== "internal") {
          await metricFn("x402_preview");
        }
        return jsonResp(
          200,
          {
            preview: true,
            endpoint: spec.path,
            priceUsdc: spec.priceUsdc,
            payTo: TREASURY_ADDRESS,
            totalMatched: result.totalMatched,
            summary: result.summary,
            items: result.items.slice(0, 3),
            upgradeHint: `Send ${spec.priceUsdc} USDC on Base/Polygon to ${TREASURY_ADDRESS} and call ${spec.path} with ?tx=0x... or X-Payment-Tx header (omit preview=1).`,
          },
          { "Cache-Control": "public, max-age=30" }
        );
      }

      const queryKey = buildCanonicalQueryKey(searchParams);
      const scopeKey = `x402:${slug}:${queryKey}`;
      const gate = await requirePaidTx({
        resource: spec.path,
        unpaidDescription: `${spec.title} (${spec.priceUsdc} USDC per query)`,
        priceUsdc: PRICING.x402DataUsdc,
        priceAtomic: PRICING.x402DataAtomic,
        scopeKey,
      });
      if (gate.errorResp) return gate.errorResp;

      const result = await executeX402DataQuery(slug, searchParams, { isPreview: false, deps });
      return jsonResp(200, {
        preview: false,
        endpoint: spec.path,
        paymentVerified: gate.verification,
        idempotent: gate.claim.idempotent,
        priceUsdc: spec.priceUsdc,
        totalMatched: result.totalMatched,
        exportedCount: result.items.length,
        summary: result.summary,
        items: result.items,
      });
    }

    if (pathname === "/api/hyperliquid/funding") {
      const minVol = Number(searchParams.get("minVol") || 500_000);
      const markets = await fetchHyperliquidFunding({ minVolUsd: minVol, limit: 8 });
      return jsonResp(
        200,
        {
          minVolUsd: minVol,
          generatedAt: new Date().toISOString(),
          markets,
        },
        { "Cache-Control": "public, max-age=30" }
      );
    }

    if (pathname === "/api/builder/status") {
      const userAddress = searchParams.get("user") || "";
      const chainIdHex = searchParams.get("chainIdHex") || "0x2105";
      const status = await builderStatusFn({
        userAddress,
        chainIdHex,
        env: runtimeEnv,
        ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
      });
      return jsonResp(200, status, { "Cache-Control": "no-store" });
    }

    if (pathname === "/api/builder/polymarket/book") {
      const tokenId = String(searchParams.get("tokenId") || "").trim();
      if (!tokenId || !/^[A-Za-z0-9_-]{1,160}$/.test(tokenId)) {
        return jsonResp(400, {
          error: "invalid_token_id",
          message: "Provide a valid Polymarket tokenId.",
        });
      }
      try {
        const book = await polyBookFn(tokenId, deps.fetchImpl);
        return jsonResp(200, book, { "Cache-Control": "public, max-age=5" });
      } catch (err) {
        if (err?.statusCode === 400 || err?.code === "invalid_token_id") {
          return jsonResp(400, {
            error: "invalid_token_id",
            message: err.message,
          });
        }
        return jsonResp(502, {
          error: "upstream_error",
          message: err?.message || "Failed to fetch Polymarket orderbook",
        });
      }
    }

    if (pathname === "/api/builder/polymarket/sign") {
      if (method !== "POST") {
        return jsonResp(405, { error: "method_not_allowed" });
      }
      const creds = {
        key: runtimeEnv.POLY_BUILDER_API_KEY || "",
        secret: runtimeEnv.POLY_BUILDER_SECRET || "",
        passphrase: runtimeEnv.POLY_BUILDER_PASSPHRASE || "",
      };
      if (!creds.key || !creds.secret || !creds.passphrase) {
        return jsonResp(503, { error: "builder_unconfigured" });
      }

      let payload = null;
      if (body && typeof body === "object" && !Array.isArray(body)) {
        payload = body;
      } else if (typeof body === "string" && body.trim()) {
        try {
          const parsed = JSON.parse(body);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            payload = parsed;
          }
        } catch {
          payload = null;
        }
      }
      if (!payload) {
        return jsonResp(400, {
          error: "invalid_json",
          message: "Request body must be a JSON object.",
        });
      }

      const rawSignBody =
        payload.body === undefined || payload.body === null
          ? ""
          : typeof payload.body === "string"
          ? payload.body
          : JSON.stringify(payload.body);

      const signed = buildPolymarketBuilderHeaders({
        method: payload.method,
        path: payload.path,
        body: rawSignBody,
        creds,
      });
      if (!signed.ok) {
        return jsonResp(400, { error: signed.error || "disallowed_path" });
      }
      return jsonResp(
        200,
        { headers: signed.headers },
        { "Cache-Control": "no-store" }
      );
    }

    // Frozen / Retired V1-V2 experimental routes (cut to avoid self-cannibalization & non-standard x402)
    if (
      pathname === "/api/pro-report" ||
      pathname === "/api/markets-movers" ||
      pathname.startsWith("/api/v1/")
    ) {
      return jsonResp(410, {
        error: "endpoint_retired",
        message:
          "Retired in PolyLens v3.0. Wallet audits (/api/wallet) and Whale Tape (/api/whale-tape) are 100% free; full FIFO tax exports are at /api/tax-export.",
        freeWalletAudit: "/api/wallet?address=0x...",
        taxExport: "/tax-export",
      });
    }

    return jsonResp(404, { error: "not_found", path: pathname });
  } catch (err) {
    console.error("[polylens] unhandled request error", {
      method,
      pathname,
      message: err?.message || String(err),
      stack: err?.stack,
    });
    return jsonResp(500, {
      error: "internal_error",
      message: err?.message || "Unexpected server error",
    });
  }
}
