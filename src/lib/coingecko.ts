export interface TokenMarketData {
  mint: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  priceUsd: number | null;
  priceChange24h: number | null;
  volume24hUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  totalLiquidityUsd: number | null;
  topPoolName: string | null;
  topPoolAddress: string | null;
  topPoolCreatedAt: string | null;
  topPoolDex: string | null;
  buys24h: number | null;
  sells24h: number | null;
  apiMode: "pro" | "demo" | "public";
  sourceEndpoints: string[];
  fetchedAt: string;
}

export interface TrendingSolanaToken {
  mint: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  priceChange24h: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  poolName: string;
}

export const POPULAR_SOLANA_TOKENS: Array<{
  mint: string;
  symbol: string;
  name: string;
}> = [
  {
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    symbol: "JUP",
    name: "Jupiter",
  },
  {
    mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    symbol: "BONK",
    name: "Bonk",
  },
  {
    mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    symbol: "WIF",
    name: "dogwifhat",
  },
  {
    mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
    symbol: "PYTH",
    name: "Pyth Network",
  },
  {
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    symbol: "USDC",
    name: "USD Coin",
  },
];

function getCoinGeckoConfig(): {
  mode: "pro" | "demo" | "public";
  cgBase: string;
  onchainBase: string;
  headers: Record<string, string>;
} {
  const apiKey = process.env.COINGECKO_API_KEY?.trim() || "";
  const tier = (process.env.COINGECKO_API_TIER || "pro").toLowerCase();

  if (apiKey && tier === "pro") {
    return {
      mode: "pro" as const,
      cgBase: "https://pro-api.coingecko.com/api/v3",
      onchainBase: "https://pro-api.coingecko.com/api/v3/onchain",
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": apiKey,
      },
    };
  }

  if (apiKey && tier === "demo") {
    return {
      mode: "demo" as const,
      cgBase: "https://api.coingecko.com/api/v3",
      onchainBase: "https://api.geckoterminal.com/api/v2",
      headers: {
        accept: "application/json",
        "x-cg-demo-api-key": apiKey,
      },
    };
  }

  return {
    mode: "public" as const,
    cgBase: "https://api.coingecko.com/api/v3",
    onchainBase: "https://api.geckoterminal.com/api/v2",
    headers: {
      accept: "application/json",
    },
  };
}

function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

