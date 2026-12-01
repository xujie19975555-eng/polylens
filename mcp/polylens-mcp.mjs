#!/usr/bin/env node
import readline from "node:readline";

const API_BASE = (process.env.POLYLENS_API_BASE || "https://polylens-zeta.vercel.app").replace(/\/+$/, "");

const TOOLS = [
  {
    name: "audit_polymarket_wallet",
    description:
      "Audit any Polymarket wallet address (EOA or proxy): returns lifetime PnL, rank, win rate, entry fees burned, unclaimed redeemable balance, and archetype grade.",
    inputSchema: {
      type: "object",
      properties: {
        address: { type: "string", description: "42-character 0x EVM wallet address" },
      },
      required: ["address"],
    },
  },
  {
    name: "get_polymarket_whale_tape",
    description:
      "Fetch live Polymarket high-conviction whale trades above minUsd ($5000, $25000, $50000).",
    inputSchema: {
      type: "object",
      properties: {
        minUsd: { type: "number", description: "Minimum trade size in USD (default 5000)" },
        sort: { type: "string", enum: ["recent", "size"], description: "Sort by recent or size" },
      },
    },
  },
  {
    name: "get_polymarket_tax_preview",
    description:
      "Compute realized gains, losses, and deductible entry fees for a Polymarket wallet for a given tax year (default 2026).",
    inputSchema: {
      type: "object",
      properties: {
        address: { type: "string", description: "42-character 0x EVM wallet address" },
        year: { type: "string", description: "Tax year such as 2026, 2025, or all" },
      },
      required: ["address"],
    },
  },
  {
    name: "preview_polymarket_tax_events",
    description:
      "Read-only preview of Polymarket FIFO realized tax events (sampleEvents, win/loss/reward counts, lockedRows) for 1-5 comma-separated 0x addresses via /api/tax-preview, with direct routing to /tax-export (Koinly, IRS Form 8949, CoinLedger, Awaken, TurboTax TXF) and free /api/tax-sample URLs.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: "object",
      properties: {
        address: {
          type: "string",
          description: "42-character 0x EVM/proxy wallet address, or up to 5 comma-separated 0x addresses for bundle preview",
        },
        year: { type: "string", description: "Tax year such as 2026, 2025, or all (default 2026)" },
      },
      required: ["address"],
    },
  },
  {
    name: "get_hyperliquid_funding_arbs",
    description:
      "Fetch live Hyperliquid perpetual markets ranked by extreme annualized funding-rate APR for delta-neutral funding arbitrage.",
    inputSchema: {
      type: "object",
      properties: {
        minVol: { type: "number", description: "Minimum 24h volume in USD (default 500000)" },
      },
    },
  },
  {
    name: "get_x402_api_manifest",
    description:
      "Return the PolyLens x402 machine-to-machine Base & Polygon USDC payment discovery manifest and paid endpoint pricing.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

async function callApi(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "User-Agent": "PolyLens-MCP/2.0" },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return text;
}

async function executeTool(name, args = {}) {
  switch (name) {
    case "audit_polymarket_wallet":
      return callApi(`/api/wallet?address=${encodeURIComponent(args.address || "")}`);
    case "get_polymarket_whale_tape": {
      const minUsd = Number(args.minUsd || 5000);
      const sort = args.sort === "size" ? "size" : "recent";
      return callApi(`/api/whale-tape?minUsd=${minUsd}&sort=${sort}`);
    }
    case "get_polymarket_tax_preview": {
      const year = encodeURIComponent(args.year || "2026");
      return callApi(`/api/tax-preview?address=${encodeURIComponent(args.address || "")}&year=${year}`);
    }
    case "preview_polymarket_tax_events": {
      const rawAddress = String(args.address || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .join(",");
      if (!rawAddress) {
        throw new Error("address is required (one 0x wallet or up to 5 comma-separated 0x wallets)");
      }
      const year = String(args.year || "2026").trim() || "2026";
      const rawJson = await callApi(
        `/api/tax-preview?address=${encodeURIComponent(rawAddress)}&year=${encodeURIComponent(year)}`
      );
      let preview;
      try {
        preview = JSON.parse(rawJson);
      } catch {
        return rawJson;
      }
      const targetWallet = preview.inputAddress || rawAddress;
      const taxExportUrl = `${API_BASE}/tax-export?w=${encodeURIComponent(targetWallet)}`;
      const priceUsdc = preview.priceUsdc ?? (preview.isBundle ? 29 : 15);
      const lockedRows = Number(preview.lockedRows || 0);
      const totalEvents = Number(preview.totalEventsCount || 0);
      const harvestableLossUsdc = Number(preview.harvestableLossUsdc || 0);
      const harvestableCount = Number(preview.harvestableCount || 0);
      const harvestText =
        harvestableCount > 0
          ? ` Detected ${harvestableCount} underwater open positions (-$${harvestableLossUsdc.toFixed(2)} harvestable tax loss before Dec 31).`
          : "";
      return JSON.stringify(
        {
          ...preview,
          taxExportUrl,
          sampleCsvUrls: {
            koinly: `${API_BASE}/api/tax-sample?format=koinly`,
            form8949: `${API_BASE}/api/tax-sample?format=form8949`,
            coinledger: `${API_BASE}/api/tax-sample?format=coinledger`,
            awaken: `${API_BASE}/api/tax-sample?format=awaken`,
            txf: `${API_BASE}/api/tax-sample?format=txf`,
          },
          supportedFormats: [
            "Koinly CSV",
            "IRS Form 8949 CSV",
            "CoinLedger CSV",
            "Awaken CSV",
            "TurboTax Desktop V042 TXF",
            "Detailed FIFO Ledger CSV",
            "Tax-Loss Harvest Sheet CSV",
            "CPA Summary TXT",
          ],
          routingNote: `Found ${totalEvents} ${year} FIFO tax events (${lockedRows} full rows locked).${harvestText} Inspect free 4-row samples at sampleCsvUrls or unlock all exports (${priceUsdc} USDC) at ${taxExportUrl}`,
        },
        null,
        2
      );
    }
    case "get_hyperliquid_funding_arbs": {
      const minVol = Number(args.minVol || 500000);
      return callApi(`/api/hyperliquid/funding?minVol=${minVol}`);
    }
    case "get_x402_api_manifest":
      return callApi("/.well-known/x402.json");
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }
  const { id, method, params } = req;
  if (method === "notifications/initialized") return;

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "polylens-mcp", version: "2.1.0" },
        },
      });
      return;
    }

    if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      return;
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      const output = await executeTool(toolName, toolArgs);
      send({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: output }],
        },
      });
      return;
    }

    if (id !== undefined) {
      send({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [{ type: "text", text: err?.message || String(err) }],
        },
      });
    }
  }
});
