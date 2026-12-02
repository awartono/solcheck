# SolCheck — Plain-English Solana Pre-Swap Safety & Wallet Companion

> Built for the **CoinGecko × Superteam "Long Tail" Hackathon** (**Consumer Apps Track**, Dec 1–15, 2026).
>
> - **Live App:** https://solcheck-weld.vercel.app
> - **Demo Video:** https://youtu.be/8RuE6kP11cU
> - **Solana Action / Blink Endpoint:** https://solcheck-weld.vercel.app/api/actions/check?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN

**SolCheck** helps everyday Solana users check any token **before** they swap — with zero chart jargon or 10-tab dashboards. Paste a Solana token mint address (or connect Phantom/Solflare) to get an instant traffic-light safety verdict (`Looks Safe to Swap`, `Proceed with Caution`, or `High Risk — Think Twice`), plain-English risk checks, swap-size slippage warnings, a wallet portfolio audit, and a shareable **Solana Action / Blink** URL.

---

## Screenshots

| Pre-Swap Token Safety Verdict | Wallet Portfolio Risk Audit |
| --- | --- |
| ![Pre-Swap Token Check](docs/screenshots/token-check.png) | ![Wallet Portfolio Audit](docs/screenshots/wallet-audit.png) |

---

## How CoinGecko API is Used

CoinGecko API data drives the core market intelligence, liquidity scoring, trending discovery, and portfolio valuation across SolCheck:

- **Token Market & Onchain Pool Data** (`/onchain/networks/solana/tokens/{address}?include=top_pools` + `/simple/token_price/solana`): Fetches live USD price, 24h price change, 24h trading volume, market cap, FDV, total pool liquidity (`total_reserve_in_usd`), top Solana DEX pool, and pool creation timestamp to evaluate liquidity depth, pool age, and swap-size slippage impact.
- **Trending Solana Pools** (`/onchain/networks/solana/trending_pools?include=base_token`): Surfaces live trending Solana tokens for 1-click safety checks right on the home screen.
- **Batch Wallet Valuation** (`/onchain/networks/solana/tokens/multi/{addresses}`, `/simple/token_price/solana`, and `/simple/price?ids=solana`): Prices a user's SOL and SPL token holdings in real time and flags unpriced dust or thin-liquidity tokens.
- **Zero-Config & Pro/Analyst Support**: Supports CoinGecko Pro/Analyst API keys (`x-cg-pro-api-key`) and Demo keys (`x-cg-demo-api-key`) via environment variables, with automatic fallback to CoinGecko public & GeckoTerminal onchain Solana endpoints so judges can run the app immediately.

*Market & onchain data powered by [CoinGecko API](https://www.coingecko.com?utm_source=solcheck&utm_medium=referral).*

---

## How Solana is Used

SolCheck integrates directly with **Solana Mainnet** in three ways:

1. **Live Onchain Mint & Holder Verification (Solana Mainnet RPC)**:
   - Calls `getAccountInfo` (`jsonParsed`) to check live **Mint Authority** (can the creator print unlimited tokens?) and **Freeze Authority** (can the issuer freeze your wallet?).
   - Calls `getTokenLargestAccounts` to calculate live **Top 1 / Top 5 / Top 10 holder concentration**.
2. **Wallet Connection & Read-Only SPL Portfolio Audit**:
   - Connects directly to browser wallets (**Phantom** / **Solflare**) or accepts any public Solana wallet address.
   - Queries `getBalance` and `getParsedTokenAccountsByOwner` across both the **SPL Token** and **Token-2022** programs on Mainnet.
3. **Solana Actions / Blinks Support**:
   - Exposes `/actions.json` and `/api/actions/check?mint=<MINT_ADDRESS>` following the Solana Actions specification (`X-Action-Version: 2.1.3`, `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`), allowing anyone to share a live pre-swap safety Blink.

---

## Quick Start (Run Locally)

### Prerequisites
- Node.js 20+ and npm

### Setup

```bash
git clone https://github.com/awartono/solcheck.git
cd solcheck
cp .env.example .env.local
npm install
```

Optionally add your CoinGecko Analyst/Pro API key in `.env.local` (leave blank to run out-of-the-box with public fallback endpoints):

```env
COINGECKO_API_KEY=your_coingecko_api_key_here
COINGECKO_API_TIER=pro
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Run & Test

```bash
# Run deterministic safety engine unit tests
npm test

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## API Endpoints

- `GET /api/token/[mint]?amountUsd=100` — Combined CoinGecko market/liquidity + Solana Mainnet RPC safety verdict.
- `GET /api/wallet/[address]` — Live SOL + SPL/Token-2022 portfolio digest priced via CoinGecko.
- `GET /api/trending` — Live trending Solana tokens from CoinGecko Onchain API.
- `GET /actions.json` & `GET /api/actions/check?mint=<MINT>` — Solana Actions / Blink metadata endpoint.

---

## Attribution & Disclaimer

- Market & onchain data powered by [CoinGecko](https://www.coingecko.com?utm_source=solcheck&utm_medium=referral).
- SolCheck is an informational safety companion, not financial advice. Always double-check transactions before signing.
