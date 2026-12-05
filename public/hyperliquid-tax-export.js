const TREASURY = "0xcC52589F7F1E8b95101e8454CeAA3742533f7FF6";
const SINGLE_TAX_USDC = 15;
const BUNDLE_TAX_USDC = 29;
const MAX_BUNDLE_WALLETS = 5;

const PAYMENT_OPTIONS = {
  base: {
    chainKey: "base",
    chainIdHex: "0x2105",
    chainName: "Base",
    rpcUrl: "https://mainnet.base.org",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    blockExplorer: "https://basescan.org",
    tokenAddress: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    symbol: "USDC",
  },
  polygon: {
    chainKey: "polygon",
    chainIdHex: "0x89",
    chainName: "Polygon",
    rpcUrl: "https://polygon-bor-rpc.publicnode.com",
    nativeCurrency: { name: "POL", symbol: "POL", decimals: 18 },
    blockExplorer: "https://polygonscan.com",
    tokenAddress: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
    symbol: "USDC",
  },
  polygon_e: {
    chainKey: "polygon",
    chainIdHex: "0x89",
    chainName: "Polygon",
    rpcUrl: "https://polygon-bor-rpc.publicnode.com",
    nativeCurrency: { name: "POL", symbol: "POL", decimals: 18 },
    blockExplorer: "https://polygonscan.com",
    tokenAddress: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174",
    symbol: "USDC.e",
  },
};

let currentTax = null;
let selectedChain = "base";
const $ = (id) => document.getElementById(id);

