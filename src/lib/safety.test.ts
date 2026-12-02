import assert from "node:assert/strict";
import { evaluateTokenSafety } from "./safety";
import type { TokenMarketData } from "./coingecko";
import type { SolanaMintSafety } from "./solana";

// 1. Established safe token (e.g. BONK-like profile)
const safeMarket: TokenMarketData = {
  mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  name: "Bonk",
  symbol: "BONK",
  imageUrl: null,
  coingeckoCoinId: "bonk",
  priceUsd: 0.000025,
  priceChange24h: 4.2,
  volume24hUsd: 85_000_000,
  marketCapUsd: 1_800_000_000,
  fdvUsd: 2_100_000_000,
  totalLiquidityUsd: 12_500_000,
  topPoolName: "BONK / SOL",
  topPoolAddress: "pool123",
  topPoolCreatedAt: "2023-01-01T00:00:00Z",
  topPoolDex: "raydium",
  buys24h: 4200,
  sells24h: 3900,
  apiMode: "public",
  sourceEndpoints: ["CoinGecko"],
  fetchedAt: new Date().toISOString(),
};

const safeOnchain: SolanaMintSafety = {
  mint: safeMarket.mint,
  isValidMint: true,
  tokenProgram: "spl-token",
  decimals: 5,
  totalSupplyUi: 90_000_000_000_000,
  mintAuthority: null,
  freezeAuthority: null,
  top1HolderPct: 8.5,
  top5HolderPct: 24.1,
  top10HolderPct: 36.2,
  largestHolders: [],
  rpcEndpoint: "https://api.mainnet-beta.solana.com",
};

const safeReport = evaluateTokenSafety(safeMarket, safeOnchain, 100);
assert.equal(safeReport.level, "LOOKS_SAFE");
assert.ok(safeReport.score >= 85, `Expected score >= 85, got ${safeReport.score}`);
assert.equal(safeReport.tradeWarning, null);

// 2. High-risk token (active mint & freeze authority, thin liquidity, brand new pool)
const riskyMarket: TokenMarketData = {
  ...safeMarket,
  mint: "RiskyMint1111111111111111111111111111111111",
  name: "SketchyCoin",
  symbol: "SKETCH",
  coingeckoCoinId: null,
  volume24hUsd: 1_200,
  totalLiquidityUsd: 4_000,
  topPoolCreatedAt: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
};

const riskyOnchain: SolanaMintSafety = {
  ...safeOnchain,
  mint: riskyMarket.mint,
  mintAuthority: "DevWallet1111111111111111111111111111111111",
  freezeAuthority: "DevWallet1111111111111111111111111111111111",
  top5HolderPct: 82.5,
};

const riskyReport = evaluateTokenSafety(riskyMarket, riskyOnchain, 500);
assert.equal(riskyReport.level, "HIGH_RISK");
assert.ok(riskyReport.score < 35, `Expected score < 35, got ${riskyReport.score}`);
assert.ok(
  riskyReport.tradeWarning?.includes("12.5%"),
  "Expected high slippage warning for $500 swap in $4,000 pool"
);

// 3. Regulated stablecoin (USDC) should not be penalized for issuer mint/freeze authority
const usdcOnchain: SolanaMintSafety = {
  ...safeOnchain,
  mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  mintAuthority: "CircleMintAuth11111111111111111111111111111",
  freezeAuthority: "CircleFreezeAuth11111111111111111111111111",
  top5HolderPct: 45,
};
const usdcReport = evaluateTokenSafety(
  { ...safeMarket, mint: usdcOnchain.mint, symbol: "USDC", coingeckoCoinId: "usd-coin" },
  usdcOnchain,
  500
);
assert.equal(usdcReport.level, "LOOKS_SAFE");

console.log("All SolCheck safety engine assertions passed!");
