import {
  CHAINS,
  ERC20_TRANSFER_TOPIC,
  TREASURY_ADDRESS,
  TREASURY_LOWER,
} from "./config.js";

const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/;

async function defaultRpcCall(rpcs, method, params) {
  let lastErr;
  for (const rpc of rpcs) {
    try {
      const res = await fetch(rpc, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        lastErr = new Error(`RPC HTTP ${res.status} from ${rpc}`);
        continue;
      }
      const json = await res.json();
      if (json.error) {
        lastErr = new Error(`RPC error: ${json.error.message || JSON.stringify(json.error)}`);
        continue;
      }
      return json.result;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("All RPC endpoints failed");
}

export function extractUsdcTransferToTreasury(receipt, chainCfg) {
  if (!receipt || receipt.status !== "0x1" || !Array.isArray(receipt.logs)) {
    return null;
  }
  let best = null;
  for (const log of receipt.logs) {
    const tokenAddr = (log.address || "").toLowerCase();
    const tokenInfo = chainCfg.tokens[tokenAddr];
    if (!tokenInfo) continue;
    if (!Array.isArray(log.topics) || log.topics.length < 3) continue;
    if ((log.topics[0] || "").toLowerCase() !== ERC20_TRANSFER_TOPIC) continue;

    const toAddr = "0x" + log.topics[2].slice(-40).toLowerCase();
    if (toAddr !== TREASURY_LOWER) continue;

    const fromAddr = "0x" + log.topics[1].slice(-40).toLowerCase();
    const amountAtomic = BigInt(log.data || "0x0");
    if (!best || amountAtomic > best.amountAtomic) {
      best = {
        from: fromAddr,
        to: TREASURY_ADDRESS,
        tokenSymbol: tokenInfo.symbol,
        tokenAddress: tokenInfo.address,
        amountAtomic,
        amountUsdc: Number(amountAtomic) / 10 ** tokenInfo.decimals,
      };
    }
  }
  return best;
}

export async function verifyOnSingleChain(
  txHash,
  chainCfg,
  minAmountAtomic,
  maxAgeSeconds,
  { rpcCall = defaultRpcCall, minConfirmations = 2 } = {}
) {
  const receipt = await rpcCall(chainCfg.rpcs, "eth_getTransactionReceipt", [txHash], chainCfg.key);
  if (!receipt) {
    return { ok: false, reason: "not_found", chain: chainCfg.key };
  }
  if (receipt.status !== "0x1") {
    return { ok: false, reason: "tx_reverted", chain: chainCfg.key };
  }

  const transfer = extractUsdcTransferToTreasury(receipt, chainCfg);
  if (!transfer) {
    return {
      ok: false,
      reason: "no_usdc_transfer_to_treasury",
      chain: chainCfg.key,
    };
  }
  if (transfer.amountAtomic < minAmountAtomic) {
    return {
      ok: false,
      reason: "insufficient_amount",
      chain: chainCfg.key,
      receivedUsdc: transfer.amountUsdc,
      requiredUsdc: Number(minAmountAtomic) / 1e6,
    };
  }

  const receiptBlock = parseInt(receipt.blockNumber, 16);
  if (!Number.isFinite(receiptBlock)) {
    return { ok: false, reason: "block_timestamp_unavailable", chain: chainCfg.key };
  }

  // Require >= minConfirmations (e.g. 2 confirmations)
  const latestHex = await rpcCall(chainCfg.rpcs, "eth_blockNumber", [], chainCfg.key);
  const latestBlock = parseInt(latestHex, 16);
  if (!Number.isFinite(latestBlock)) {
    return { ok: false, reason: "rpc_error", chain: chainCfg.key, message: "Invalid latest block number" };
  }
  const confirmations = latestBlock - receiptBlock + 1;
  if (confirmations < minConfirmations) {
    return {
      ok: false,
      reason: "insufficient_confirmations",
      chain: chainCfg.key,
      confirmations,
      requiredConfirmations: minConfirmations,
    };
  }

  // Fail-closed block timestamp check
  let block;
  try {
    block = await rpcCall(chainCfg.rpcs, "eth_getBlockByNumber", [receipt.blockNumber, false], chainCfg.key);
  } catch (err) {
    return {
      ok: false,
      reason: "block_timestamp_unavailable",
      chain: chainCfg.key,
      message: err?.message || "Failed to fetch block timestamp",
    };
  }
  if (!block || !block.timestamp) {
    return {
      ok: false,
      reason: "block_timestamp_unavailable",
      chain: chainCfg.key,
      message: "Block timestamp missing from RPC response",
    };
  }

  const blockTimestamp = parseInt(block.timestamp, 16);
  const age = Math.floor(Date.now() / 1000) - blockTimestamp;
  if (maxAgeSeconds && age > maxAgeSeconds) {
    return {
      ok: false,
      reason: "payment_expired",
      chain: chainCfg.key,
      ageSeconds: age,
      maxAgeSeconds,
    };
  }

  return {
    ok: true,
    chain: chainCfg.key,
    chainName: chainCfg.name,
    chainId: chainCfg.chainId,
    txHash,
    explorerUrl: `${chainCfg.explorerTx}${txHash}`,
    blockNumber: receiptBlock,
    confirmations,
    blockTimestamp,
    ...transfer,
    amountAtomic: transfer.amountAtomic.toString(),
  };
}

export async function verifyUsdcPayment({
  txHash,
  chain = "auto",
  minAmountAtomic,
  maxAgeSeconds = 30 * 24 * 3600,
  minConfirmations = 2,
  rpcCall = defaultRpcCall,
}) {
  if (!txHash || !TX_HASH_RE.test(txHash.trim())) {
    return {
      ok: false,
      reason: "invalid_tx_hash",
      message: "Transaction hash must be a valid 66-character 0x EVM hash.",
    };
  }
  const cleanTx = txHash.trim();
  const chainKeys =
    chain && chain !== "auto" && CHAINS[chain]
      ? [chain]
      : ["base", "polygon"];

  const results = await Promise.all(
    chainKeys.map((k) =>
      verifyOnSingleChain(cleanTx, CHAINS[k], minAmountAtomic, maxAgeSeconds, {
        rpcCall,
        minConfirmations,
      }).catch((err) => ({ ok: false, reason: "rpc_error", chain: k, message: err.message }))
    )
  );

  const success = results.find((r) => r.ok);
  if (success) return success;

  const priorityOrder = [
    "insufficient_amount",
    "no_usdc_transfer_to_treasury",
    "tx_reverted",
    "payment_expired",
    "insufficient_confirmations",
    "block_timestamp_unavailable",
    "rpc_error",
  ];
  let specific = null;
  for (const reason of priorityOrder) {
    specific = results.find((r) => r.reason === reason);
    if (specific) break;
  }
  specific = specific || results[0];

  const messages = {
    not_found:
      "Transaction not found on Base or Polygon yet. Wait 2-5 seconds for confirmation and retry.",
    tx_reverted: "Transaction reverted on-chain.",
    no_usdc_transfer_to_treasury: `No official USDC transfer to ${TREASURY_ADDRESS} found in this transaction.`,
    insufficient_amount: `Received ${specific.receivedUsdc ?? 0} USDC, but at least ${specific.requiredUsdc} USDC is required.`,
    payment_expired: "Payment transaction is older than the allowed validity window.",
    insufficient_confirmations: `Waiting for ${specific.requiredConfirmations ?? 2} block confirmations (currently ${specific.confirmations ?? 1}). Retry in a few seconds.`,
    block_timestamp_unavailable: "Unable to verify transaction block timestamp on RPC. Please retry.",
    rpc_error: `Unable to reach blockchain RPC: ${specific.message || "unknown error"}`,
  };

  return {
    ...specific,
    message: messages[specific.reason] || "Payment verification failed.",
  };
}

function normalizePaymentResource(resource, baseUrl = "https://polylens-zeta.vercel.app") {
  const cleanBase = String(baseUrl || "https://polylens-zeta.vercel.app").replace(/\/+$/, "");
  const fullUrl = String(resource || "").startsWith("http")
    ? String(resource)
    : `${cleanBase}${String(resource || "").startsWith("/") ? "" : "/"}${String(resource || "")}`;
  return { cleanBase, fullUrl };
}

function buildBazaarSchema(queryParams = {}) {
  const qpProps = {};
  for (const [key, meta] of Object.entries(queryParams || {})) {
    qpProps[key] =
      meta && typeof meta === "object"
        ? { type: meta.type || "string", description: meta.description || key }
        : { type: "string", description: String(meta || key) };
  }
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    properties: {
      input: {
        type: "object",
        properties: {
          type: { type: "string", const: "http" },
          method: { type: "string", enum: ["GET"] },
          queryParams: { type: "object", properties: qpProps },
        },
        required: ["type", "method"],
      },
      output: { type: "object" },
    },
    required: ["input"],
  };
}

function buildBazaarExtension(queryParams = {}, { includeSchema = true } = {}) {
  const qpInfo = {};
  for (const [key, meta] of Object.entries(queryParams || {})) {
    qpInfo[key] =
      meta && typeof meta === "object"
        ? { type: meta.type || "string", description: meta.description || key }
        : { type: "string", description: String(meta || key) };
  }
  return {
    bazaar: {
      info: {
        input: {
          type: "http",
          method: "GET",
          discoverable: true,
          queryParams: qpInfo,
        },
        output: { type: "json" },
      },
      schema: includeSchema ? buildBazaarSchema(queryParams) : { output: { type: "object" } },
    },
  };
}

export function buildPaymentRequiredResponse({
  resource,
  description,
  priceUsdc,
  priceAtomic,
  queryParams = {},
  baseUrl = "https://polylens-zeta.vercel.app",
}) {
  const { cleanBase, fullUrl } = normalizePaymentResource(resource, baseUrl);
  const iconUrl = `${cleanBase}/og-card.png`;
  const bazaarExt = buildBazaarExtension(queryParams, { includeSchema: false });
  const outputSchema = {
    input: bazaarExt.bazaar.info.input,
    output: { type: "object" },
  };
  return {
    x402Version: 1,
    error: "payment_required",
    resource,
    description,
    priceUsdc,
    payTo: TREASURY_ADDRESS,
    serviceName: "PolyLens",
    iconUrl,
    accepts: [
      {
        scheme: "exact",
        network: "base",
        chainId: CHAINS.base.chainId,
        asset: CHAINS.base.defaultToken,
        symbol: "USDC",
        maxAmountRequired: priceAtomic.toString(),
        payTo: TREASURY_ADDRESS,
        resource: fullUrl,
        description,
        mimeType: "application/json",
        maxTimeoutSeconds: 120,
        extra: { name: "USD Coin", version: "2" },
        outputSchema,
      },
      {
        scheme: "exact",
        network: "polygon",
        chainId: CHAINS.polygon.chainId,
        asset: CHAINS.polygon.defaultToken,
        symbol: "USDC",
        maxAmountRequired: priceAtomic.toString(),
        payTo: TREASURY_ADDRESS,
        resource: fullUrl,
        description,
        mimeType: "application/json",
        maxTimeoutSeconds: 120,
        extra: { name: "USD Coin", version: "2" },
        outputSchema,
      },
      {
        scheme: "exact",
        network: "polygon",
        chainId: CHAINS.polygon.chainId,
        asset: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174",
        symbol: "USDC.e",
        maxAmountRequired: priceAtomic.toString(),
        payTo: TREASURY_ADDRESS,
        resource: fullUrl,
        description,
        mimeType: "application/json",
        maxTimeoutSeconds: 120,
        extra: { name: "USD Coin (PoS)", version: "1" },
        outputSchema,
      },
    ],
    extensions: bazaarExt,
    howToPay: {
      human: `Send ${priceUsdc} USDC on Base or Polygon to ${TREASURY_ADDRESS}, then submit the tx hash.`,
    },
  };
}

export function buildPaymentRequiredHeader({
  resource,
  description,
  priceAtomic,
  queryParams = {},
  baseUrl = "https://polylens-zeta.vercel.app",
}) {
  const { cleanBase, fullUrl } = normalizePaymentResource(resource, baseUrl);
  const v2Payload = {
    x402Version: 2,
    error: "PAYMENT-SIGNATURE or X-Payment-Tx header is required",
    resource: {
      url: fullUrl,
      description,
      mimeType: "application/json",
      serviceName: "PolyLens",
      iconUrl: `${cleanBase}/og-card.png`,
    },
    accepts: [
      {
        scheme: "exact",
        network: "eip155:8453",
        amount: priceAtomic.toString(),
        asset: CHAINS.base.defaultToken,
        payTo: TREASURY_ADDRESS,
        maxTimeoutSeconds: 120,
        extra: { name: "USD Coin", version: "2" },
      },
      {
        scheme: "exact",
        network: "eip155:137",
        amount: priceAtomic.toString(),
        asset: CHAINS.polygon.defaultToken,
        payTo: TREASURY_ADDRESS,
        maxTimeoutSeconds: 120,
        extra: { name: "USD Coin", version: "2" },
      },
    ],
    extensions: buildBazaarExtension(queryParams, { includeSchema: true }),
  };
  return Buffer.from(JSON.stringify(v2Payload), "utf8").toString("base64");
}
