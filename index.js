import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleApiRequest } from "./src/core/handlers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_BODY_BYTES = 32 * 1024;

function readCappedBody(req, maxBytes = MAX_BODY_BYTES) {
  if (req.body !== undefined && req.body !== null) {
    const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(raw, "utf8") > maxBytes) {
      const err = new Error("Request body exceeds 32KB limit");
      err.statusCode = 413;
      throw err;
    }
    return Promise.resolve(raw);
  }
  if (typeof req.on !== "function") return Promise.resolve("");
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on("data", (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        settled = true;
        const err = new Error("Request body exceeds 32KB limit");
        err.statusCode = 413;
        req.destroy?.();
        reject(err);
        return;
      }
      chunks.push(buf);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

const STATIC_FILES = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
  "/tax-export": { file: "tax-export.html", type: "text/html; charset=utf-8" },
  "/tax-export.html": { file: "tax-export.html", type: "text/html; charset=utf-8" },
  "/tax-export.js": { file: "tax-export.js", type: "application/javascript; charset=utf-8" },
  "/polymarket-tax-csv-koinly": { file: "polymarket-tax-csv-koinly.html", type: "text/html; charset=utf-8" },
  "/polymarket-tax-csv-koinly.html": { file: "polymarket-tax-csv-koinly.html", type: "text/html; charset=utf-8" },
  "/polymarket-form-8949-tax": { file: "polymarket-form-8949-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-form-8949-tax.html": { file: "polymarket-form-8949-tax.html", type: "text/html; charset=utf-8" },
  "/kalshi-vs-polymarket-tax": { file: "kalshi-vs-polymarket-tax.html", type: "text/html; charset=utf-8" },
  "/kalshi-vs-polymarket-tax.html": { file: "kalshi-vs-polymarket-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-tax-loss-harvesting": { file: "polymarket-tax-loss-harvesting.html", type: "text/html; charset=utf-8" },
  "/polymarket-tax-loss-harvesting.html": { file: "polymarket-tax-loss-harvesting.html", type: "text/html; charset=utf-8" },
  "/polymarket-wash-sale-tax": { file: "polymarket-wash-sale-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-wash-sale-tax.html": { file: "polymarket-wash-sale-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-1099-da-faq": { file: "polymarket-1099-da-faq.html", type: "text/html; charset=utf-8" },
  "/polymarket-1099-da-faq.html": { file: "polymarket-1099-da-faq.html", type: "text/html; charset=utf-8" },
  "/polymarket-koinly-missing-purchase-history": { file: "polymarket-koinly-missing-purchase-history.html", type: "text/html; charset=utf-8" },
  "/polymarket-koinly-missing-purchase-history.html": { file: "polymarket-koinly-missing-purchase-history.html", type: "text/html; charset=utf-8" },
  "/polymarket-turbotax-txf": { file: "polymarket-turbotax-txf.html", type: "text/html; charset=utf-8" },
  "/polymarket-turbotax-txf.html": { file: "polymarket-turbotax-txf.html", type: "text/html; charset=utf-8" },
  "/polymarket-coinledger-awaken-tax": { file: "polymarket-coinledger-awaken-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-coinledger-awaken-tax.html": { file: "polymarket-coinledger-awaken-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-cointracker-tax": { file: "polymarket-cointracker-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-cointracker-tax.html": { file: "polymarket-cointracker-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-zenledger-tax": { file: "polymarket-zenledger-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-zenledger-tax.html": { file: "polymarket-zenledger-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-cryptotaxcalculator-tax": { file: "polymarket-cryptotaxcalculator-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-cryptotaxcalculator-tax.html": { file: "polymarket-cryptotaxcalculator-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-taxbit-tax": { file: "polymarket-taxbit-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-taxbit-tax.html": { file: "polymarket-taxbit-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-merge-split-tax": { file: "polymarket-merge-split-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-merge-split-tax.html": { file: "polymarket-merge-split-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-fifo-vs-lifo-tax": { file: "polymarket-fifo-vs-lifo-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-fifo-vs-lifo-tax.html": { file: "polymarket-fifo-vs-lifo-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-proxy-wallet-tax": { file: "polymarket-proxy-wallet-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-proxy-wallet-tax.html": { file: "polymarket-proxy-wallet-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-liquidity-rewards-tax": { file: "polymarket-liquidity-rewards-tax.html", type: "text/html; charset=utf-8" },
  "/polymarket-liquidity-rewards-tax.html": { file: "polymarket-liquidity-rewards-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-perps-tax": { file: "hyperliquid-perps-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-perps-tax.html": { file: "hyperliquid-perps-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-funding-tax": { file: "hyperliquid-funding-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-funding-tax.html": { file: "hyperliquid-funding-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-tax-loss-harvesting": { file: "hyperliquid-tax-loss-harvesting.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-tax-loss-harvesting.html": { file: "hyperliquid-tax-loss-harvesting.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-form-8949-tax": { file: "hyperliquid-form-8949-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-form-8949-tax.html": { file: "hyperliquid-form-8949-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-koinly-awaken-tax": { file: "hyperliquid-koinly-awaken-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-koinly-awaken-tax.html": { file: "hyperliquid-koinly-awaken-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-turbotax-txf": { file: "hyperliquid-turbotax-txf.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-turbotax-txf.html": { file: "hyperliquid-turbotax-txf.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-fee-deduction-tax": { file: "hyperliquid-fee-deduction-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-fee-deduction-tax.html": { file: "hyperliquid-fee-deduction-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-subaccounts-vaults-tax": { file: "hyperliquid-subaccounts-vaults-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-subaccounts-vaults-tax.html": { file: "hyperliquid-subaccounts-vaults-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-vs-cex-perps-tax": { file: "hyperliquid-vs-cex-perps-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-vs-cex-perps-tax.html": { file: "hyperliquid-vs-cex-perps-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-spot-vs-perps-tax": { file: "hyperliquid-spot-vs-perps-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-spot-vs-perps-tax.html": { file: "hyperliquid-spot-vs-perps-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-liquidations-tax": { file: "hyperliquid-liquidations-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-liquidations-tax.html": { file: "hyperliquid-liquidations-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-hype-staking-rewards-tax": { file: "hyperliquid-hype-staking-rewards-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-hype-staking-rewards-tax.html": { file: "hyperliquid-hype-staking-rewards-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-bridge-arb-deposits-tax": { file: "hyperliquid-bridge-arb-deposits-tax.html", type: "text/html; charset=utf-8" },
  "/hyperliquid-bridge-arb-deposits-tax.html": { file: "hyperliquid-bridge-arb-deposits-tax.html", type: "text/html; charset=utf-8" },
  "/style.css": { file: "style.css", type: "text/css; charset=utf-8" },
  "/client.js": { file: "client.js", type: "application/javascript; charset=utf-8" },
  "/builder-trade.js": { file: "builder-trade.js", type: "application/javascript; charset=utf-8" },
  "/og-card.png": { file: "og-card.png", type: "image/png" },
  "/robots.txt": { file: "robots.txt", type: "text/plain; charset=utf-8" },
  "/sitemap.xml": { file: "sitemap.xml", type: "application/xml; charset=utf-8" },
  "/llms.txt": { file: "llms.txt", type: "text/plain; charset=utf-8" },
};

export default async function handler(req, res) {
  const host = req.headers.host || "localhost";
  const url = new URL(req.url || "/", `https://${host}`);

  if (url.pathname.startsWith("/api/") || url.pathname === "/.well-known/x402.json") {
    const method = (req.method || "GET").toUpperCase();
    let body = "";
    if (method !== "GET" && method !== "HEAD") {
      try {
        body = await readCappedBody(req, MAX_BODY_BYTES);
      } catch (err) {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.statusCode = err.statusCode || 400;
        res.end(JSON.stringify({ error: err.message || "Invalid request body" }));
        return;
      }
    }
    const result = await handleApiRequest({
      pathname: url.pathname,
      searchParams: url.searchParams,
      method,
      headers: req.headers || {},
      body,
    });
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }
    res.statusCode = result.status;
    res.end(result.body);
    return;
  }

  const entry = STATIC_FILES[url.pathname];
  if (entry) {
    const content = fs.readFileSync(path.join(PUBLIC_DIR, entry.file));
    res.setHeader("Content-Type", entry.type);
    res.statusCode = 200;
    res.end(content);
    return;
  }

  res.statusCode = 404;
  res.end("Not found");
}
