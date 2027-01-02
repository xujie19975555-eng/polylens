import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildReviewMarkdown,
  computeTreasuryDelta,
  extractMetricsSummary,
  findPreviousMetricsSnapshot,
  parseLaunchctlStatus,
  parseNodeTestOutput,
  readBotStoreStats,
  readTgBotErrorTail,
  selectTopReadyBacklogItems,
} from "../scripts/daily-audit.mjs";
import {
  assertHealthPayload,
  assertMetricsPayload,
  assertSampleCsv,
  assertTaxExport402,
  runVerifyChecks,
  waitForCommitSha,
} from "../scripts/verify-live.mjs";
import { handleApiRequest } from "../src/core/handlers.js";
import { getRecentMetrics } from "../src/core/replay-store.js";
import {
  buildXDrafts,
  countRepliesOnDate,
  fetchJsonWithBackoff,
  hasPublishedOnDate,
  hasRepliedToStatus,
  hasRepliedToTarget,
  pickDailyAngle,
  renderDraftsMarkdown,
} from "../scripts/generate-x-drafts.mjs";
import {
  buildOAuth1Header,
  parseDraftMarkdown,
  publishDailyXThread,
  rfc3986Encode,
} from "../scripts/post-x-daily.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

test("ops/BACKLOG.json has valid schema, unique IDs, done items, and >= 6 ready items", () => {
  const backlogPath = path.join(ROOT_DIR, "ops", "BACKLOG.json");
  const backlog = JSON.parse(fs.readFileSync(backlogPath, "utf8"));
  assert.ok(Array.isArray(backlog.items), "BACKLOG.json must contain an items array");

  const validPriorities = new Set(["P0", "P1", "P2"]);
  const validStatuses = new Set(["done", "ready", "blocked"]);
  const validCategories = new Set(["product", "seo", "growth", "ops"]);
  const seenIds = new Set();

  for (const item of backlog.items) {
    assert.equal(typeof item.id, "string");
    assert.ok(item.id.length > 0);
    assert.ok(!seenIds.has(item.id), `Duplicate backlog id: ${item.id}`);
    seenIds.add(item.id);

    assert.equal(typeof item.title, "string");
    assert.ok(validPriorities.has(item.priority), `Invalid priority on ${item.id}`);
    assert.ok(validStatuses.has(item.status), `Invalid status on ${item.id}`);
    assert.ok(validCategories.has(item.category), `Invalid category on ${item.id}`);
    assert.ok(Array.isArray(item.ownerFiles) && item.ownerFiles.length > 0, `ownerFiles required on ${item.id}`);
    assert.equal(typeof item.acceptanceCriteria, "string");
    assert.equal(typeof item.revenueHypothesis, "string");
  }

  const readyCount = backlog.items.filter((i) => i.status === "ready").length;
  assert.ok(readyCount >= 6, `Expected >= 6 ready backlog items, got ${readyCount}`);

  const doneCount = backlog.items.filter((i) => i.status === "done").length;
  assert.ok(doneCount >= 4, `Expected today's done items recorded, got ${doneCount}`);
});

test("computeTreasuryDelta handles baseline, positive delta, negative delta, and offline null", () => {
  assert.deepEqual(computeTreasuryDelta(6.339256, null), {
    currentTotal: 6.339256,
    previousTotal: null,
    deltaUsdc: 0,
    previousDate: null,
  });

  assert.deepEqual(
    computeTreasuryDelta(13.339256, { date: "2026-11-25", treasury: { totalUsdc: 6.339256 } }),
    {
      currentTotal: 13.339256,
      previousTotal: 6.339256,
      deltaUsdc: 7,
      previousDate: "2026-11-25",
    }
  );

  assert.deepEqual(
    computeTreasuryDelta(null, { date: "2026-11-25", totalUsdc: 6.339256 }),
    {
      currentTotal: null,
      previousTotal: 6.339256,
      deltaUsdc: null,
      previousDate: "2026-11-25",
    }
  );
});

