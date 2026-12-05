import { PRICING } from "./config.js";

const HL_INFO_URL = "https://api.hyperliquid.xyz/info";

function round2(n) {
  return Number(Number(n || 0).toFixed(2)) || 0;
}

function csvEsc(v) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) {
    s = `'${s}`;
  }
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toUtcParts(msOrSec) {
  const num = Number(msOrSec);
  if (!Number.isFinite(num) || num <= 0) return null;
  const ms = num > 1e12 ? num : num * 1000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  const iso = d.toISOString();
  return {
    ms: d.getTime(),
    year: iso.slice(0, 4),
    date: iso.slice(0, 10),
    koinlyDate: `${iso.slice(0, 10)} ${iso.slice(11, 19)}`,
  };
}

function toUsUtcDateTime(koinlyDate) {
  const m = String(koinlyDate || "").match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}:\d{2})$/);
  if (!m) return String(koinlyDate || "");
  return `${m[2]}/${m[3]}/${m[1]} ${m[4]}`;
}

function toTxfDate(isoDate) {
  const s = String(isoDate || "").trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[2]}/${m[3]}/${m[1]}`;
  return "";
}

async function postHlInfo(payload, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(HL_INFO_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "PolyLens-HLTax/3.3",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) {
    throw new Error(`Hyperliquid HTTP ${res.status}`);
  }
  return res.json();
}

function yearBoundsMs(year) {
  const clean = String(year || "2026").trim().toLowerCase();
  if (clean === "all") {
    return {
      targetYear: null,
      startTime: Date.UTC(2023, 0, 1),
      endTime: Date.now() + 86_400_000,
    };
  }
  const yr = Number(clean);
  if (!Number.isFinite(yr) || yr < 2020 || yr > 2030) {
    return {
      targetYear: "2026",
      startTime: Date.UTC(2026, 0, 1),
      endTime: Date.UTC(2026, 11, 31, 23, 59, 59, 999),
    };
  }
  return {
    targetYear: String(yr),
    startTime: Date.UTC(yr, 0, 1),
    endTime: Date.UTC(yr, 11, 31, 23, 59, 59, 999),
  };
}

/**
 * Fetches paginated Hyperliquid fills, funding ledger payments, and current open positions.
 */
export async function fetchHyperliquidTaxData(
  address,
  { year = "2026", fetchImpl = globalThis.fetch, maxFillPages = 5, maxFundingPages = 6 } = {}
) {
  const clean = String(address || "").trim().toLowerCase();
  const { startTime, endTime } = yearBoundsMs(year);

  const fillsMap = new Map();
  let fillCursor = startTime;
  let fillPages = 0;
  let fillsTruncated = false;

  while (fillPages < maxFillPages) {
    fillPages += 1;
    const batch = await postHlInfo(
      {
        type: "userFillsByTime",
        user: clean,
        startTime: fillCursor,
        endTime,
        aggregateByTime: false,
      },
      fetchImpl
    );
    if (!Array.isArray(batch) || batch.length === 0) break;

    let maxTime = fillCursor;
    for (const row of batch) {
      const key = `${row?.tid ?? ""}:${row?.time ?? ""}:${row?.coin ?? ""}`;
      fillsMap.set(key, row);
      const t = Number(row?.time || 0);
      if (t > maxTime) maxTime = t;
    }

    if (batch.length < 2000) break;
    if (fillPages >= maxFillPages) {
      fillsTruncated = true;
      break;
    }
    fillCursor = maxTime + 1;
  }

  const fundingsMap = new Map();
  let fundingCursor = startTime;
  let fundingPages = 0;
  let fundingsTruncated = false;

  while (fundingPages < maxFundingPages) {
    fundingPages += 1;
    const batch = await postHlInfo(
      {
        type: "userFunding",
        user: clean,
        startTime: fundingCursor,
        endTime,
      },
      fetchImpl
    ).catch(() => []);
    if (!Array.isArray(batch) || batch.length === 0) break;

    let maxTime = fundingCursor;
    for (const row of batch) {
      const key = `${row?.time ?? ""}:${row?.delta?.coin ?? ""}:${row?.delta?.usdc ?? ""}`;
      fundingsMap.set(key, row);
      const t = Number(row?.time || 0);
      if (t > maxTime) maxTime = t;
    }

    if (batch.length < 500) break;
    if (fundingPages >= maxFundingPages) {
      fundingsTruncated = true;
      break;
    }
    fundingCursor = maxTime + 1;
  }

  const state = await postHlInfo({ type: "clearinghouseState", user: clean }, fetchImpl).catch(
    () => null
  );
  const openPositions = Array.isArray(state?.assetPositions)
    ? state.assetPositions.map((ap) => ap?.position || ap).filter((p) => Number(p?.szi || 0) !== 0)
    : [];

  return {
    fills: [...fillsMap.values()],
    fundings: [...fundingsMap.values()],
    openPositions,
    truncated: fillsTruncated || fundingsTruncated,
  };
}

/**
 * Computes realized perp closes, funding income/cost, USDC fees, and underwater open harvest candidates.
 */
export function computeHyperliquidTaxLedger({
  fills = [],
  fundings = [],
  openPositions = [],
  year = "2026",
} = {}) {
  const { targetYear } = yearBoundsMs(year);
  const events = [];
  let totalFeesUsdc = 0;
  let totalFillsCount = 0;
  let closingFillsCount = 0;
  let fundingCount = 0;

  for (const f of Array.isArray(fills) ? fills : []) {
    const parts = toUtcParts(f?.time);
    if (!parts) continue;
    if (targetYear && parts.year !== targetYear) continue;

    totalFillsCount += 1;
    const feeToken = String(f?.feeToken || "USDC").toUpperCase();
    const feeUsdc = feeToken === "USDC" ? Number(f?.fee || 0) || 0 : 0;
    totalFeesUsdc += feeUsdc;

    const grossPnlUsdc = Number(f?.closedPnl || 0);
    if (!Number.isFinite(grossPnlUsdc) || Math.abs(grossPnlUsdc) < 1e-8) {
      continue;
    }

    closingFillsCount += 1;
    const netPnlUsdc = grossPnlUsdc - feeUsdc;
    const coin = String(f?.coin || "PERP").trim();
    const size = Math.abs(Number(f?.sz || 0) || 0);
    const price = Number(f?.px || 0) || 0;
    const notional = size * price;
    // Perp derivative Form 8949 treatment: profit maps proceeds = netPnl, basis = 0; loss maps proceeds = 0, basis = |netPnl|.
    const proceedsUsdc = netPnlUsdc >= 0 ? netPnlUsdc : 0;
    const costBasisUsdc = netPnlUsdc < 0 ? Math.abs(netPnlUsdc) : 0;
    const dir = String(f?.dir || (f?.side === "B" ? "Buy/Close Short" : "Sell/Close Long")).trim();

    events.push({
      eventType: "PERP_CLOSE",
      year: parts.year,
      date: parts.date,
      koinlyDate: parts.koinlyDate,
      ms: parts.ms,
      coin,
      dir,
      side: String(f?.side || ""),
      size: Number(size.toFixed(6)),
      price: Number(price.toFixed(6)),
      notionalUsdc: round2(notional),
      grossPnlUsdc: Number(grossPnlUsdc.toFixed(4)),
      feeUsdc: Number(feeUsdc.toFixed(4)),
      netPnlUsdc: round2(netPnlUsdc),
      proceedsUsdc: round2(proceedsUsdc),
      costBasisUsdc: round2(costBasisUsdc),
      term: "Short-Term",
      txHash: String(f?.hash || ""),
      tid: f?.tid ?? "",
      description: `${coin}-PERP ${dir} (${size.toFixed(4)} @ ${price})`,
    });
  }

  for (const row of Array.isArray(fundings) ? fundings : []) {
    const parts = toUtcParts(row?.time);
    if (!parts) continue;
    if (targetYear && parts.year !== targetYear) continue;

    const usdc = Number(row?.delta?.usdc || 0);
    if (!Number.isFinite(usdc) || Math.abs(usdc) < 1e-8) continue;

    fundingCount += 1;
    const coin = String(row?.delta?.coin || "PERP").trim();
    events.push({
      eventType: "FUNDING",
      year: parts.year,
      date: parts.date,
      koinlyDate: parts.koinlyDate,
      ms: parts.ms,
      coin,
      dir: usdc >= 0 ? "Funding Received" : "Funding Paid",
      side: "",
      size: Math.abs(Number(row?.delta?.szi || 0) || 0),
      price: 0,
      notionalUsdc: 0,
      grossPnlUsdc: Number(usdc.toFixed(4)),
      feeUsdc: 0,
      netPnlUsdc: round2(usdc),
      proceedsUsdc: usdc >= 0 ? round2(usdc) : 0,
      costBasisUsdc: usdc < 0 ? round2(Math.abs(usdc)) : 0,
      term: "Short-Term",
      txHash: String(row?.hash || ""),
      tid: "",
      description: `${coin}-PERP Hourly Funding (${usdc >= 0 ? "+" : ""}${usdc.toFixed(4)} USDC)`,
    });
  }

  events.sort((a, b) => b.ms - a.ms);

  let grossGainsUsdc = 0;
  let grossLossesUsdc = 0;
  let winCount = 0;
  let lossCount = 0;
  let netTradingPnlUsdc = 0;
  let netFundingUsdc = 0;

  for (const ev of events) {
    if (ev.eventType === "FUNDING") {
      netFundingUsdc += ev.netPnlUsdc;
    } else {
      netTradingPnlUsdc += ev.netPnlUsdc;
    }
    if (ev.netPnlUsdc >= 0) {
      grossGainsUsdc += ev.netPnlUsdc;
      winCount += 1;
    } else {
      grossLossesUsdc += Math.abs(ev.netPnlUsdc);
      lossCount += 1;
    }
  }

  const netTotalUsdc = netTradingPnlUsdc + netFundingUsdc;
  const harvestCandidates = [];
  for (const pos of Array.isArray(openPositions) ? openPositions : []) {
    const unrealized = Number(pos?.unrealizedPnl || 0);
    if (!Number.isFinite(unrealized) || unrealized >= -0.01) continue;
    const szi = Number(pos?.szi || 0);
    harvestCandidates.push({
      coin: String(pos?.coin || "PERP"),
      side: szi > 0 ? "LONG" : "SHORT",
      size: Math.abs(szi),
      entryPx: Number(pos?.entryPx || 0),
      positionValueUsd: round2(Number(pos?.positionValue || 0)),
      unrealizedPnlUsd: round2(unrealized),
      leverage: Number(pos?.leverage?.value || pos?.leverage || 0),
      liquidationPx: pos?.liquidationPx ? Number(pos.liquidationPx) : null,
    });
  }
  harvestCandidates.sort((a, b) => a.unrealizedPnlUsd - b.unrealizedPnlUsd);

  const harvestableLossUsdc = round2(
    harvestCandidates.reduce((sum, p) => sum + Math.abs(p.unrealizedPnlUsd), 0)
  );

  const netDirection =
    netTotalUsdc > 0.01 ? "NET_PROFIT" : netTotalUsdc < -0.01 ? "NET_LOSS" : "EVEN";

  return {
    year: targetYear ?? "all",
    totalFillsFetched: totalFillsCount,
    closingFillsCount,
    fundingCount,
    totalEventsCount: events.length,
    winCount,
    lossCount,
    grossGainsUsdc: round2(grossGainsUsdc),
    grossLossesUsdc: round2(grossLossesUsdc),
    totalFeesUsdc: round2(totalFeesUsdc),
    netTradingPnlUsdc: round2(netTradingPnlUsdc),
    netFundingUsdc: round2(netFundingUsdc),
    netTotalUsdc: round2(netTotalUsdc),
    netDirection,
    hasLosses: lossCount > 0,
    harvestableCount: harvestCandidates.length,
    harvestableLossUsdc,
    harvestCandidates,
    events,
  };
}

export function buildHlKoinlyCsv(events) {
  const headers = ["Koinly Date", "Amount", "Currency", "Label", "Description", "TxHash"];
  const lines = [headers.join(",")];
  for (const ev of events || []) {
    const label = ev.eventType === "FUNDING" ? (ev.netPnlUsdc >= 0 ? "reward" : "cost") : "realized gain";
    lines.push(
      [ev.koinlyDate, ev.netPnlUsdc.toFixed(2), "USDC", label, ev.description, ev.txHash]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildHlForm8949Csv(events) {
  const headers = [
    "Description of Property",
    "Date Acquired",
    "Date Sold or Disposed",
    "Proceeds (USD)",
    "Cost or Other Basis (USD)",
    "Adjustment Code",
    "Adjustment Amount (USD)",
    "Gain or (Loss) (USD)",
    "Term",
    "TxHash",
  ];
  const lines = [headers.join(",")];
  for (const ev of events || []) {
    if (ev.eventType !== "PERP_CLOSE") continue;
    lines.push(
      [
        ev.description,
        ev.date,
        ev.date,
        ev.proceedsUsdc.toFixed(2),
        ev.costBasisUsdc.toFixed(2),
        "",
        "0.00",
        ev.netPnlUsdc.toFixed(2),
        ev.term || "Short-Term",
        ev.txHash || "",
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildHlCoinLedgerCsv(events) {
  const headers = [
    "Date (UTC)",
    "Type",
    "Received Currency",
    "Received Amount",
    "Sent Currency",
    "Sent Amount",
    "Fee Currency",
    "Fee Amount",
    "Exchange/Wallet",
  ];
  const lines = [headers.join(",")];
  for (const ev of events || []) {
    const rawPnl = Number(ev?.netPnlUsdc || 0);
    if (!Number.isFinite(rawPnl) || Math.abs(rawPnl) < 0.005) continue;
    const dt = toUsUtcDateTime(ev.koinlyDate);
    const absAmt = Math.abs(rawPnl).toFixed(2);
    if (rawPnl > 0) {
      lines.push(
        [dt, "Income", "USDC", absAmt, "", "", "", "", "Hyperliquid"].map(csvEsc).join(",")
      );
    } else {
      lines.push(
        [dt, "Investment Loss", "", "", "USDC", absAmt, "", "", "Hyperliquid"].map(csvEsc).join(",")
      );
    }
  }
  return lines.join("\n");
}

export function buildHlAwakenCsv(events) {
  const headers = [
    "Date",
    "Asset",
    "Amount",
    "Fee",
    "P&L",
    "Payment Token",
    "Notes",
    "Transaction Hash",
    "Tag",
  ];
  const lines = [headers.join(",")];
  for (const ev of events || []) {
    const isFunding = ev.eventType === "FUNDING";
    const amt = isFunding
      ? Math.abs(ev.netPnlUsdc).toFixed(2)
      : Number(ev.size || 0).toFixed(4).replace(/\.?0+$/, "") || "1";
    lines.push(
      [
        toUsUtcDateTime(ev.koinlyDate),
        `${ev.coin}-PERP`,
        amt,
        Number(ev.feeUsdc || 0).toFixed(4),
        ev.netPnlUsdc.toFixed(2),
        "USDC",
        ev.description,
        ev.txHash || "",
        isFunding ? "funding_payment" : "close_position",
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildHlTurboTaxTxf(events, { exportDate = null } = {}) {
  const headerDate = toTxfDate(exportDate) || toTxfDate(new Date().toISOString().slice(0, 10));
  const lines = ["V042", "APolyLens-HL", `D${headerDate}`, "^"];
  for (const ev of events || []) {
    if (ev.eventType !== "PERP_CLOSE") continue;
    const dt = toTxfDate(ev.date);
    const desc = String(ev.description || `${ev.coin}-PERP`)
      .replace(/[\r\n^]+/g, " ")
      .slice(0, 120);
    lines.push(
      "TD",
      "N711",
      "C1",
      "L1",
      `P${desc}`,
      `D${dt}`,
      `D${dt}`,
      `$${ev.costBasisUsdc.toFixed(2)}`,
      `$${ev.proceedsUsdc.toFixed(2)}`,
      "^"
    );
  }
  return lines.join("\n");
}

export function buildHlDetailedCsv(events) {
  const headers = [
    "Date UTC",
    "Event Type",
    "Coin",
    "Direction",
    "Size",
    "Price USD",
    "Gross PnL USDC",
    "Fee USDC",
    "Net PnL USDC",
    "TxHash",
  ];
  const lines = [headers.join(",")];
  for (const ev of events || []) {
    lines.push(
      [
        ev.koinlyDate,
        ev.eventType,
        ev.coin,
        ev.dir,
        Number(ev.size || 0).toFixed(6),
        Number(ev.price || 0).toFixed(6),
        Number(ev.grossPnlUsdc || 0).toFixed(4),
        Number(ev.feeUsdc || 0).toFixed(4),
        Number(ev.netPnlUsdc || 0).toFixed(2),
        ev.txHash || "",
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildHlHarvestCsv(candidates) {
  const headers = [
    "Coin",
    "Side",
    "Size",
    "Entry Price",
    "Position Value USD",
    "Unrealized Loss USD",
    "Leverage",
  ];
  const lines = [headers.join(",")];
  for (const p of candidates || []) {
    lines.push(
      [
        p.coin,
        p.side,
        p.size,
        p.entryPx,
        p.positionValueUsd.toFixed(2),
        p.unrealizedPnlUsd.toFixed(2),
        p.leverage,
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildHlCpaSummaryTxt(report, meta = {}) {
  const wallets =
    Array.isArray(meta.addresses) && meta.addresses.length > 0
      ? meta.addresses
      : report.addresses || (report.address ? [report.address] : []);
  const year = String(report.year ?? meta.year ?? "2026").toUpperCase();
  const lines = [
    "POLYLENS HYPERLIQUID PERPETUALS TAX SUMMARY",
    `Generated: ${new Date().toISOString()}`,
    `Tax Year: ${year}`,
    `Wallets Covered (${wallets.length}): ${wallets.join(", ") || "N/A"}`,
    "",
    "ACCOUNTING & TREATMENT",
    "- Realized perpetual closes aggregated per Hyperliquid L1 fills (net of USDC fees).",
    "- Hourly perpetual funding payments itemized separately as FUNDING events.",
    "- Short-Term treatment (<= 1 year) applied on Form 8949 / TurboTax V042 TXF.",
    "",
    "SUMMARY TOTALS (USDC)",
    `- Closing Fills: ${Number(report.closingFillsCount || 0)} (${Number(report.winCount || 0)} gains / ${Number(report.lossCount || 0)} losses)`,
    `- Funding Payments: ${Number(report.fundingCount || 0)} (Net Funding: ${Number(report.netFundingUsdc || 0).toFixed(2)} USDC)`,
    `- Net Trading PnL (after fees): ${Number(report.netTradingPnlUsdc || 0).toFixed(2)} USDC`,
    `- Total USDC Trading Fees: ${Number(report.totalFeesUsdc || 0).toFixed(2)} USDC`,
    `- Combined Net PnL (Trading + Funding): ${Number(report.netTotalUsdc || 0).toFixed(2)} USDC`,
    `- Open Underwater Positions (Harvestable Pre-Dec 31): ${Number(report.harvestableCount || 0)} (-${Number(report.harvestableLossUsdc || 0).toFixed(2)} USDC)`,
    "",
    "Informational ledger prepared from public Hyperliquid L1 history — not formal tax advice.",
  ];
  return lines.join("\n");
}

function normalizeAddressList(addressOrAddresses, maxWallets = PRICING.maxBundleWallets || 5) {
  const rawList = Array.isArray(addressOrAddresses)
    ? addressOrAddresses
    : String(addressOrAddresses || "").split(",");
  const unique = [];
  const seen = new Set();
  for (const item of rawList) {
    const clean = String(item || "").trim().toLowerCase();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    unique.push(clean);
  }
  if (unique.length > maxWallets) {
    throw new Error(`Maximum ${maxWallets} wallet addresses allowed per tax bundle.`);
  }
  return unique;
}

export async function buildHyperliquidTaxReport(
  addressOrAddresses,
  { year = "2026", full = false, fetchImpl = globalThis.fetch } = {}
) {
  const addresses = normalizeAddressList(addressOrAddresses);
  if (addresses.length === 0) {
    throw new Error("At least one valid wallet address is required.");
  }

  const fetched = await Promise.all(
    addresses.map((addr) =>
      fetchHyperliquidTaxData(addr, {
        year,
        fetchImpl,
        maxFillPages: full ? 5 : 3,
        maxFundingPages: full ? 6 : 3,
      })
    )
  );

  const ledger = computeHyperliquidTaxLedger({
    fills: fetched.flatMap((r) => r.fills),
    fundings: fetched.flatMap((r) => r.fundings),
    openPositions: fetched.flatMap((r) => r.openPositions),
    year,
  });

  const isBundle = addresses.length > 1;
  const priceUsdc = isBundle ? PRICING.taxBundleUsdc : PRICING.taxExportUsdc;
  const baseMeta = {
    address: addresses[0],
    inputAddress: addresses.join(","),
    addresses,
    inputAddresses: addresses,
    walletCount: addresses.length,
    isBundle,
    priceUsdc,
    year: ledger.year,
    truncated: fetched.some((r) => r.truncated),
    totalFillsFetched: ledger.totalFillsFetched,
    closingFillsCount: ledger.closingFillsCount,
    fundingCount: ledger.fundingCount,
    totalEventsCount: ledger.totalEventsCount,
    winCount: ledger.winCount,
    lossCount: ledger.lossCount,
    grossGainsUsdc: ledger.grossGainsUsdc,
    grossLossesUsdc: ledger.grossLossesUsdc,
    totalFeesUsdc: ledger.totalFeesUsdc,
    netTradingPnlUsdc: ledger.netTradingPnlUsdc,
    netFundingUsdc: ledger.netFundingUsdc,
    netTotalUsdc: ledger.netTotalUsdc,
    harvestableCount: ledger.harvestableCount,
    harvestableLossUsdc: ledger.harvestableLossUsdc,
  };

  if (!full) {
    return {
      tier: "preview",
      ...baseMeta,
      netDirection: ledger.netDirection,
      hasLosses: ledger.hasLosses,
      lockedRows: Math.max(0, ledger.totalEventsCount - 3),
      topHarvestPreview: ledger.harvestCandidates.slice(0, 2),
      sampleEvents: ledger.events.slice(0, 3).map((ev) => ({
        date: ev.date,
        eventType: ev.eventType,
        coin: ev.coin,
        dir: ev.dir,
        direction: ev.netPnlUsdc >= 0 ? "GAIN" : "LOSS",
        txHashPrefix: ev.txHash ? `${ev.txHash.slice(0, 10)}...` : "-",
      })),
    };
  }

  return {
    tier: "pro_tax",
    ...baseMeta,
    events: ledger.events,
    harvestCandidates: ledger.harvestCandidates,
    harvestCsv: buildHlHarvestCsv(ledger.harvestCandidates),
    cpaSummaryTxt: buildHlCpaSummaryTxt(ledger, { addresses }),
    koinlyCsv: buildHlKoinlyCsv(ledger.events),
    detailedCsv: buildHlDetailedCsv(ledger.events),
    form8949Csv: buildHlForm8949Csv(ledger.events),
    coinledgerCsv: buildHlCoinLedgerCsv(ledger.events),
    awakenCsv: buildHlAwakenCsv(ledger.events),
    txfExport: buildHlTurboTaxTxf(ledger.events),
  };
}

export function buildHlTaxSampleCsv(format = "koinly") {
  const sampleLedger = computeHyperliquidTaxLedger({
    fills: [
      {
        coin: "BTC",
        px: "98500",
        sz: "0.25",
        side: "B",
        time: Date.UTC(2026, 1, 10, 14, 20, 0),
        dir: "Close Short",
        closedPnl: "420.50",
        fee: "8.10",
        feeToken: "USDC",
        hash: "0x1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa",
        tid: 1,
      },
      {
        coin: "ETH",
        px: "3120",
        sz: "4.0",
        side: "A",
        time: Date.UTC(2026, 2, 18, 9, 45, 0),
        dir: "Close Long",
        closedPnl: "-185.20",
        fee: "5.00",
        feeToken: "USDC",
        hash: "0x2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb",
        tid: 2,
      },
      {
        coin: "SOL",
        px: "215",
        sz: "20",
        side: "B",
        time: Date.UTC(2026, 3, 5, 20, 10, 0),
        dir: "Close Short",
        closedPnl: "162.80",
        fee: "2.15",
        feeToken: "USDC",
        hash: "0x3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc",
        tid: 3,
      },
    ],
    fundings: [
      {
        time: Date.UTC(2026, 3, 6, 0, 0, 0),
        hash: "0x4444dddd4444dddd4444dddd4444dddd4444dddd4444dddd4444dddd4444dddd",
        delta: { type: "funding", coin: "BTC", usdc: "-14.35", szi: "0.25" },
      },
    ],
    openPositions: [
      {
        coin: "HYPE",
        szi: "150",
        entryPx: "24.5",
        positionValue: "3150",
        unrealizedPnl: "-525.00",
        leverage: { value: 3 },
      },
    ],
    year: "2026",
  });

  if (format === "form8949") return buildHlForm8949Csv(sampleLedger.events);
  if (format === "coinledger") return buildHlCoinLedgerCsv(sampleLedger.events);
  if (format === "awaken") return buildHlAwakenCsv(sampleLedger.events);
  if (format === "txf") return buildHlTurboTaxTxf(sampleLedger.events, { exportDate: "2026-12-06" });
  if (format === "harvest") return buildHlHarvestCsv(sampleLedger.harvestCandidates);
  return buildHlKoinlyCsv(sampleLedger.events);
}
