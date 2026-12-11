import { PRICING } from "./config.js";

const DATA_API = "https://data-api.polymarket.com/v2";
const GAMMA_API = "https://gamma-api.polymarket.com";

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "PolyLens/3.0",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`Upstream ${res.status} for ${url}`);
  }
  return res.json();
}

export async function fetchAllActivity(proxyWallet, { maxPages = 20 } = {}) {
  const events = [];
  let cursor = "";
  let truncated = false;
  for (let i = 0; i < maxPages; i++) {
    const qs = new URLSearchParams({
      user: proxyWallet,
      limit: "100",
    });
    if (cursor) qs.set("cursor", cursor);
    const res = await fetchJson(`${DATA_API}/activity?${qs.toString()}`);
    const rows = Array.isArray(res?.data) ? res.data : [];
    events.push(...rows);
    const next = res?.pagination?.next_cursor || "";
    if (!next || rows.length === 0) {
      truncated = false;
      break;
    }
    cursor = next;
    if (i === maxPages - 1) {
      truncated = Boolean(res?.pagination?.has_more ?? next);
    }
  }
  return { events, truncated };
}

export async function fetchOpenPositions(proxyWallet) {
  const qs = new URLSearchParams({
    user: proxyWallet,
    status: "OPEN",
    limit: "100",
  });
  const res = await fetchJson(`${DATA_API}/positions?${qs.toString()}`);
  if (Array.isArray(res)) return res;
  return Array.isArray(res?.data) ? res.data : [];
}

