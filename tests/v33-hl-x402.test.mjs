import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { claimTxHash, getRecentMetrics, incrementMetric } from "../src/core/replay-store.js";
import { handleApiRequest } from "../src/core/handlers.js";
import {
  buildHlAwakenCsv,
  buildHlCoinLedgerCsv,
  buildHlCpaSummaryTxt,
  buildHlForm8949Csv,
  buildHlHarvestCsv,
  buildHlKoinlyCsv,
  buildHlTaxSampleCsv,
  buildHlTurboTaxTxf,
  computeHyperliquidTaxLedger,
} from "../src/core/hl-tax.js";

test("computeHyperliquidTaxLedger computes perp closes, USDC fees, funding, harvest & year isolation", () => {
  const fills = [
    {
      coin: "BTC",
      px: "95000",
      sz: "0.2",
      side: "B",
      time: Date.UTC(2026, 2, 10, 10, 0, 0),
      dir: "Close Short",
      closedPnl: "300",
      fee: "5",
      feeToken: "USDC",
      hash: "0xabc1",
      tid: 1,
    },
    {
      coin: "ETH",
      px: "3000",
      sz: "2",
      side: "A",
      time: Date.UTC(2026, 3, 12, 14, 0, 0),
      dir: "Close Long",
      closedPnl: "-100",
      fee: "4",
      feeToken: "USDC",
      hash: "0xabc2",
      tid: 2,
    },
    // Opening fill (closedPnl = 0 -> contributes fee only)
    {
      coin: "SOL",
      px: "200",
      sz: "10",
      side: "B",
      time: Date.UTC(2026, 4, 1, 8, 0, 0),
      dir: "Open Long",
      closedPnl: "0",
      fee: "2",
      feeToken: "USDC",
      hash: "0xabc3",
      tid: 3,
    },
    // 2025 fill must NOT leak into 2026
    {
      coin: "BTC",
      px: "60000",
      sz: "1",
      side: "A",
      time: Date.UTC(2025, 11, 1, 12, 0, 0),
      dir: "Close Long",
      closedPnl: "999",
      fee: "10",
      feeToken: "USDC",
      hash: "0xold",
      tid: 4,
    },
  ];
  const fundings = [
    {
      time: Date.UTC(2026, 3, 13, 0, 0, 0),
      hash: "0x000",
      delta: { type: "funding", coin: "ETH", usdc: "-12.50", szi: "2" },
    },
    {
      time: Date.UTC(2026, 4, 2, 0, 0, 0),
      hash: "0x000",
      delta: { type: "funding", coin: "SOL", usdc: "25.00", szi: "10" },
    },
  ];
  const openPositions = [
    { coin: "HYPE", szi: "100", entryPx: "25", positionValue: "2000", unrealizedPnl: "-500", leverage: { value: 3 } },
    { coin: "ARB", szi: "-200", entryPx: "1.2", positionValue: "300", unrealizedPnl: "-60", leverage: { value: 2 } },
    { coin: "BTC", szi: "0.1", entryPx: "90000", positionValue: "9500", unrealizedPnl: "500", leverage: { value: 5 } },
  ];

  const ledger = computeHyperliquidTaxLedger({ fills, fundings, openPositions, year: "2026" });
  assert.equal(ledger.year, "2026");
  assert.equal(ledger.totalFillsFetched, 3);
  assert.equal(ledger.closingFillsCount, 2);
  assert.equal(ledger.fundingCount, 2);
  assert.equal(ledger.winCount, 2); // BTC close (+295) + SOL funding (+25)
  assert.equal(ledger.lossCount, 2); // ETH close (-104) + ETH funding (-12.50)
  assert.equal(ledger.totalFeesUsdc, 11);
  assert.equal(ledger.netTradingPnlUsdc, 191); // 295 - 104
  assert.equal(ledger.netFundingUsdc, 12.5); // 25 - 12.5
  assert.equal(ledger.netTotalUsdc, 203.5);
  assert.equal(ledger.harvestableCount, 2);
  assert.equal(ledger.harvestableLossUsdc, 560);
  assert.equal(ledger.harvestCandidates[0].coin, "HYPE");
});

