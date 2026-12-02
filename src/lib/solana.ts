export interface SolanaMintSafety {
  mint: string;
  isValidMint: boolean;
  tokenProgram: string | null;
  decimals: number | null;
  totalSupplyUi: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  top1HolderPct: number | null;
  top5HolderPct: number | null;
  top10HolderPct: number | null;
  largestHolders: Array<{
    address: string;
    uiAmount: number;
    pctOfSupply: number;
  }>;
  rpcEndpoint: string;
}

export interface WalletTokenHolding {
  mint: string;
  uiAmount: number;
  decimals: number;
  program: "SPL Token" | "Token-2022";
}

export interface SolanaWalletHoldings {
  address: string;
  solBalance: number;
  tokens: WalletTokenHolding[];
  rpcEndpoint: string;
}

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export function isValidSolanaAddress(address: string): boolean {
  return BASE58_REGEX.test(address.trim());
}

function getRpcUrl(): string {
  return (
    process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com"
  );
}

async function rpcCall<T>(
  method: string,
  params: unknown[],
  timeoutMs = 9000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(getRpcUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method,
        params,
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: T; error?: unknown };
    if (json.error) return null;
    return json.result ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getSolanaMintSafety(
  mint: string
): Promise<SolanaMintSafety> {
  const rpcEndpoint = getRpcUrl();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [accountInfo, largestAccounts] = await Promise.all([
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rpcCall<any>("getAccountInfo", [mint, { encoding: "jsonParsed" }]),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rpcCall<any>("getTokenLargestAccounts", [mint]),
  ]);

  const parsedInfo = accountInfo?.value?.data?.parsed?.info ?? null;
  const parsedType = accountInfo?.value?.data?.parsed?.type ?? null;
  const tokenProgram: string | null =
    accountInfo?.value?.data?.program ?? accountInfo?.value?.owner ?? null;

  const isValidMint = parsedType === "mint" && parsedInfo !== null;
  const decimals =
    typeof parsedInfo?.decimals === "number" ? parsedInfo.decimals : null;
  const rawSupply =
    typeof parsedInfo?.supply === "string" ? Number(parsedInfo.supply) : null;
  const totalSupplyUi =
    rawSupply !== null && decimals !== null && Number.isFinite(rawSupply)
      ? rawSupply / Math.pow(10, decimals)
      : null;

  const mintAuthority: string | null = parsedInfo?.mintAuthority ?? null;
  const freezeAuthority: string | null = parsedInfo?.freezeAuthority ?? null;

  const holdersRaw: Array<{ address: string; uiAmount: number | null }> =
    Array.isArray(largestAccounts?.value) ? largestAccounts.value : [];

  const largestHolders =
    totalSupplyUi && totalSupplyUi > 0
      ? holdersRaw.slice(0, 10).map((h) => {
          const uiAmount = typeof h.uiAmount === "number" ? h.uiAmount : 0;
          return {
            address: h.address,
            uiAmount,
            pctOfSupply: Math.min(100, (uiAmount / totalSupplyUi) * 100),
          };
        })
      : [];

  const sumPct = (count: number) =>
    largestHolders.length > 0
      ? Math.min(
          100,
          largestHolders
            .slice(0, count)
            .reduce((acc, h) => acc + h.pctOfSupply, 0)
        )
      : null;

  return {
    mint,
    isValidMint,
    tokenProgram,
    decimals,
    totalSupplyUi,
    mintAuthority,
    freezeAuthority,
    top1HolderPct: sumPct(1),
    top5HolderPct: sumPct(5),
    top10HolderPct: sumPct(10),
    largestHolders,
    rpcEndpoint,
  };
}

export async function getSolanaWalletHoldings(
  address: string
): Promise<SolanaWalletHoldings> {
  const rpcEndpoint = getRpcUrl();

  const [balRes, splRes, t22Res] = await Promise.all([
    rpcCall<{ value?: number }>("getBalance", [address]),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rpcCall<{ value?: any[] }>("getTokenAccountsByOwner", [
      address,
      { programId: SPL_TOKEN_PROGRAM },
      { encoding: "jsonParsed" },
    ]),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rpcCall<{ value?: any[] }>("getTokenAccountsByOwner", [
      address,
      { programId: TOKEN_2022_PROGRAM },
      { encoding: "jsonParsed" },
    ]),
  ]);

  const solBalance =
    typeof balRes?.value === "number" ? balRes.value / 1e9 : 0;

  const tokens: WalletTokenHolding[] = [];

  const collect = (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    accounts: any[] | undefined,
    program: "SPL Token" | "Token-2022"
  ) => {
    if (!Array.isArray(accounts)) return;
    for (const acc of accounts) {
      const info = acc?.account?.data?.parsed?.info;
      const uiAmount = info?.tokenAmount?.uiAmount;
      const decimals = info?.tokenAmount?.decimals;
      const mint = info?.mint;
      if (
        typeof mint === "string" &&
        typeof uiAmount === "number" &&
        uiAmount > 0 &&
        decimals > 0 // skip 0-decimal NFTs
      ) {
        tokens.push({
          mint,
          uiAmount,
          decimals,
          program,
        });
      }
    }
  };

  collect(splRes?.value, "SPL Token");
  collect(t22Res?.value, "Token-2022");

  // Merge duplicate token accounts for same mint
  const merged = new Map<string, WalletTokenHolding>();
  for (const t of tokens) {
    const existing = merged.get(t.mint);
    if (existing) {
      existing.uiAmount += t.uiAmount;
    } else {
      merged.set(t.mint, { ...t });
    }
  }

  return {
    address,
    solBalance,
    tokens: Array.from(merged.values()),
    rpcEndpoint,
  };
}