function fmtUsd(n, signed = false) {
  const num = Number(n || 0);
  const abs = Math.abs(num);
  const str = abs >= 1000 ? `$${abs.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `$${abs.toFixed(2)}`;
  if (num < 0) return `-${str}`;
  if (signed && num > 0) return `+${str}`;
  return str;
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function trackEvent(eventName) {
  fetch(`/api/event?event=${encodeURIComponent(eventName)}`, { method: "POST" }).catch(() => {});
}

document.querySelectorAll(".chain-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".chain-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedChain = btn.dataset.chain;
  });
});

function parseWalletInput(rawInput) {
  const parts = String(rawInput || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return { ok: false, message: "Please enter a valid 42-character 0x EVM address." };
  }
  for (const addr of parts) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
      return { ok: false, message: `Invalid 0x EVM address: ${addr}` };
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
  if (unique.length > MAX_BUNDLE_WALLETS) {
    return { ok: false, message: `Maximum ${MAX_BUNDLE_WALLETS} wallet addresses allowed per bundle.` };
  }
  return { ok: true, addresses: unique };
}

function getRequiredPriceUsdc(data) {
  if (Number(data?.priceUsdc) > 0) return Number(data.priceUsdc);
  const count = Number(data?.walletCount || data?.inputAddresses?.length || 1);
  return count > 1 ? BUNDLE_TAX_USDC : SINGLE_TAX_USDC;
}

async function runHlTaxPreview(address, year) {
  const parsed = parseWalletInput(address);
  $("hl-tax-error").classList.add("hidden");
  if (!parsed.ok) {
    $("hl-tax-error").textContent = parsed.message;
    $("hl-tax-error").classList.remove("hidden");
    return;
  }
  const clean = parsed.addresses.join(",");
  $("hl-tax-loading").classList.remove("hidden");
  $("hl-tax-results").classList.add("hidden");
  $("hl-tax-btn").disabled = true;

  try {
    const res = await fetch(
      `/api/hl-tax-preview?address=${encodeURIComponent(clean)}&year=${encodeURIComponent(year)}`
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Failed to load Hyperliquid tax summary");
    currentTax = data;
    renderHlTax(data);
  } catch (err) {
    $("hl-tax-error").textContent = err.message;
    $("hl-tax-error").classList.remove("hidden");
  } finally {
    $("hl-tax-loading").classList.add("hidden");
    $("hl-tax-btn").disabled = false;
  }
}

function renderHlTax(data) {
  const isPro = data.tier === "pro_tax";
  const walletCount = Number(data.walletCount || data.inputAddresses?.length || 1);
  const isBundle = walletCount > 1;
  const priceUsdc = getRequiredPriceUsdc(data);
  const walletLabel = isBundle ? `${walletCount} wallets merged · ` : "";

  $("hl-tax-results").classList.remove("hidden");
  $("hl-year-lbl").textContent = String(data.year).toUpperCase();

  if (data.truncated) {
    $("hl-truncation-alert").textContent = `High-frequency account: Hyperliquid pagination reached fetch cap (${data.totalFillsFetched} fills).`;
    $("hl-truncation-alert").classList.remove("hidden");
  } else {
    $("hl-truncation-alert").classList.add("hidden");
  }

  $("hl-events-count").textContent = `${data.totalEventsCount}`;
  $("hl-wl-split").textContent = `${data.closingFillsCount} closes · ${data.fundingCount} funding · ${data.winCount}W/${data.lossCount}L`;

  if (isPro || data.netTotalUsdc !== undefined) {
    const netEl = $("hl-net");
    netEl.textContent = fmtUsd(data.netTotalUsdc, true);
    netEl.className = `kpi-value ${data.netTotalUsdc >= 0 ? "pos" : "neg"}`;
    $("hl-direction").textContent = `Trading ${fmtUsd(data.netTradingPnlUsdc, true)} · Funding ${fmtUsd(data.netFundingUsdc, true)}`;
    $("hl-gains").textContent = fmtUsd(data.grossGainsUsdc);
    $("hl-gains").className = "kpi-value pos";
    $("hl-losses").textContent = `Losses -${fmtUsd(data.grossLossesUsdc)} · Fees ${fmtUsd(data.totalFeesUsdc)}`;
  } else {
    const netEl = $("hl-net");
    netEl.textContent =
      data.netDirection === "NET_PROFIT"
        ? "Net Profit 🔒"
        : data.netDirection === "NET_LOSS"
        ? "Net Loss 🔒"
        : "Even 🔒";
    netEl.className = `kpi-value ${data.netDirection === "NET_PROFIT" ? "pos" : data.netDirection === "NET_LOSS" ? "neg" : ""}`;
    $("hl-direction").textContent = `Exact net & CSVs unlocked with ${priceUsdc} USDC`;
    $("hl-gains").textContent = "Locked 🔒";
    $("hl-gains").className = "kpi-value";
    $("hl-losses").textContent = data.hasLosses ? "Deductible perp losses detected" : "0 losing fills";
  }

  const harvestLoss = Number(data.harvestableLossUsdc || 0);
  const harvestCount = Number(data.harvestableCount || 0);
  const hEl = $("hl-harvest-kpi");
  hEl.textContent = harvestCount > 0 ? `-${fmtUsd(harvestLoss)}` : "$0.00";
  hEl.className = `kpi-value ${harvestCount > 0 ? "neg" : ""}`;
  $("hl-meta").textContent = `${walletLabel}${harvestCount} underwater open · ${data.totalFillsFetched} fills`;

  const harvestCard = $("hl-harvest-card");
  const daysLeft = Math.max(0, Math.ceil((Date.UTC(2026, 11, 31, 23, 59, 59) - Date.now()) / 86_400_000));
  if ($("hl-harvest-countdown")) $("hl-harvest-countdown").textContent = `${daysLeft} DAYS LEFT TO REALIZE`;
  if (harvestCount > 0) {
    harvestCard.classList.remove("hidden");
    $("hl-harvest-total").textContent = `-${fmtUsd(harvestLoss)}`;
    $("hl-harvest-pill").textContent = `${harvestCount} underwater open position${harvestCount === 1 ? "" : "s"}`;
    const rows = isPro ? data.harvestCandidates || [] : data.topHarvestPreview || [];
    $("hl-harvest-tbody").innerHTML =
      rows
        .map(
          (p) => `
        <tr>
          <td><strong>${escapeHtml(p.coin)}-PERP</strong> <span class="muted small">${escapeHtml(p.side)} ${p.leverage ? `(${p.leverage}x)` : ""}</span></td>
          <td class="num">${p.size}</td>
          <td class="num">${fmtUsd(p.entryPx)}</td>
          <td class="num neg">${fmtUsd(p.unrealizedPnlUsd, true)}</td>
        </tr>`
        )
        .join("") +
      (!isPro && harvestCount > 2
        ? `<tr><td colspan="4" class="small muted">🔒 +${harvestCount - 2} more underwater open positions in Harvest CSV (${priceUsdc} USDC)</td></tr>`
        : "");
  } else {
    harvestCard.classList.add("hidden");
  }

  $("hl-price-label").textContent = `${priceUsdc} USDC${isBundle ? ` (${walletCount}-Wallet Bundle)` : ""}`;
  $("hl-wallet-pay-btn").textContent = `Pay ${priceUsdc} USDC with Browser Wallet`;
  $("hl-manual-divider").textContent = `or send ${priceUsdc} USDC manually & paste tx hash`;

  const pill = $("hl-tier-pill");
  pill.textContent = isPro ? "FULL PERP & FUNDING LEDGER" : "PREVIEW (AMOUNTS REDACTED)";
  pill.className = `tier-pill ${isPro ? "pro" : "free"}`;

  if (isPro) {
    $("hl-paywall").classList.add("hidden");
    $("hl-unlocked-bar").classList.remove("hidden");
    if (data.paymentVerified) {
      $("hl-tx-info").textContent = ` · Verified ${data.paymentVerified.amountUsdc} ${data.paymentVerified.tokenSymbol} on ${data.paymentVerified.chainName}`;
    }
    $("hl-tax-tbody").innerHTML =
      (data.events || [])
        .map(
          (e) => `
        <tr>
          <td class="mono small muted">${escapeHtml(e.date)}</td>
          <td><span class="side-pill ${e.netPnlUsdc >= 0 ? "buy" : "sell"}">${escapeHtml(e.eventType)}</span></td>
          <td><strong>${escapeHtml(e.coin)}</strong> <span class="muted small">${escapeHtml(e.dir)}</span></td>
          <td class="num">${e.eventType === "FUNDING" ? "-" : `${e.size} @ $${e.price}`}</td>
          <td class="num">${fmtUsd(e.feeUsdc)}</td>
          <td class="num ${e.netPnlUsdc >= 0 ? "pos" : "neg"}">${fmtUsd(e.netPnlUsdc, true)}</td>
          <td class="num mono small muted">${e.txHash && e.txHash !== "0x0000000000000000000000000000000000000000000000000000000000000000" ? escapeHtml(e.txHash.slice(0, 8)) + "…" : "-"}</td>
        </tr>`
        )
        .join("") || `<tr><td colspan="7" class="muted">No Hyperliquid events found for ${escapeHtml(data.year)}.</td></tr>`;
  } else {
    $("hl-paywall").classList.remove("hidden");
    $("hl-unlocked-bar").classList.add("hidden");
    $("hl-locked-note").textContent = `${data.totalEventsCount} total events (${data.lockedRows || 0} rows hidden)`;
    $("hl-tax-tbody").innerHTML =
      (data.sampleEvents || [])
        .map(
          (e) => `
        <tr>
          <td class="mono small muted">${escapeHtml(e.date)}</td>
          <td><span class="side-pill ${e.direction === "GAIN" ? "buy" : "sell"}">${escapeHtml(e.eventType)}</span></td>
          <td><strong>${escapeHtml(e.coin)}</strong> <span class="muted small">${escapeHtml(e.dir)}</span></td>
          <td class="num muted">Locked</td>
          <td class="num muted">Locked</td>
          <td class="num ${e.direction === "GAIN" ? "pos" : "neg"}">${escapeHtml(e.direction)} 🔒</td>
          <td class="num mono small muted">${escapeHtml(e.txHashPrefix)}</td>
        </tr>`
        )
        .join("") || `<tr><td colspan="7" class="muted">No Hyperliquid events found for ${escapeHtml(data.year)}.</td></tr>`;
  }
}

function setStatus(msg, type = "") {
  const el = $("hl-pay-status");
  el.textContent = msg;
  el.className = `pay-status ${type}`;
  el.classList.remove("hidden");
}

function encodeErc20Transfer(toAddr, amountAtomic) {
  return "0x" + "a9059cbb" + toAddr.replace(/^0x/i, "").toLowerCase().padStart(64, "0") + amountAtomic.toString(16).padStart(64, "0");
}

async function verifyHlTaxTx(txHash, chain = "auto", silent = false) {
  if (!currentTax) return false;
  const cleanTx = (txHash || "").trim();
  const requiredUsdc = getRequiredPriceUsdc(currentTax);
  if (!/^0x[0-9a-fA-F]{64}$/.test(cleanTx)) {
    setStatus("Enter a valid 66-character 0x transaction hash.", "err");
    return false;
  }
  if (!silent) setStatus(`Verifying ${requiredUsdc} USDC transfer (requires >=2 confirmations)...`);
  const res = await fetch(
    `/api/hl-tax-export?address=${encodeURIComponent(currentTax.inputAddress || currentTax.address)}&year=${encodeURIComponent(currentTax.year)}&tx=${encodeURIComponent(cleanTx)}&chain=${encodeURIComponent(chain)}`
  );
  const data = await res.json();
  if (res.ok && data.tier === "pro_tax") {
    currentTax = data;
    setStatus("Payment confirmed on-chain! Full Hyperliquid Tax CSV unlocked.", "ok");
    renderHlTax(data);
    return true;
  }
  if (!silent) setStatus(data?.verification?.message || data?.message || "Payment not verified yet.", "err");
  return false;
}

$("hl-wallet-pay-btn").addEventListener("click", async () => {
  if (!currentTax) return;
  trackEvent("pay_click");
  const requiredUsdc = getRequiredPriceUsdc(currentTax);
  const requiredAtomic = BigInt(Math.round(requiredUsdc * 1_000_000));
  if (!window.ethereum) {
    setStatus(`No browser wallet detected. Send ${requiredUsdc} USDC manually and paste the tx hash below.`, "err");
    return;
  }
  const opt = PAYMENT_OPTIONS[selectedChain];
  try {
    setStatus(`Connecting wallet on ${opt.chainName}...`);
    const [from] = await window.ethereum.request({ method: "eth_requestAccounts" });
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: opt.chainIdHex }] });
    } catch (switchErr) {
      if (switchErr.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: opt.chainIdHex,
              chainName: opt.chainName,
              rpcUrls: [opt.rpcUrl],
              nativeCurrency: opt.nativeCurrency,
              blockExplorerUrls: [opt.blockExplorer],
            },
          ],
        });
      } else {
        throw switchErr;
      }
    }
    setStatus(`Confirm ${requiredUsdc} ${opt.symbol} transfer in your wallet...`);
    const txHash = await window.ethereum.request({
      method: "eth_sendTransaction",
      params: [{ from, to: opt.tokenAddress, data: encodeErc20Transfer(TREASURY, requiredAtomic) }],
    });
    $("hl-tx-input").value = txHash;
    setStatus(`Tx sent (${txHash.slice(0, 10)}...). Waiting for >=2 confirmations...`);
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      if (await verifyHlTaxTx(txHash, opt.chainKey, i < 14)) return;
    }
    setStatus("Tx sent! Still confirming — click Verify in a few seconds.", "err");
  } catch (err) {
    setStatus(err?.message || "Transaction cancelled.", "err");
  }
});

$("hl-verify-btn").addEventListener("click", () => {
  trackEvent("pay_click");
  const chainKey = PAYMENT_OPTIONS[selectedChain]?.chainKey || "auto";
  verifyHlTaxTx($("hl-tx-input").value, chainKey, false);
});

$("hl-copy-btn").addEventListener("click", async () => {
  await navigator.clipboard.writeText(TREASURY);
  $("hl-copy-btn").textContent = "Copied!";
  setTimeout(() => ($("hl-copy-btn").textContent = "Copy"), 1500);
});

function downloadFile(content, filename, mimeType = "text/csv;charset=utf-8;") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function suffix() {
  const count = Number(currentTax?.walletCount || currentTax?.inputAddresses?.length || 1);
  return count > 1 ? `bundle-${count}w` : currentTax.address.slice(0, 8);
}

$("hl-dl-awaken").addEventListener("click", () => {
  if (currentTax?.awakenCsv) downloadFile(currentTax.awakenCsv, `polylens-hl-awaken-${currentTax.year}-${suffix()}.csv`);
});
$("hl-dl-koinly").addEventListener("click", () => {
  if (currentTax?.koinlyCsv) downloadFile(currentTax.koinlyCsv, `polylens-hl-koinly-${currentTax.year}-${suffix()}.csv`);
});
$("hl-dl-form8949").addEventListener("click", () => {
  if (currentTax?.form8949Csv) downloadFile(currentTax.form8949Csv, `polylens-hl-form8949-${currentTax.year}-${suffix()}.csv`);
});
$("hl-dl-coinledger").addEventListener("click", () => {
  if (currentTax?.coinledgerCsv) downloadFile(currentTax.coinledgerCsv, `polylens-hl-coinledger-${currentTax.year}-${suffix()}.csv`);
});
$("hl-dl-txf").addEventListener("click", () => {
  if (currentTax?.txfExport) downloadFile(currentTax.txfExport, `polylens-hl-turbotax-${currentTax.year}-${suffix()}.txf`, "text/plain;charset=utf-8;");
});
$("hl-dl-detail").addEventListener("click", () => {
  if (currentTax?.detailedCsv) downloadFile(currentTax.detailedCsv, `polylens-hl-ledger-${currentTax.year}-${suffix()}.csv`);
});
$("hl-dl-harvest").addEventListener("click", () => {
  if (currentTax?.harvestCsv) downloadFile(currentTax.harvestCsv, `polylens-hl-harvest-${currentTax.year}-${suffix()}.csv`);
});
$("hl-dl-cpa").addEventListener("click", () => {
  if (currentTax?.cpaSummaryTxt) downloadFile(currentTax.cpaSummaryTxt, `polylens-hl-cpa-${currentTax.year}-${suffix()}.txt`, "text/plain;charset=utf-8;");
});
$("hl-print-btn").addEventListener("click", () => window.print());

$("hl-sample-btn").addEventListener("click", () => {
  const sample = "0x522b92bcc19d01fe7585a9823435fe8204bde0e0";
  $("hl-tax-wallet").value = sample;
  runHlTaxPreview(sample, $("hl-tax-year").value);
});

$("hl-tax-form").addEventListener("submit", (e) => {
  e.preventDefault();
  runHlTaxPreview($("hl-tax-wallet").value, $("hl-tax-year").value);
});

const prefill = new URLSearchParams(window.location.search).get("w");
if (prefill) {
  $("hl-tax-wallet").value = prefill;
  runHlTaxPreview(prefill, $("hl-tax-year").value);
}