test("Hyperliquid tax export builders produce valid Koinly, Awaken, Form 8949, CoinLedger, TXF & CPA text", () => {
  const koinly = buildHlTaxSampleCsv("koinly");
  assert.ok(koinly.startsWith("Koinly Date,Amount,Currency,Label,Description,TxHash"));
  assert.ok(koinly.includes("realized gain"));
  assert.ok(koinly.includes("-190.20")); // ETH close -185.20 - 5 fee

  const awaken = buildHlTaxSampleCsv("awaken");
  assert.ok(awaken.startsWith("Date,Asset,Amount,Fee,P&L,Payment Token,Notes,Transaction Hash,Tag"));
  assert.ok(awaken.includes("close_position"));
  assert.ok(awaken.includes("funding_payment"));

  const f8949 = buildHlTaxSampleCsv("form8949");
  assert.ok(f8949.startsWith("Description of Property,Date Acquired,Date Sold or Disposed"));
  assert.ok(!f8949.includes("Hourly Funding"));

  const coinledger = buildHlTaxSampleCsv("coinledger");
  assert.ok(coinledger.includes("Hyperliquid"));
  assert.ok(coinledger.includes("Investment Loss"));

  const txf = buildHlTaxSampleCsv("txf");
  assert.ok(txf.startsWith("V042\nAPolyLens-HL"));
  assert.ok(txf.includes("\nN711\n"));

  const harvest = buildHlTaxSampleCsv("harvest");
  assert.ok(harvest.includes("HYPE,LONG,100") || harvest.includes("HYPE,LONG,150"));
});

test("/api/hl-tax-preview skips metric on source=internal and /api/hl-tax-export enforces 402 + anti-replay", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "polylens-hltax-"));
  const storePath = path.join(dir, "replay.json");
  const tx = "0x" + "1".repeat(64);
  let metricCalls = 0;

  const mockDeps = {
    verifyUsdcPayment: async () => ({
      ok: true,
      chain: "base",
      chainName: "Base",
      amountUsdc: 15,
      tokenSymbol: "USDC",
    }),
    claimTxHash: (opts) => claimTxHash({ ...opts, localStorePath: storePath }),
    buildHyperliquidTaxReport: async (addr, { year, full }) => ({
      tier: full ? "pro_tax" : "preview",
      address: Array.isArray(addr) ? addr[0] : addr,
      addresses: Array.isArray(addr) ? addr : [addr],
      year,
      totalEventsCount: 12,
      closingFillsCount: 8,
      fundingCount: 4,
      winCount: 5,
      lossCount: 3,
      netTradingPnlUsdc: 420,
      netFundingUsdc: -15,
      netTotalUsdc: 405,
      netDirection: "NET_PROFIT",
      hasLosses: true,
      harvestableCount: 1,
      harvestableLossUsdc: 250,
      ...(full
        ? {
            events: [],
            koinlyCsv: "Koinly Date,Amount\n",
            awakenCsv: "Date,Asset\n",
            form8949Csv: "Description\n",
            txfExport: "V042\n",
          }
        : { sampleEvents: [], topHarvestPreview: [] }),
    }),
    incrementMetric: async () => {
      metricCalls += 1;
    },
  };

  // Preview with source=internal does NOT increment metric
  const prevRes = await handleApiRequest({
    pathname: "/api/hl-tax-preview",
    searchParams: new URLSearchParams("address=0x1111111111111111111111111111111111111111&year=2026&source=internal"),
    deps: mockDeps,
  });
  assert.equal(prevRes.status, 200);
  assert.equal(metricCalls, 0);

  // Unpaid returns 402 with 15 USDC price
  const unpaid = await handleApiRequest({
    pathname: "/api/hl-tax-export",
    searchParams: new URLSearchParams("address=0x1111111111111111111111111111111111111111&year=2026"),
    deps: mockDeps,
  });
  assert.equal(unpaid.status, 402);
  assert.equal(JSON.parse(unpaid.body).priceUsdc, 15);

  // Paid succeeds
  const paid = await handleApiRequest({
    pathname: "/api/hl-tax-export",
    searchParams: new URLSearchParams(`address=0x1111111111111111111111111111111111111111&year=2026&tx=${tx}`),
    deps: mockDeps,
  });
  assert.equal(paid.status, 200);
  const paidBody = JSON.parse(paid.body);
  assert.equal(paidBody.tier, "pro_tax");
  assert.ok(paidBody.cpaSummaryTxt.includes("POLYLENS HYPERLIQUID PERPETUALS TAX SUMMARY"));

  // Replay for another wallet fails 402 tx_already_used
  const replay = await handleApiRequest({
    pathname: "/api/hl-tax-export",
    searchParams: new URLSearchParams(`address=0x2222222222222222222222222222222222222222&year=2026&tx=${tx}`),
    deps: mockDeps,
  });
  assert.equal(replay.status, 402);
  assert.equal(JSON.parse(replay.body).error, "tx_already_used");
});

