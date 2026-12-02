import { NextResponse } from "next/server";
import {
  getSolanaTrendingTokens,
  POPULAR_SOLANA_TOKENS,
} from "@/lib/coingecko";

export async function GET() {
  const { tokens, source } = await getSolanaTrendingTokens();
  return NextResponse.json({
    trending: tokens,
    popular: POPULAR_SOLANA_TOKENS,
    source,
    fetchedAt: new Date().toISOString(),
  });
}
