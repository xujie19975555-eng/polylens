# PolyLens Changelog

## 2027-01-02 — v3.9.1 Hyperliquid Arbitrum USDC Bridge Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-bridge-arb-deposits-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-bridge-arb-deposits-tax` explaining why Arbitrum-to-Hyperliquid L1 USDC bridge deposits and withdrawals are non-taxable self-transfers, how to fix Koinly and CoinLedger missing-purchase-history / phantom-gain warnings by tagging bridge flows as internal transfers, how Arbitrum ETH gas and the `$1` USDC Hyperliquid withdrawal fee are treated, and why realized perpetual `closedPnl` (`netPnlUsdc = closedPnl - feeUsdc`) and hourly `userFunding` remain the taxable L1 events exported cleanly into IRS Form 8949, TurboTax Desktop `V042` `.TXF` (`N711`), Koinly (`realized gain` / `reward` / `cost`), Awaken (`close_position` / `funding_payment`), and CoinLedger (`Income` / `Investment Loss`), with sample links (`/api/hl-tax-sample?format=form8949|txf|koinly|awaken|coinledger`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-bridge-arb-deposits-tax` across all 13 existing Hyperliquid page footers (`public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, `public/hyperliquid-tax-loss-harvesting.html`, `public/hyperliquid-form-8949-tax.html`, `public/hyperliquid-koinly-awaken-tax.html`, `public/hyperliquid-turbotax-txf.html`, `public/hyperliquid-fee-deduction-tax.html`, `public/hyperliquid-subaccounts-vaults-tax.html`, `public/hyperliquid-vs-cex-perps-tax.html`, `public/hyperliquid-spot-vs-perps-tax.html`, `public/hyperliquid-liquidations-tax.html`, and `public/hyperliquid-hype-staking-rewards-tax.html`).
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-bridge-arb-deposits-tax.html` (`92/92` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2027-01-02.md`, `ops/drafts/2027-01-02.md`):**
  - Shipped commit `0115c8d` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-bridge-arb-deposits-tax` (`200`).
  - Marked `hyperliquid-bridge-arb-deposits-tax-seo` as `done` and added `hyperliquid-cross-vs-isolated-margin-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2027-01-01 — v3.9.0 Hyperliquid HYPE Staking Rewards Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-hype-staking-rewards-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-hype-staking-rewards-tax` explaining how Hyperliquid L1 HYPE validator staking rewards (ordinary income at USD fair market value under IRS Rev. Rul. 2023-14, establishing spot HYPE cost basis for later disposals) and non-taxable validator delegate/unstake movements are reported separately from perpetuals `closedPnl` (`netPnlUsdc = closedPnl - feeUsdc`) and hourly `userFunding`, and export cleanly into IRS Form 8949, TurboTax Desktop `V042` `.TXF` (`N711`), Koinly (`realized gain` / `reward` / `cost`), Awaken (`close_position` / `funding_payment`), and CoinLedger (`Income` / `Investment Loss`), with sample links (`/api/hl-tax-sample?format=form8949|txf|koinly|awaken|coinledger`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-hype-staking-rewards-tax` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, `public/hyperliquid-tax-loss-harvesting.html`, `public/hyperliquid-form-8949-tax.html`, `public/hyperliquid-koinly-awaken-tax.html`, `public/hyperliquid-turbotax-txf.html`, `public/hyperliquid-fee-deduction-tax.html`, `public/hyperliquid-subaccounts-vaults-tax.html`, `public/hyperliquid-vs-cex-perps-tax.html`, `public/hyperliquid-spot-vs-perps-tax.html`, and `public/hyperliquid-liquidations-tax.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-hype-staking-rewards-tax.html` (`91/91` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2027-01-01.md`, `ops/drafts/2027-01-01.md`):**
  - Shipped commit `47aa226` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-hype-staking-rewards-tax` (`200`).
  - Marked `hyperliquid-hype-staking-rewards-tax-seo` as `done` and added `hyperliquid-hyperevm-transfers-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned 3 opaque grounding redirect summaries with 0 verifiable post IDs and 1 `GenerateContent` empty summary error (stopped discovery without retrying; `Q&A Queue: None today.`).

## 2026-12-31 — v3.8.9 Hyperliquid Liquidations Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-liquidations-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-liquidations-tax` explaining how forced Hyperliquid perpetual liquidation fills settle negative `closedPnl` and deductible USDC execution fees (`netPnlUsdc = closedPnl - feeUsdc`) on `userFillsByTime` alongside prior hourly `userFunding`, and export cleanly into IRS Form 8949 (`Proceeds = $0.00`, `Cost Basis = |netPnlUsdc|`), TurboTax Desktop `V042` `.TXF` (`N711`), Koinly (`realized gain` with negative USDC), Awaken (`close_position` with itemized `Fee`), and CoinLedger (`Investment Loss`), with sample links (`/api/hl-tax-sample?format=form8949|txf|koinly|awaken|coinledger`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-liquidations-tax` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, `public/hyperliquid-tax-loss-harvesting.html`, `public/hyperliquid-form-8949-tax.html`, `public/hyperliquid-koinly-awaken-tax.html`, `public/hyperliquid-turbotax-txf.html`, `public/hyperliquid-fee-deduction-tax.html`, `public/hyperliquid-subaccounts-vaults-tax.html`, `public/hyperliquid-vs-cex-perps-tax.html`, and `public/hyperliquid-spot-vs-perps-tax.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-liquidations-tax.html` (`90/90` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-31.md`, `ops/drafts/2026-12-31.md`):**
  - Shipped commit `08e3d5f` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-liquidations-tax` (`200`).
  - Marked `hyperliquid-liquidations-tax-seo` as `done` and added `hyperliquid-twap-bot-fills-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-30 — v3.8.8 Hyperliquid Spot vs. Perps Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-spot-vs-perps-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-spot-vs-perps-tax` explaining how Hyperliquid L1 perpetuals (`userFillsByTime` non-zero `closedPnl` net of USDC fees + hourly `userFunding`) differ from Hyperliquid L1 spot token FIFO cost-basis disposals (HYPE/USDC, PURR/USDC, `closedPnl = 0`, Short-Term vs. Long-Term holding periods) and how to avoid double-counting internal spot-to-perp USDC transfers across Form 8949, Awaken (`close_position` / `funding_payment`), Koinly (`realized gain` / `reward` / `cost`), CoinLedger (`Income` / `Investment Loss`), and TurboTax Desktop `V042` `.TXF` (`N711`), with sample links (`/api/hl-tax-sample?format=form8949|awaken|koinly|txf`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-spot-vs-perps-tax` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, `public/hyperliquid-tax-loss-harvesting.html`, `public/hyperliquid-form-8949-tax.html`, `public/hyperliquid-koinly-awaken-tax.html`, `public/hyperliquid-turbotax-txf.html`, `public/hyperliquid-fee-deduction-tax.html`, `public/hyperliquid-subaccounts-vaults-tax.html`, and `public/hyperliquid-vs-cex-perps-tax.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-spot-vs-perps-tax.html` (`89/89` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-30.md`, `ops/drafts/2026-12-30.md`):**
  - Shipped commit `55883dc` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-spot-vs-perps-tax` (`200`).
  - Marked `hyperliquid-spot-vs-perps-tax-seo` as `done` and added `hyperliquid-vault-depositor-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-29 — v3.8.7 Hyperliquid vs. CEX Perps Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-vs-cex-perps-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-vs-cex-perps-tax` comparing Hyperliquid L1 self-custody reporting (`userFillsByTime`, hourly `userFunding`, `closedPnl` net of USDC fees, and 5-wallet subaccount/vault merging) against centralized exchange (CEX) Form 1099s, 90-day API lookback caps, and CSV gaps, covering IRS Form 8949, Awaken (`close_position` / `funding_payment`), Koinly (`realized gain` / `reward` / `cost`), CoinLedger (`Income` / `Investment Loss`), and TurboTax Desktop `V042` `.TXF` (`N711`) with sample links (`/api/hl-tax-sample?format=form8949|awaken|koinly|txf`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-vs-cex-perps-tax` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, `public/hyperliquid-tax-loss-harvesting.html`, `public/hyperliquid-form-8949-tax.html`, `public/hyperliquid-koinly-awaken-tax.html`, `public/hyperliquid-turbotax-txf.html`, `public/hyperliquid-fee-deduction-tax.html`, and `public/hyperliquid-subaccounts-vaults-tax.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-vs-cex-perps-tax.html` (`88/88` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-29.md`, `ops/drafts/2026-12-29.md`):**
  - Shipped commit `5be6643` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-vs-cex-perps-tax` (`200`).
  - Marked `hyperliquid-vs-cex-perps-tax-seo` as `done` and added `hyperliquid-hype-airdrop-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-28 — v3.8.6 Hyperliquid Subaccounts & Vaults Multi-Wallet Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-subaccounts-vaults-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-subaccounts-vaults-tax` explaining why Hyperliquid L1 main wallets, subaccounts, and vault addresses settle `userFillsByTime`, hourly `userFunding`, and `clearinghouseState` separately under distinct `0x` addresses, and how PolyLens deduplicates and merges up to 5 comma-separated addresses concurrently into one chronological 2026 ledger (`15 USDC` single wallet / `29 USDC` 2–5 wallet bundle) across Form 8949, TurboTax `V042` `.TXF`, Koinly, Awaken, CoinLedger, Accountant CSV, Harvest CSV, and `CPA Summary TXT` with sample links (`/api/hl-tax-sample?format=form8949|awaken|koinly|txf`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-subaccounts-vaults-tax` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, `public/hyperliquid-tax-loss-harvesting.html`, `public/hyperliquid-form-8949-tax.html`, `public/hyperliquid-koinly-awaken-tax.html`, `public/hyperliquid-turbotax-txf.html`, and `public/hyperliquid-fee-deduction-tax.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-subaccounts-vaults-tax.html` (`87/87` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-28.md`, `ops/drafts/2026-12-28.md`):**
  - Shipped commit `d0d1659` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-subaccounts-vaults-tax` (`200`).
  - Marked `hyperliquid-subaccounts-vaults-tax-seo` as `done` and added `hyperliquid-builder-codes-referral-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-27 — v3.8.5 Hyperliquid Fee Deduction Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-fee-deduction-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-fee-deduction-tax` explaining how Hyperliquid `userFillsByTime` perp execution and builder fees (`fee` when `feeToken="USDC"`) reduce taxable proceeds and increase deductible losses (`netPnlUsdc = closedPnl - feeUsdc`) across IRS Form 8949, TurboTax `V042` `.TXF` (`N711`), Koinly (`Label=realized gain`), Awaken (`Tag=close_position`, itemized `Fee`), CoinLedger (`Type=Income` / `Investment Loss`), and Accountant Detailed CSV, while reporting all-fill entry + closing USDC fees in `totalFeesUsdc` and `CPA Summary TXT` without double-counting, with sample links (`/api/hl-tax-sample?format=form8949|awaken|koinly|txf`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-fee-deduction-tax` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, `public/hyperliquid-tax-loss-harvesting.html`, `public/hyperliquid-form-8949-tax.html`, `public/hyperliquid-koinly-awaken-tax.html`, and `public/hyperliquid-turbotax-txf.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-fee-deduction-tax.html` (`86/86` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-27.md`, `ops/drafts/2026-12-27.md`):**
  - Shipped commit `ff485aa` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-fee-deduction-tax` (`200`).
  - Marked `hyperliquid-fee-deduction-tax-seo` as `done` and added `hyperliquid-bridge-arb-deposits-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-26 — v3.8.4 Hyperliquid TurboTax TXF & CoinLedger Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-turbotax-txf.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-turbotax-txf` explaining Hyperliquid `userFillsByTime` `PERP_CLOSE` serialization into TurboTax Desktop `V042` `.TXF` (`N711` short-term vs standard `N713` long-term, `APolyLens-HL`, `netPnlUsdc = closedPnl - feeUsdc`) and CoinLedger Universal CSV (`Type=Income`, `Type=Investment Loss`, `Exchange/Wallet=Hyperliquid`, `MM/DD/YYYY HH:MM:SS` UTC) including hourly `userFunding`, with sample links (`/api/hl-tax-sample?format=txf|coinledger|form8949`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-turbotax-txf` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, `public/hyperliquid-tax-loss-harvesting.html`, `public/hyperliquid-form-8949-tax.html`, and `public/hyperliquid-koinly-awaken-tax.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-turbotax-txf.html` (`85/85` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-26.md`, `ops/drafts/2026-12-26.md`):**
  - Shipped commit `95eb94e` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-turbotax-txf` (`200`).
  - Marked `hyperliquid-turbotax-txf-seo` as `done` and added `hyperliquid-hype-staking-rewards-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-24 — v3.8.3 Hyperliquid Koinly & Awaken Tax CSV SEO Guide
- **New SEO Guide (`public/hyperliquid-koinly-awaken-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-koinly-awaken-tax` explaining Hyperliquid `userFillsByTime` `PERP_CLOSE` and hourly `userFunding` mapping across Koinly (`Label=realized gain`, `Label=reward`, `Label=cost`, `YYYY-MM-DD HH:MM:SS UTC`) and Awaken Tax (`Tag=close_position`, `Tag=funding_payment`, `MM/DD/YYYY HH:MM:SS UTC`), with USDC fee deduction (`netPnlUsdc = closedPnl - feeUsdc`), sample links (`/api/hl-tax-sample?format=koinly|awaken|form8949`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-koinly-awaken-tax` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, `public/hyperliquid-tax-loss-harvesting.html`, and `public/hyperliquid-form-8949-tax.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-koinly-awaken-tax.html` (`84/84` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-24.md`, `ops/drafts/2026-12-24.md`):**
  - Shipped commit `9b5218c` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-koinly-awaken-tax` (`200`).
  - Marked `hyperliquid-koinly-awaken-tax-seo` as `done` and added `hyperliquid-liquidations-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-23 — v3.8.2 Hyperliquid Form 8949 & Schedule D Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-form-8949-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-form-8949-tax` explaining how Hyperliquid `userFillsByTime` `PERP_CLOSE` events map onto IRS Form 8949 & Schedule D Part I (`Proceeds = netPnlUsdc`, `Cost or Other Basis = 0.00` for winning closes; `Proceeds = 0.00`, `Cost or Other Basis = |netPnlUsdc|` for losing closes, `Term = Short-Term`, net of USDC fees via `netPnlUsdc = closedPnl - feeUsdc`), and why hourly `userFunding` settlements stay excluded from Form 8949 / TurboTax V042 `N711` TXF while isolated in `netFundingUsdc`, `CPA Summary TXT`, `Accountant CSV`, Awaken (`funding_payment`), Koinly (`reward`/`cost`), and CoinLedger (`Income`/`Investment Loss`), with sample links (`/api/hl-tax-sample?format=form8949|txf|koinly`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-form-8949-tax` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, `public/hyperliquid-funding-tax.html`, and `public/hyperliquid-tax-loss-harvesting.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, Hyperliquid cluster footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-form-8949-tax.html` (`83/83` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-23.md`, `ops/drafts/2026-12-23.md`):**
  - Shipped commit `6088909` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-form-8949-tax` (`200`).
  - Marked `hyperliquid-form-8949-tax-seo` as `done` and added `hyperliquid-spot-vs-perps-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-22 — v3.8.1 Hyperliquid Tax-Loss Harvesting SEO Guide
- **New SEO Guide (`public/hyperliquid-tax-loss-harvesting.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-tax-loss-harvesting` explaining how Hyperliquid `clearinghouseState` `assetPositions` (`unrealizedPnl < -0.01`) are flagged in `Harvest CSV`, why underwater perpetual positions must be closed on-chain before December 31 (23:59:59 UTC) to offset 2026 realized gains, and how closed losses (`netPnlUsdc = closedPnl - feeUsdc`) export across IRS Form 8949 (`Proceeds = $0.00`, `Cost or Other Basis = |netPnlUsdc|`), TurboTax V042 TXF (`N711`), Awaken Tax (`Tag=close_position`), Koinly (`Label=realized gain`), and CoinLedger (`Type=Investment Loss`), with sample links (`/api/hl-tax-sample?format=harvest|form8949|txf|awaken|koinly|coinledger`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-tax-loss-harvesting` in `public/hyperliquid-tax-export.html`, `public/hyperliquid-perps-tax.html`, and `public/hyperliquid-funding-tax.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-tax-loss-harvesting.html` (`82/82` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-22.md`, `ops/drafts/2026-12-22.md`):**
  - Shipped commit `8829ad0` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, exit 0) and `GET /hyperliquid-tax-loss-harvesting` (`200`).
  - Marked `hyperliquid-tax-loss-harvesting-seo` as `done` and added `hyperliquid-vs-cex-perps-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-19 — v3.8.0 Hyperliquid Hourly Funding Rate Tax SEO Guide
- **New SEO Guide (`public/hyperliquid-funding-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-funding-tax` explaining how Hyperliquid hourly `userFunding` settlements (positive `Funding Received` vs negative `Funding Paid`) stay separate from `userFillsByTime` `PERP_CLOSE` trade PnL and map across Awaken Tax CSV (`Tag=funding_payment`), Koinly CSV (`Label=reward` / `Label=cost`), CoinLedger CSV (`Type=Income` / `Type=Investment Loss`), Accountant CSV (`Event Type=FUNDING`), and `CPA Summary TXT` (`netFundingUsdc`) while staying excluded from IRS Form 8949 / TurboTax `N711` capital disposals, with sample CSV links (`/api/hl-tax-sample?format=awaken|koinly|coinledger`), `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Cross-linked `/hyperliquid-funding-tax` in `public/hyperliquid-perps-tax.html` and `public/hyperliquid-tax-export.html` footers.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added route, `vercel.json` rewrite, `sitemap.xml`, `llms.txt`, footer cross-link, and `FAQPage` JSON-LD assertions for `public/hyperliquid-funding-tax.html` (`81/81` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-19.md`, `ops/drafts/2026-12-19.md`):**
  - Shipped commit `6bb1da7` to `origin main`, verified `verify-live.mjs` (`30/30` passed, exit 0) and `GET /hyperliquid-funding-tax` (`200`).
  - Marked `hyperliquid-funding-tax-seo` as `done` and added `hyperliquid-subaccounts-vaults-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-18 — v3.7.9 Polymarket Liquidity Rewards Tax SEO Guide & Cluster Cross-Links
- **New SEO Guide (`public/polymarket-liquidity-rewards-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/polymarket-liquidity-rewards-tax` explaining why Polymarket USDC liquidity rewards (`REWARD`) and maker/taker rebates (`MAKER_REBATE`, `TAKER_REBATE`) are separated as ordinary income (`rewardsIncomeUsdc`) rather than IRS Form 8949 / Schedule D capital gains, how PolyLens excludes them from `buildForm8949Csv` and `buildTurboTaxTxf` while mapping them to platform income tags across Koinly (`Label=reward`), CoinTracker (`Tag=payment`), ZenLedger (`Type=Staking Reward`), CryptoTaxCalculator (`Type=income`), TaxBit (`Transaction Type=Income`), and Awaken (`Tag=funding_payment`), with sample CSV links, `/tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Wired `/polymarket-liquidity-rewards-tax` into unified `nav.footer-links` across `/tax-export` and all 17 Polymarket tax SEO guides, plus `GET /polymarket-liquidity-rewards-tax` in `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Expanded SEO cluster footer cross-link coverage to all 18 cluster pages, updated `verify-live.mjs` spec count assertions (`30` specs), and added dedicated route/sitemap/llms/`FAQPage` JSON-LD validation for `public/polymarket-liquidity-rewards-tax.html` (`80/80` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-18.md`, `ops/drafts/2026-12-18.md`):**
  - Shipped commits `af7681a` and `b1d68c8` to `origin main`, verified `verify-live.mjs --expect-head` (`30/30` passed, including `GET /polymarket-liquidity-rewards-tax` `200`, `260ms`).
  - Marked `polymarket-liquidity-rewards-tax-seo` as `done` and added `hyperliquid-fee-deduction-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-17 — v3.7.8 Polymarket Proxy Wallet Tax SEO Guide & Cluster Cross-Links
- **New SEO Guide (`public/polymarket-proxy-wallet-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/polymarket-proxy-wallet-tax` explaining why Polymarket trades execute on Polygon Gnosis Safe or Magic / Turnkey proxy contracts instead of the raw EOA, how to locate proxy addresses (automatic PolyLens `proxyWallet` resolution via Gamma `/public-profile`, Polymarket Deposit/Profile panel, Polygonscan `USDC.e` funding trace), and how PolyLens merges up to 5 comma-separated proxy/EOA addresses chronologically into one 2026 FIFO ledger with shared-proxy deduplication, sample CSV links, `/tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Wired `/polymarket-proxy-wallet-tax` into unified `nav.footer-links` across `/tax-export` and all 16 Polymarket tax SEO guides, plus `GET /polymarket-proxy-wallet-tax` in `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Expanded SEO cluster footer cross-link coverage to all 17 cluster pages, updated `verify-live.mjs` spec count assertions (`29` specs), and added dedicated route/sitemap/llms/`FAQPage` JSON-LD validation for `public/polymarket-proxy-wallet-tax.html` (`79/79` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-17.md`, `ops/drafts/2026-12-17.md`):**
  - Shipped commit `46ef335` to `origin main`, verified `verify-live.mjs --expect-head` (`29/29` passed, including `GET /polymarket-proxy-wallet-tax` `200`, `269ms`).
  - Marked `polymarket-proxy-wallet-tax-seo` as `done` and added `hyperliquid-turbotax-txf-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-16 — v3.7.7 Polymarket TaxBit Custom CSV SEO Guide & Cluster Cross-Links
- **New SEO Guide (`public/polymarket-taxbit-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/polymarket-taxbit-tax` explaining TaxBit's 12-column Custom CSV mapping (`Date and Time,Transaction Type,Sent Quantity,Sent Currency,Sending Source,Received Quantity,Received Currency,Receiving Destination,Fee,Fee Currency,Exchange Transaction ID,Blockchain Transaction Hash`), `YYYY-MM-DDTHH:MM:SSZ` ISO-8601 UTC timestamps, `Transaction Type=Expense` `$0.00` losing settlement write-offs, `Transaction Type=Income` liquidity reward separation, sample CSV download (`/api/tax-sample?format=taxbit`), `/tax-export` CTA, and `FAQPage` JSON-LD schema.
  - Wired `/polymarket-taxbit-tax` into unified `nav.footer-links` across `/tax-export` and all 15 Polymarket tax SEO guides, plus `GET /polymarket-taxbit-tax` in `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Expanded SEO cluster footer cross-link coverage to all 16 cluster pages, updated `verify-live.mjs` spec count assertions (`28` specs), and added dedicated route/sitemap/llms/`FAQPage` JSON-LD validation for `public/polymarket-taxbit-tax.html` (`78/78` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-16.md`, `ops/drafts/2026-12-16.md`):**
  - Shipped commit `5024ff9` to `origin main`, verified `verify-live.mjs --expect-head` (`28/28` passed, including `GET /polymarket-taxbit-tax` `200`, `262ms`).
  - Marked `polymarket-taxbit-tax-seo` as `done` and added `hyperliquid-koinly-awaken-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-15 — v3.7.6 Polymarket CryptoTaxCalculator (Summ) CSV SEO Guide & Cluster Cross-Links
- **New SEO Guide (`public/polymarket-cryptotaxcalculator-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/polymarket-cryptotaxcalculator-tax` explaining CryptoTaxCalculator (Summ) 13-column Generic CSV mapping (`Timestamp (UTC),Type,Base Currency,Base Amount,Quote Currency,Quote Amount,Fee Currency,Fee Amount,From,To,Blockchain,ID,Description`), `YYYY-MM-DD HH:MM:SS` UTC timestamps, `Type=lost` `$0.00` losing CTF redemption write-offs, `Type=income` liquidity reward separation, sample CSV download (`/api/tax-sample?format=cryptotaxcalculator`), `/tax-export` CTA, and `FAQPage` JSON-LD schema.
  - Wired `/polymarket-cryptotaxcalculator-tax` into unified `nav.footer-links` across `/tax-export` and all 14 Polymarket tax SEO guides, plus `GET /polymarket-cryptotaxcalculator-tax` in `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Expanded SEO cluster footer cross-link coverage to all 15 cluster pages, updated `verify-live.mjs` spec count assertions (`27` specs), and added dedicated route/sitemap/llms/`FAQPage` JSON-LD validation for `public/polymarket-cryptotaxcalculator-tax.html` (`77/77` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-15.md`, `ops/drafts/2026-12-15.md`):**
  - Shipped commit `4608410` to `origin main`, verified `verify-live.mjs --expect-head` (`27/27` passed, including `GET /polymarket-cryptotaxcalculator-tax` `200`, `294ms`).
  - Marked `polymarket-cryptotaxcalculator-tax-seo` as `done` and added `hyperliquid-form-8949-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-14 — v3.7.5 Polymarket ZenLedger CSV SEO Guide & Cluster Cross-Links
- **New SEO Guide (`public/polymarket-zenledger-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/polymarket-zenledger-tax` explaining ZenLedger's 10-column Custom CSV mapping (`Timestamp,Type,In Amount,In Currency,Out Amount,Out Currency,Fee Amount,Fee Currency,Exchange,US-Based`), `YYYY-MM-DD HH:MM:SS` UTC timestamps, `Type=Lost` `$0.00` losing CTF redemption write-offs, `Type=Staking Reward` liquidity reward separation, sample CSV download (`/api/tax-sample?format=zenledger`), `/tax-export` CTA, and `FAQPage` JSON-LD schema.
  - Wired `/polymarket-zenledger-tax` into unified `nav.footer-links` across `/tax-export` and all 13 Polymarket tax SEO guides, plus `GET /polymarket-zenledger-tax` in `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Expanded SEO cluster footer cross-link coverage to all 14 cluster pages, updated `verify-live.mjs` spec count assertions (`26` specs), and added dedicated route/sitemap/llms/`FAQPage` JSON-LD validation for `public/polymarket-zenledger-tax.html` (`76/76` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-14.md`, `ops/drafts/2026-12-14.md`):**
  - Shipped commit `51ff8a7` to `origin main`, verified `verify-live.mjs --expect-head` (`26/26` passed, including `GET /polymarket-zenledger-tax` `200`, `259ms`).
  - Marked `polymarket-zenledger-tax-seo` as `done` and added `hyperliquid-tax-loss-harvesting-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-13 — v3.7.4 Hyperliquid Perps Tax SEO Guide & Live Verification
- **New SEO Guide (`public/hyperliquid-perps-tax.html`, `public/hyperliquid-tax-export.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/hyperliquid-perps-tax` explaining Hyperliquid 2026 perpetuals realized PnL (`userFillsByTime` closing fills minus USDC fees), hourly `userFunding` mapping across Awaken (`close_position` / `funding_payment`), Koinly (`realized gain` / `reward` / `cost`), CoinLedger (`Income` / `Investment Loss`), and IRS Form 8949 / TurboTax V042 TXF (`N711` Short-Term), plus pre-Dec 31 `clearinghouseState` loss-harvesting, `/api/hl-tax-sample` links, `/hyperliquid-tax-export` CTAs, and `FAQPage` JSON-LD schema.
  - Added `/hyperliquid-perps-tax` link to `public/hyperliquid-tax-export.html` footer and added `GET /hyperliquid-perps-tax` to `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Updated `verify-live.mjs` spec count assertions (`25` specs) and added route, sitemap, `llms.txt`, `/hyperliquid-tax-export` cross-link, and `FAQPage` JSON-LD validation for `public/hyperliquid-perps-tax.html` (`75/75` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-13.md`, `ops/drafts/2026-12-13.md`):**
  - Shipped commit `f7e5db9` to `origin main`, verified `verify-live.mjs --expect-head` (`25/25` passed, including `GET /hyperliquid-perps-tax` `200`, `252ms`).
  - Marked `hyperliquid-perps-tax-seo` as `done` and added `hyperliquid-funding-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned 1 search error (`r/Polymarket`, stopped without retry) and 3 opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-12 — v3.7.3 Polymarket CoinTracker CSV SEO Guide & Cluster Cross-Links
- **New SEO Guide (`public/polymarket-cointracker-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/polymarket-cointracker-tax` explaining CoinTracker's 8-column Transaction History CSV mapping (`Date,Received Quantity,Received Currency,Sent Quantity,Sent Currency,Fee Amount,Fee Currency,Tag`), `MM/DD/YYYY HH:MM:SS` UTC timestamps, `Tag=lost` `$0.00` losing CTF redemption write-offs, `Tag=payment` liquidity reward separation, sample CSV download (`/api/tax-sample?format=cointracker`), `/tax-export` CTA, and `FAQPage` JSON-LD schema.
  - Wired `/polymarket-cointracker-tax` into unified `nav.footer-links` across `/tax-export` and all 12 existing tax SEO guides, plus `GET /polymarket-cointracker-tax` in `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Expanded SEO cluster footer cross-link coverage to all 13 cluster pages, updated `verify-live.mjs` spec count assertions (`24` specs), and added dedicated route/sitemap/llms/`FAQPage` JSON-LD validation for `public/polymarket-cointracker-tax.html` (`74/74` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-12.md`, `ops/drafts/2026-12-12.md`):**
  - Shipped commit `0f225aa` to `origin main`, verified `verify-live.mjs --expect-head` (`24/24` passed, including `GET /polymarket-cointracker-tax` `200`, `256ms`).
  - Marked `polymarket-cointracker-tax-seo` as `done` and added `polymarket-liquidity-rewards-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-11 — v3.7.2 TaxBit Custom CSV Export & Sample Endpoint
- **TaxBit CSV Engine (`src/core/tax-fifo.js`, `src/core/handlers.js`, `src/core/x402-data.js`):**
  - Exported `buildTaxBitCsv(events)` emitting TaxBit's 12-column Custom CSV (`Date and Time,Transaction Type,Sent Quantity,Sent Currency,Sending Source,Received Quantity,Received Currency,Receiving Destination,Fee,Fee Currency,Exchange Transaction ID,Blockchain Transaction Hash`) with ISO-8601 UTC timestamps (`YYYY-MM-DDTHH:MM:SSZ`), `Income` for ordinary rewards/rebates, `Expense` preserving `$0` losing redemptions, `Transfer In` fallback for missing basis, and `Trade` for normal disposals.
  - Exposed `taxbitCsv` in `buildFifoTaxReport(..., { full: true })` and `/api/tax-export`, added zero-network `GET /api/tax-sample?format=taxbit` (`polylens-sample-taxbit.csv`), and updated `/api/health` and `x402-data.js` manifest descriptions.
- **Tax Export UI, Ops & Tests (`public/tax-export.html`, `public/tax-export.js`, `tests/v3-security-tax.test.mjs`):**
  - Added `Sample TaxBit CSV` link and unlocked `#tax-download-taxbit-btn` (`polylens-taxbit-<year>-<suffix>.csv`), plus offline unit tests covering ISO UTC timestamps, `Income`/`Expense`/`Transfer In`/`Trade` rows, `/api/tax-sample?format=taxbit`, `/api/tax-export`, and UI wiring (`73/73` tests passing).
  - Restored `com.polylens.tgbot` LaunchAgent (`pid=8563`) after host restart.
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-11.md`, `ops/drafts/2026-12-11.md`):**
  - Shipped commit `1672f64` to `origin main`, verified `verify-live.mjs --expect-head` (`23/23` passed) and live `GET /api/tax-sample?format=taxbit` (`200`).
  - Marked `taxbit-csv-export` as `done` and added `polymarket-proxy-wallet-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-10 — v3.7.1 Polymarket FIFO vs. LIFO Cost-Basis SEO Guide
- **New SEO Guide (`public/polymarket-fifo-vs-lifo-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/polymarket-fifo-vs-lifo-tax` comparing IRS default FIFO vs. Specific Identification / LIFO / HIFO record-keeping for Polymarket ERC-1155 outcome tokens (`26 CFR § 1.1012-1(j)` / Rev. Proc. 2024-28), including a worked December 31 partial-exit timing comparison table, multi-lot `Various` acquiredDate handling, `$0.00` losing redemption preservation, and `FAQPage` JSON-LD schema.
  - Wired `/polymarket-fifo-vs-lifo-tax` into unified `nav.footer-links` across `/tax-export` and all 11 existing tax SEO guides, plus `GET /polymarket-fifo-vs-lifo-tax` in `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Expanded SEO cluster footer cross-link coverage to all 12 cluster pages, updated `verify-live.mjs` spec count assertions (`23` specs), and added dedicated route/sitemap/llms/`FAQPage` JSON-LD validation for `public/polymarket-fifo-vs-lifo-tax.html` (`72/72` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-10.md`, `ops/drafts/2026-12-10.md`):**
  - Shipped commit `08ae761` to `origin main`, verified `verify-live.mjs --expect-head` (`23/23` passed, including `GET /polymarket-fifo-vs-lifo-tax` `200`, `241ms`).
  - Marked `polymarket-fifo-vs-lifo-tax-seo` as `done` and added `polymarket-taxbit-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-09 — v3.7.0 CryptoTaxCalculator Generic CSV Export & Sample Endpoint
- **CryptoTaxCalculator CSV Engine (`src/core/tax-fifo.js`, `src/core/handlers.js`):**
  - Exported `buildCryptoTaxCalculatorCsv(events)` emitting CryptoTaxCalculator (Summ) 13-column Generic CSV (`Timestamp (UTC),Type,Base Currency,Base Amount,Quote Currency,Quote Amount,Fee Currency,Fee Amount,From,To,Blockchain,ID,Description`) with `YYYY-MM-DD HH:MM:SS` UTC timestamps, USDC cost basis (`Base Amount`) and proceeds (`Quote Amount`), `income` for ordinary rewards/rebates, `sell`/`buy` for disposals, and `lost` preserving `$0` losing redemptions.
  - Exposed `cryptotaxcalculatorCsv` in `buildFifoTaxReport(..., { full: true })` and `/api/tax-export`, added zero-network `GET /api/tax-sample?format=cryptotaxcalculator` (`polylens-sample-cryptotaxcalculator.csv`), and updated `/api/health` manifest descriptions.
- **Tax Export UI & Tests (`public/tax-export.html`, `public/tax-export.js`, `tests/v3-security-tax.test.mjs`):**
  - Added `Sample CryptoTaxCalculator CSV` link and unlocked `#tax-download-cryptotaxcalculator-btn` (`polylens-cryptotaxcalculator-<year>-<suffix>.csv`), plus offline unit tests covering CSV formatting, `$0` `lost` rows, `buy` fallback, `/api/tax-sample?format=cryptotaxcalculator`, `/api/tax-export`, and UI wiring (`70/70` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-09.md`, `ops/drafts/2026-12-09.md`):**
  - Shipped commit `5372390` to `origin main`, verified `verify-live.mjs --expect-head` (`20/20` passed) and live `GET /api/tax-sample?format=cryptotaxcalculator` (`200`).
  - Marked `cryptotaxcalculator-csv-export` as `done` and added `polymarket-cryptotaxcalculator-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-08 — v3.6.9 ZenLedger Custom CSV Export & Sample Endpoint
- **ZenLedger CSV Engine (`src/core/tax-fifo.js`, `src/core/handlers.js`):**
  - Exported `buildZenLedgerCsv(events)` emitting ZenLedger's 10-column Custom CSV (`Timestamp,Type,In Amount,In Currency,Out Amount,Out Currency,Fee Amount,Fee Currency,Exchange,US-Based`) with `YYYY-MM-DD HH:MM:SS` UTC timestamps, USDC proceeds (`In Amount`) and cost basis (`Out Amount`), `Staking Reward` for ordinary income, `Trade`/`Receive` for disposals, and `Lost` preserving `$0` losing redemptions.
  - Exposed `zenledgerCsv` in `buildFifoTaxReport(..., { full: true })` and `/api/tax-export`, added zero-network `GET /api/tax-sample?format=zenledger` (`polylens-sample-zenledger.csv`), and updated `/api/health` manifest descriptions.
- **Tax Export UI & Tests (`public/tax-export.html`, `public/tax-export.js`, `tests/v3-security-tax.test.mjs`):**
  - Added `Sample ZenLedger CSV` link and unlocked `#tax-download-zenledger-btn` (`polylens-zenledger-<year>-<suffix>.csv`), plus offline unit tests covering CSV formatting, `$0` `Lost` rows, `Receive` fallback, `/api/tax-sample?format=zenledger`, `/api/tax-export`, and UI wiring (`69/69` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-08.md`, `ops/drafts/2026-12-08.md`):**
  - Shipped commit `ea6f583` to `origin main`, verified `verify-live.mjs --expect-head` (`20/20` passed) and live `GET /api/tax-sample?format=zenledger` (`200`).
  - Marked `zenledger-csv-export` as `done` and added `polymarket-zenledger-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-07 — v3.6.8 Polymarket SPLIT & MERGE Tax SEO Guide & Cluster Cross-Links
- **New SEO Guide (`public/polymarket-merge-split-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/polymarket-merge-split-tax` explaining Polygon Conditional Token Framework (CTF) `SPLIT` (`$1.00 USDC -> 1 Yes + 1 No`) and `MERGE` (`1 Yes + 1 No -> $1.00 USDC`) FIFO cost-basis allocation, why raw Polygon syncs break on CTF mint/burn transfers, and how to combine PolyLens multi-wallet FIFO exports with CPA review, complete with `FAQPage` JSON-LD schema.
  - Added `/polymarket-merge-split-tax` to unified `nav.footer-links` across `/tax-export` and all 10 existing tax SEO landing pages, plus `GET /polymarket-merge-split-tax` in `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Expanded SEO cluster cross-link checks across all 11 cluster pages, updated `verify-live.mjs` spec count assertions (`20` specs), and added dedicated route/sitemap/llms/`FAQPage` JSON-LD validation for `public/polymarket-merge-split-tax.html` (`68/68` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-07.md`, `ops/drafts/2026-12-07.md`):**
  - Shipped commit `e31416d` to `origin main`, verified `verify-live.mjs --expect-head` (`20/20` passed, including `GET /polymarket-merge-split-tax` `200`, `263ms`).
  - Marked `polymarket-merge-split-tax-seo` as `done` and added `hyperliquid-perps-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-06 — v3.6.7 CoinTracker Transaction History CSV Export & Sample
- **CoinTracker CSV Engine (`src/core/tax-fifo.js`, `src/core/handlers.js`):**
  - Exported `buildCoinTrackerCsv(events)` emitting CoinTracker's 8-column Transaction History CSV (`Date,Received Quantity,Received Currency,Sent Quantity,Sent Currency,Fee Amount,Fee Currency,Tag`) with `MM/DD/YYYY HH:MM:SS` UTC timestamps, cost basis (`Sent Quantity`), proceeds (`Received Quantity`), `Tag=payment` for rewards/rebates, and `Tag=lost` preserving `$0` losing redemptions.
  - Exposed `cointrackerCsv` in `buildFifoTaxReport(..., { full: true })` and `/api/tax-export`, added zero-network `GET /api/tax-sample?format=cointracker` (`polylens-sample-cointracker.csv`), and updated `/api/health` manifest descriptions.
- **Tax Export UI & Tests (`public/tax-export.html`, `public/tax-export.js`, `tests/v3-security-tax.test.mjs`):**
  - Added `Sample CoinTracker CSV` link and unlocked `#tax-download-cointracker-btn` (`polylens-cointracker-<year>-<suffix>.csv`), plus offline unit tests covering CSV formatting, `$0` `lost` rows, `/api/tax-sample?format=cointracker`, `/api/tax-export`, and UI wiring (`67/67` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-06.md`, `ops/drafts/2026-12-06.md`):**
  - Shipped commit `5f36b13` to `origin main`, verified `verify-live.mjs --expect-head` (`19/19` passed) and live `GET /api/tax-sample?format=cointracker` (`200`).
  - Marked `cointracker-csv-export` as `done` and added `polymarket-cointracker-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-05 — v3.6.6 Wash-Sale Tax Rules SEO Guide & Backlog Reconciliation
- **New SEO Guide (`public/polymarket-wash-sale-tax.html`, `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`):**
  - Published `/polymarket-wash-sale-tax` explaining IRC Section 1091 wash-sale rules vs non-security ERC-1155 prediction event contracts, `$0` losing CTF redemption offsets, Pre-Dec 31 harvest posture, and structured `FAQPage` JSON-LD schema.
  - Added `/polymarket-wash-sale-tax` to unified `.footer-links` navigation across all 10 tax cluster HTML pages and added `GET /polymarket-wash-sale-tax` to `scripts/verify-live.mjs`.
- **Tests (`tests/autopilot.test.mjs`):**
  - Expanded SEO cluster cross-link test and `verify-live.mjs` unit assertion (`13` routes), plus `FAQPage` JSON-LD validation for `public/polymarket-wash-sale-tax.html` (`62/62` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-05.md`, `ops/drafts/2026-12-05.md`):**
  - Shipped commit `603f685` to `origin main`, verified `verify-live.mjs --expect-head` (`13/13` passed).
  - Marked `polymarket-wash-sale-tax-seo` as `done`, reconciled already-live `polymarket-turbotax-txf-seo`, `polymarket-coinledger-awaken-seo`, and `polymarket-koinly-zero-basis-seo` as `done`, and added `cryptotaxcalculator-csv-export`, `polymarket-fifo-vs-lifo-tax-seo`, and `taxbit-csv-export` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-04 — v3.6.5 Unified SEO Tax Cluster Footer Cross-Links
- **SEO Cluster Navigation (`public/style.css`, `public/tax-export.html`, 8 tax SEO pages):**
  - Added `.footer-cluster`, `.footer-links`, and `.footer-meta` layout classes in `public/style.css`.
  - Added a unified `nav.footer-links` cross-linking `/tax-export` and all 8 tax SEO guides (`/polymarket-tax-csv-koinly`, `/polymarket-form-8949-tax`, `/kalshi-vs-polymarket-tax`, `/polymarket-tax-loss-harvesting`, `/polymarket-1099-da-faq`, `/polymarket-koinly-missing-purchase-history`, `/polymarket-turbotax-txf`, `/polymarket-coinledger-awaken-tax`) across `public/tax-export.html` and every tax guide HTML page.
- **Tests (`tests/autopilot.test.mjs`):**
  - Added offline unit test verifying `.footer-cluster`/`.footer-links` CSS definitions and checking all 9 pages cross-link every route in the cluster (`62/62` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-04.md`, `ops/drafts/2026-12-04.md`):**
  - Shipped commit `215f458` to `origin main`, verified `verify-live.mjs --expect-head` (`12/12` passed).
  - Marked `seo-internal-footer-crosslinks` as `done` and added `polymarket-merge-split-tax-seo` and `zenledger-csv-export` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries had 2 transient EOF errors (stopped cleanly without retry) and 2 grounding redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-03 — v3.6.4 CPA Summary `$0` Losing Redemption Count & `/api/tax-export` Fallback
- **FIFO Tax Engine (`src/core/tax-fifo.js`):**
  - Updated `computeFifoTaxLedger` and `buildFifoTaxReport` to track and expose `zeroProceedsRedeemCount` and `zeroProceedsRedeemLossUsdc` for losing `REDEEM` disposals settled at `$0.00` proceeds.
  - Updated `buildCpaSummaryTxt` to show `Wallets Merged`, dynamic tax-year heading, `$0 Losing Redemptions Preserved` count and realized loss, `Net Realized Capital PnL`, and `Net Total (Realized + Rewards)`.
- **API, UI & Tests (`src/core/handlers.js`, `public/tax-export.js`, `tests/v3-security-tax.test.mjs`):**
  - Ensured `/api/tax-export` always emits `cpaSummaryTxt` (falling back to `buildCpaSummaryTxt` if omitted by a report builder), toggled `#tax-download-cpa-btn` visibility in `public/tax-export.js`, and added offline unit tests (`61/61` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-03.md`, `ops/drafts/2026-12-03.md`):**
  - Shipped commit `02f28db` to `origin main`, verified `verify-live.mjs --expect-head` (`12/12` passed).
  - Marked `tax-csv-bundle-summary-txt` as `done` and added `cointracker-csv-export` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-12-02 — v3.6.3 Dynamic `/api/trader-card` SVG Route & Share on X Wallet URL
- **API & SVG Renderer (`src/core/handlers.js`):**
  - Exported `buildTraderCardSvg(report)` with XML escaping and added `GET /api/trader-card?address=0x...` returning a deterministic `1200x630` `image/svg+xml` Trader Card showing archetype grade/badge, signed Net PnL, Leaderboard Rank, Win Rate, Fees Burned, Profit Factor, and `/tax-export?w=<address>` CTA (listed in `/api/health`).
- **Frontend & Tests (`public/client.js`, `tests/v3-security-tax.test.mjs`):**
  - Updated `#share-x-btn` to build canonical `/?w=<address>` Share on X links and include `/api/trader-card?address=<address>`, plus offline unit tests (`60/60` tests passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-12-02.md`, `ops/drafts/2026-12-02.md`):**
  - Shipped commit `21f6c18` to `origin main`, verified `verify-live.mjs` (`12/12` passed) and live `/api/trader-card` (`200`, `image/svg+xml`, commit `21f6c181c1dd12dc15cd97f60b9079375175cca2`).
  - Marked `dynamic-trader-og-card` as `done` and added `polymarket-wash-sale-tax-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-11-30 — v3.6.2 MCP `preview_polymarket_tax_events` Tool
- **MCP Server (`mcp/polylens-mcp.mjs`, synced locally to `mcp-publish/`):**
  - Added read-only `preview_polymarket_tax_events` tool (`annotations.readOnlyHint: true`) accepting 1–5 comma-separated 0x addresses and `year` (default `2026`), querying `/api/tax-preview` and enriching the payload with `taxExportUrl` (`/tax-export?w=...`), all 5 `/api/tax-sample` URLs (`koinly`, `form8949`, `coinledger`, `awaken`, `txf`), `supportedFormats`, and a concise `routingNote`.
- **Tests (`tests/v2.test.mjs`):**
  - Updated stdio `tools/list` assertion to verify all 6 tools and added an offline local HTTP mock test verifying `preview_polymarket_tax_events` `/api/tax-preview` forwarding, `/tax-export` routing, and HTTP 400 error propagation (`58/58` passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-11-30.md`, `ops/drafts/2026-11-30.md`):**
  - Shipped commit `519f8b3` to `origin main`, verified `verify-live.mjs --expect-head` (`9/9` passed).
  - Marked `polymarket-csv-mcp-tool` as `done` and added `polymarket-koinly-zero-basis-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned 0 verifiable post IDs (with Query 3 returning `no summary returned from GenerateContent`, stopped cleanly without retry; `Q&A Queue: None today.`).

## 2026-11-29 — v3.6.1 Schedule D Short-Term vs Long-Term Subtotals
- **FIFO Tax Ledger & Report (`src/core/tax-fifo.js`):**
  - Updated `computeFifoTaxLedger` to compute `shortTermNetUsdc`, `longTermNetUsdc`, `shortTermCount`, and `longTermCount` across capital disposals (excluding ordinary-income `REWARD`/`MAKER_REBATE`/`TAKER_REBATE`).
  - Exposed Schedule D subtotals in `buildFifoTaxReport(..., { full: true })` (`pro_tax` tier only, keeping `/api/tax-preview` amounts redacted).
- **Tax Export UI & Tests (`public/tax-export.html`, `public/tax-export.js`, `tests/v3-security-tax.test.mjs`):**
  - Added `#tax-schedule-d-card` displaying Part I (Short-Term ≤ 1 yr) and Part II (Long-Term > 1 yr) net USDC subtotals and disposal counts after payment unlock, plus offline unit test coverage (`57/57` passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-11-29.md`, `ops/drafts/2026-11-29.md`):**
  - Shipped commit `eb21bff` to `origin main`, verified `verify-live.mjs --expect-head` (`9/9` passed).
  - Marked `schedule-d-term-totals` as `done` and added `polymarket-coinledger-awaken-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-11-28 — v3.6.0 TurboTax Desktop TXF (V042) Export & Sample
- **TurboTax TXF Engine (`src/core/tax-fifo.js`, `src/core/handlers.js`):**
  - Exported `buildTurboTaxTxf` emitting V042 TXF capital-gain/loss records (`N711`/`N713` for Form 8949 basis not reported to IRS by default, or `N321`/`N323` when `basisReported: true`), placing cost basis before proceeds, formatting `DVarious` for multi-lot sales, preserving `$0.00` losing redemptions, excluding ordinary-income `REWARD`/rebates, and sanitizing `^`/newlines.
  - Exposed `txfExport` in `buildFifoTaxReport(..., { full: true })` and `/api/tax-export`, plus zero-network `GET /api/tax-sample?format=txf` (`polylens-sample-turbotax.txf`).
- **Tax Export UI & Tests (`public/tax-export.html`, `public/tax-export.js`, `tests/v3-security-tax.test.mjs`):**
  - Added `Sample TurboTax TXF` link and unlocked `TurboTax TXF` download button (`polylens-turbotax-<year>-<suffix>.txf`), plus offline unit tests (`56/56` passing).
- **Live Verification & Distribution (`ops/BACKLOG.json`, `ops/reviews/2026-11-28.md`):**
  - Shipped commit `d3ce3e4` to `origin main`, verified `verify-live.mjs --expect-head` (`9/9` passed) and live `/api/tax-sample?format=txf` (`200`).
  - Marked `turbotax-txf-export` as `done` and added `polymarket-turbotax-txf-seo` (`ready`) in `ops/BACKLOG.json`.
  - `post-x-daily.mjs` returned X API `HTTP 402` (`credits depleted`, logged `NEEDS_HUMAN`); 4 bounded Google-index `search_web` Q&A queries returned only opaque redirect summaries with 0 verifiable post IDs (`Q&A Queue: None today.`).

## 2026-11-27 (Year-End Tax-Loss Harvesting & 1099-DA FAQ SEO Pages) — Passive Search Seal
- Shipped `/polymarket-tax-loss-harvesting` and `/polymarket-1099-da-faq` (with `FAQPage` JSON-LD schema), wired into `index.js`, `vercel.json`, `public/sitemap.xml`, and `public/llms.txt`.
- Marked `polymarket-tax-loss-harvesting-seo` and `polymarket-1099-da-faq` as `done` in `ops/BACKLOG.json` and added offline SEO/FAQ schema verification tests in `tests/autopilot.test.mjs`.

## 2026-11-27 (Official X API v2 Auto-Publisher) — Hands-Off Compliant Daily Threads
- Added zero-dependency `scripts/post-x-daily.mjs` signing OAuth 1.0a User Context requests to X Official API v2 (`POST https://api.x.com/2/tweets`) to publish the daily `Main Tweet` + `Self-Reply Tweet` without browser automation, persisting `mode: "api"` URLs (and partial main-only entries) into `ops/published-log.json`.
- Wired `node --use-env-proxy .../scripts/post-x-daily.mjs` into `ops/AUTOPILOT.md` Step 7 and `polylens-daily-autopilot/sidecar.json` (17 grants; zero Chrome/social-UI automation) plus offline OAuth/publish unit tests in `tests/autopilot.test.mjs`.

## 2026-11-27 (Draft-Only Compliant Distribution & Backlog Reprioritization) — Zero X/Reddit Automation
- Switched Autopilot Step 7 (`ops/AUTOPILOT.md`) and `polylens-daily-autopilot/sidecar.json` strictly to `draft_only` distribution + Google-index `search_web` Q&A Queue (0 automated requests to `x.com` or `reddit.com`; removed all `chrome-devtools/*`, `x.com`, and `reddit.com` access grants from `sidecar.json`).
- Added polite `HTTP 429` exponential-backoff helper `fetchJsonWithBackoff` (max 2 retries) and `## Q&A Queue (Manual Reply Drafts)` rendering in `scripts/generate-x-drafts.mjs`, with offline unit tests in `tests/autopilot.test.mjs`.
- Recorded `distribution-draft-only-mode` as `done` (`P0`) in `ops/BACKLOG.json` and reprioritized `polymarket-tax-loss-harvesting-seo` (`P0`), `polymarket-1099-da-faq` (`P0`), `turbotax-txf-export` (`P1`), and `schedule-d-term-totals` (`P1`) ahead of the Dec 31 tax-loss window and Jan–Apr filing season.

## 2026-11-27 (Dual-Track X PnL/Whale + Reddit Tax Q&A Interception) — Autopilot & Dedupe Expansion
- Extended `hasRepliedToStatus` and added `hasRepliedToTarget` in `scripts/generate-x-drafts.mjs` to support both `targetStatusId` (`channel: "x-reply"`) and `targetPostId` (`channel: "reddit-reply"`), with expanded cross-channel unit tests in `tests/autopilot.test.mjs`.
- Updated `ops/AUTOPILOT.md` Step 7 and `polylens-daily-autopilot/sidecar.json` (`args[4]`) to run dual-track Q&A interception: X (`@xujie19975555`, max 2/day combined across wallet/PnL/whale analytics + tax/Koinly/8949 Q&As) and Reddit (`u/HumorDisastrous1082` on `r/Polymarket` + `r/CryptoTax`, max 1/day).
- Live dual-track scan results (`2026-11-27`): X Queries 1–3 (`pnl`/`win rate`/`track pnl`/`export csv`/`0x`) surfaced 0 genuine unpromoted human Q&As (`@forceblanche` paid promo, `@decenterghost`/`@FireBrightX` tool ads skipped); Reddit `r/Polymarket` search hit `You've been blocked by network security.` (`js_challenge=1` / `403`) on native Chrome's proxy IP — stopped without bypassing (`NEEDS_HUMAN`: user needs clean IP + `u/HumorDisastrous1082` login in native Chrome for unattended Reddit runs).

## 2026-11-27 (Targeted X Q&A Interception & Autopilot Integration) — Strict Max-2/Day Deduplicated Replies
- Added `hasRepliedToStatus` and `countRepliesOnDate` deduplication/cap helpers to `scripts/generate-x-drafts.mjs` plus unit tests in `tests/autopilot.test.mjs`.
- Updated `ops/AUTOPILOT.md` Step 7 and `polylens-daily-autopilot/sidecar.json` (`args[4]`) to include daily max-2 targeted X Q&A interception (`channel: "x-reply"`, single-paragraph reply + 1 free link, `targetStatusId` deduplication in `ops/published-log.json`, zero forced replies when no genuine tax/Koinly/8949 questions exist, and `NEEDS_HUMAN` stop on CAPTCHA/auth issues).
- Live X scan (`polymarket tax`, `polymarket koinly`, `polymarket taxes`, `polymarket 8949`) returned 0 genuine human Polymarket tax questions in the active window (`polymarket tax`/`taxes` dominated by political replies; `@fillbookio` skipped as competitor promo), so 0 live replies were posted today.

## 2026-11-27 (Autopilot Chrome MCP Fix & Draft Cleanups) — Unattended X Publishing + Clean `whale-tax` Copy
- Switched `ops/AUTOPILOT.md` Step 7 and `polylens-daily-autopilot/sidecar.json` from the Hub-dependent `browser` subagent to `chrome-devtools` MCP (`mcp(chrome-devtools/*)` grants) so unattended 09:15 runs can publish directly via native Chrome without a Hub window.
- Shortened `whale-tax` copy and padded reply-line URLs in `scripts/generate-x-drafts.mjs` to prevent mid-word clipping and Draft.js line-merge concatenation, plus updated unit assertions in `tests/autopilot.test.mjs`.
- Published today's (`2026-11-27`) live X thread on `@xujie19975555` (`status/2126201392314667141` + `status/2126202061431996791`) and updated `ops/published-log.json` and `ops/reviews/2026-11-27.md`.

## 2026-11-27 — v3.5.0 Multi-Wallet Bundle FIFO Tax Export (Up to 5 Wallets, 15 USDC)
- **Multi-Wallet FIFO Merging (`src/core/tax-fifo.js`, `src/core/config.js`, `src/core/handlers.js`):**
  - Added `PRICING.taxBundleUsdc` (`15` USDC / `15_000_000n`) and `PRICING.maxBundleWallets` (`5`) while keeping single-wallet pricing at `7` USDC.
  - Added `parseTaxWallets` and `normalizeAddressList` supporting 1–5 comma-separated EOA/proxy addresses on `/api/tax-preview` and `/api/tax-export` (400 `too_many_wallets` / `invalid_address` on invalid inputs).
  - Updated `buildFifoTaxReport` to resolve all `/public-profile` proxy addresses, deduplicate shared `proxyWallet`s before fetching `/v2/activity`, and merge chronological FIFO lots across all addresses.
  - Enforced `15_000_000n` payment verification and canonical sorted-address `scopeKey` (`tax-export:<sorted_addrs>:<year>`) anti-replay protection in `/api/tax-export`.
- **Tax Export UI (`public/tax-export.html`, `public/tax-export.js`):**
  - Updated wallet input, validation, dynamic `7 USDC` vs `15 USDC` paywall/wallet-transfer logic, and `bundle-<N>w` CSV download filenames.
- **Tests & Ops (`tests/v3-security-tax.test.mjs`, `ops/BACKLOG.json`, `ops/reviews/2026-11-27.md`, `ops/drafts/2026-11-27.md`):**
  - Added offline unit tests for cross-wallet FIFO lot merging, shared `proxyWallet` deduplication, >5 wallet rejection, `15 USDC` bundle enforcement, and order-independent replay protection (`46/46` tests passing).
  - Verified live Vercel deployment with `scripts/verify-live.mjs` (`9/9` passed) plus live bundle `402` (`priceUsdc: 15`).
  - Generated `ops/drafts/2026-11-27.md`; X publishing logged `NEEDS_HUMAN` (`BROWSER_UNAVAILABLE`: conversation not open in a Hub window).

## 2026-11-26 — v3.4.0 Full Closed-Loop Daily Autopilot Distribution & Proxy Support
- **Deduplicated Daily X / Weekly Reddit Autopilot (`ops/AUTOPILOT.md`, `ops/published-log.json`, `polylens-daily-autopilot/sidecar.json`):**
  - Created `ops/published-log.json` seeded with `2026-11-26` X (`@xujie19975555`) and Reddit (`r/Polymarket` megathread) entries to prevent double posting.
  - Added Autopilot Step 7 dispatching `@xujie19975555` daily 1-thread X publishing (and Monday-only `r/Polymarket` megathread updates) via `browser` subagent with strict `NEEDS_HUMAN` stop on CAPTCHA/auth loss, and updated `sidecar.json` grants (`x.com`, `reddit.com`, `node --use-env-proxy`).
- **Node v24 Proxy Fix & Multi-Angle Content (`scripts/generate-x-drafts.mjs`, `com.polylens.daily-audit.plist`, `tests/autopilot.test.mjs`):**
  - Enabled `--use-env-proxy` across Autopilot commands and `com.polylens.daily-audit.plist` so Node `fetch` works behind local system proxies.
  - Added `pickDailyAngle` (Mon/Wed/Fri `whale-tax`, Tue/Thu `hl-poly-macro`, Sat/Sun `tax-proof`), `hasPublishedOnDate`, live `/api/hyperliquid/funding` fetching, and unit tests.

## 2026-11-26 — v3.3.0 Growth Funnel, Inline Tax Preview, Card Attribution & Demand-Gate Telemetry
- **Inline Tax Conversion & Free Samples (`public/index.html`, `public/client.js`, `bot/commands.js`):**
  - Wired wallet audit reports (`renderReport`) directly to `/api/tax-preview?address=...&year=2026` with monotonic request-ID guard to display wallet-specific 2026 taxable event counts and deductible-loss preservation inline in `.pro-card`.
  - Added 4 free `/api/tax-sample` links (`Koinly`, `Form 8949`, `CoinLedger`, `Awaken`), replaced static refund claim with real support contact (`@xujie19975555` + idempotent TxHash re-downloads), and appended a free Koinly sample CSV link to TG `/audit`.
- **Share Card Attribution & Demand-Gate Telemetry (`public/client.js`, `public/builder-trade.js`, `src/core/handlers.js`, `src/core/replay-store.js`, `scripts/daily-audit.mjs`):**
  - Added `polylens-zeta.vercel.app` attribution watermark on 1200×630 PNG scorecards plus a `#copy-card-btn` clipboard action.
  - Extended `/api/event` and `/api/metrics` allowlists + `daily-audit.mjs` review summaries with `copy_cta_click`, `hl_ticket_click`, `share_x_click`, and `tax_sample_click`.
- **Autopilot X/Reddit Engine (`ops/AUTOPILOT.md`, `scripts/generate-x-drafts.mjs`):**
  - Chained `generate-x-drafts.mjs` into Autopilot Step 1 and sanitized `redditDraft` to remove multi-URL / `$7` pricing triggers.

## 2026-11-26 — v3.2.0 Non-Custodial Polymarket Whale Copy Drawer & Hyperliquid Funding Radar / ApproveBuilderFee
- **Whale Copy Drawer (`public/builder-trade.js`, `public/client.js`, `public/index.html`):**
  - Added `Copy →` action next to `Audit Whale →` in the Whale Tape table backed by an in-memory trade array (no raw JSON in DOM attributes).
  - Added non-custodial `#copy-whale-drawer` displaying live `/api/builder/polymarket/book` best ask/bid/spread/ask depth, `>= 3¢` price-drift warning banner, USDC stake chips (`$10`/`$25`/`$50`/`$100` + custom input) with est. shares & max `$1` payout, EIP-1193 wallet connect, Builder Attribution pill, and direct Polymarket market CTA.
- **Hyperliquid Funding Radar & 1-Click `ApproveBuilderFee` (`public/builder-trade.js`, `public/index.html`, `public/style.css`):**
  - Added 5th navigation tab `HL Funding & Trade` (`#tab-hl-trade`) and `?tab=whale-tape` / `?tab=hl-trade` deep-link support.
  - Added Builder Activation card (`/api/builder/status`) and 1-click non-custodial `eth_signTypedData_v4` → `{ r, s, v }` → `https://api.hyperliquid.xyz/exchange` `ApproveBuilderFee` submission.
  - Added live `/api/hyperliquid/funding` APR table with inline `{ b, f }` builder trade ticket preview and `https://app.hyperliquid.xyz/trade/<symbol>` links.
- **Server Adapter (`index.js`):**
  - Added `/builder-trade.js` static route and 32KB-capped request body reader forwarding `body` to `handleApiRequest` for non-GET/HEAD requests.

## 2026-11-26 (Autopilot Growth Launch) — Daily Whale-PnL X Draft Generator & Live X Thread
- Added `scripts/generate-x-drafts.mjs` (`buildXDrafts`, `renderDraftsMarkdown`, `generateDailyXDrafts`) generating <=255-char whale/tax X main tweets, self-reply tax CTA + sample + wallet audit links, and Reddit troubleshooting drafts into `ops/drafts/YYYY-MM-DD.md` without requiring X API write tokens.
- Added unit tests in `tests/autopilot.test.mjs` enforcing <=255 char main tweet limit and fallback behavior.
- Published live 2-post thread on `@xujie19975555` (`https://x.com/xujie19975555/status/2125781801763484117` + reply `https://x.com/xujie19975555/status/2125781994458247421`).

## 2026-11-26 (Autopilot Iteration 2) — Kalshi vs. Polymarket Tax SEO & TG Bot Tax CTA
- Published `/kalshi-vs-polymarket-tax` SEO guide (`public/kalshi-vs-polymarket-tax.html`) wired into `index.js`, `vercel.json`, `public/sitemap.xml`, `public/llms.txt`, and cross-linked across `/tax-export`, `/polymarket-form-8949-tax`, and `/polymarket-tax-csv-koinly`.
- Added pre-filled `https://polylens-zeta.vercel.app/tax-export?w=<address>` upsell CTAs to `@polylens_alerts_bot` `/audit` and `/watch` replies (`bot/commands.js`, verified in `tests/bot.test.mjs`).
- Added `command(node --check)` and `command(launchctl list)` to `polylens-daily-autopilot/sidecar.json` based on live test-run verification.

## 2026-11-26 (Autopilot Iteration 1) — CoinLedger & Awaken Tax CSV Support
- Added `buildCoinLedgerCsv` (Universal Manual Import CSV: `MM/DD/YYYY HH:MM:SS` UTC, `Income` vs `Investment Loss`, positive-only amounts, blank unused cells) and `buildAwakenCsv` (Awaken Perpetuals CSV: `close_position` / `funding_payment` tags preserving signed losses) in `src/core/tax-fifo.js`.
- Exposed `coinledgerCsv` and `awakenCsv` in `buildFifoTaxReport(..., { full: true })` and `/api/tax-export`, plus `/api/tax-sample?format=coinledger|awaken` in `src/core/handlers.js`.
- Added sample links and unlocked download buttons (`CoinLedger CSV`, `Awaken CSV`) in `public/tax-export.html` and `public/tax-export.js`, plus unit tests in `tests/v3-security-tax.test.mjs`.

## 2026-11-26 — v3.1 Tax Completeness, Free Samples & Daily Autopilot
- **Tax Engine (`src/core/tax-fifo.js`, `src/core/handlers.js`):**
  - Preserved live-verified `buildKoinlyCsv` output (126/126 non-zero rows, 0 Koinly errors, 30 losses preserved).
  - Added lot-level `acquiredAt` tracking, `acquiredDate` (`"Various"` across multi-date lots), `soldDate`, and `holdingTerm` (`"Short-Term"` / `"Long-Term"`).
  - Added `buildForm8949Csv` and exposed `form8949Csv` in `/api/tax-export`.
  - Added zero-network `GET /api/tax-sample?format=koinly|form8949`.
- **Conversion & SEO (`public/`):**
  - Added IRS Form 8949 CSV download button, Koinly live-tested proof strip, free sample CSV links, and value comparison strip to `/tax-export`.
  - Published `/polymarket-form-8949-tax` SEO guide and cross-linked `sitemap.xml`, `llms.txt`, `index.js`, and `vercel.json`.
- **Autonomous Ops (`ops/`, `scripts/`, `tests/`):**
  - Created `ops/AUTOPILOT.md`, `ops/ROADMAP.md`, `ops/BACKLOG.json`, and `ops/CHANGELOG.md`.
  - Added `scripts/daily-audit.mjs` (health, funnel metrics, Base/Polygon USDC treasury delta, TG bot & npm check, `node --test`, Markdown/JSON report generation).
  - Added `scripts/verify-live.mjs` post-push smoke verifier and `tests/autopilot.test.mjs` offline test suite.
  - Added macOS LaunchAgent (`com.polylens.daily-audit.plist`) and sidecar schedule spec (`polylens-daily-autopilot/sidecar.json`).
