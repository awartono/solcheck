import { NextRequest, NextResponse } from "next/server";
import { getSolanaTokenMarketData } from "@/lib/coingecko";
import { getSolanaMintSafety, isValidSolanaAddress } from "@/lib/solana";
import { evaluateTokenSafety, formatUsdCompact } from "@/lib/safety";

const SOLANA_ACTIONS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: SOLANA_ACTIONS_HEADERS,
  });
}

export async function GET(req: NextRequest) {
  const mint =
    req.nextUrl.searchParams.get("mint")?.trim() ||
    "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    req.nextUrl.origin;

  if (!isValidSolanaAddress(mint)) {
    return NextResponse.json(
      { message: "Invalid Solana token mint address." },
      { status: 400, headers: SOLANA_ACTIONS_HEADERS }
    );
  }

  const [market, onchain] = await Promise.all([
    getSolanaTokenMarketData(mint),
    getSolanaMintSafety(mint),
  ]);
  const safety = evaluateTokenSafety(market, onchain);

  const symbol = market?.symbol || "SPL Token";
  const priceStr =
    market?.priceUsd !== null && market?.priceUsd !== undefined
      ? `$${market.priceUsd < 0.01 ? market.priceUsd.toFixed(6) : market.priceUsd.toFixed(4)}`
      : "N/A";

  const payload = {
    type: "action",
    icon:
      market?.imageUrl ||
      "https://assets.coingecko.com/coins/images/4128/large/solana.png",
    title: `SolCheck: ${symbol} — ${safety.headline} (${safety.score}/100)`,
    description: `${safety.summary} Price: ${priceStr} | Liquidity: ${formatUsdCompact(
      market?.totalLiquidityUsd ?? null
    )} | 24h Vol: ${formatUsdCompact(
      market?.volume24hUsd ?? null
    )} | Mint Auth: ${
      onchain.mintAuthority ? "Active" : "Revoked"
    } | Freeze Auth: ${
      onchain.freezeAuthority ? "Active" : "Disabled"
    }. Powered by CoinGecko API + Solana Mainnet RPC.`,
    label: `Open Full Report (${safety.score}/100)`,
    links: {
      actions: [
        {
          type: "external-link",
          label: `View Full ${symbol} Safety Report`,
          href: `${baseUrl}/?mint=${encodeURIComponent(mint)}`,
        },
        {
          type: "external-link",
          label: "Check Another Token",
          href: `${baseUrl}/?mint={mint}`,
          parameters: [
            {
              name: "mint",
              label: "Paste Solana token mint address",
              required: true,
            },
          ],
        },
      ],
    },
  };

  return NextResponse.json(payload, { headers: SOLANA_ACTIONS_HEADERS });
}
