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
let selectedChain = "polygon_e";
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

async function runTaxPreview(address, year) {
  const parsed = parseWalletInput(address);
  $("tax-error").classList.add("hidden");
  if (!parsed.ok) {
    $("tax-error").textContent = parsed.message;
    $("tax-error").classList.remove("hidden");
    return;
  }
  const clean = parsed.addresses.join(",");
  $("tax-loading").classList.remove("hidden");
  $("tax-results").classList.add("hidden");
  $("tax-btn").disabled = true;

  try {
    const res = await fetch(`/api/tax-preview?address=${encodeURIComponent(clean)}&year=${encodeURIComponent(year)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Failed to load tax summary");
    currentTax = data;
    renderTax(data);
  } catch (err) {
    $("tax-error").textContent = err.message;
    $("tax-error").classList.remove("hidden");
  } finally {
    $("tax-loading").classList.add("hidden");
    $("tax-btn").disabled = false;
  }
}

function renderTax(data) {
  const isPro = data.tier === "pro_tax";
  const walletCount = Number(data.walletCount || data.inputAddresses?.length || 1);
  const isBundle = walletCount > 1;
  const priceUsdc = getRequiredPriceUsdc(data);
  const walletLabel = isBundle ? `${walletCount} wallets merged · ` : "";

  $("tax-results").classList.remove("hidden");
  $("t-year-lbl").textContent = String(data.year).toUpperCase();

  // Truncation / unknown timestamp warning
  const warnings = [];
  if (data.truncated) {
    warnings.push(
      `High-frequency wallet: Polymarket /activity pagination reached our fetch cap (${data.totalActivityFetched} events). Older trades beyond the cap are not included.`
    );
  }
  if (data.unknownTimestampCount > 0) {
    warnings.push(
      `${data.unknownTimestampCount} event(s) had missing timestamps and were excluded from year-specific totals.`
    );
  }
  if (warnings.length) {
    $("tax-truncation-alert").textContent = warnings.join(" ");
    $("tax-truncation-alert").classList.remove("hidden");
  } else {
    $("tax-truncation-alert").classList.add("hidden");
  }

  $("t-events-count").textContent = `${data.totalEventsCount}`;
  $("t-wl-split").textContent = `${data.winCount} gains · ${data.lossCount} losses · ${data.rewardCount} rewards`;

  if (isPro || data.netRealizedUsdc !== undefined) {
    const netEl = $("t-net");
    netEl.textContent = fmtUsd(data.netTotalUsdc, true);
    netEl.className = `kpi-value ${data.netTotalUsdc >= 0 ? "pos" : "neg"}`;
    $("t-direction").textContent = `Realized ${fmtUsd(data.netRealizedUsdc, true)} · Rewards ${fmtUsd(data.rewardsIncomeUsdc)}`;
    $("t-gains").textContent = fmtUsd(data.grossGainsUsdc);
    $("t-gains").className = "kpi-value pos";
    $("t-losses").textContent = `Deductible losses: -${fmtUsd(data.grossLossesUsdc)}`;
  } else {
    const netEl = $("t-net");
    netEl.textContent = data.netDirection === "NET_PROFIT" ? "Net Profit 🔒" : data.netDirection === "NET_LOSS" ? "Net Loss 🔒" : "Even 🔒";
    netEl.className = `kpi-value ${data.netDirection === "NET_PROFIT" ? "pos" : data.netDirection === "NET_LOSS" ? "neg" : ""}`;
    $("t-direction").textContent = `Exact amount unlocked with ${priceUsdc} USDC`;
    $("t-gains").textContent = "Locked 🔒";
    $("t-gains").className = "kpi-value";
    $("t-losses").textContent = data.hasLosses ? "Deductible losses detected" : "0 losing disposals";
  }

  const harvestLoss = Number(data.harvestableLossUsdc || 0);
  const harvestCount = Number(data.harvestableCount || 0);
  const hEl = $("t-rewards");
  if (hEl) {
    hEl.textContent = harvestCount > 0 ? `-${fmtUsd(harvestLoss)}` : "$0.00";
    hEl.className = `kpi-value ${harvestCount > 0 ? "neg" : ""}`;
  }
  $("t-meta").textContent = `${walletLabel}${harvestCount} open losing pos · ${data.totalActivityFetched} events`;

  const harvestCard = $("tax-harvest-card");
  if (harvestCard) {
    const daysLeft = Math.max(0, Math.ceil((Date.UTC(2026, 11, 31, 23, 59, 59) - Date.now()) / 86_400_000));
    if ($("harvest-countdown")) $("harvest-countdown").textContent = `${daysLeft} DAYS LEFT TO REALIZE`;
    if (harvestCount > 0) {
      harvestCard.classList.remove("hidden");
      if ($("harvest-total-val")) $("harvest-total-val").textContent = `-${fmtUsd(harvestLoss)}`;
      if ($("harvest-count-pill")) $("harvest-count-pill").textContent = `${harvestCount} underwater open position${harvestCount === 1 ? "" : "s"}`;
      const rows = isPro ? data.harvestCandidates || [] : data.topHarvestPreview || [];
      $("harvest-tbody").innerHTML =
        rows
          .map(
            (p) => `
          <tr>
            <td>${p.eventSlug ? `<a class="market-link" target="_blank" href="https://polymarket.com/event/${encodeURIComponent(p.eventSlug)}">${escapeHtml(p.title)}</a>` : escapeHtml(p.title)} <span class="muted small">(${escapeHtml(p.outcome)})</span></td>
            <td class="num">${fmtUsd(p.entryCostUsdc)}</td>
            <td class="num">${fmtUsd(p.currentValueUsdc)}</td>
            <td class="num neg">${fmtUsd(p.unrealizedPnlUsdc, true)}</td>
          </tr>`
          )
          .join("") +
        (!isPro && harvestCount > 2
          ? `<tr><td colspan="4" class="small muted">🔒 +${harvestCount - 2} more underwater open positions unlocked in Harvest Sheet CSV (${priceUsdc} USDC)</td></tr>`
          : "");
    } else {
      harvestCard.classList.add("hidden");
    }
  }

  if ($("tax-price-label")) {
    $("tax-price-label").textContent = `${priceUsdc} USDC${isBundle ? ` (${walletCount}-Wallet Bundle)` : ""}`;
  }
  $("tax-wallet-pay-btn").textContent = `Pay ${priceUsdc} USDC with Browser Wallet`;
  if ($("tax-manual-divider")) {
    $("tax-manual-divider").textContent = `or send ${priceUsdc} USDC manually & paste tx hash`;
  }

  const pill = $("tax-tier-pill");
  pill.textContent = isPro ? "FULL FIFO TAX LEDGER" : "PREVIEW (ROW TXS & CSVS LOCKED)";
  pill.className = `tier-pill ${isPro ? "pro" : "free"}`;

  const schedDCard = $("tax-schedule-d-card");
  if (schedDCard && (isPro || data.shortTermNetUsdc !== undefined)) {
    schedDCard.classList.remove("hidden");
    const stNet = Number(data.shortTermNetUsdc ?? 0);
    const ltNet = Number(data.longTermNetUsdc ?? 0);
    const stCount = Number(data.shortTermCount ?? 0);
    const ltCount = Number(data.longTermCount ?? 0);
    const stEl = $("t-st-net");
    const ltEl = $("t-lt-net");
    if (stEl) {
      stEl.textContent = fmtUsd(stNet, true);
      stEl.className = `kpi-value ${stNet >= 0 ? "pos" : "neg"}`;
    }
    if ($("t-st-count")) {
      $("t-st-count").textContent = `${stCount} disposal${stCount === 1 ? "" : "s"}`;
    }
    if (ltEl) {
      ltEl.textContent = fmtUsd(ltNet, true);
      ltEl.className = `kpi-value ${ltNet >= 0 ? "pos" : "neg"}`;
    }
    if ($("t-lt-count")) {
      $("t-lt-count").textContent = `${ltCount} disposal${ltCount === 1 ? "" : "s"}`;
    }
  }

  if (isPro) {
    $("tax-paywall").classList.add("hidden");
    $("tax-unlocked-bar").classList.remove("hidden");
    const form8949Btn = $("tax-download-form8949-btn");
    if (form8949Btn) {
      form8949Btn.classList.toggle("hidden", !data.form8949Csv);
    }
    const coinledgerBtn = $("tax-download-coinledger-btn");
    if (coinledgerBtn) {
      coinledgerBtn.classList.toggle("hidden", !data.coinledgerCsv);
    }
    const cointrackerBtn = $("tax-download-cointracker-btn");
    if (cointrackerBtn) {
      cointrackerBtn.classList.toggle("hidden", !data.cointrackerCsv);
    }
    const zenledgerBtn = $("tax-download-zenledger-btn");
    if (zenledgerBtn) {
      zenledgerBtn.classList.toggle("hidden", !data.zenledgerCsv);
    }
    const ctcBtn = $("tax-download-cryptotaxcalculator-btn");
    if (ctcBtn) {
      ctcBtn.classList.toggle("hidden", !data.cryptotaxcalculatorCsv);
    }
    const taxbitBtn = $("tax-download-taxbit-btn");
    if (taxbitBtn) {
      taxbitBtn.classList.toggle("hidden", !data.taxbitCsv);
    }
    const awakenBtn = $("tax-download-awaken-btn");
    if (awakenBtn) {
      awakenBtn.classList.toggle("hidden", !data.awakenCsv);
    }
    const txfBtn = $("tax-download-txf-btn");
    if (txfBtn) {
      txfBtn.classList.toggle("hidden", !data.txfExport);
    }
    const cpaBtn = $("tax-download-cpa-btn");
    if (cpaBtn) {
      cpaBtn.classList.toggle("hidden", !data.cpaSummaryTxt);
    }
    if (data.paymentVerified) {
      $("tax-tx-info").textContent = ` · Verified ${data.paymentVerified.amountUsdc} ${data.paymentVerified.tokenSymbol} on ${data.paymentVerified.chainName}`;
    }
    $("tax-tbody").innerHTML =
      (data.events || [])
        .map(
          (e) => `
        <tr>
          <td class="mono small muted">${escapeHtml(e.date)}</td>
          <td><span class="side-pill ${e.realizedPnlUsdc >= 0 ? "buy" : "sell"}">${escapeHtml(e.kind)}</span></td>
          <td>${escapeHtml(e.title)} <span class="muted small">(${escapeHtml(e.outcome)})</span></td>
          <td class="num">${fmtUsd(e.costBasisUsdc)}</td>
          <td class="num">${fmtUsd(e.proceedsUsdc)}</td>
          <td class="num ${e.realizedPnlUsdc >= 0 ? "pos" : "neg"}">${fmtUsd(e.realizedPnlUsdc, true)}</td>
          <td class="num">${e.txHash ? `<a class="market-link" target="_blank" href="https://polygonscan.com/tx/${encodeURIComponent(e.txHash)}">${escapeHtml(e.txHash.slice(0, 8))}…</a>` : "-"}</td>
        </tr>`
        )
        .join("") || `<tr><td colspan="7" class="muted">No taxable events found for ${escapeHtml(data.year)}.</td></tr>`;
  } else {
    $("tax-paywall").classList.remove("hidden");
    $("tax-unlocked-bar").classList.add("hidden");
    if (data.shortTermNetUsdc === undefined) {
      $("tax-schedule-d-card")?.classList.add("hidden");
    }
    $("t-locked-note").textContent = `${data.totalEventsCount} total events (${data.lockedRows || 0} rows hidden)`;
    $("tax-tbody").innerHTML =
      (data.sampleEvents || [])
        .map(
          (e) => `
        <tr>
          <td class="mono small muted">${escapeHtml(e.date)}</td>
          <td><span class="side-pill ${e.direction === "GAIN" ? "buy" : "sell"}">${escapeHtml(e.kind)}</span></td>
          <td>${escapeHtml(e.title)} <span class="muted small">(${escapeHtml(e.outcome)})</span></td>
          <td class="num muted">Locked</td>
          <td class="num muted">Locked</td>
          <td class="num ${e.direction === "GAIN" ? "pos" : "neg"}">${escapeHtml(e.direction)} 🔒</td>
          <td class="num mono small muted">${escapeHtml(e.txHashPrefix)}</td>
        </tr>`
        )
        .join("") || `<tr><td colspan="7" class="muted">No taxable events found for ${escapeHtml(data.year)}.</td></tr>`;
  }
}

function setStatus(msg, type = "") {
  const el = $("tax-pay-status");
  el.textContent = msg;
  el.className = `pay-status ${type}`;
  el.classList.remove("hidden");
}

function encodeErc20Transfer(toAddr, amountAtomic) {
  return "0x" + "a9059cbb" + toAddr.replace(/^0x/i, "").toLowerCase().padStart(64, "0") + amountAtomic.toString(16).padStart(64, "0");
}

async function verifyTaxTx(txHash, chain = "auto", silent = false) {
  if (!currentTax) return false;
  const cleanTx = (txHash || "").trim();
  const requiredUsdc = getRequiredPriceUsdc(currentTax);
  if (!/^0x[0-9a-fA-F]{64}$/.test(cleanTx)) {
    setStatus("Enter a valid 66-character 0x transaction hash.", "err");
    return false;
  }
  if (!silent) setStatus(`Verifying ${requiredUsdc} USDC transfer (requires >=2 confirmations)...`);
  const res = await fetch(
    `/api/tax-export?address=${encodeURIComponent(currentTax.inputAddress || currentTax.address)}&year=${encodeURIComponent(currentTax.year)}&tx=${encodeURIComponent(cleanTx)}&chain=${encodeURIComponent(chain)}`
  );
  const data = await res.json();
  if (res.ok && data.tier === "pro_tax") {
    currentTax = data;
    setStatus("Payment confirmed on-chain! Full FIFO Tax CSV unlocked.", "ok");
    renderTax(data);
    return true;
  }
  if (!silent) setStatus(data?.verification?.message || data?.message || "Payment not verified yet.", "err");
  return false;
}

$("tax-wallet-pay-btn").addEventListener("click", async () => {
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
    $("tax-tx-input").value = txHash;
    setStatus(`Tx sent (${txHash.slice(0, 10)}...). Waiting for >=2 confirmations...`);
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      if (await verifyTaxTx(txHash, opt.chainKey, i < 14)) return;
    }
    setStatus("Tx sent! Still confirming — click Verify in a few seconds.", "err");
  } catch (err) {
    setStatus(err?.message || "Transaction cancelled.", "err");
  }
});

$("tax-verify-btn").addEventListener("click", () => {
  trackEvent("pay_click");
  const chainKey = PAYMENT_OPTIONS[selectedChain]?.chainKey || "auto";
  verifyTaxTx($("tax-tx-input").value, chainKey, false);
});

$("tax-copy-btn").addEventListener("click", async () => {
  await navigator.clipboard.writeText(TREASURY);
  $("tax-copy-btn").textContent = "Copied!";
  setTimeout(() => ($("tax-copy-btn").textContent = "Copy"), 1500);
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

function csvSuffix() {
  const count = Number(currentTax?.walletCount || currentTax?.inputAddresses?.length || 1);
  return count > 1 ? `bundle-${count}w` : currentTax.address.slice(0, 8);
}

$("tax-download-koinly-btn").addEventListener("click", () => {
  if (!currentTax?.koinlyCsv) return;
  downloadFile(currentTax.koinlyCsv, `polylens-koinly-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-form8949-btn")?.addEventListener("click", () => {
  if (!currentTax?.form8949Csv) return;
  downloadFile(currentTax.form8949Csv, `polylens-form8949-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-coinledger-btn")?.addEventListener("click", () => {
  if (!currentTax?.coinledgerCsv) return;
  downloadFile(currentTax.coinledgerCsv, `polylens-coinledger-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-cointracker-btn")?.addEventListener("click", () => {
  if (!currentTax?.cointrackerCsv) return;
  downloadFile(currentTax.cointrackerCsv, `polylens-cointracker-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-zenledger-btn")?.addEventListener("click", () => {
  if (!currentTax?.zenledgerCsv) return;
  downloadFile(currentTax.zenledgerCsv, `polylens-zenledger-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-cryptotaxcalculator-btn")?.addEventListener("click", () => {
  if (!currentTax?.cryptotaxcalculatorCsv) return;
  downloadFile(currentTax.cryptotaxcalculatorCsv, `polylens-cryptotaxcalculator-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-taxbit-btn")?.addEventListener("click", () => {
  if (!currentTax?.taxbitCsv) return;
  downloadFile(currentTax.taxbitCsv, `polylens-taxbit-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-awaken-btn")?.addEventListener("click", () => {
  if (!currentTax?.awakenCsv) return;
  downloadFile(currentTax.awakenCsv, `polylens-awaken-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-txf-btn")?.addEventListener("click", () => {
  if (!currentTax?.txfExport) return;
  downloadFile(currentTax.txfExport, `polylens-turbotax-${currentTax.year}-${csvSuffix()}.txf`, "text/plain;charset=utf-8;");
});

$("tax-download-detail-btn").addEventListener("click", () => {
  if (!currentTax?.detailedCsv) return;
  downloadFile(currentTax.detailedCsv, `polylens-ledger-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-harvest-btn")?.addEventListener("click", () => {
  if (!currentTax?.harvestCsv) return;
  downloadFile(currentTax.harvestCsv, `polylens-harvest-${currentTax.year}-${csvSuffix()}.csv`);
});

$("tax-download-cpa-btn")?.addEventListener("click", () => {
  if (!currentTax?.cpaSummaryTxt) return;
  downloadFile(currentTax.cpaSummaryTxt, `polylens-cpa-summary-${currentTax.year}-${csvSuffix()}.txt`, "text/plain;charset=utf-8;");
});

$("tax-print-btn").addEventListener("click", () => window.print());

$("sample-tax-btn").addEventListener("click", () => {
  const sample = "0x8fbc899fe286351fb21f23c32710e3facb8a5c63";
  $("tax-wallet").value = sample;
  runTaxPreview(sample, $("tax-year").value);
});

fetch("/api/leaderboard?limit=2")
  .then((r) => (r.ok ? r.json() : null))
  .then((d) => {
    const wrap = $("tax-whale-chips");
    if (!wrap || !Array.isArray(d?.traders)) return;
    wrap.innerHTML = d.traders
      .slice(0, 2)
      .map((t) => {
        const name = escapeHtml(t.name || t.pseudonym || `${t.address.slice(0, 6)}...`);
        return `<button type="button" class="chip" data-w="${escapeHtml(t.address)}">${name}</button>`;
      })
      .join("");
    wrap.querySelectorAll("[data-w]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const w = btn.getAttribute("data-w");
        $("tax-wallet").value = w;
        runTaxPreview(w, $("tax-year").value);
      });
    });
  })
  .catch(() => {});

$("tax-form").addEventListener("submit", (e) => {
  e.preventDefault();
  runTaxPreview($("tax-wallet").value, $("tax-year").value);
});

const prefill = new URLSearchParams(window.location.search).get("w");
if (prefill) {
  $("tax-wallet").value = prefill;
  runTaxPreview(prefill, $("tax-year").value);
}