test("/api/x402/* endpoints expose free 3-row ?preview=1 and enforce 0.02 USDC replay-protected x402 payment", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "polylens-x402data-"));
  const storePath = path.join(dir, "replay.json");
  const tx = "0x" + "2".repeat(64);

  const mockDeps = {
    verifyUsdcPayment: async ({ minAmountAtomic }) => {
      assert.equal(minAmountAtomic, 20_000n);
      return { ok: true, chain: "base", chainName: "Base", amountUsdc: 0.02, tokenSymbol: "USDC" };
    },
    claimTxHash: (opts) => claimTxHash({ ...opts, localStorePath: storePath }),
    incrementMetric: async () => {},
    fetchYcCatalog: async () => [
      { id: 1, name: "A AI", slug: "a-ai", batch: "Winter 2026", status: "Active", isHiring: true, team_size: 10, industry: "B2B", tags: ["AI"], website: "https://a.ai" },
      { id: 2, name: "B AI", slug: "b-ai", batch: "Spring 2026", status: "Active", isHiring: true, team_size: 8, industry: "B2B", tags: ["AI"], website: "https://b.ai" },
      { id: 3, name: "C AI", slug: "c-ai", batch: "Summer 2026", status: "Active", isHiring: true, team_size: 6, industry: "B2B", tags: ["AI"], website: "https://c.ai" },
      { id: 4, name: "D AI", slug: "d-ai", batch: "Fall 2026", status: "Active", isHiring: true, team_size: 5, industry: "B2B", tags: ["AI"], website: "https://d.ai" },
    ],
    fetchCompanyJobs: async ({ target }) => ({
      slug: target,
      ats: "greenhouse",
      totalRaw: 2,
      jobs: [{ title: "Engineer", ats: "greenhouse", company: target, workplaceType: "remote", isRemote: true, techSkills: ["Python"], hiringIntentTags: ["ai_expansion"] }],
    }),
    fetchStoreProducts: async ({ target }) => ({
      storeDomain: target,
      ok: true,
      status: 200,
      products: [{ title: "Shoe", vendor: "Allbirds", productType: "Shoes", minPrice: 98, available: true, onSale: false }],
    }),
    resolveApps: async () => [{ trackId: "123", trackName: "Notion" }],
    fetchAppReviews: async () => [{ reviewId: "r1", rating: 1, painCategories: ["pricing_paywall"], churnSignal: true, competitorsMentioned: [], severityScore: 80 }],
  };

  // Catalog
  const cat = await handleApiRequest({ pathname: "/api/x402/catalog", searchParams: new URLSearchParams(), deps: mockDeps });
  assert.equal(cat.status, 200);
  assert.equal(JSON.parse(cat.body).endpoints.length, 4);

  // Free ?preview=1 caps to 3 items
  const prevYc = await handleApiRequest({
    pathname: "/api/x402/yc-startups",
    searchParams: new URLSearchParams("batches=2026&preview=1&source=internal"),
    deps: mockDeps,
  });
  assert.equal(prevYc.status, 200);
  const prevBody = JSON.parse(prevYc.body);
  assert.equal(prevBody.preview, true);
  assert.equal(prevBody.totalMatched, 4);
  assert.equal(prevBody.items.length, 3);

  // Unpaid returns 402 with 0.02 USDC
  const unpaidAts = await handleApiRequest({
    pathname: "/api/x402/ats-jobs",
    searchParams: new URLSearchParams("targets=greenhouse:anthropic"),
    deps: mockDeps,
  });
  assert.equal(unpaidAts.status, 402);
  assert.equal(JSON.parse(unpaidAts.body).priceUsdc, 0.02);

  // Paid via X-Payment-Tx returns all 4 items for yc-startups
  const paidYc = await handleApiRequest({
    pathname: "/api/x402/yc-startups",
    searchParams: new URLSearchParams("batches=2026"),
    headers: { "x-payment-tx": tx, "x-payment-chain": "base" },
    deps: mockDeps,
  });
  assert.equal(paidYc.status, 200);
  assert.equal(JSON.parse(paidYc.body).items.length, 4);

  // Cross-endpoint replay blocked
  const replayShopify = await handleApiRequest({
    pathname: "/api/x402/shopify-products",
    searchParams: new URLSearchParams("storeUrls=allbirds.com"),
    headers: { "x-payment-tx": tx },
    deps: mockDeps,
  });
  assert.equal(replayShopify.status, 402);
  assert.equal(JSON.parse(replayShopify.body).error, "tx_already_used");

  // Also smoke test remaining preview routes
  for (const [p, qs] of [
    ["/api/x402/ats-jobs", "targets=greenhouse:anthropic&preview=1"],
    ["/api/x402/shopify-products", "storeUrls=allbirds.com&preview=1"],
    ["/api/x402/appstore-reviews", "appIds=123&preview=1"],
  ]) {
    const r = await handleApiRequest({ pathname: p, searchParams: new URLSearchParams(qs), deps: mockDeps });
    assert.equal(r.status, 200);
    assert.equal(JSON.parse(r.body).items.length, 1);
  }
});