test("findPreviousMetricsSnapshot ignores currentDate and picks latest earlier snapshot", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "polylens-metrics-"));
  try {
    fs.writeFileSync(path.join(tmpDir, "2026-11-24.json"), JSON.stringify({ treasury: { totalUsdc: 3 } }));
    fs.writeFileSync(path.join(tmpDir, "2026-11-25.json"), JSON.stringify({ treasury: { totalUsdc: 6.34 } }));
    fs.writeFileSync(path.join(tmpDir, "2026-11-26.json"), JSON.stringify({ treasury: { totalUsdc: 13.34 } }));

    const prev = findPreviousMetricsSnapshot(tmpDir, "2026-11-26");
    assert.equal(prev.date, "2026-11-25");
    assert.equal(prev.treasury.totalUsdc, 6.34);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("parseLaunchctlStatus and readBotStoreStats parse state without exposing PII", () => {
  const parsed = parseLaunchctlStatus("-\t0\tcom.apple.foo\n93339\t0\tcom.polylens.tgbot\n", "com.polylens.tgbot");
  assert.deepEqual(parsed, {
    label: "com.polylens.tgbot",
    loaded: true,
    running: true,
    pid: 93339,
    lastExitCode: 0,
  });

  const missing = parseLaunchctlStatus("93339\t0\tcom.polylens.tgbot\n", "com.polylens.other");
  assert.equal(missing.loaded, false);
  assert.equal(missing.running, false);

  const tmpBotDir = fs.mkdtempSync(path.join(os.tmpdir(), "polylens-bot-"));
  try {
    const future = Math.floor(Date.now() / 1000) + 3600;
    fs.writeFileSync(
      path.join(tmpBotDir, "store.json"),
      JSON.stringify({
        users: {
          "11111": { chatId: "11111", proUntil: future, watchedWallets: ["0xabc", "0xdef"], watchedMarkets: ["m1"] },
          "22222": { chatId: "22222", proUntil: 0, watchedWallets: ["0x123"], watchedMarkets: [] },
        },
      })
    );
    const stats = readBotStoreStats(tmpBotDir);
    assert.deepEqual(stats, {
      present: true,
      sourceFile: "store.json",
      userCount: 2,
      proUserCount: 1,
      watchedWalletCount: 3,
      watchedMarketCount: 1,
    });
    assert.equal(JSON.stringify(stats).includes("11111"), false);
    assert.equal(JSON.stringify(stats).includes("0xabc"), false);
  } finally {
    fs.rmSync(tmpBotDir, { recursive: true, force: true });
  }
});

test("buildReviewMarkdown renders all required sections and top 3 ready backlog items", () => {
  const md = buildReviewMarkdown({
    date: "2026-11-26",
    generatedAt: "2026-11-26T01:00:00.000Z",
    baseUrl: "https://polylens-zeta.vercel.app",
    npm: { ok: true, version: "2.0.0" },
    health: [{ path: "/api/health", status: 200, ok: true, latencyMs: 42, note: "ok" }],
    metricsSummary: extractMetricsSummary({
      backend: "redis",
      days: {
        "2026-11-26": {
          wallet_audit: 12,
          tax_preview: 4,
          pay_click: 2,
          tx_verified: 1,
          copy_cta_click: 3,
          hl_ticket_click: 1,
          share_x_click: 5,
          tax_sample_click: 2,
        },
      },
    }),
    treasury: {
      address: "0xcC52589F7F1E8b95101e8454CeAA3742533f7FF6",
      balances: { base_USDC: 6.339256, polygon_USDC: 0 },
      totalUsdc: 6.339256,
      delta: { previousDate: "2026-11-25", deltaUsdc: 0 },
      error: null,
    },
    tgBot: {
      launchctl: { label: "com.polylens.tgbot", loaded: true, running: true, pid: 93339, lastExitCode: 0 },
      store: { sourceFile: "state.json", userCount: 1, proUserCount: 0, watchedWalletCount: 2, watchedMarketCount: 1 },
    },
    tests: parseNodeTestOutput("# tests 12\n# pass 12\n# fail 0\n# skipped 0\n", "", 0),
    topReadyBacklog: selectTopReadyBacklogItems(
      {
        items: [
          { id: "a", title: "Done item", priority: "P0", status: "done", category: "product" },
          { id: "b", title: "Low item", priority: "P2", status: "ready", category: "seo" },
          { id: "c", title: "Top P0", priority: "P0", status: "ready", category: "product" },
          { id: "d", title: "Next P1", priority: "P1", status: "ready", category: "growth" },
          { id: "e", title: "Blocked", priority: "P0", status: "blocked", category: "ops" },
        ],
      },
      3
    ),
  });

  for (const heading of [
    "## Health",
    "## Funnel Metrics",
    "## Treasury 24h Delta",
    "## TG Bot Status",
    "## Test Status",
    "## Top 3 Ready Backlog Items",
  ]) {
    assert.ok(md.includes(heading), `Missing heading ${heading}`);
  }
  assert.ok(md.includes("wallet_audit=12"));
  assert.ok(md.includes("copy_cta_click=3, hl_ticket_click=1, share_x_click=5, tax_sample_click=2"));
  assert.ok(md.includes("**[P0] `c`**"));
  assert.equal(md.includes("`a`"), false);
  assert.equal(md.includes("`e`"), false);
});

test("verify-live.mjs assertion helpers validate payloads and fail cleanly on mismatches", async () => {
  assertMetricsPayload({ backend: "redis" });
  assert.throws(() => assertMetricsPayload({ backend: "local_file" }), /redis/);

  assertSampleCsv("Koinly Date,Amount,Currency,Label,Description,TxHash\n", "koinly");
  assertSampleCsv("Description of Property,Date Acquired,Date Sold or Disposed,Proceeds (USD)\n", "form8949");
  assert.throws(() => assertSampleCsv("bad,header", "koinly"), /unexpected header/);

  assertTaxExport402(402, { error: "payment_required", priceUsdc: 15 });
  assert.throws(() => assertTaxExport402(200, {}), /expected HTTP 402/);

  const okFetch = async (url) => {
    if (url.includes("/api/health")) return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
    if (url.includes("/api/metrics")) return new Response(JSON.stringify({ backend: "redis" }), { status: 200 });
    if (url.includes("format=koinly")) {
      return new Response("Koinly Date,Amount,Currency,Label,Description,TxHash\n", { status: 200 });
    }
    if (url.includes("format=form8949")) {
      return new Response("Description of Property,Date Acquired,Date Sold or Disposed\n", { status: 200 });
    }
    if (url.includes("/api/tax-export") || url.includes("/api/hl-tax-export")) {
      return new Response(JSON.stringify({ error: "payment_required", priceUsdc: 15 }), { status: 402 });
    }
    if (url.includes("/api/x402/yc-startups") && url.includes("preview=1")) {
      return new Response(JSON.stringify({ preview: true, items: [{}, {}, {}] }), { status: 200 });
    }
    if (url.includes("/.well-known/x402")) {
      return new Response(
        JSON.stringify({ x402Version: 2, resources: [1, 2, 3, 4, 5, 6], services: [1, 2, 3, 4, 5, 6] }),
        { status: 200 }
      );
    }
    if (url.includes("/openapi.json")) {
      return new Response(
        JSON.stringify({ openapi: "3.1.0", paths: { "/api/x402/yc-startups": {} } }),
        { status: 200 }
      );
    }
    if (url.includes("/api/x402/yc-startups")) {
      return new Response(JSON.stringify({ x402Version: 1, error: "payment_required", priceUsdc: 0.02 }), {
        status: 402,
        headers: { "payment-required": "eyJ4NDAyVmVyc2lvbiI6Mn0=" },
      });
    }
    return new Response("<html>ok</html>", { status: 200 });
  };

  const passSummary = await runVerifyChecks({ baseUrl: "https://example.test", fetchImpl: okFetch });
  assert.equal(passSummary.ok, true);
  assert.equal(passSummary.passed, 30);
  assert.equal(passSummary.total, 30);

  const badFetch = async (url) => {
    if (url.includes("/api/metrics")) return new Response(JSON.stringify({ backend: "unconfigured" }), { status: 200 });
    return okFetch(url);
  };
  const failSummary = await runVerifyChecks({ baseUrl: "https://example.test", fetchImpl: badFetch });
  assert.equal(failSummary.ok, false);
  assert.equal(failSummary.passed, 29);
});

test("buildXDrafts enforces <=255 char main tweet and includes tax-export + wallet URLs in reply", () => {
  const liveDrafts = buildXDrafts({
    dateStr: "2026-11-26",
    topTrade: {
      wallet: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      usdValue: 184250,
      side: "BUY",
      outcome: "Yes",
      title: "Will the Federal Reserve cut interest rates by 25 bps at the December FOMC meeting in 2026?",
    },
  });
  assert.equal(liveDrafts.usedLiveWhale, true);
  assert.ok(liveDrafts.mainTweet.length <= 255, `Expected <=255, got ${liveDrafts.mainTweet.length}`);
  assert.ok(liveDrafts.mainTweet.endsWith("."), `Expected complete sentence without mid-word slice: ${liveDrafts.mainTweet}`);
  assert.equal(liveDrafts.mainTweet.includes("http"), false);
  assert.ok(liveDrafts.replyTweet.includes("https://polylens-zeta.vercel.app/tax-export"));
  assert.ok(liveDrafts.replyTweet.includes("https://polylens-zeta.vercel.app/?w=0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"));

  const fallbackDrafts = buildXDrafts({ dateStr: "2026-11-26", topTrade: null });
  assert.equal(fallbackDrafts.usedLiveWhale, false);
  assert.ok(fallbackDrafts.mainTweet.length <= 255);
  assert.ok(fallbackDrafts.replyTweet.includes("0x8fbc899fe286351fb21f23c32710e3facb8a5c63"));

  const md = renderDraftsMarkdown(liveDrafts);
  assert.ok(md.includes("## Main Tweet"));
  assert.ok(md.includes("## Reddit Troubleshooting Draft"));
  assert.equal(liveDrafts.redditDraft.includes("http"), false);
  assert.equal(liveDrafts.redditDraft.includes("15 USDC"), false);
});

test("daily angle rotation, hl-poly-macro draft, and ops/published-log.json deduplication", () => {
  assert.equal(pickDailyAngle("2026-11-23"), "whale-tax");
  assert.equal(pickDailyAngle("2026-11-26"), "hl-poly-macro");
  assert.equal(pickDailyAngle("2026-11-28"), "tax-proof");

  const macro = buildXDrafts({
    dateStr: "2026-11-26",
    topFunding: { symbol: "SOL", aprPct: 68.4 },
    topTrade: {
      wallet: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      usdValue: 55000,
      side: "BUY",
      outcome: "Yes",
      title: "SOL above $250 in November?",
    },
  });
  assert.equal(macro.angle, "hl-poly-macro");
  assert.ok(macro.mainTweet.length <= 255);
  assert.equal(macro.mainTweet.includes("http"), false);
  assert.ok(macro.mainTweet.includes("SOL-PERP"));
  assert.ok(macro.replyTweet.includes("/?tab=hl-trade"));

  const logPath = path.join(ROOT_DIR, "ops", "published-log.json");
  const logData = JSON.parse(fs.readFileSync(logPath, "utf8"));
  assert.equal(hasPublishedOnDate(logData, "2026-11-26", "x"), true);
  assert.equal(hasPublishedOnDate(logData, "2026-11-27", "x"), true);
  assert.equal(hasPublishedOnDate(logData, "2099-01-01", "x"), false);
});

test("hasRepliedToStatus, hasRepliedToTarget, and countRepliesOnDate enforce x-reply and reddit-reply deduplication and caps", () => {
  const logData = {
    entries: [
      {
        date: "2026-11-27",
        channel: "x",
        url: "https://x.com/xujie19975555/status/2126201392314667141",
      },
      {
        date: "2026-11-27",
        channel: "x-reply",
        topic: "wallet-pnl",
        targetStatusId: "2126000000000000001",
      },
      {
        date: "2026-11-27",
        channel: "reddit-reply",
        targetPostId: "1abc2de",
      },
      {
        date: "2026-11-26",
        channel: "x-reply",
        targetStatusId: "2125000000000000002",
      },
    ],
  };

  assert.equal(hasRepliedToStatus(logData, "2126000000000000001"), true);
  assert.equal(hasRepliedToTarget(logData, " 2126000000000000001 ", "x-reply"), true);
  assert.equal(hasRepliedToTarget(logData, "2126000000000000001", "reddit-reply"), false);
  assert.equal(hasRepliedToTarget(logData, "1abc2de", "reddit-reply"), true);
  assert.equal(hasRepliedToTarget(logData, "1abc2de", "x-reply"), false);
  assert.equal(hasRepliedToStatus(logData, "2126201392314667141"), false);
  assert.equal(hasRepliedToStatus(logData, "9999999999999999999"), false);
  assert.equal(hasRepliedToTarget(logData, ""), false);
  assert.equal(hasRepliedToTarget(null, "2126000000000000001"), false);

  assert.equal(countRepliesOnDate(logData, "2026-11-27", "x-reply"), 1);
  assert.equal(countRepliesOnDate(logData, "2026-11-27", "reddit-reply"), 1);
  assert.equal(countRepliesOnDate(logData, "2026-11-26"), 1);
  assert.equal(countRepliesOnDate(logData, "2026-11-28"), 0);
  assert.equal(countRepliesOnDate(null, "2026-11-27"), 0);
});

test("fetchJsonWithBackoff retries 429s cleanly and renderDraftsMarkdown includes Q&A Queue section", async () => {
  const sleepCalls = [];
  let attempts429 = 0;
  const okAfterRetry = await fetchJsonWithBackoff("https://example.test/api", {
    baseDelayMs: 100,
    maxRetries: 2,
    sleepImpl: async (ms) => sleepCalls.push(ms),
    fetchImpl: async () => {
      attempts429 += 1;
      if (attempts429 < 3) {
        return new Response("rate limited", { status: 429 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });
  assert.deepEqual(okAfterRetry, { ok: true });
  assert.equal(attempts429, 3);
  assert.deepEqual(sleepCalls, [100, 200]);

  let exhaustedAttempts = 0;
  const exhausted = await fetchJsonWithBackoff("https://example.test/api", {
    baseDelayMs: 50,
    maxRetries: 2,
    sleepImpl: async () => {},
    fetchImpl: async () => {
      exhaustedAttempts += 1;
      return new Response("still limited", { status: 429 });
    },
  });
  assert.equal(exhausted, null);
  assert.equal(exhaustedAttempts, 3);

  let non429Attempts = 0;
  const serverErr = await fetchJsonWithBackoff("https://example.test/api", {
    maxRetries: 2,
    sleepImpl: async () => {},
    fetchImpl: async () => {
      non429Attempts += 1;
      return new Response("err", { status: 500 });
    },
  });
  assert.equal(serverErr, null);
  assert.equal(non429Attempts, 1);

  const emptyDraftMd = renderDraftsMarkdown(buildXDrafts({ dateStr: "2026-11-27", topTrade: null }));
  assert.ok(emptyDraftMd.includes("## Q&A Queue (Manual Reply Drafts)"));
  assert.ok(emptyDraftMd.includes("None today."));

  const populatedMd = renderDraftsMarkdown({
    ...buildXDrafts({ dateStr: "2026-11-27", topTrade: null }),
    qaQueue: [
      {
        source: "r/CryptoTax",
        title: "How to import Polymarket losses into Koinly?",
        url: "https://www.reddit.com/r/CryptoTax/comments/abc123/polymarket/",
        draftReply: "Use chronological FIFO from /v2/activity so $0 redemptions close cost basis.",
      },
    ],
  });
  assert.ok(populatedMd.includes("https://www.reddit.com/r/CryptoTax/comments/abc123/polymarket/"));
  assert.ok(populatedMd.includes("Draft Reply:"));
});

test("post-x-daily OAuth 1.0a signing, markdown parsing, and publishDailyXThread workflows work offline", async () => {
  assert.equal(rfc3986Encode("a!b'c(d)*e "), "a%21b%27c%28d%29%2Ae%20");

  const auth1 = buildOAuth1Header({
    method: "POST",
    url: "https://api.x.com/2/tweets",
    apiKey: "ck",
    apiSecret: "cs",
    accessToken: "at",
    accessTokenSecret: "as",
    nonce: "nonce123",
    timestamp: "1700000000",
  });
  const auth2 = buildOAuth1Header({
    method: "POST",
    url: "https://api.x.com/2/tweets",
    apiKey: "ck",
    apiSecret: "cs",
    accessToken: "at",
    accessTokenSecret: "as",
    nonce: "nonce123",
    timestamp: "1700000000",
  });
  assert.equal(auth1, auth2);
  assert.ok(auth1.startsWith("OAuth "));
  assert.ok(auth1.includes('oauth_signature_method="HMAC-SHA1"'));
  assert.ok(auth1.includes('oauth_signature="'));

  const sampleMd = renderDraftsMarkdown(buildXDrafts({ dateStr: "2026-11-28", topTrade: null }));
  const parsed = parseDraftMarkdown(sampleMd);
  assert.equal(parsed.angle, "tax-proof");
  assert.ok(parsed.mainTweet.includes("Koinly"));
  assert.ok(parsed.replyTweet.includes("https://polylens-zeta.vercel.app/tax-export"));

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "polylens-xpub-"));
  try {
    fs.mkdirSync(path.join(tmpRoot, "ops", "drafts"), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, "ops", "drafts", "2026-11-28.md"), sampleMd, "utf8");
    fs.writeFileSync(path.join(tmpRoot, "ops", "published-log.json"), JSON.stringify({ entries: [] }), "utf8");

    let calls = 0;
    const missingRes = await publishDailyXThread({
      rootDir: tmpRoot,
      dateStr: "2026-11-28",
      env: {},
      fetchImpl: async () => {
        calls += 1;
        return new Response("unexpected");
      },
    });
    assert.equal(missingRes.status, "unconfigured");
    assert.equal(missingRes.needsHuman, true);
    assert.equal(calls, 0);

    const credsEnv = {
      X_API_KEY: "k",
      X_API_SECRET: "s",
      X_ACCESS_TOKEN: "t",
      X_ACCESS_TOKEN_SECRET: "ts",
      X_HANDLE: "@xujie19975555",
    };

    const dryRes = await publishDailyXThread({
      rootDir: tmpRoot,
      dateStr: "2026-11-28",
      env: credsEnv,
      dryRun: true,
      fetchImpl: async () => {
        calls += 1;
        return new Response("unexpected");
      },
    });
    assert.equal(dryRes.status, "dry_run");
    assert.equal(calls, 0);

    const sentPayloads = [];
    const pubRes = await publishDailyXThread({
      rootDir: tmpRoot,
      dateStr: "2026-11-28",
      env: credsEnv,
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(init.body);
        sentPayloads.push({ body, auth: init.headers.Authorization });
        const id = sentPayloads.length === 1 ? "9001" : "9002";
        return new Response(JSON.stringify({ data: { id, text: body.text } }), { status: 201 });
      },
    });
    assert.equal(pubRes.status, "published");
    assert.equal(pubRes.url, "https://x.com/xujie19975555/status/9001");
    assert.equal(pubRes.replyUrl, "https://x.com/xujie19975555/status/9002");
    assert.equal(sentPayloads.length, 2);
    assert.equal(sentPayloads[1].body.reply.in_reply_to_tweet_id, "9001");
    assert.ok(sentPayloads[0].auth.startsWith("OAuth "));

    const logAfter = JSON.parse(fs.readFileSync(path.join(tmpRoot, "ops", "published-log.json"), "utf8"));
    assert.equal(logAfter.entries.length, 1);
    assert.equal(logAfter.entries[0].mode, "api");

    const skipRes = await publishDailyXThread({
      rootDir: tmpRoot,
      dateStr: "2026-11-28",
      env: credsEnv,
      fetchImpl: async () => {
        throw new Error("should not fetch when already published");
      },
    });
    assert.equal(skipRes.status, "skipped_already_published");

    // Partial failure (main succeeds, reply returns 429) must still log mainUrl to prevent double-post
    fs.writeFileSync(path.join(tmpRoot, "ops", "drafts", "2026-11-29.md"), sampleMd, "utf8");
    let partialCount = 0;
    const partialRes = await publishDailyXThread({
      rootDir: tmpRoot,
      dateStr: "2026-11-29",
      env: credsEnv,
      fetchImpl: async () => {
        partialCount += 1;
        if (partialCount === 1) {
          return new Response(JSON.stringify({ data: { id: "9003", text: "main" } }), { status: 201 });
        }
        return new Response("Too Many Requests", { status: 429 });
      },
    });
    assert.equal(partialRes.status, "partial_main_only");
    assert.equal(partialRes.url, "https://x.com/xujie19975555/status/9003");
    const logAfterPartial = JSON.parse(fs.readFileSync(path.join(tmpRoot, "ops", "published-log.json"), "utf8"));
    assert.equal(logAfterPartial.entries.length, 2);
    assert.equal(logAfterPartial.entries[1].replyUrl, null);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("tax-loss harvesting and 1099-DA FAQ SEO pages are wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const harvestingPath = path.join(ROOT_DIR, "public", "polymarket-tax-loss-harvesting.html");
  const faqPath = path.join(ROOT_DIR, "public", "polymarket-1099-da-faq.html");
  assert.ok(fs.existsSync(harvestingPath), "Missing polymarket-tax-loss-harvesting.html");
  assert.ok(fs.existsSync(faqPath), "Missing polymarket-1099-da-faq.html");

  const faqHtml = fs.readFileSync(faqPath, "utf8");
  const ldMatch = faqHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, "Missing JSON-LD script in polymarket-1099-da-faq.html");
  const faqSchema = JSON.parse(ldMatch[1]);
  assert.equal(faqSchema["@type"], "FAQPage");
  assert.ok(Array.isArray(faqSchema.mainEntity) && faqSchema.mainEntity.length >= 4);

  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");
  const vercel = fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8");
  const serverIndex = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");

  for (const route of ["/polymarket-tax-loss-harvesting", "/polymarket-wash-sale-tax", "/polymarket-1099-da-faq"]) {
    assert.ok(sitemap.includes(route), `Missing ${route} in sitemap.xml`);
    assert.ok(llms.includes(route), `Missing ${route} in llms.txt`);
    assert.ok(vercel.includes(route), `Missing ${route} in vercel.json`);
    assert.ok(serverIndex.includes(route), `Missing ${route} in index.js`);
  }
});

test("/api/health returns commitSha from env and null when unset", async () => {
  const withSha = await handleApiRequest({
    pathname: "/api/health",
    searchParams: new URLSearchParams(),
    method: "GET",
    headers: {},
    deps: { env: { VERCEL_GIT_COMMIT_SHA: "abc1234def5678" } },
  });
  assert.equal(withSha.status, 200);
  assert.equal(JSON.parse(withSha.body).commitSha, "abc1234def5678");

  const withoutSha = await handleApiRequest({
    pathname: "/api/health",
    searchParams: new URLSearchParams(),
    method: "GET",
    headers: {},
    deps: { env: {} },
  });
  assert.equal(withoutSha.status, 200);
  assert.equal(JSON.parse(withoutSha.body).commitSha, null);
});

test("getRecentMetrics returns backend=redis_error instead of silent zeros when Redis MGET fails", async () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevFetch = globalThis.fetch;
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  globalThis.fetch = async () => new Response("upstream failure", { status: 503 });

  try {
    const res = await getRecentMetrics(2, path.join(os.tmpdir(), "nonexistent-replay-store.json"));
    assert.equal(res.backend, "redis_error");
    assert.match(res.error, /Redis HTTP 503/);
    assert.equal(Object.keys(res.days).length, 2);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
  }
});

test("waitForCommitSha and runVerifyChecks handle stale SHA retries and timeout failures", async () => {
  assertHealthPayload({ status: "ok", commitSha: "sha-new" }, "sha-new");
  assert.throws(() => assertHealthPayload({ status: "ok", commitSha: "sha-old" }, "sha-new"), /commitSha/);

  let healthCalls = 0;
  const retryFetch = async (url) => {
    if (url.includes("/api/health")) {
      healthCalls += 1;
      const sha = healthCalls === 1 ? "sha-old" : "sha-new";
      return new Response(JSON.stringify({ status: "ok", commitSha: sha }), { status: 200 });
    }
    if (url.includes("/api/metrics")) return new Response(JSON.stringify({ backend: "redis" }), { status: 200 });
    if (url.includes("format=koinly")) {
      return new Response("Koinly Date,Amount,Currency,Label,Description,TxHash\n", { status: 200 });
    }
    if (url.includes("format=form8949")) {
      return new Response("Description of Property,Date Acquired,Date Sold or Disposed\n", { status: 200 });
    }
    if (url.includes("/api/tax-export") || url.includes("/api/hl-tax-export")) {
      return new Response(JSON.stringify({ error: "payment_required", priceUsdc: 15 }), { status: 402 });
    }
    if (url.includes("/api/x402/yc-startups") && url.includes("preview=1")) {
      return new Response(JSON.stringify({ preview: true, items: [{}, {}, {}] }), { status: 200 });
    }
    if (url.includes("/.well-known/x402")) {
      return new Response(
        JSON.stringify({ x402Version: 2, resources: [1, 2, 3, 4, 5, 6], services: [1, 2, 3, 4, 5, 6] }),
        { status: 200 }
      );
    }
    if (url.includes("/openapi.json")) {
      return new Response(
        JSON.stringify({ openapi: "3.1.0", paths: { "/api/x402/yc-startups": {} } }),
        { status: 200 }
      );
    }
    if (url.includes("/api/x402/yc-startups")) {
      return new Response(JSON.stringify({ x402Version: 1, error: "payment_required", priceUsdc: 0.02 }), {
        status: 402,
        headers: { "payment-required": "eyJ4NDAyVmVyc2lvbiI6Mn0=" },
      });
    }
    return new Response("<html>ok</html>", { status: 200 });
  };

  const okRes = await runVerifyChecks({
    baseUrl: "https://example.test",
    fetchImpl: retryFetch,
    expectedCommitSha: "sha-new",
    waitTimeoutMs: 1000,
    waitIntervalMs: 1,
    sleepImpl: async () => {},
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.passed, 30);
  assert.equal(healthCalls, 3);

  const staleFetch = async () =>
    new Response(JSON.stringify({ status: "ok", commitSha: "sha-old" }), { status: 200 });
  await assert.rejects(
    () =>
      waitForCommitSha({
        baseUrl: "https://example.test",
        expectedCommitSha: "sha-new",
        fetchImpl: staleFetch,
        timeoutMs: 0,
        intervalMs: 1,
        sleepImpl: async () => {},
      }),
    /Timed out waiting for \/api\/health commitSha="sha-new"/
  );
});

test("readTgBotErrorTail redacts secrets and buildReviewMarkdown renders Error Log section", () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), "polylens-tglog-"));
  try {
    const missing = readTgBotErrorTail(tmpData);
    assert.deepEqual(missing, { present: false, sizeBytes: 0, lineCount: 0, recentLines: [] });

    fs.writeFileSync(
      path.join(tmpData, "tgbot.err.log"),
      [
        "2026-11-27T01:00:00Z poll fail https://api.telegram.org/bot123456:ABCDEFGHIJKLMNOPQRSTUVWX/getUpdates",
        "2026-11-27T02:00:00Z auth fail Bearer secret123_token",
      ].join("\n") + "\n"
    );
    const tail = readTgBotErrorTail(tmpData, 5);
    assert.equal(tail.present, true);
    assert.equal(tail.recentLines.length, 2);
    assert.equal(tail.recentLines[0].includes("ABCDEFGHIJKLMNOPQRSTUVWX"), false);
    assert.ok(tail.recentLines[0].includes("bot[REDACTED]"));
    assert.equal(tail.recentLines[1].includes("secret123_token"), false);
    assert.ok(tail.recentLines[1].includes("Bearer [REDACTED]"));

    const md = buildReviewMarkdown({
      date: "2026-11-27",
      generatedAt: "2026-11-27T08:00:00.000Z",
      baseUrl: "https://polylens-zeta.vercel.app",
      npm: { ok: true, version: "2.0.0" },
      health: [],
      metricsSummary: extractMetricsSummary(null),
      treasury: {},
      tgBot: {
        launchctl: { label: "com.polylens.tgbot", loaded: true, running: true, pid: 123, lastExitCode: 0 },
        store: { sourceFile: null, userCount: 0, proUserCount: 0, watchedWalletCount: 0, watchedMarketCount: 0 },
        errorLog: tail,
      },
      tests: { ok: true, exitCode: 0, total: 1, pass: 1, fail: 0, skipped: 0 },
      topReadyBacklog: [],
    });
    assert.ok(md.includes("**Error Log (`data/tgbot.err.log`):** present=true"));
    assert.ok(md.includes("bot[REDACTED]"));
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test("all tax SEO landing pages and /tax-export share unified footer cross-links across the full cluster", () => {
  const clusterPages = [
    { file: "tax-export.html", route: "/tax-export" },
    { file: "polymarket-tax-csv-koinly.html", route: "/polymarket-tax-csv-koinly" },
    { file: "polymarket-form-8949-tax.html", route: "/polymarket-form-8949-tax" },
    { file: "kalshi-vs-polymarket-tax.html", route: "/kalshi-vs-polymarket-tax" },
    { file: "polymarket-tax-loss-harvesting.html", route: "/polymarket-tax-loss-harvesting" },
    { file: "polymarket-wash-sale-tax.html", route: "/polymarket-wash-sale-tax" },
    { file: "polymarket-1099-da-faq.html", route: "/polymarket-1099-da-faq" },
    { file: "polymarket-koinly-missing-purchase-history.html", route: "/polymarket-koinly-missing-purchase-history" },
    { file: "polymarket-turbotax-txf.html", route: "/polymarket-turbotax-txf" },
    { file: "polymarket-coinledger-awaken-tax.html", route: "/polymarket-coinledger-awaken-tax" },
    { file: "polymarket-cointracker-tax.html", route: "/polymarket-cointracker-tax" },
    { file: "polymarket-zenledger-tax.html", route: "/polymarket-zenledger-tax" },
    { file: "polymarket-cryptotaxcalculator-tax.html", route: "/polymarket-cryptotaxcalculator-tax" },
    { file: "polymarket-taxbit-tax.html", route: "/polymarket-taxbit-tax" },
    { file: "polymarket-merge-split-tax.html", route: "/polymarket-merge-split-tax" },
    { file: "polymarket-fifo-vs-lifo-tax.html", route: "/polymarket-fifo-vs-lifo-tax" },
    { file: "polymarket-proxy-wallet-tax.html", route: "/polymarket-proxy-wallet-tax" },
    { file: "polymarket-liquidity-rewards-tax.html", route: "/polymarket-liquidity-rewards-tax" },
  ];

  const css = fs.readFileSync(path.join(ROOT_DIR, "public", "style.css"), "utf8");
  assert.ok(css.includes(".footer-cluster"), "style.css must define .footer-cluster");
  assert.ok(css.includes(".footer-links"), "style.css must define .footer-links");

  for (const page of clusterPages) {
    const html = fs.readFileSync(path.join(ROOT_DIR, "public", page.file), "utf8");
    const navMatch = html.match(/<nav class="footer-links" aria-label="Polymarket Tax Guides">([\s\S]*?)<\/nav>/);
    assert.ok(navMatch, `Missing unified footer-links nav in ${page.file}`);
    for (const target of clusterPages) {
      assert.ok(
        navMatch[1].includes(`href="${target.route}"`),
        `${page.file} footer-links nav is missing link to ${target.route}`
      );
    }
  }

  const washHtml = fs.readFileSync(path.join(ROOT_DIR, "public", "polymarket-wash-sale-tax.html"), "utf8");
  const washLd = washHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(washLd, "Missing JSON-LD script in polymarket-wash-sale-tax.html");
  const washSchema = JSON.parse(washLd[1]);
  assert.equal(washSchema["@type"], "FAQPage");
  assert.ok(Array.isArray(washSchema.mainEntity) && washSchema.mainEntity.length >= 4);
  assert.ok(washHtml.includes("Section 1091"));
  assert.ok(washHtml.includes("/tax-export"));
});

test("polymarket-merge-split-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "polymarket-merge-split-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in polymarket-merge-split-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("SPLIT") && html.includes("MERGE"));
  assert.ok(html.includes("/tax-export"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/polymarket-merge-split-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/polymarket-merge-split-tax" && r.destination === "/polymarket-merge-split-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/polymarket-merge-split-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/polymarket-merge-split-tax"));
});

test("polymarket-fifo-vs-lifo-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "polymarket-fifo-vs-lifo-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in polymarket-fifo-vs-lifo-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("FIFO") && html.includes("LIFO"));
  assert.ok(html.includes("/tax-export"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/polymarket-fifo-vs-lifo-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/polymarket-fifo-vs-lifo-tax" && r.destination === "/polymarket-fifo-vs-lifo-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/polymarket-fifo-vs-lifo-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/polymarket-fifo-vs-lifo-tax"));
});

test("polymarket-cointracker-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "polymarket-cointracker-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in polymarket-cointracker-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("Tag=lost") && html.includes("/api/tax-sample?format=cointracker"));
  assert.ok(html.includes("/tax-export"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/polymarket-cointracker-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/polymarket-cointracker-tax" && r.destination === "/polymarket-cointracker-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/polymarket-cointracker-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/polymarket-cointracker-tax"));
});

test("polymarket-zenledger-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "polymarket-zenledger-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in polymarket-zenledger-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("Type=Lost") && html.includes("/api/tax-sample?format=zenledger"));
  assert.ok(html.includes("YYYY-MM-DD HH:MM:SS"));
  assert.ok(html.includes("/tax-export"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/polymarket-zenledger-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/polymarket-zenledger-tax" && r.destination === "/polymarket-zenledger-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/polymarket-zenledger-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/polymarket-zenledger-tax"));
});

test("polymarket-cryptotaxcalculator-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "polymarket-cryptotaxcalculator-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in polymarket-cryptotaxcalculator-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("Type=lost") && html.includes("/api/tax-sample?format=cryptotaxcalculator"));
  assert.ok(html.includes("Timestamp (UTC)"));
  assert.ok(html.includes("/tax-export"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/polymarket-cryptotaxcalculator-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/polymarket-cryptotaxcalculator-tax" && r.destination === "/polymarket-cryptotaxcalculator-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/polymarket-cryptotaxcalculator-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/polymarket-cryptotaxcalculator-tax"));
});

test("polymarket-taxbit-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "polymarket-taxbit-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in polymarket-taxbit-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("Transaction Type=Expense") && html.includes("/api/tax-sample?format=taxbit"));
  assert.ok(html.includes("YYYY-MM-DDTHH:MM:SSZ"));
  assert.ok(html.includes("/tax-export"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/polymarket-taxbit-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/polymarket-taxbit-tax" && r.destination === "/polymarket-taxbit-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/polymarket-taxbit-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/polymarket-taxbit-tax"));
});

test("hyperliquid-perps-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-perps-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-perps-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("userFillsByTime") && html.includes("userFunding"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));

  const hlToolHtml = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-tax-export.html"), "utf8");
  assert.ok(hlToolHtml.includes("/hyperliquid-perps-tax"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-perps-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-perps-tax" && r.destination === "/hyperliquid-perps-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-perps-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-perps-tax"));
});

test("polymarket-proxy-wallet-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "polymarket-proxy-wallet-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in polymarket-proxy-wallet-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("Gnosis Safe") && html.includes("Magic"));
  assert.ok(html.includes("5 wallets") || html.includes("5 proxy"));
  assert.ok(html.includes("/tax-export"));
  assert.ok(html.includes("/api/tax-sample?format=koinly"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/polymarket-proxy-wallet-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/polymarket-proxy-wallet-tax" && r.destination === "/polymarket-proxy-wallet-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/polymarket-proxy-wallet-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/polymarket-proxy-wallet-tax"));
});

test("polymarket-liquidity-rewards-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "polymarket-liquidity-rewards-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in polymarket-liquidity-rewards-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("REWARD") && html.includes("MAKER_REBATE"));
  assert.ok(html.includes("ordinary income") && html.includes("Form 8949"));
  assert.ok(html.includes("/tax-export"));
  assert.ok(html.includes("/api/tax-sample?format=form8949"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/polymarket-liquidity-rewards-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/polymarket-liquidity-rewards-tax" && r.destination === "/polymarket-liquidity-rewards-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/polymarket-liquidity-rewards-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/polymarket-liquidity-rewards-tax"));
});

test("hyperliquid-funding-tax SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-funding-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-funding-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("userFunding") && html.includes("funding_payment"));
  assert.ok(html.includes("Label=reward") && html.includes("Label=cost"));
  assert.ok(html.includes("Type=Income") && html.includes("Type=Investment Loss"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));
  assert.ok(html.includes("/api/hl-tax-sample?format=coinledger"));

  const hlToolHtml = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-tax-export.html"), "utf8");
  assert.ok(hlToolHtml.includes("/hyperliquid-funding-tax"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-funding-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-funding-tax" && r.destination === "/hyperliquid-funding-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-funding-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-funding-tax"));
});

test("hyperliquid-tax-loss-harvesting SEO page is wired into routes, sitemap, llms, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-tax-loss-harvesting.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-tax-loss-harvesting.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("clearinghouseState") && html.includes("Dec 31"));
  assert.ok(html.includes("Form 8949") && html.includes("Awaken") && html.includes("Koinly") && html.includes("TurboTax"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=harvest"));
  assert.ok(html.includes("/api/hl-tax-sample?format=form8949"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));

  const hlToolHtml = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-tax-export.html"), "utf8");
  assert.ok(hlToolHtml.includes("/hyperliquid-tax-loss-harvesting"));

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-tax-loss-harvesting"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-tax-loss-harvesting" && r.destination === "/hyperliquid-tax-loss-harvesting.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-tax-loss-harvesting"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-tax-loss-harvesting"));
});

test("hyperliquid-form-8949-tax SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-form-8949-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-form-8949-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("PERP_CLOSE") && html.includes("userFunding"));
  assert.ok(html.includes("Schedule D") && html.includes("Form 8949"));
  assert.ok(html.includes("netPnlUsdc") && html.includes("N711"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=form8949"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-form-8949-tax"), `Missing /hyperliquid-form-8949-tax link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-form-8949-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-form-8949-tax" && r.destination === "/hyperliquid-form-8949-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-form-8949-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-form-8949-tax"));
});

test("hyperliquid-koinly-awaken-tax SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-koinly-awaken-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-koinly-awaken-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("realized gain") && html.includes("funding_payment") && html.includes("close_position"));
  assert.ok(html.includes("Label=reward") && html.includes("Label=cost"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
    "hyperliquid-form-8949-tax.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-koinly-awaken-tax"), `Missing /hyperliquid-koinly-awaken-tax link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-koinly-awaken-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-koinly-awaken-tax" && r.destination === "/hyperliquid-koinly-awaken-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-koinly-awaken-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-koinly-awaken-tax"));
});

test("hyperliquid-turbotax-txf SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-turbotax-txf.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-turbotax-txf.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("V042") && html.includes("N711") && html.includes("N713"));
  assert.ok(html.includes("Type=Income") && html.includes("Type=Investment Loss"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));
  assert.ok(html.includes("/api/hl-tax-sample?format=coinledger"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
    "hyperliquid-form-8949-tax.html",
    "hyperliquid-koinly-awaken-tax.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-turbotax-txf"), `Missing /hyperliquid-turbotax-txf link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-turbotax-txf"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-turbotax-txf" && r.destination === "/hyperliquid-turbotax-txf.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-turbotax-txf"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-turbotax-txf"));
});

test("hyperliquid-fee-deduction-tax SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-fee-deduction-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-fee-deduction-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("netPnlUsdc") && html.includes("feeUsdc") && html.includes("totalFeesUsdc"));
  assert.ok(html.includes("Koinly") && html.includes("Awaken") && html.includes("CoinLedger") && html.includes("Form 8949") && html.includes("TXF"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=form8949"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
    "hyperliquid-form-8949-tax.html",
    "hyperliquid-koinly-awaken-tax.html",
    "hyperliquid-turbotax-txf.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-fee-deduction-tax"), `Missing /hyperliquid-fee-deduction-tax link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-fee-deduction-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-fee-deduction-tax" && r.destination === "/hyperliquid-fee-deduction-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-fee-deduction-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-fee-deduction-tax"));
});

test("hyperliquid-subaccounts-vaults-tax SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-subaccounts-vaults-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-subaccounts-vaults-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("userFillsByTime") && html.includes("userFunding") && html.includes("clearinghouseState"));
  assert.ok(html.includes("subaccounts") && html.includes("vault") && html.includes("5") && html.includes("29 USDC"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=form8949"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
    "hyperliquid-form-8949-tax.html",
    "hyperliquid-koinly-awaken-tax.html",
    "hyperliquid-turbotax-txf.html",
    "hyperliquid-fee-deduction-tax.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-subaccounts-vaults-tax"), `Missing /hyperliquid-subaccounts-vaults-tax link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-subaccounts-vaults-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-subaccounts-vaults-tax" && r.destination === "/hyperliquid-subaccounts-vaults-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-subaccounts-vaults-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-subaccounts-vaults-tax"));
});

test("hyperliquid-vs-cex-perps-tax SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-vs-cex-perps-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-vs-cex-perps-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("userFillsByTime") && html.includes("userFunding"));
  assert.ok(html.includes("Form 8949") && html.includes("Awaken") && html.includes("Koinly") && html.includes("CoinLedger") && html.includes("TXF"));
  assert.ok(html.includes("1099"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=form8949"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
    "hyperliquid-form-8949-tax.html",
    "hyperliquid-koinly-awaken-tax.html",
    "hyperliquid-turbotax-txf.html",
    "hyperliquid-fee-deduction-tax.html",
    "hyperliquid-subaccounts-vaults-tax.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-vs-cex-perps-tax"), `Missing /hyperliquid-vs-cex-perps-tax link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-vs-cex-perps-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-vs-cex-perps-tax" && r.destination === "/hyperliquid-vs-cex-perps-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-vs-cex-perps-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-vs-cex-perps-tax"));
});

test("hyperliquid-spot-vs-perps-tax SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-spot-vs-perps-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-spot-vs-perps-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("closedPnl") && html.includes("userFunding") && html.includes("FIFO"));
  assert.ok(html.includes("Form 8949") && html.includes("Awaken") && html.includes("Koinly") && html.includes("CoinLedger") && html.includes("TXF"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=form8949"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
    "hyperliquid-form-8949-tax.html",
    "hyperliquid-koinly-awaken-tax.html",
    "hyperliquid-turbotax-txf.html",
    "hyperliquid-fee-deduction-tax.html",
    "hyperliquid-subaccounts-vaults-tax.html",
    "hyperliquid-vs-cex-perps-tax.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-spot-vs-perps-tax"), `Missing /hyperliquid-spot-vs-perps-tax link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-spot-vs-perps-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-spot-vs-perps-tax" && r.destination === "/hyperliquid-spot-vs-perps-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-spot-vs-perps-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-spot-vs-perps-tax"));
});

test("hyperliquid-liquidations-tax SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-liquidations-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-liquidations-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("closedPnl") && html.includes("userFillsByTime") && html.includes("netPnlUsdc"));
  assert.ok(html.includes("Form 8949") && html.includes("TXF") && html.includes("Koinly") && html.includes("Awaken") && html.includes("CoinLedger"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=form8949"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));
  assert.ok(html.includes("/api/hl-tax-sample?format=coinledger"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
    "hyperliquid-form-8949-tax.html",
    "hyperliquid-koinly-awaken-tax.html",
    "hyperliquid-turbotax-txf.html",
    "hyperliquid-fee-deduction-tax.html",
    "hyperliquid-subaccounts-vaults-tax.html",
    "hyperliquid-vs-cex-perps-tax.html",
    "hyperliquid-spot-vs-perps-tax.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-liquidations-tax"), `Missing /hyperliquid-liquidations-tax link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-liquidations-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-liquidations-tax" && r.destination === "/hyperliquid-liquidations-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-liquidations-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-liquidations-tax"));
});

test("hyperliquid-hype-staking-rewards-tax SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-hype-staking-rewards-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-hype-staking-rewards-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("ordinary income") && html.includes("closedPnl") && html.includes("userFunding"));
  assert.ok(html.includes("Form 8949") && html.includes("TXF") && html.includes("Koinly") && html.includes("Awaken") && html.includes("CoinLedger"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=form8949"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));
  assert.ok(html.includes("/api/hl-tax-sample?format=coinledger"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
    "hyperliquid-form-8949-tax.html",
    "hyperliquid-koinly-awaken-tax.html",
    "hyperliquid-turbotax-txf.html",
    "hyperliquid-fee-deduction-tax.html",
    "hyperliquid-subaccounts-vaults-tax.html",
    "hyperliquid-vs-cex-perps-tax.html",
    "hyperliquid-spot-vs-perps-tax.html",
    "hyperliquid-liquidations-tax.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-hype-staking-rewards-tax"), `Missing /hyperliquid-hype-staking-rewards-tax link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-hype-staking-rewards-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-hype-staking-rewards-tax" && r.destination === "/hyperliquid-hype-staking-rewards-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-hype-staking-rewards-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-hype-staking-rewards-tax"));
});

test("hyperliquid-bridge-arb-deposits-tax SEO page is wired into routes, sitemap, llms, footers, and valid FAQ JSON-LD", () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, "public", "hyperliquid-bridge-arb-deposits-tax.html"), "utf8");
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ld, "Missing JSON-LD script in hyperliquid-bridge-arb-deposits-tax.html");
  const schema = JSON.parse(ld[1]);
  assert.equal(schema["@type"], "FAQPage");
  assert.ok(Array.isArray(schema.mainEntity) && schema.mainEntity.length >= 4);
  assert.ok(html.includes("Arbitrum") && html.includes("non-taxable self-transfer") && html.includes("closedPnl") && html.includes("userFunding"));
  assert.ok(html.includes("Form 8949") && html.includes("TXF") && html.includes("Koinly") && html.includes("Awaken") && html.includes("CoinLedger"));
  assert.ok(html.includes("/hyperliquid-tax-export"));
  assert.ok(html.includes("/api/hl-tax-sample?format=form8949"));
  assert.ok(html.includes("/api/hl-tax-sample?format=txf"));
  assert.ok(html.includes("/api/hl-tax-sample?format=koinly"));
  assert.ok(html.includes("/api/hl-tax-sample?format=awaken"));
  assert.ok(html.includes("/api/hl-tax-sample?format=coinledger"));

  for (const hlFile of [
    "hyperliquid-tax-export.html",
    "hyperliquid-perps-tax.html",
    "hyperliquid-funding-tax.html",
    "hyperliquid-tax-loss-harvesting.html",
    "hyperliquid-form-8949-tax.html",
    "hyperliquid-koinly-awaken-tax.html",
    "hyperliquid-turbotax-txf.html",
    "hyperliquid-fee-deduction-tax.html",
    "hyperliquid-subaccounts-vaults-tax.html",
    "hyperliquid-vs-cex-perps-tax.html",
    "hyperliquid-spot-vs-perps-tax.html",
    "hyperliquid-liquidations-tax.html",
    "hyperliquid-hype-staking-rewards-tax.html",
  ]) {
    const hlHtml = fs.readFileSync(path.join(ROOT_DIR, "public", hlFile), "utf8");
    assert.ok(hlHtml.includes("/hyperliquid-bridge-arb-deposits-tax"), `Missing /hyperliquid-bridge-arb-deposits-tax link in ${hlFile}`);
  }

  const indexJs = fs.readFileSync(path.join(ROOT_DIR, "index.js"), "utf8");
  const vercelJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const sitemap = fs.readFileSync(path.join(ROOT_DIR, "public", "sitemap.xml"), "utf8");
  const llms = fs.readFileSync(path.join(ROOT_DIR, "public", "llms.txt"), "utf8");

  assert.ok(indexJs.includes('"/hyperliquid-bridge-arb-deposits-tax"'));
  assert.ok(vercelJson.rewrites.some((r) => r.source === "/hyperliquid-bridge-arb-deposits-tax" && r.destination === "/hyperliquid-bridge-arb-deposits-tax.html"));
  assert.ok(sitemap.includes("https://polylens-zeta.vercel.app/hyperliquid-bridge-arb-deposits-tax"));
  assert.ok(llms.includes("https://polylens-zeta.vercel.app/hyperliquid-bridge-arb-deposits-tax"));
});
