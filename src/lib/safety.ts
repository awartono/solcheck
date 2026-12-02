import type { TokenMarketData } from "./coingecko";
import type { SolanaMintSafety } from "./solana";

export type SafetyLevel = "LOOKS_SAFE" | "USE_CAUTION" | "HIGH_RISK";
export type CheckStatus = "pass" | "warn" | "fail" | "info";

export interface SafetyCheckItem {
  id: string;
  label: string;
  plainEnglish: string;
  status: CheckStatus;
}

export interface TokenSafetyReport {
  score: number;
  level: SafetyLevel;
  headline: string;
  summary: string;
  checks: SafetyCheckItem[];
  tradeWarning: string | null;
}

const KNOWN_REGULATED_STABLECOINS = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", // PYUSD
]);

export function formatUsdCompact(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "N/A";
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(2)}`;
}

export function evaluateTokenSafety(
  market: TokenMarketData | null,
  onchain: SolanaMintSafety,
  swapAmountUsd?: number
): TokenSafetyReport {
  let score = 100;
  const checks: SafetyCheckItem[] = [];
  const isStablecoin = KNOWN_REGULATED_STABLECOINS.has(onchain.mint);

  // 1. Mint Authority
  if (!onchain.isValidMint) {
    score -= 30;
    checks.push({
      id: "mint-valid",
      label: "Solana Token Account",
      plainEnglish:
        "Could not verify standard SPL mint metadata on Solana Mainnet RPC.",
      status: "warn",
    });
  } else if (onchain.mintAuthority === null) {
    checks.push({
      id: "mint-auth",
      label: "Fixed Supply (Mint Revoked)",
      plainEnglish:
        "The creator cannot print new tokens to dilute your balance.",
      status: "pass",
    });
  } else if (isStablecoin) {
    checks.push({
      id: "mint-auth",
      label: "Regulated Issuer Mint Authority",
      plainEnglish:
        "This is a major fiat-backed stablecoin; its issuer holds mint authority for redemptions.",
      status: "info",
    });
  } else {
    score -= 28;
    checks.push({
      id: "mint-auth",
      label: "Creator Can Print More Tokens",
      plainEnglish:
        "Mint authority is still active. The owner can create unlimited new tokens at any time.",
      status: "fail",
    });
  }

  // 2. Freeze Authority
  if (onchain.isValidMint) {
    if (onchain.freezeAuthority === null) {
      checks.push({
        id: "freeze-auth",
        label: "Cannot Freeze Your Wallet",
        plainEnglish:
          "Freeze authority is disabled. Nobody can lock you out of selling this token.",
        status: "pass",
      });
    } else if (isStablecoin) {
      checks.push({
        id: "freeze-auth",
        label: "Regulated Issuer Freeze Authority",
        plainEnglish:
          "Standard compliance control for major fiat-backed stablecoins.",
        status: "info",
      });
    } else {
      score -= 30;
      checks.push({
        id: "freeze-auth",
        label: "Wallet Freeze Risk",
        plainEnglish:
          "Freeze authority is active. The issuer could block your wallet from transferring or selling.",
        status: "fail",
      });
    }
  }

  // 3. Liquidity Depth (from CoinGecko Onchain API)
  const liq = market?.totalLiquidityUsd ?? null;
  if (liq === null) {
    score -= 20;
    checks.push({
      id: "liquidity",
      label: "Liquidity Unknown",
      plainEnglish:
        "No active Solana DEX pool liquidity was found on CoinGecko.",
      status: "fail",
    });
  } else if (liq >= 250_000) {
    checks.push({
      id: "liquidity",
      label: `Deep Liquidity (${formatUsdCompact(liq)})`,
      plainEnglish:
        "Plenty of money in trading pools, so everyday swaps are easy to exit.",
      status: "pass",
    });
  } else if (liq >= 25_000) {
    score -= 12;
    checks.push({
      id: "liquidity",
      label: `Moderate Liquidity (${formatUsdCompact(liq)})`,
      plainEnglish:
        "Okay for small swaps, but larger orders may face noticeable price slippage.",
      status: "warn",
    });
  } else {
    score -= 30;
    checks.push({
      id: "liquidity",
      label: `Very Thin Liquidity (${formatUsdCompact(liq)})`,
      plainEnglish:
        "Very little money in the pool. You could lose a big chunk on slippage or struggle to sell.",
      status: "fail",
    });
  }

  // 4. 24h Trading Activity
  const vol = market?.volume24hUsd ?? null;
  if (vol === null || vol < 5_000) {
    score -= 15;
    checks.push({
      id: "volume",
      label: `Low Trading Activity (${formatUsdCompact(vol)})`,
      plainEnglish:
        "Very few people traded this token in the last 24 hours.",
      status: "warn",
    });
  } else if (vol >= 100_000) {
    checks.push({
      id: "volume",
      label: `Active Market (${formatUsdCompact(vol)} / 24h)`,
      plainEnglish:
        "Healthy two-way trading activity tracked by CoinGecko over the past 24 hours.",
      status: "pass",
    });
  } else {
    score -= 5;
    checks.push({
      id: "volume",
      label: `Modest Volume (${formatUsdCompact(vol)} / 24h)`,
      plainEnglish:
        "Some trading activity exists, though the market is still relatively small.",
      status: "info",
    });
  }

  // 5. Top-5 Holder Concentration (Solana Mainnet RPC)
  const top5 = onchain.top5HolderPct;
  if (top5 !== null && !isStablecoin) {
    if (top5 >= 65) {
      score -= 20;
      checks.push({
        id: "holders",
        label: `High Concentration (Top 5 hold ${top5.toFixed(1)}%)`,
        plainEnglish:
          "A handful of wallets or vaults control most of the supply. Watch out for sudden dumps.",
        status: "fail",
      });
    } else if (top5 >= 40) {
      score -= 8;
      checks.push({
        id: "holders",
        label: `Moderate Concentration (Top 5 hold ${top5.toFixed(1)}%)`,
        plainEnglish:
          "Top accounts hold a notable share (often includes exchange/DEX pools — check before buying big).",
        status: "warn",
      });
    } else {
      checks.push({
        id: "holders",
        label: `Well-Distributed (Top 5 hold ${top5.toFixed(1)}%)`,
        plainEnglish:
          "Supply is spread across holders rather than locked in a few wallets.",
        status: "pass",
      });
    }
  }

  // 6. CoinGecko Listing Recognition
  if (market?.coingeckoCoinId) {
    checks.push({
      id: "cg-listed",
      label: "Tracked on CoinGecko",
      plainEnglish: `Verified CoinGecko catalog listing (${market.coingeckoCoinId}) with live market feeds.`,
      status: "pass",
    });
  } else {
    score -= 8;
    checks.push({
      id: "cg-listed",
      label: "Onchain-Only Token",
      plainEnglish:
        "Detected via onchain DEX pools, not yet a main CoinGecko catalog coin. Treat as early-stage.",
      status: "warn",
    });
  }

  // 7. Pool Age Check
  if (market?.topPoolCreatedAt) {
    const ageMs = Date.now() - new Date(market.topPoolCreatedAt).getTime();
    const ageDays = ageMs / (1000 * 60 * 60 * 24);
    if (Number.isFinite(ageDays)) {
      if (ageDays < 3) {
        score -= 15;
        checks.push({
          id: "pool-age",
          label: "Brand-New Pool (< 3 days old)",
          plainEnglish:
            "This trading pool just launched. Brand-new tokens carry the highest rug-pull risk.",
          status: "fail",
        });
      } else if (ageDays < 30) {
        score -= 5;
        checks.push({
          id: "pool-age",
          label: `Young Pool (${Math.floor(ageDays)} days old)`,
          plainEnglish:
            "Launched less than a month ago — still relatively early.",
          status: "warn",
        });
      } else {
        checks.push({
          id: "pool-age",
          label: `Established Pool (${Math.floor(ageDays)} days old)`,
          plainEnglish:
            "This pool has been trading on Solana for over a month.",
          status: "pass",
        });
      }
    }
  }

  // Pre-swap trade size impact warning
  let tradeWarning: string | null = null;
  if (
    swapAmountUsd &&
    swapAmountUsd > 0 &&
    liq !== null &&
    liq > 0
  ) {
    const pctOfPool = (swapAmountUsd / liq) * 100;
    if (pctOfPool >= 5) {
      tradeWarning = `Your $${swapAmountUsd.toLocaleString()} swap is ${pctOfPool.toFixed(
        1
      )}% of this token's total liquidity (${formatUsdCompact(
        liq
      )}). Expect heavy price slippage — consider a much smaller amount.`;
    } else if (pctOfPool >= 1.5) {
      tradeWarning = `Your $${swapAmountUsd.toLocaleString()} swap is ${pctOfPool.toFixed(
        1
      )}% of pool liquidity (${formatUsdCompact(
        liq
      )}). Splitting into smaller trades can reduce slippage.`;
    }
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const hasCriticalFail = checks.some(
    (c) =>
      c.status === "fail" &&
      (c.id === "freeze-auth" || c.id === "mint-auth" || c.id === "liquidity")
  );

  let level: SafetyLevel;
  let headline: string;
  let summary: string;

  if (clamped >= 75 && !hasCriticalFail) {
    level = "LOOKS_SAFE";
    headline = "Looks Safe to Swap";
    summary =
      "No major onchain red flags found. Liquidity and trading activity look healthy for everyday swaps.";
  } else if (clamped >= 45) {
    level = "USE_CAUTION";
    headline = "Proceed with Caution";
    summary =
      "Some warning signs showed up in the onchain or liquidity checks. Only swap an amount you are comfortable risking.";
  } else {
    level = "HIGH_RISK";
    headline = "High Risk — Think Twice";
    summary =
      "Multiple red flags detected (such as active mint/freeze controls or thin liquidity). New users should avoid this swap.";
  }

  return {
    score: clamped,
    level,
    headline,
    summary,
    checks,
    tradeWarning,
  };
}