test("v3.3 discovery (/.well-known/x402, /openapi.json), bare 402 probe & hl_tax_preview/x402_preview metrics", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "polylens-x402-disc-"));
  const storePath = path.join(dir, "replay.json");
  await incrementMetric("hl_tax_preview", storePath);
  await incrementMetric("x402_preview", storePath);
  await incrementMetric("x402_preview", storePath);

  const metrics = await getRecentMetrics(1, storePath);
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(metrics.days[today].hl_tax_preview, 1);
  assert.equal(metrics.days[today].x402_preview, 2);

  for (const p of ["/api/tax-export", "/api/hl-tax-export"]) {
    const probe = await handleApiRequest({ pathname: p, searchParams: new URLSearchParams() });
    assert.equal(probe.status, 402);
    const body = JSON.parse(probe.body);
    assert.equal(body.x402Version, 1);
    assert.equal(body.priceUsdc, 15);
    assert.ok(probe.headers["PAYMENT-REQUIRED"]);
    const decoded = JSON.parse(Buffer.from(probe.headers["PAYMENT-REQUIRED"], "base64").toString("utf8"));
    assert.equal(decoded.x402Version, 2);
    assert.ok(decoded.extensions?.bazaar?.schema);

    const badAddr = await handleApiRequest({
      pathname: p,
      searchParams: new URLSearchParams("address=notanaddress"),
    });
    assert.equal(badAddr.status, 400);
  }

  const manifestRes = await handleApiRequest({
    pathname: "/.well-known/x402",
    searchParams: new URLSearchParams(),
  });
  assert.equal(manifestRes.status, 200);
  const manifest = JSON.parse(manifestRes.body);
  assert.equal(manifest.x402Version, 2);
  assert.equal(manifest.resources.length, 6);
  assert.equal(manifest.services.length, 6);

  const openapiRes = await handleApiRequest({
    pathname: "/openapi.json",
    searchParams: new URLSearchParams(),
  });
  assert.equal(openapiRes.status, 200);
  const openapi = JSON.parse(openapiRes.body);
  assert.equal(openapi.openapi, "3.1.0");
  for (const route of [
    "/api/tax-export",
    "/api/hl-tax-export",
    "/api/x402/yc-startups",
    "/api/x402/ats-jobs",
    "/api/x402/shopify-products",
    "/api/x402/appstore-reviews",
  ]) {
    assert.ok(openapi.paths[route], `Missing OpenAPI path ${route}`);
  }
});
