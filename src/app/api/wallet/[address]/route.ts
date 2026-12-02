import { NextRequest, NextResponse } from "next/server";
import {
  getBatchSolanaTokenPrices,
  getSolPriceUsd,
} from "@/lib/coingecko";
import {
  getSolanaWalletHoldings,
  isValidSolanaAddress,
} from "@/lib/solana";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const trimmed = address.trim();

  if (!isValidSolanaAddress(trimmed)) {
    return NextResponse.json(
      { error: "Please enter a valid Solana wallet address." },
      { status: 400 }
    );
  }

  const [holdings, solPriceUsd] = await Promise.all([
    getSolanaWalletHoldings(trimmed),
    getSolPriceUsd(),
  ]);

  const mints = holdings.tokens.map((t) => t.mint);
  const priceMap = await getBatchSolanaTokenPrices(mints);

  const solValueUsd =
    solPriceUsd !== null ? holdings.solBalance * solPriceUsd : null;

  const enrichedTokens = holdings.tokens
    .map((t) => {
      const info = priceMap[t.mint];
      const priceUsd = info?.priceUsd ?? null;
      const valueUsd = priceUsd !== null ? t.uiAmount * priceUsd : null;
      const liquidityUsd = info?.liquidityUsd ?? null;

      let riskFlag: "healthy" | "caution" | "unpriced" = "healthy";
      let riskNote = "Liquid market tracked by CoinGecko";

      if (priceUsd === null) {
        riskFlag = "unpriced";
        riskNote = "No active CoinGecko price — may be illiquid or spam dust";
      } else if (liquidityUsd !== null && liquidityUsd < 25_000) {
        riskFlag = "caution";
        riskNote = "Thin pool liquidity — could face high slippage when selling";
      }

      return {
        mint: t.mint,
        symbol: info?.symbol || `${t.mint.slice(0, 4)}…${t.mint.slice(-4)}`,
        name: info?.name || "Unknown SPL Token",
        imageUrl: info?.imageUrl ?? null,
        uiAmount: t.uiAmount,
        priceUsd,
        valueUsd,
        liquidityUsd,
        program: t.program,
        riskFlag,
        riskNote,
      };
    })
    .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));

  const tokenTotalUsd = enrichedTokens.reduce(
    (sum, t) => sum + (t.valueUsd ?? 0),
    0
  );
  const totalPortfolioUsd = (solValueUsd ?? 0) + tokenTotalUsd;
  const unpricedCount = enrichedTokens.filter(
    (t) => t.riskFlag === "unpriced"
  ).length;
  const thinLiquidityCount = enrichedTokens.filter(
    (t) => t.riskFlag === "caution"
  ).length;

  return NextResponse.json({
    address: trimmed,
    solBalance: holdings.solBalance,
    solPriceUsd,
    solValueUsd,
    totalPortfolioUsd,
    tokenCount: enrichedTokens.length,
    unpricedCount,
    thinLiquidityCount,
    tokens: enrichedTokens.slice(0, 30),
    rpcEndpoint: holdings.rpcEndpoint,
    fetchedAt: new Date().toISOString(),
  });
}