async function fetchJson<T>(
  url: string,
  headers: Record<string, string>,
  timeoutMs = 9000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers,
      signal: controller.signal,
      next: { revalidate: 30 },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getSolanaTokenMarketData(
  mint: string
): Promise<TokenMarketData | null> {
  const cfg = getCoinGeckoConfig();
  const sourceEndpoints: string[] = [];

  const tokenUrl = `${cfg.onchainBase}/networks/solana/tokens/${encodeURIComponent(
    mint
  )}?include=top_pools`;

  const onchainHeaders =
    cfg.mode === "pro"
      ? cfg.headers
      : { accept: "application/json" };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tokenResp = await fetchJson<any>(tokenUrl, onchainHeaders);
  if (tokenResp?.data?.attributes) {
    sourceEndpoints.push(
      cfg.mode === "pro"
        ? "CoinGecko Pro Onchain: /onchain/networks/solana/tokens/{address}?include=top_pools"
        : "CoinGecko / GeckoTerminal Onchain: /networks/solana/tokens/{address}?include=top_pools"
    );
  }

  const attrs = tokenResp?.data?.attributes;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const included: any[] = Array.isArray(tokenResp?.included)
    ? tokenResp.included
    : [];

  const pools = included.filter((item) => item?.type === "pool");
  pools.sort((a, b) => {
    const liqA = toNum(a?.attributes?.reserve_in_usd) ?? 0;
    const liqB = toNum(b?.attributes?.reserve_in_usd) ?? 0;
    return liqB - liqA;
  });
  const topPool = pools[0]?.attributes ?? null;
  const topPoolDexId: string | null =
    pools[0]?.relationships?.dex?.data?.id ?? null;

  // Also query CoinGecko /simple/token_price/solana for verified 24h change & market cap
  const simplePriceUrl = `${cfg.cgBase}/simple/token_price/solana?contract_addresses=${encodeURIComponent(
    mint
  )}&vs_currencies=usd&include_market_cap=true&include_24hr_vol=true&include_24hr_change=true`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const simpleResp = await fetchJson<Record<string, any>>(
    simplePriceUrl,
    cfg.headers
  );
  const simpleData =
    simpleResp?.[mint] ?? simpleResp?.[mint.toLowerCase()] ?? null;
  if (simpleData) {
    sourceEndpoints.push(
      "CoinGecko API: /simple/token_price/solana"
    );
  }

  if (!attrs && !simpleData) {
    return null;
  }

  const totalLiquidityUsd =
    toNum(attrs?.total_reserve_in_usd) ??
    toNum(topPool?.reserve_in_usd) ??
    null;

  const priceUsd =
    toNum(attrs?.price_usd) ??
    toNum(simpleData?.usd) ??
    toNum(topPool?.base_token_price_usd) ??
    null;

  const priceChange24h =
    toNum(simpleData?.usd_24h_change) ??
    toNum(topPool?.price_change_percentage?.h24) ??
    null;

  const volume24hUsd =
    toNum(attrs?.volume_usd?.h24) ??
    toNum(simpleData?.usd_24h_vol) ??
    toNum(topPool?.volume_usd?.h24) ??
    null;

  const marketCapUsd =
    toNum(attrs?.market_cap_usd) ??
    toNum(simpleData?.usd_market_cap) ??
    null;

  const fdvUsd = toNum(attrs?.fdv_usd) ?? toNum(topPool?.fdv_usd) ?? null;

  const buys24h = toNum(topPool?.transactions?.h24?.buys);
  const sells24h = toNum(topPool?.transactions?.h24?.sells);

  return {
    mint,
    name: attrs?.name || "Unknown Solana Token",
    symbol: (attrs?.symbol || "TOKEN").toUpperCase(),
    imageUrl:
      typeof attrs?.image_url === "string" && attrs.image_url !== "missing.png"
        ? attrs.image_url
        : null,
    coingeckoCoinId: attrs?.coingecko_coin_id ?? null,
    priceUsd,
    priceChange24h,
    volume24hUsd,
    marketCapUsd,
    fdvUsd,
    totalLiquidityUsd,
    topPoolName: topPool?.name ?? null,
    topPoolAddress: topPool?.address ?? null,
    topPoolCreatedAt: topPool?.pool_created_at ?? null,
    topPoolDex: topPoolDexId,
    buys24h,
    sells24h,
    apiMode: cfg.mode,
    sourceEndpoints,
    fetchedAt: new Date().toISOString(),
  };
}

export async function getSolanaTrendingTokens(): Promise<{
  tokens: TrendingSolanaToken[];
  source: string;
}> {
  const cfg = getCoinGeckoConfig();
  const url = `${cfg.onchainBase}/networks/solana/trending_pools?include=base_token&page=1`;
  const headers = cfg.mode === "pro" ? cfg.headers : { accept: "application/json" };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const resp = await fetchJson<any>(url, headers);
  if (!resp?.data || !Array.isArray(resp.data)) {
    return { tokens: [], source: "CoinGecko Onchain API" };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const includedMap = new Map<string, any>();
  if (Array.isArray(resp.included)) {
    for (const item of resp.included) {
      if (item?.id) includedMap.set(item.id, item.attributes);
    }
  }

  const seen = new Set<string>();
  const tokens: TrendingSolanaToken[] = [];

  for (const pool of resp.data) {
    const baseTokenId: string | undefined =
      pool?.relationships?.base_token?.data?.id;
    if (!baseTokenId) continue;
    const mint = baseTokenId.replace(/^solana_/, "");
    if (!mint || seen.has(mint)) continue;
    seen.add(mint);

    const tokenAttrs = includedMap.get(baseTokenId);
    const poolAttrs = pool?.attributes;

    tokens.push({
      mint,
      name: tokenAttrs?.name || poolAttrs?.name?.split("/")[0]?.trim() || "Token",
      symbol: (tokenAttrs?.symbol || "SPL").toUpperCase(),
      imageUrl:
        typeof tokenAttrs?.image_url === "string" &&
        tokenAttrs.image_url !== "missing.png"
          ? tokenAttrs.image_url
          : null,
      priceUsd: toNum(poolAttrs?.base_token_price_usd),
      priceChange24h: toNum(poolAttrs?.price_change_percentage?.h24),
      volume24hUsd: toNum(poolAttrs?.volume_usd?.h24),
      liquidityUsd: toNum(poolAttrs?.reserve_in_usd),
      poolName: poolAttrs?.name || "",
    });

    if (tokens.length >= 6) break;
  }

  return {
    tokens,
    source:
      cfg.mode === "pro"
        ? "CoinGecko Pro Onchain: /onchain/networks/solana/trending_pools"
        : "CoinGecko / GeckoTerminal Onchain: /networks/solana/trending_pools",
  };
}

export async function getSolPriceUsd(): Promise<number | null> {
  const cfg = getCoinGeckoConfig();
  const url = `${cfg.cgBase}/simple/price?ids=solana&vs_currencies=usd`;
  const resp = await fetchJson<{ solana?: { usd?: number } }>(url, cfg.headers);
  return toNum(resp?.solana?.usd);
}

export async function getBatchSolanaTokenPrices(
  mints: string[]
): Promise<
  Record<
    string,
    {
      priceUsd: number | null;
      symbol?: string;
      name?: string;
      imageUrl?: string | null;
      liquidityUsd?: number | null;
      priceChange24h?: number | null;
    }
  >
> {
  if (mints.length === 0) return {};
  const cfg = getCoinGeckoConfig();
  const unique = Array.from(new Set(mints)).slice(0, 30);
  const result: Record<
    string,
    {
      priceUsd: number | null;
      symbol?: string;
      name?: string;
      imageUrl?: string | null;
      liquidityUsd?: number | null;
      priceChange24h?: number | null;
    }
  > = {};

  const multiUrl = `${cfg.onchainBase}/networks/solana/tokens/multi/${encodeURIComponent(
    unique.join(",")
  )}`;
  const headers = cfg.mode === "pro" ? cfg.headers : { accept: "application/json" };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const resp = await fetchJson<any>(multiUrl, headers);
  if (Array.isArray(resp?.data)) {
    for (const item of resp.data) {
      const attrs = item?.attributes;
      const addr: string | undefined = attrs?.address;
      if (!addr) continue;
      result[addr] = {
        priceUsd: toNum(attrs?.price_usd),
        symbol: attrs?.symbol ? String(attrs.symbol).toUpperCase() : undefined,
        name: attrs?.name || undefined,
        imageUrl:
          typeof attrs?.image_url === "string" &&
          attrs.image_url !== "missing.png"
            ? attrs.image_url
            : null,
        liquidityUsd: toNum(attrs?.total_reserve_in_usd),
        priceChange24h: null,
      };
    }
  }

  // Fill any missing prices with /simple/token_price/solana
  const missing = unique.filter((m) => result[m]?.priceUsd == null);
  if (missing.length > 0) {
    const simpleUrl = `${cfg.cgBase}/simple/token_price/solana?contract_addresses=${encodeURIComponent(
      missing.join(",")
    )}&vs_currencies=usd&include_24hr_change=true`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const simpleResp = await fetchJson<Record<string, any>>(
      simpleUrl,
      cfg.headers
    );
    if (simpleResp) {
      for (const m of missing) {
        const entry = simpleResp[m] ?? simpleResp[m.toLowerCase()];
        if (entry) {
          result[m] = {
            ...result[m],
            priceUsd: toNum(entry.usd),
            priceChange24h: toNum(entry.usd_24h_change),
          };
        }
      }
    }
  }

  return result;
}
