"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Search,
  Wallet,
  ExternalLink,
  Copy,
  Check,
  TrendingUp,
  Info,
  Sparkles,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import type { TokenMarketData, TrendingSolanaToken } from "@/lib/coingecko";
import type { SolanaMintSafety } from "@/lib/solana";
import type { TokenSafetyReport } from "@/lib/safety";

interface TokenCheckResponse {
  mint: string;
  market: TokenMarketData | null;
  onchain: SolanaMintSafety;
  safety: TokenSafetyReport;
  error?: string;
}

interface WalletTokenItem {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  uiAmount: number;
  priceUsd: number | null;
  valueUsd: number | null;
  liquidityUsd: number | null;
  program: string;
  riskFlag: "healthy" | "caution" | "unpriced";
  riskNote: string;
}

interface WalletDigestResponse {
  address: string;
  solBalance: number;
  solPriceUsd: number | null;
  solValueUsd: number | null;
  totalPortfolioUsd: number;
  tokenCount: number;
  unpricedCount: number;
  thinLiquidityCount: number;
  tokens: WalletTokenItem[];
  fetchedAt: string;
  error?: string;
}

const DEFAULT_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const SAMPLE_WALLET = "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY";

const QUICK_TOKENS = [
  { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", symbol: "JUP" },
  { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", symbol: "BONK" },
  { mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", symbol: "WIF" },
  { mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", symbol: "PYTH" },
  { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC" },
];

function fmtUsd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "N/A";
  if (v >= 1_000_000_000) return `$${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v >= 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toPrecision(3)}`;
}

function fmtPrice(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "N/A";
  if (v >= 1000) return `$${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  if (v >= 1) return `$${v.toFixed(3)}`;
  if (v >= 0.001) return `$${v.toFixed(5)}`;
  return `$${v.toFixed(8)}`;
}

declare global {
  interface Window {
    solana?: {
      isPhantom?: boolean;
      connect: () => Promise<{ publicKey: { toString: () => string } }>;
    };
    solflare?: {
      connect: () => Promise<boolean>;
      publicKey?: { toString: () => string };
    };
  }
}

export function SolCheckApp() {
  const searchParams = useSearchParams();
  const initialMint = searchParams.get("mint") || DEFAULT_MINT;

  const [tab, setTab] = useState<"token" | "wallet">("token");

  // Token checker state
  const [mintInput, setMintInput] = useState(initialMint);
  const [swapAmount, setSwapAmount] = useState("100");
  const [tokenLoading, setTokenLoading] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [tokenData, setTokenData] = useState<TokenCheckResponse | null>(null);
  const [trending, setTrending] = useState<TrendingSolanaToken[]>([]);
  const [copiedBlink, setCopiedBlink] = useState(false);

  // Wallet checker state
  const [walletInput, setWalletInput] = useState("");
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletData, setWalletData] = useState<WalletDigestResponse | null>(
    null
  );

  const runTokenCheck = useCallback(
    async (mintToCheck: string, amountStr?: string) => {
      const clean = mintToCheck.trim();
      if (!clean) return;
      setTokenLoading(true);
      setTokenError(null);
      try {
        const amt = amountStr ?? swapAmount;
        const qs = amt && Number(amt) > 0 ? `?amountUsd=${encodeURIComponent(amt)}` : "";
        const res = await fetch(`/api/token/${encodeURIComponent(clean)}${qs}`);
        const json = (await res.json()) as TokenCheckResponse;
        if (!res.ok) {
          setTokenError(json.error || "Could not inspect this token.");
          setTokenData(null);
        } else {
          setTokenData(json);
        }
      } catch {
        setTokenError("Network error while checking token. Please try again.");
      } finally {
        setTokenLoading(false);
      }
    },
    [swapAmount]
  );

  const runWalletCheck = useCallback(async (addr: string) => {
    const clean = addr.trim();
    if (!clean) return;
    setWalletLoading(true);
    setWalletError(null);
    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(clean)}`);
      const json = (await res.json()) as WalletDigestResponse;
      if (!res.ok) {
        setWalletError(json.error || "Could not load wallet.");
        setWalletData(null);
      } else {
        setWalletData(json);
      }
    } catch {
      setWalletError("Network error while auditing wallet. Please try again.");
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const connectBrowserWallet = async () => {
    setWalletError(null);
    try {
      if (window.solana?.connect) {
        const resp = await window.solana.connect();
        const pubkey = resp.publicKey.toString();
        setWalletInput(pubkey);
        await runWalletCheck(pubkey);
        return;
      }
      if (window.solflare?.connect) {
        await window.solflare.connect();
        const pubkey = window.solflare.publicKey?.toString();
        if (pubkey) {
          setWalletInput(pubkey);
          await runWalletCheck(pubkey);
          return;
        }
      }
      setWalletError(
        "No Solana browser wallet detected (Phantom/Solflare). Paste any Solana wallet address below or try the sample wallet."
      );
    } catch {
      setWalletError("Wallet connection was cancelled.");
    }
  };

  useEffect(() => {
    runTokenCheck(initialMint, "100");
    fetch("/api/trending")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.trending)) setTrending(d.trending);
      })
      .catch(() => {});
  }, [initialMint, runTokenCheck]);

  const copyBlinkUrl = () => {
    if (!tokenData) return;
    const blinkUrl = `${window.location.origin}/api/actions/check?mint=${tokenData.mint}`;
    navigator.clipboard.writeText(blinkUrl);
    setCopiedBlink(true);
    setTimeout(() => setCopiedBlink(false), 2000);
  };

  const verdictStyle =
    tokenData?.safety.level === "LOOKS_SAFE"
      ? {
          bg: "bg-emerald-50 border-emerald-200",
          badge: "bg-emerald-600 text-white",
          text: "text-emerald-900",
          Icon: ShieldCheck,
          iconColor: "text-emerald-600",
        }
      : tokenData?.safety.level === "USE_CAUTION"
      ? {
          bg: "bg-amber-50 border-amber-200",
          badge: "bg-amber-500 text-white",
          text: "text-amber-950",
          Icon: AlertTriangle,
          iconColor: "text-amber-600",
        }
      : {
          bg: "bg-rose-50 border-rose-200",
          badge: "bg-rose-600 text-white",
          text: "text-rose-950",
          Icon: ShieldAlert,
          iconColor: "text-rose-600",
        };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900">
                SolCheck
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                Solana Pre-Swap Safety
              </span>
            </div>
          </div>

          <a
            href="https://www.coingecko.com?utm_source=solcheck&utm_medium=referral"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 px-3 py-1.5 rounded-full transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Powered by CoinGecko API</span>
          </a>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8 space-y-6">
        {/* Hero */}
        <section className="text-center space-y-3 max-w-2xl mx-auto">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Check any Solana token before you swap.
          </h1>
          <p className="text-slate-600 text-base">
            No charts or jargon. Paste a token address or connect your wallet to
            get a plain-English safety verdict powered by{" "}
            <span className="font-medium text-slate-800">CoinGecko API</span>{" "}
            and live{" "}
            <span className="font-medium text-slate-800">Solana Mainnet</span>{" "}
            checks.
          </p>

          {/* Segmented Tab Switcher */}
          <div className="inline-flex p-1 bg-slate-200/70 rounded-xl mt-2">
            <button
              type="button"
              onClick={() => setTab("token")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                tab === "token"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Search className="w-4 h-4" />
              Pre-Swap Token Check
            </button>
            <button
              type="button"
              onClick={() => setTab("wallet")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                tab === "wallet"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Wallet className="w-4 h-4" />
              Wallet Portfolio Audit
            </button>
          </div>
        </section>

        {/* TAB 1: PRE-SWAP TOKEN CHECK */}
        {tab === "token" && (
          <div className="space-y-6">
            {/* Search Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runTokenCheck(mintInput, swapAmount);
                }}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3"
              >
                <div className="sm:col-span-7">
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Solana Token Address
                  </label>
                  <input
                    type="text"
                    value={mintInput}
                    onChange={(e) => setMintInput(e.target.value)}
                    placeholder="Paste Solana mint address..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Swap Size ($ USD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10"
                    value={swapAmount}
                    onChange={(e) => setSwapAmount(e.target.value)}
                    placeholder="100"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2 flex items-end">
                  <button
                    type="submit"
                    disabled={tokenLoading}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {tokenLoading ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    Check
                  </button>
                </div>
              </form>

              {/* Quick chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-medium text-slate-500">
                  Popular:
                </span>
                {QUICK_TOKENS.map((t) => (
                  <button
                    key={t.mint}
                    type="button"
                    onClick={() => {
                      setMintInput(t.mint);
                      runTokenCheck(t.mint, swapAmount);
                    }}
                    className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                      mintInput === t.mint
                        ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {t.symbol}
                  </button>
                ))}
              </div>

              {/* Trending Solana Pools from CoinGecko */}
              {trending.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                    Trending on CoinGecko:
                  </span>
                  {trending.slice(0, 5).map((t) => (
                    <button
                      key={t.mint}
                      type="button"
                      onClick={() => {
                        setMintInput(t.mint);
                        runTokenCheck(t.mint, swapAmount);
                      }}
                      className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 transition cursor-pointer"
                    >
                      {t.symbol}
                      {t.priceChange24h !== null && (
                        <span
                          className={`ml-1 ${
                            t.priceChange24h >= 0
                              ? "text-emerald-600"
                              : "text-rose-600"
                          }`}
                        >
                          {t.priceChange24h >= 0 ? "+" : ""}
                          {t.priceChange24h.toFixed(1)}%
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {tokenError && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800">
                {tokenError}
              </div>
            )}

            {/* Safety Report Card */}
            {tokenData && !tokenLoading && (
              <div className="space-y-4">
                {/* Traffic-Light Verdict Banner */}
                <div
                  className={`rounded-2xl border p-6 shadow-sm ${verdictStyle.bg}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                      {tokenData.market?.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={tokenData.market.imageUrl}
                          alt={tokenData.market.symbol}
                          className="w-12 h-12 rounded-full bg-white border border-slate-200 object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-white border border-slate-200 flex items-center justify-center shrink-0">
                          <verdictStyle.Icon
                            className={`w-6 h-6 ${verdictStyle.iconColor}`}
                          />
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-xl font-bold text-slate-900">
                            {tokenData.market?.name || "Solana Token"}{" "}
                            <span className="text-slate-500 font-semibold">
                              ({tokenData.market?.symbol || "SPL"})
                            </span>
                          </h2>
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-full ${verdictStyle.badge}`}
                          >
                            {tokenData.safety.headline}
                          </span>
                        </div>
                        <p className={`text-sm mt-1 ${verdictStyle.text}`}>
                          {tokenData.safety.summary}
                        </p>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center shrink-0 bg-white/80 rounded-xl px-4 py-2.5 border border-slate-200/70">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Safety Score
                      </span>
                      <span className="text-3xl font-extrabold text-slate-900">
                        {tokenData.safety.score}
                        <span className="text-sm font-medium text-slate-400">
                          /100
                        </span>
                      </span>
                    </div>
                  </div>

                  {tokenData.safety.tradeWarning && (
                    <div className="mt-4 rounded-xl bg-white/90 border border-amber-300 p-3 text-sm text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{tokenData.safety.tradeWarning}</span>
                    </div>
                  )}
                </div>

                {/* 4 Simple Market & Onchain Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <div className="text-xs font-medium text-slate-500">
                      Live Price
                    </div>
                    <div className="text-lg font-bold text-slate-900 mt-1">
                      {fmtPrice(tokenData.market?.priceUsd)}
                    </div>
                    {tokenData.market?.priceChange24h !== null &&
                      tokenData.market?.priceChange24h !== undefined && (
                        <div
                          className={`text-xs font-semibold mt-0.5 ${
                            tokenData.market.priceChange24h >= 0
                              ? "text-emerald-600"
                              : "text-rose-600"
                          }`}
                        >
                          {tokenData.market.priceChange24h >= 0 ? "+" : ""}
                          {tokenData.market.priceChange24h.toFixed(2)}% (24h)
                        </div>
                      )}
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <div className="text-xs font-medium text-slate-500">
                      Pool Liquidity
                    </div>
                    <div className="text-lg font-bold text-slate-900 mt-1">
                      {fmtUsd(tokenData.market?.totalLiquidityUsd)}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {tokenData.market?.topPoolDex
                        ? `Top DEX: ${tokenData.market.topPoolDex}`
                        : "Solana DEX pools"}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <div className="text-xs font-medium text-slate-500">
                      24h Volume
                    </div>
                    <div className="text-lg font-bold text-slate-900 mt-1">
                      {fmtUsd(tokenData.market?.volume24hUsd)}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      FDV: {fmtUsd(tokenData.market?.fdvUsd)}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <div className="text-xs font-medium text-slate-500">
                      {tokenData.onchain.top5HolderPct !== null
                        ? "Top 5 Holders"
                        : "Onchain Authorities"}
                    </div>
                    <div className="text-lg font-bold text-slate-900 mt-1">
                      {tokenData.onchain.top5HolderPct !== null
                        ? `${tokenData.onchain.top5HolderPct.toFixed(1)}%`
                        : !tokenData.onchain.mintAuthority &&
                          !tokenData.onchain.freezeAuthority
                        ? "Both Revoked"
                        : "Active Control"}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Live Solana Mainnet RPC
                    </div>
                  </div>
                </div>

                {/* Plain-English Safety Checklist */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-slate-900">
                      Plain-English Safety Checklist
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={copyBlinkUrl}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                      >
                        {copiedBlink ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Copied Blink URL
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy Solana Blink URL
                          </>
                        )}
                      </button>
                      <a
                        href={`https://solscan.io/token/${tokenData.mint}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                      >
                        Solscan
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {tokenData.safety.checks.map((item) => (
                      <div
                        key={item.id}
                        className="py-3 flex items-start gap-3"
                      >
                        {item.status === "pass" && (
                          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        )}
                        {item.status === "warn" && (
                          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                        )}
                        {item.status === "fail" && (
                          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                        )}
                        {item.status === "info" && (
                          <Info className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {item.label}
                          </div>
                          <div className="text-sm text-slate-600">
                            {item.plainEnglish}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Market data by{" "}
                      <a
                        href="https://www.coingecko.com?utm_source=solcheck&utm_medium=referral"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-emerald-700"
                      >
                        CoinGecko API
                      </a>{" "}
                      • Mint & holder checks via Solana Mainnet RPC
                    </span>
                    <span className="font-mono">
                      Mint: {tokenData.mint.slice(0, 6)}…
                      {tokenData.mint.slice(-6)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: WALLET PORTFOLIO AUDIT */}
        {tab === "wallet" && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Audit Any Solana Wallet
                  </h2>
                  <p className="text-xs text-slate-500">
                    Read-only check — never asks you to sign a transaction or
                    spend funds.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={connectBrowserWallet}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    Connect Phantom / Solflare
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWalletInput(SAMPLE_WALLET);
                      runWalletCheck(SAMPLE_WALLET);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                  >
                    Try Sample Wallet
                  </button>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runWalletCheck(walletInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  value={walletInput}
                  onChange={(e) => setWalletInput(e.target.value)}
                  placeholder="Paste any Solana wallet address..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="submit"
                  disabled={walletLoading}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {walletLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  Audit Wallet
                </button>
              </form>
            </div>

            {walletError && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800">
                {walletError}
              </div>
            )}

            {walletData && !walletLoading && (
              <div className="space-y-4">
                {/* Portfolio Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <div className="text-xs font-medium text-slate-500">
                      Estimated Portfolio Value
                    </div>
                    <div className="text-2xl font-extrabold text-slate-900 mt-1">
                      {fmtUsd(walletData.totalPortfolioUsd)}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Priced live via CoinGecko API
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <div className="text-xs font-medium text-slate-500">
                      Native SOL Balance
                    </div>
                    <div className="text-2xl font-extrabold text-slate-900 mt-1">
                      {walletData.solBalance.toFixed(4)} SOL
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {fmtUsd(walletData.solValueUsd)} (SOL @{" "}
                      {fmtPrice(walletData.solPriceUsd)})
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <div className="text-xs font-medium text-slate-500">
                      Token Health Summary
                    </div>
                    <div className="text-2xl font-extrabold text-slate-900 mt-1">
                      {walletData.tokenCount} SPL Tokens
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {walletData.unpricedCount} unpriced/dust •{" "}
                      {walletData.thinLiquidityCount} thin liquidity
                    </div>
                  </div>
                </div>

                {/* Holdings List */}
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="font-bold text-sm text-slate-900">
                      Token Holdings (click any token to run full safety check)
                    </h3>
                  </div>

                  {walletData.tokens.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500">
                      No non-zero SPL tokens found in this wallet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {walletData.tokens.map((tok) => (
                        <div
                          key={tok.mint}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {tok.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={tok.imageUrl}
                                alt={tok.symbol}
                                className="w-9 h-9 rounded-full border border-slate-200 object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-600 shrink-0">
                                {tok.symbol.slice(0, 3)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-slate-900 truncate">
                                  {tok.name}
                                </span>
                                <span className="text-xs font-medium text-slate-500">
                                  {tok.symbol}
                                </span>
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                    tok.riskFlag === "healthy"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : tok.riskFlag === "caution"
                                      ? "bg-amber-50 text-amber-700"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {tok.riskFlag === "healthy"
                                    ? "Liquid"
                                    : tok.riskFlag === "caution"
                                    ? "Thin Liquidity"
                                    : "Unpriced / Dust"}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                {tok.riskNote}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                            <div className="text-right">
                              <div className="text-sm font-bold text-slate-900">
                                {fmtUsd(tok.valueUsd)}
                              </div>
                              <div className="text-xs text-slate-500">
                                {tok.uiAmount.toLocaleString(undefined, {
                                  maximumFractionDigits: 4,
                                })}{" "}
                                {tok.symbol}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setMintInput(tok.mint);
                                setTab("token");
                                runTokenCheck(tok.mint, swapAmount);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition cursor-pointer"
                            >
                              Inspect
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer with CoinGecko Attribution */}
      <footer className="border-t border-slate-200 bg-white py-5 mt-10">
        <div className="max-w-4xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            SolCheck — Built for the CoinGecko × Superteam Long Tail Hackathon
            (Consumer Apps Track). Not financial advice.
          </div>
          <a
            href="https://www.coingecko.com?utm_source=solcheck&utm_medium=referral"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-slate-700 hover:text-emerald-700"
          >
            Market & Onchain Data powered by CoinGecko API
          </a>
        </div>
      </footer>
    </div>
  );
}