export function computeHarvestCandidates(rawOpenPositions = []) {
  const seen = new Set();
  const candidates = [];

  for (const p of rawOpenPositions || []) {
    const tokenId = String(p?.token_id ?? p?.asset ?? "");
    const title = String(p?.title || "Unknown Market");
    const outcome = String(p?.outcome || "");
    const dedupeKey = tokenId || `${title}:${outcome}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const size = Number(p?.current_size ?? p?.size ?? p?.total_size ?? 0);
    const avgPrice = Number(p?.avg_price ?? p?.avgPrice ?? 0);
    const currentPrice = Number(p?.current_price ?? p?.curPrice ?? 0);
    const entryCostUsdc = Number(p?.entry_cost_usdc ?? p?.initialValue ?? size * avgPrice);
    const currentValueUsdc = Number(p?.current_value ?? p?.currentValue ?? size * currentPrice);
    const rawUnrealized =
      p?.unrealized_pnl !== undefined && p?.unrealized_pnl !== null
        ? Number(p.unrealized_pnl)
        : p?.cashPnl !== undefined && p?.cashPnl !== null
        ? Number(p.cashPnl)
        : currentValueUsdc - entryCostUsdc;
    const unrealizedPnlUsdc = Number.isFinite(rawUnrealized) ? rawUnrealized : 0;
    const isRedeemable = Boolean(p?.redeemable) || String(p?.status || "").toUpperCase() === "REDEEMABLE";

    if (unrealizedPnlUsdc < -0.01 && size > 0) {
      candidates.push({
        tokenId,
        title,
        outcome,
        eventSlug: String(p?.event_slug || p?.eventSlug || p?.slug || ""),
        action: isRedeemable ? "Redeem ($0 Burn)" : "Sell Position",
        size: Number(size.toFixed(4)),
        avgPrice: Number(avgPrice.toFixed(4)),
        currentPrice: Number(currentPrice.toFixed(4)),
        entryCostUsdc: Number(entryCostUsdc.toFixed(2)),
        currentValueUsdc: Number(currentValueUsdc.toFixed(2)),
        unrealizedPnlUsdc: Number(unrealizedPnlUsdc.toFixed(2)),
      });
    }
  }

  candidates.sort((a, b) => a.unrealizedPnlUsdc - b.unrealizedPnlUsdc);
  const harvestableLossUsdc = Number(
    candidates.reduce((sum, item) => sum + Math.abs(item.unrealizedPnlUsdc), 0).toFixed(2)
  );

  return {
    candidates,
    harvestableCount: candidates.length,
    harvestableLossUsdc,
  };
}

export function buildHarvestCsv(candidates = []) {
  const headers = [
    "Market",
    "Outcome",
    "Action",
    "Shares",
    "Avg Entry Price",
    "Current Price",
    "Entry Cost (USDC)",
    "Current Value (USDC)",
    "Unrealized Loss (USDC)",
    "Market URL",
  ];
  const lines = [headers.join(",")];
  for (const c of candidates) {
    lines.push(
      [
        c.title,
        c.outcome,
        c.action || "Sell Position",
        Number(c.size || 0).toFixed(4),
        Number(c.avgPrice || 0).toFixed(4),
        Number(c.currentPrice || 0).toFixed(4),
        Number(c.entryCostUsdc || 0).toFixed(2),
        Number(c.currentValueUsdc || 0).toFixed(2),
        Number(c.unrealizedPnlUsdc || 0).toFixed(2),
        c.eventSlug ? `https://polymarket.com/event/${c.eventSlug}` : "",
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildCpaSummaryTxt(ledger, meta = {}) {
  const taxYear = String(ledger?.year ?? meta?.year ?? "2026");
  const wallets = (meta.addresses || [meta.address]).filter(Boolean);
  const events = Array.isArray(ledger?.events) ? ledger.events : [];
  const zeroRedeemCount = Number.isFinite(Number(ledger?.zeroProceedsRedeemCount))
    ? Number(ledger.zeroProceedsRedeemCount)
    : events.filter((e) => e.kind === "REDEEM" && Number(e.proceedsUsdc) === 0 && Number(e.realizedPnlUsdc) < 0).length;
  const zeroRedeemLoss = Number.isFinite(Number(ledger?.zeroProceedsRedeemLossUsdc))
    ? Number(ledger.zeroProceedsRedeemLossUsdc)
    : events
        .filter((e) => e.kind === "REDEEM" && Number(e.proceedsUsdc) === 0 && Number(e.realizedPnlUsdc) < 0)
        .reduce((sum, e) => sum + Math.abs(Number(e.realizedPnlUsdc) || 0), 0);

  const lines = [
    "PolyLens FIFO Polymarket Tax Summary (Informational — Not Tax Advice)",
    `Generated (UTC): ${new Date().toISOString()}`,
    `Tax Year: ${taxYear}`,
    `Wallets Merged (${wallets.length || 1}): ${wallets.join(", ") || "-"}`,
    "",
    "Methodology:",
    "- Reconstructed chronologically from Polymarket /v2/activity (BUY, SELL, REDEEM, REWARD, REBATE).",
    "- Cost basis method: FIFO per ERC-1155 outcome token_id across merged proxy wallets.",
    "- Losing resolved positions (REDEEM at $0.00 proceeds) preserve negative realized capital losses.",
    "- Holding term: Short-Term <= 365 days; Long-Term > 365 days (mixed multi-lot conservatively marked Short-Term).",
    "",
    `${taxYear === "all" ? "All-Time" : taxYear} Totals (USDC):`,
    `- Gross Realized Gains: $${Number(ledger?.grossGainsUsdc || 0).toFixed(2)}`,
    `- Gross Deductible Losses: -$${Number(ledger?.grossLossesUsdc || 0).toFixed(2)}`,
    `- $0 Losing Redemptions Preserved: ${zeroRedeemCount} disposal${zeroRedeemCount === 1 ? "" : "s"} (-$${zeroRedeemLoss.toFixed(2)} realized loss)`,
    `- Net Realized Capital PnL: $${Number(ledger?.netRealizedUsdc || 0).toFixed(2)}`,
    `- Schedule D Part I (Short-Term, ${ledger?.shortTermCount || 0} disposals): $${Number(ledger?.shortTermNetUsdc || 0).toFixed(2)}`,
    `- Schedule D Part II (Long-Term, ${ledger?.longTermCount || 0} disposals): $${Number(ledger?.longTermNetUsdc || 0).toFixed(2)}`,
    `- Ordinary Income (Rewards/Rebates, ${ledger?.rewardCount || 0} rows): $${Number(ledger?.rewardsIncomeUsdc || 0).toFixed(2)}`,
    `- Net Total (Realized + Rewards): $${Number(ledger?.netTotalUsdc || 0).toFixed(2)}`,
    `- Open Underwater Positions (Tax-Loss Harvest Candidates): ${meta.harvestableCount || 0} totaling -$${Number(meta.harvestableLossUsdc || 0).toFixed(2)} unrealized`,
    "",
    "Note: Confirm specific Form 8949 / Section 1256 treatment with a qualified CPA.",
  ];
  return lines.join("\n");
}

function toUtcParts(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return null;
  const d = new Date(n * 1000);
  if (Number.isNaN(d.getTime())) return null;
  const iso = d.toISOString();
  return {
    year: d.getUTCFullYear(),
    date: iso.slice(0, 10),
    koinlyDate: iso.replace("T", " ").slice(0, 19),
  };
}

export function computeFifoTaxLedger(rawEvents, { year = "2026" } = {}) {
  const yearStr = String(year || "2026").trim().toLowerCase();
  const targetYear = yearStr === "all" ? null : Number(yearStr) || 2026;

  // Sort chronologically ascending so FIFO lots consume in true execution order
  const sorted = [...rawEvents].sort((a, b) => {
    const ta = Number(a?.timestamp || 0);
    const tb = Number(b?.timestamp || 0);
    if (ta !== tb) return ta - tb;
    return String(a?.transaction_hash || "").localeCompare(String(b?.transaction_hash || ""));
  });

  const LONG_TERM_HOLD_SECONDS = 365 * 86400;
  const lots = new Map(); // token_id -> Array<{ remaining: number, unitCost: number, acquiredAt: number | null, acquiredDate: string | null }>
  const allTaxable = [];
  let unknownTimestampCount = 0;
  let unmatchedDisposalCount = 0;

  for (const e of sorted) {
    const type = String(e?.type || "").toUpperCase();
    const tokenId = String(e?.token_id || "");
    const size = Number(e?.size || 0);
    const usdcSize = Number(e?.usdc_size || 0);
    const txHash = String(e?.transaction_hash || "");
    const title = String(e?.title || e?.slug || "Polymarket Position");
    const outcome = String(e?.outcome || "");

    if (type === "TRADE" && String(e?.side || "").toUpperCase() === "BUY" && size > 0 && tokenId) {
      const q = lots.get(tokenId) || [];
      const buyParts = toUtcParts(e?.timestamp);
      const acquiredAt = buyParts ? Number(e.timestamp) : null;
      q.push({
        remaining: size,
        unitCost: usdcSize / size,
        acquiredAt,
        acquiredDate: buyParts ? buyParts.date : null,
      });
      lots.set(tokenId, q);
      continue;
    }

    if (
      (type === "TRADE" && String(e?.side || "").toUpperCase() === "SELL" && size > 0) ||
      (type === "REDEEM" && size > 0)
    ) {
      let rem = size;
      let costBasisUsdc = 0;
      const matchedLots = [];
      const q = lots.get(tokenId) || [];
      while (rem > 1e-9 && q.length > 0) {
        const head = q[0];
        const take = Math.min(rem, head.remaining);
        costBasisUsdc += take * head.unitCost;
        matchedLots.push({
          acquiredAt: head.acquiredAt,
          acquiredDate: head.acquiredDate,
        });
        head.remaining -= take;
        rem -= take;
        if (head.remaining <= 1e-9) {
          q.shift();
        }
      }
      const hasUnmatchedRemainder = rem > 1e-4;
      if (hasUnmatchedRemainder) {
        unmatchedDisposalCount += 1;
      }

      const proceedsUsdc = usdcSize;
      const realizedPnlUsdc = proceedsUsdc - costBasisUsdc;
      const parts = toUtcParts(e?.timestamp);
      if (!parts) {
        unknownTimestampCount += 1;
        continue;
      }

      const soldAt = Number(e.timestamp);
      const soldDate = parts.date;

      // Determine acquisition date across matched FIFO lots:
      // - "Unknown" when no prior lot existed (or matched lots lacked valid timestamps)
      // - "Various" when matched across >=2 distinct UTC dates (or partially unmatched/missing-date mix)
      // - "YYYY-MM-DD" when all matched shares trace to a single UTC acquisition date
      let acquiredDate = "Unknown";
      if (matchedLots.length > 0) {
        const distinctDates = new Set(matchedLots.map((l) => l.acquiredDate).filter(Boolean));
        const hasMissingLotDate = matchedLots.some((l) => !l.acquiredDate) || hasUnmatchedRemainder;
        if (distinctDates.size === 0) {
          acquiredDate = "Unknown";
        } else if (distinctDates.size >= 2 || hasMissingLotDate) {
          acquiredDate = "Various";
        } else {
          acquiredDate = [...distinctDates][0];
        }
      }

      // IRS holding term rule (deterministic, conservative fallback):
      // - "Long-Term" ONLY when every share was matched to prior lot(s) with valid timestamps
      //   AND every matched lot was held strictly > 365 days (soldAt - acquiredAt > 365 * 86400).
      // - "Short-Term" when all matched lots are <= 365 days, or when lots are mixed or unknown.
      const isLongTerm =
        matchedLots.length > 0 &&
        !hasUnmatchedRemainder &&
        matchedLots.every(
          (l) => Number.isFinite(l.acquiredAt) && soldAt - l.acquiredAt > LONG_TERM_HOLD_SECONDS
        );
      const holdingTerm = isLongTerm ? "Long-Term" : "Short-Term";

      allTaxable.push({
        kind: type,
        year: parts.year,
        date: parts.date,
        koinlyDate: parts.koinlyDate,
        acquiredDate,
        soldDate,
        holdingTerm,
        title,
        outcome,
        shares: Number(size.toFixed(4)),
        costBasisUsdc: Number(costBasisUsdc.toFixed(2)),
        proceedsUsdc: Number(proceedsUsdc.toFixed(2)),
        realizedPnlUsdc: Number(realizedPnlUsdc.toFixed(2)),
        txHash,
      });
      continue;
    }

    if (type === "REWARD" || type === "MAKER_REBATE" || type === "TAKER_REBATE") {
      if (usdcSize <= 0) continue;
      const parts = toUtcParts(e?.timestamp);
      if (!parts) {
        unknownTimestampCount += 1;
        continue;
      }
      allTaxable.push({
        kind: type,
        year: parts.year,
        date: parts.date,
        koinlyDate: parts.koinlyDate,
        title: title || type,
        outcome: "-",
        shares: 0,
        costBasisUsdc: 0,
        proceedsUsdc: Number(usdcSize.toFixed(2)),
        realizedPnlUsdc: Number(usdcSize.toFixed(2)),
        txHash,
      });
    }
  }

  const filtered = targetYear
    ? allTaxable.filter((ev) => ev.year === targetYear)
    : allTaxable;

  // Present newest first in UI/CSV while keeping chronological computation above
  const ordered = [...filtered].reverse();

  let grossGainsUsdc = 0;
  let grossLossesUsdc = 0;
  let rewardsIncomeUsdc = 0;
  let shortTermNetUsdc = 0;
  let longTermNetUsdc = 0;
  let shortTermCount = 0;
  let longTermCount = 0;
  let winCount = 0;
  let lossCount = 0;
  let rewardCount = 0;
  let zeroProceedsRedeemCount = 0;
  let zeroProceedsRedeemLossUsdc = 0;

  for (const ev of ordered) {
    if (ev.kind === "REWARD" || ev.kind === "MAKER_REBATE" || ev.kind === "TAKER_REBATE") {
      rewardsIncomeUsdc += ev.realizedPnlUsdc;
      rewardCount += 1;
    } else {
      if (ev.realizedPnlUsdc >= 0) {
        grossGainsUsdc += ev.realizedPnlUsdc;
        winCount += 1;
      } else {
        grossLossesUsdc += Math.abs(ev.realizedPnlUsdc);
        lossCount += 1;
        if (ev.kind === "REDEEM" && ev.proceedsUsdc === 0) {
          zeroProceedsRedeemCount += 1;
          zeroProceedsRedeemLossUsdc += Math.abs(ev.realizedPnlUsdc);
        }
      }
      if (ev.holdingTerm === "Long-Term") {
        longTermNetUsdc += ev.realizedPnlUsdc;
        longTermCount += 1;
      } else {
        shortTermNetUsdc += ev.realizedPnlUsdc;
        shortTermCount += 1;
      }
    }
  }

  const netRealizedUsdc = grossGainsUsdc - grossLossesUsdc;
  const netTotalUsdc = netRealizedUsdc + rewardsIncomeUsdc;
  const round2 = (n) => Number(n.toFixed(2)) || 0;

  return {
    year: targetYear ?? "all",
    disposalCount: winCount + lossCount,
    winCount,
    lossCount,
    rewardCount,
    zeroProceedsRedeemCount,
    zeroProceedsRedeemLossUsdc: round2(zeroProceedsRedeemLossUsdc),
    shortTermCount,
    longTermCount,
    totalEventsCount: ordered.length,
    unknownTimestampCount,
    unmatchedDisposalCount,
    grossGainsUsdc: round2(grossGainsUsdc),
    grossLossesUsdc: round2(grossLossesUsdc),
    netRealizedUsdc: round2(netRealizedUsdc),
    shortTermNetUsdc: round2(shortTermNetUsdc),
    longTermNetUsdc: round2(longTermNetUsdc),
    rewardsIncomeUsdc: round2(rewardsIncomeUsdc),
    netTotalUsdc: round2(netTotalUsdc),
    events: ordered,
  };
}

function csvEsc(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildKoinlyCsv(events) {
  const headers = ["Koinly Date", "Amount", "Currency", "Label", "Description", "TxHash"];
  const lines = [headers.join(",")];
  for (const ev of events) {
    const isReward = ev.kind === "REWARD" || ev.kind === "MAKER_REBATE" || ev.kind === "TAKER_REBATE";
    const label = isReward ? "reward" : "realized gain";
    const desc = `${ev.kind}: ${ev.title}${ev.outcome && ev.outcome !== "-" ? ` (${ev.outcome})` : ""}`;
    lines.push(
      [
        ev.koinlyDate,
        ev.realizedPnlUsdc.toFixed(2),
        "USDC",
        label,
        desc,
        ev.txHash,
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildDetailedLedgerCsv(events) {
  const headers = [
    "Date UTC",
    "Type",
    "Market",
    "Outcome",
    "Shares",
    "Cost Basis USDC",
    "Proceeds USDC",
    "Realized PnL USDC",
    "TxHash",
  ];
  const lines = [headers.join(",")];
  for (const ev of events) {
    lines.push(
      [
        ev.koinlyDate,
        ev.kind,
        ev.title,
        ev.outcome,
        ev.shares.toFixed(4),
        ev.costBasisUsdc.toFixed(2),
        ev.proceedsUsdc.toFixed(2),
        ev.realizedPnlUsdc.toFixed(2),
        ev.txHash,
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

const ORDINARY_INCOME_KINDS = new Set(["REWARD", "MAKER_REBATE", "TAKER_REBATE"]);

function formatDisposalDescription(ev) {
  const kind = String(ev?.kind || "").toUpperCase();
  const sharesNum = Number(ev?.shares || 0);
  const shareLabel = Number.isFinite(sharesNum) && sharesNum > 0
    ? `${sharesNum.toFixed(4).replace(/\.?0+$/, "")} sh `
    : "";
  const outcomeLabel = ev?.outcome && ev.outcome !== "-" ? ` (${ev.outcome})` : "";
  return `${shareLabel}${ev?.title || "Polymarket Position"}${outcomeLabel} [${kind || "TRADE"}]`;
}

export function buildForm8949Csv(events) {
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
    const kind = String(ev?.kind || "").toUpperCase();
    if (ORDINARY_INCOME_KINDS.has(kind)) continue;

    const description = formatDisposalDescription(ev);
    const proceeds = Number(ev?.proceedsUsdc || 0);
    const costBasis = Number(ev?.costBasisUsdc || 0);
    const rawGainLoss = Number(ev?.realizedPnlUsdc ?? proceeds - costBasis);
    const gainLoss = Math.abs(rawGainLoss) < 0.005 ? 0 : rawGainLoss;

    lines.push(
      [
        description,
        ev?.acquiredDate || "Unknown",
        ev?.soldDate || ev?.date || "",
        proceeds.toFixed(2),
        costBasis.toFixed(2),
        "",
        "0.00",
        gainLoss.toFixed(2),
        ev?.holdingTerm || "Short-Term",
        ev?.txHash || "",
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

function toTxfDate(isoDate) {
  const s = String(isoDate || "").trim();
  if (!s || s === "Unknown") return "";
  if (s === "Various") return "Various";
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[2]}/${m[3]}/${m[1]}`;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
  return "";
}

/**
 * Build a TurboTax Desktop TXF (Tax Exchange Format v042) payload for capital disposals.
 * Uses TXF codes 711/713 (Form 8949 basis not reported to IRS) by default, or 321/323 when basisReported=true.
 */
export function buildTurboTaxTxf(events, { basisReported = false, exportDate = null } = {}) {
  const headerDate =
    toTxfDate(exportDate) || toTxfDate(new Date().toISOString().slice(0, 10));
  const lines = ["V042", "APolyLens", `D${headerDate}`, "^"];

  for (const ev of events || []) {
    const kind = String(ev?.kind || "").toUpperCase();
    if (ORDINARY_INCOME_KINDS.has(kind)) continue;

    const isLongTerm = ev?.holdingTerm === "Long-Term";
    const code = basisReported
      ? isLongTerm
        ? "323"
        : "321"
      : isLongTerm
      ? "713"
      : "711";

    const desc = formatDisposalDescription(ev)
      .replace(/[\r\n^]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
    const acqDate = toTxfDate(ev?.acquiredDate || "Unknown");
    const soldDate = toTxfDate(ev?.soldDate || ev?.date || "");
    const costBasis = Number(ev?.costBasisUsdc || 0);
    const proceeds = Number(ev?.proceedsUsdc || 0);

    lines.push(
      "TD",
      `N${code}`,
      "C1",
      "L1",
      `P${desc}`,
      `D${acqDate}`,
      `D${soldDate}`,
      `$${costBasis.toFixed(2)}`,
      `$${proceeds.toFixed(2)}`,
      "^"
    );
  }
  return lines.join("\n");
}

function toUsUtcDateTime(koinlyDate) {
  const m = String(koinlyDate || "").match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}:\d{2})$/);
  if (!m) return String(koinlyDate || "");
  return `${m[2]}/${m[3]}/${m[1]} ${m[4]}`;
}

export function buildCoinLedgerCsv(events) {
  // CoinLedger Universal Manual Import template: positive-only numbers, blank unused side cells.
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
    const rawPnl = Number(ev?.realizedPnlUsdc || 0);
    if (!Number.isFinite(rawPnl) || Math.abs(rawPnl) < 0.005) continue; // Skip break-even 0.00 rows

    const dt = toUsUtcDateTime(ev?.koinlyDate);
    const absAmt = Math.abs(rawPnl).toFixed(2);
    if (rawPnl > 0) {
      lines.push(
        [dt, "Income", "USDC", absAmt, "", "", "", "", "Polymarket"]
          .map(csvEsc)
          .join(",")
      );
    } else {
      lines.push(
        [dt, "Investment Loss", "", "", "USDC", absAmt, "", "", "Polymarket"]
          .map(csvEsc)
          .join(",")
      );
    }
  }
  return lines.join("\n");
}

export function buildAwakenCsv(events) {
  // Awaken Tax Perpetuals/Futures CSV: Date in MM/DD/YYYY HH:MM:SS UTC, close_position / funding_payment tags.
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
    const kind = String(ev?.kind || "").toUpperCase();
    const isIncome = ORDINARY_INCOME_KINDS.has(kind);
    const outcomeLabel = ev?.outcome && ev.outcome !== "-" ? ` (${ev.outcome})` : "";
    const asset = `${ev?.title || "Polymarket Position"}${outcomeLabel}`;
    const rawPnl = Number(ev?.realizedPnlUsdc || 0);
    const pnl = Math.abs(rawPnl) < 0.005 ? 0 : rawPnl;
    const rawShares = Number(ev?.shares || 0);
    const amount = isIncome
      ? Math.abs(pnl).toFixed(2)
      : (rawShares > 0 ? rawShares.toFixed(4).replace(/\.?0+$/, "") : "1");
    const notes = `${kind || "TRADE"}: ${asset}`;
    lines.push(
      [
        toUsUtcDateTime(ev?.koinlyDate),
        asset,
        amount,
        "0",
        pnl.toFixed(2),
        "USDC",
        notes,
        ev?.txHash || "",
        isIncome ? "funding_payment" : "close_position",
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildCoinTrackerCsv(events) {
  // CoinTracker Transaction History CSV: exact 8-column header with MM/DD/YYYY HH:MM:SS UTC dates.
  // Preserves cost basis (Sent Quantity), proceeds (Received Quantity), and $0 losing redemptions via Tag=lost.
  const headers = [
    "Date",
    "Received Quantity",
    "Received Currency",
    "Sent Quantity",
    "Sent Currency",
    "Fee Amount",
    "Fee Currency",
    "Tag",
  ];
  const lines = [headers.join(",")];
  for (const ev of events || []) {
    const dt = toUsUtcDateTime(ev?.koinlyDate);
    if (!dt) continue;
    const kind = String(ev?.kind || "").toUpperCase();
    const isIncome = ORDINARY_INCOME_KINDS.has(kind);
    const proceeds = Number(ev?.proceedsUsdc ?? ev?.realizedPnlUsdc ?? 0);
    const costBasis = Number(ev?.costBasisUsdc || 0);

    if (isIncome) {
      if (!Number.isFinite(proceeds) || proceeds < 0.005) continue;
      lines.push(
        [dt, proceeds.toFixed(2), "USDC", "", "", "", "", "payment"]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    const hasProceeds = Number.isFinite(proceeds) && proceeds >= 0.005;
    const hasBasis = Number.isFinite(costBasis) && costBasis >= 0.005;
    if (!hasProceeds && !hasBasis) continue;

    if (!hasProceeds && hasBasis) {
      // $0 losing redemption or total-loss disposal: preserve cost basis loss via CoinTracker "lost" tag.
      lines.push(
        [dt, "", "", costBasis.toFixed(2), "USDC", "", "", "lost"]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    lines.push(
      [
        dt,
        proceeds.toFixed(2),
        "USDC",
        hasBasis ? costBasis.toFixed(2) : "",
        hasBasis ? "USDC" : "",
        "",
        "",
        "",
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildZenLedgerCsv(events) {
  // ZenLedger Custom CSV: 10-column UTC format preserving USDC proceeds/cost basis and $0 losing redemptions via Type=Lost.
  const headers = [
    "Timestamp",
    "Type",
    "In Amount",
    "In Currency",
    "Out Amount",
    "Out Currency",
    "Fee Amount",
    "Fee Currency",
    "Exchange",
    "US-Based",
  ];
  const lines = [headers.join(",")];
  for (const ev of events || []) {
    const ts = String(ev?.koinlyDate || "").trim();
    if (!ts) continue;
    const kind = String(ev?.kind || "").toUpperCase();
    const isIncome = ORDINARY_INCOME_KINDS.has(kind);
    const proceeds = Number(ev?.proceedsUsdc ?? ev?.realizedPnlUsdc ?? 0);
    const costBasis = Number(ev?.costBasisUsdc || 0);

    if (isIncome) {
      if (!Number.isFinite(proceeds) || proceeds < 0.005) continue;
      lines.push(
        [ts, "Staking Reward", proceeds.toFixed(2), "USDC", "", "", "", "", "Polymarket", "N"]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    const hasProceeds = Number.isFinite(proceeds) && proceeds >= 0.005;
    const hasBasis = Number.isFinite(costBasis) && costBasis >= 0.005;
    if (!hasProceeds && !hasBasis) continue;

    if (!hasProceeds && hasBasis) {
      lines.push(
        [ts, "Lost", "", "", costBasis.toFixed(2), "USDC", "", "", "Polymarket", "N"]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    if (hasProceeds && !hasBasis) {
      lines.push(
        [ts, "Receive", proceeds.toFixed(2), "USDC", "", "", "", "", "Polymarket", "N"]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    lines.push(
      [
        ts,
        "Trade",
        proceeds.toFixed(2),
        "USDC",
        costBasis.toFixed(2),
        "USDC",
        "",
        "",
        "Polymarket",
        "N",
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function buildCryptoTaxCalculatorCsv(events) {
  // CryptoTaxCalculator (Summ) Generic CSV: UTC timestamps, USDC basis/proceeds, and preserved $0 losses via Type=lost.
  const headers = [
    "Timestamp (UTC)",
    "Type",
    "Base Currency",
    "Base Amount",
    "Quote Currency",
    "Quote Amount",
    "Fee Currency",
    "Fee Amount",
    "From",
    "To",
    "Blockchain",
    "ID",
    "Description",
  ];
  const lines = [headers.join(",")];
  for (const ev of events || []) {
    const ts = String(ev?.koinlyDate || "").trim();
    if (!ts) continue;
    const kind = String(ev?.kind || "").toUpperCase();
    const isIncome = ORDINARY_INCOME_KINDS.has(kind);
    const proceeds = Number(ev?.proceedsUsdc ?? ev?.realizedPnlUsdc ?? 0);
    const costBasis = Number(ev?.costBasisUsdc || 0);
    const outcomeLabel = ev?.outcome && ev.outcome !== "-" ? ` (${ev.outcome})` : "";
    const desc = `${kind || "TRADE"}: ${ev?.title || "Polymarket Position"}${outcomeLabel}`;
    const txHash = ev?.txHash || "";

    if (isIncome) {
      if (!Number.isFinite(proceeds) || proceeds < 0.005) continue;
      lines.push(
        [ts, "income", "USDC", proceeds.toFixed(2), "", "", "", "", "", "Polymarket", "Polygon", txHash, desc]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    const hasProceeds = Number.isFinite(proceeds) && proceeds >= 0.005;
    const hasBasis = Number.isFinite(costBasis) && costBasis >= 0.005;
    if (!hasProceeds && !hasBasis) continue;

    if (!hasProceeds && hasBasis) {
      lines.push(
        [ts, "lost", "USDC", costBasis.toFixed(2), "", "", "", "", "Polymarket", "", "Polygon", txHash, desc]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    if (hasProceeds && !hasBasis) {
      lines.push(
        [ts, "buy", "USDC", proceeds.toFixed(2), "", "", "", "", "", "Polymarket", "Polygon", txHash, desc]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    lines.push(
      [
        ts,
        "sell",
        "USDC",
        costBasis.toFixed(2),
        "USDC",
        proceeds.toFixed(2),
        "",
        "",
        "Polymarket",
        "Polymarket",
        "Polygon",
        txHash,
        desc,
      ]
        .map(csvEsc)
        .join(",")
    );
  }
  return lines.join("\n");
}

function toIsoUtcDateTime(koinlyDate) {
  const m = String(koinlyDate || "").trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})Z?$/);
  if (!m) return String(koinlyDate || "").trim();
  return `${m[1]}T${m[2]}Z`;
}

export function buildTaxBitCsv(events) {
  // TaxBit Custom CSV: 12-column ISO-8601 UTC format preserving USDC basis/proceeds and $0 losing settlements via Transaction Type=Expense.
  const headers = [
    "Date and Time",
    "Transaction Type",
    "Sent Quantity",
    "Sent Currency",
    "Sending Source",
    "Received Quantity",
    "Received Currency",
    "Receiving Destination",
    "Fee",
    "Fee Currency",
    "Exchange Transaction ID",
    "Blockchain Transaction Hash",
  ];
  const lines = [headers.join(",")];
  for (const ev of events || []) {
    const dt = toIsoUtcDateTime(ev?.koinlyDate);
    if (!dt) continue;
    const kind = String(ev?.kind || "").toUpperCase();
    const isIncome = ORDINARY_INCOME_KINDS.has(kind);
    const proceeds = Number(ev?.proceedsUsdc ?? ev?.realizedPnlUsdc ?? 0);
    const costBasis = Number(ev?.costBasisUsdc || 0);
    const txHash = ev?.txHash || "";

    if (isIncome) {
      if (!Number.isFinite(proceeds) || proceeds < 0.005) continue;
      lines.push(
        [dt, "Income", "", "", "", proceeds.toFixed(2), "USDC", "Polymarket", "", "", "", txHash]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    const hasProceeds = Number.isFinite(proceeds) && proceeds >= 0.005;
    const hasBasis = Number.isFinite(costBasis) && costBasis >= 0.005;
    if (!hasProceeds && !hasBasis) continue;

    if (!hasProceeds && hasBasis) {
      // $0 losing settlement: record cost basis outflow as Expense so full capital loss is preserved.
      lines.push(
        [dt, "Expense", costBasis.toFixed(2), "USDC", "Polymarket", "", "", "", "", "", "", txHash]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    if (hasProceeds && !hasBasis) {
      lines.push(
        [dt, "Transfer In", "", "", "", proceeds.toFixed(2), "USDC", "Polymarket", "", "", "", txHash]
          .map(csvEsc)
          .join(",")
      );
      continue;
    }

    lines.push(
      [
        dt,
        "Trade",
        costBasis.toFixed(2),
        "USDC",
        "Polymarket",
        proceeds.toFixed(2),
        "USDC",
        "Polymarket",
        "",
        "",
        "",
        txHash,
      ]
        .map(csvEsc)
        .join(",")
    );
  }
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

export async function buildFifoTaxReport(addressOrAddresses, { year = "2026", full = false } = {}) {
  const inputAddresses = normalizeAddressList(addressOrAddresses);
  if (inputAddresses.length === 0) {
    throw new Error("At least one valid wallet address is required.");
  }

  const profiles = await Promise.all(
    inputAddresses.map((addr) =>
      fetchJson(`${GAMMA_API}/public-profile?address=${addr}`).catch(() => null)
    )
  );

  const resolvedAddresses = [];
  const resolvedSet = new Set();
  const walletLabels = [];
  for (let i = 0; i < inputAddresses.length; i++) {
    const inputAddr = inputAddresses[i];
    const profile = profiles[i];
    const proxyAddr = String(profile?.proxyWallet || inputAddr).toLowerCase();
    if (!resolvedSet.has(proxyAddr)) {
      resolvedSet.add(proxyAddr);
      resolvedAddresses.push(proxyAddr);
    }
    walletLabels.push(
      profile?.pseudonym ||
        profile?.name ||
        `${proxyAddr.slice(0, 6)}...${proxyAddr.slice(-4)}`
    );
  }

  const [activityResults, openPosLists] = await Promise.all([
    Promise.all(
      resolvedAddresses.map((proxyAddr) =>
        fetchAllActivity(proxyAddr, { maxPages: full ? 25 : 15 })
      )
    ),
    Promise.all(
      resolvedAddresses.map((proxyAddr) =>
        fetchOpenPositions(proxyAddr).catch(() => [])
      )
    ),
  ]);
  const rawEvents = activityResults.flatMap((r) => r.events);
  const truncated = activityResults.some((r) => r.truncated);

  const ledger = computeFifoTaxLedger(rawEvents, { year });
  const harvest = computeHarvestCandidates(openPosLists.flat());
  const cleanAddr = resolvedAddresses[0];
  const inputAddress = inputAddresses.join(",");
  const isBundle = inputAddresses.length > 1;
  const priceUsdc = isBundle ? PRICING.taxBundleUsdc : PRICING.taxExportUsdc;
  const displayName = isBundle
    ? `${inputAddresses.length}-Wallet Bundle (${walletLabels[0]} + ${inputAddresses.length - 1} more)`
    : walletLabels[0];

  const baseMeta = {
    address: cleanAddr,
    inputAddress,
    addresses: resolvedAddresses,
    inputAddresses,
    walletCount: inputAddresses.length,
    isBundle,
    priceUsdc,
    displayName,
    year: ledger.year,
    truncated,
    totalActivityFetched: rawEvents.length,
    disposalCount: ledger.disposalCount,
    winCount: ledger.winCount,
    lossCount: ledger.lossCount,
    rewardCount: ledger.rewardCount,
    zeroProceedsRedeemCount: ledger.zeroProceedsRedeemCount,
    zeroProceedsRedeemLossUsdc: ledger.zeroProceedsRedeemLossUsdc,
    totalEventsCount: ledger.totalEventsCount,
    unknownTimestampCount: ledger.unknownTimestampCount,
    unmatchedDisposalCount: ledger.unmatchedDisposalCount,
    grossGainsUsdc: ledger.grossGainsUsdc,
    grossLossesUsdc: ledger.grossLossesUsdc,
    netRealizedUsdc: ledger.netRealizedUsdc,
    shortTermNetUsdc: ledger.shortTermNetUsdc,
    longTermNetUsdc: ledger.longTermNetUsdc,
    shortTermCount: ledger.shortTermCount,
    longTermCount: ledger.longTermCount,
    rewardsIncomeUsdc: ledger.rewardsIncomeUsdc,
    netTotalUsdc: ledger.netTotalUsdc,
    harvestableLossUsdc: harvest.harvestableLossUsdc,
    harvestableCount: harvest.harvestableCount,
  };

  if (!full) {
    const netDirection =
      ledger.netTotalUsdc > 0.01
        ? "NET_PROFIT"
        : ledger.netTotalUsdc < -0.01
        ? "NET_LOSS"
        : "EVEN";
    return {
      tier: "preview",
      ...baseMeta,
      netDirection,
      hasLosses: ledger.lossCount > 0,
      lockedRows: Math.max(0, ledger.totalEventsCount - 3),
      topHarvestPreview: harvest.candidates.slice(0, 2),
      sampleEvents: ledger.events.slice(0, 3).map((ev) => ({
        date: ev.date,
        kind: ev.kind,
        title: ev.title,
        outcome: ev.outcome,
        direction: ev.realizedPnlUsdc >= 0 ? "GAIN" : "LOSS",
        txHashPrefix: ev.txHash ? `${ev.txHash.slice(0, 10)}...` : "-",
      })),
    };
  }

  return {
    tier: "pro_tax",
    ...baseMeta,
    events: ledger.events,
    harvestCandidates: harvest.candidates,
    harvestCsv: buildHarvestCsv(harvest.candidates),
    cpaSummaryTxt: buildCpaSummaryTxt(ledger, {
      address: cleanAddr,
      addresses: resolvedAddresses,
      harvestableCount: harvest.harvestableCount,
      harvestableLossUsdc: harvest.harvestableLossUsdc,
    }),
    koinlyCsv: buildKoinlyCsv(ledger.events),
    detailedCsv: buildDetailedLedgerCsv(ledger.events),
    form8949Csv: buildForm8949Csv(ledger.events),
    coinledgerCsv: buildCoinLedgerCsv(ledger.events),
    cointrackerCsv: buildCoinTrackerCsv(ledger.events),
    zenledgerCsv: buildZenLedgerCsv(ledger.events),
    cryptotaxcalculatorCsv: buildCryptoTaxCalculatorCsv(ledger.events),
    taxbitCsv: buildTaxBitCsv(ledger.events),
    awakenCsv: buildAwakenCsv(ledger.events),
    txfExport: buildTurboTaxTxf(ledger.events),
  };
}
