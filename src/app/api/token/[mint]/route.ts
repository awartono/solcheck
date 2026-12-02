import { NextRequest, NextResponse } from "next/server";
import { getSolanaTokenMarketData } from "@/lib/coingecko";
import { getSolanaMintSafety, isValidSolanaAddress } from "@/lib/solana";
import { evaluateTokenSafety } from "@/lib/safety";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ mint: string }> }
) {
  const { mint } = await context.params;
  const trimmed = mint.trim();

  if (!isValidSolanaAddress(trimmed)) {
    return NextResponse.json(
      { error: "Please enter a valid Solana token mint address." },
      { status: 400 }
    );
  }

  const amountParam = req.nextUrl.searchParams.get("amountUsd");
  const swapAmountUsd =
    amountParam && Number.isFinite(Number(amountParam))
      ? Number(amountParam)
      : undefined;

  const [market, onchain] = await Promise.all([
    getSolanaTokenMarketData(trimmed),
    getSolanaMintSafety(trimmed),
  ]);

  if (!market && !onchain.isValidMint) {
    return NextResponse.json(
      {
        error:
          "Token not found on Solana Mainnet or CoinGecko. Double-check the mint address.",
      },
      { status: 404 }
    );
  }

  const safety = evaluateTokenSafety(market, onchain, swapAmountUsd);

  return NextResponse.json({
    mint: trimmed,
    market,
    onchain,
    safety,
  });
}
