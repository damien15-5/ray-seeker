import { Buffer } from "node:buffer";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "npm:@solana/web3.js@1.95.8";
import bs58 from "npm:bs58@6.0.0";

// =============================================================================
// Constants
// =============================================================================

const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const SYSVAR_RENT_PUBKEY = new PublicKey("SysvarRent111111111111111111111111111111111");

const SOL = "So11111111111111111111111111111111111111112";
const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const RUGME = "Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU";

const SAFE: Record<string, string> = {
  JUP,
  SOL,
  NVDAX: Deno.env.get("NVDAX_MINT")?.trim() || "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
  TSLAX: Deno.env.get("TSLAX_MINT")?.trim() || "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
};

const CORE_UNIVERSE: Record<string, string> = {
  SOL,
  JUP,
  RUGME,
  NVDAX: SAFE.NVDAX,
  TSLAX: SAFE.TSLAX,
};

const LABEL = "Devnet Mirror Mode · Live CoinGecko Pricing";
const ATTRIBUTION = "Market data powered by CoinGecko and GeckoTerminal";
const MINT_LEN = 82;
const ADDRESS_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// =============================================================================
// Types & Errors
// =============================================================================

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface MirrorRow {
  mainnet_address: string;
  devnet_mint: string;
  symbol: string;
  name: string | null;
  decimals: number;
  created_at: number | null;
}

interface PendingRow {
  message_hash: string;
  wallet: string;
  mint: string;
  address: string;
  amount: number;
  cost_usd: number;
  decision: string;
  created_at: number;
}

interface TradeRow {
  signature: string;
  wallet: string;
  mint: string;
  address: string;
  amount: number;
  cost_usd: number;
  decision: string;
  created_at: number;
}

interface TokenData {
  address: string;
  name: string | null;
  symbol: string | null;
  price_usd: number | null;
  price_change_24h_pct: number | null;
  liquidity_usd: number | null;
  gt_score: number | null;
  top_10_holder_pct: number | null;
  mint_authority_active: boolean | null;
  freeze_authority_active: boolean | null;
  pools: Array<{
    address: string | null;
    name: string | null;
    reserve_usd: number | null;
    price_change_24h_pct: number | null;
  }>;
  data_source: string[];
  updated_at: number;
}

interface RiskEvaluation {
  verdict: "SAFE" | "CAUTION" | "HIGH_RISK";
  flags: string[];
}

interface CounterPick {
  symbol: string;
  name: string;
  address: string;
  price_usd: number;
  price_change_24h_pct: number | null;
  liquidity_usd: number | null;
  gt_score: number | null;
  data_source: string;
  note: string;
}

interface UniverseEntry {
  address: string;
  core_id?: string;
  name?: string | null;
  symbol?: string | null;
  price_usd?: number | null;
  liquidity_usd?: number | null;
  gt_score?: number | null;
  price_change_24h_pct?: number | null;
  volume_24h_usd?: number | null;
  data_source?: string;
  updated_at?: number;
  mirror_mint?: string | null;
  mirror_symbol?: string | null;
}

// =============================================================================
// Encoding & Crypto Helpers
// =============================================================================

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function u64LE(value: bigint): Uint8Array {
  const buf = new Uint8Array(8);
  const view = new DataView(buf.buffer);
  view.setBigUint64(0, value, true);
  return buf;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

// =============================================================================
// Raw SPL Token Instruction Helpers (Zero @solana/spl-token CJS dependency)
// =============================================================================

function getAssociatedTokenAddress(owner: PublicKey, mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [owner.toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    ASSOCIATED_TOKEN_PROGRAM_ID,
  )[0];
}

function createAssociatedTokenAccountIdempotentInstruction(
  payer: PublicKey,
  owner: PublicKey,
  mint: PublicKey,
): TransactionInstruction {
  const ata = getAssociatedTokenAddress(owner, mint);
  return new TransactionInstruction({
    programId: ASSOCIATED_TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: ata, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: false, isWritable: false },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(Uint8Array.from([1])) as unknown as never,
  });
}

function initializeMintInstruction(
  mint: PublicKey,
  decimals: number,
  mintAuthority: PublicKey,
): TransactionInstruction {
  const data = new Uint8Array(67);
  data[0] = 0; // InitializeMint
  data[1] = decimals & 0xff;
  data.set(mintAuthority.toBytes(), 2);
  data[34] = 0; // COption::None for freezeAuthority
  // bytes 35..66 remain 0

  return new TransactionInstruction({
    programId: TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: mint, isSigner: false, isWritable: true },
      { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(data) as unknown as never,
  });
}

function mintToInstruction(
  mint: PublicKey,
  dest: PublicKey,
  authority: PublicKey,
  units: bigint,
): TransactionInstruction {
  const data = new Uint8Array(9);
  data[0] = 7; // MintTo
  data.set(u64LE(units), 1);

  return new TransactionInstruction({
    programId: TOKEN_PROGRAM_ID,
    keys: [
      { pubkey: mint, isSigner: false, isWritable: true },
      { pubkey: dest, isSigner: false, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false },
    ],
    data: Buffer.from(data) as unknown as never,
  });
}

// =============================================================================
// Supabase Postgres Helper
// =============================================================================

let _supabase: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (_supabase) return _supabase;
  const url = Deno.env.get("SUPABASE_URL")?.trim();
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  if (!url || !key) {
    throw new HttpError(503, "Supabase environment not configured");
  }
  _supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _supabase;
}

// =============================================================================
// Market Data, Rate Limiter, 30s Cache & Deterministic Guardrails
// =============================================================================

function extractAddress(text: string): string | null {
  const match = ADDRESS_RE.exec(text.trim());
  return match ? match[0] : null;
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function authorityActive(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "yes" || normalized === "true") return true;
    if (normalized === "no" || normalized === "false") return false;
  }
  return null;
}

function evaluateRisk(tokenData: Partial<TokenData>, rules: Record<string, unknown> = {}): RiskEvaluation {
  const flags: string[] = [];
  const rawScore = tokenData.gt_score ?? null;
  const rawTop = tokenData.top_10_holder_pct ?? null;
  const rawLiquidity = tokenData.liquidity_usd ?? null;
  const rawMint = tokenData.mint_authority_active ?? null;

  const score = rawScore === null ? 0 : rawScore;
  const top = rawTop === null ? 100.0 : rawTop;
  const liquidity = rawLiquidity === null ? 0.0 : rawLiquidity;
  const mint = rawMint === null ? true : rawMint;

  const minGtScore = asNumber(rules.min_gt_score) ?? 70;
  const maxTop10Pct = asNumber(rules.max_top10_pct) ?? 50;
  const minLiquidityUsd = asNumber(rules.min_liquidity_usd) ?? 100000;
  const blockMintAuth = rules.block_mint_auth === undefined ? true : Boolean(rules.block_mint_auth);

  if (score < minGtScore) {
    flags.push(rawScore !== null ? `Low GT Score (${score}/100)` : "GT Score unavailable");
  }
  if (top > maxTop10Pct) {
    flags.push(rawTop !== null ? `Top 10 wallets hold ${top.toFixed(1)}%` : "Top 10 holder share unavailable");
  }
  if (liquidity < minLiquidityUsd) {
    flags.push(
      rawLiquidity !== null
        ? `Thin pool liquidity ($${Math.round(liquidity).toLocaleString("en-US")})`
        : "Pool liquidity unavailable",
    );
  }
  if (blockMintAuth && mint) {
    flags.push(rawMint !== null ? "Mint authority is still active" : "Mint authority unavailable");
  }

  const verdict: RiskEvaluation["verdict"] =
    flags.length >= 2 || score < 45 ? "HIGH_RISK" : flags.length > 0 ? "CAUTION" : "SAFE";
  return { verdict, flags };
}

class TokenBucketLimiter {
  maxPerMinute: number;
  private timestamps: number[] = [];

  constructor(maxPerMinute: number) {
    this.maxPerMinute = Math.max(1, maxPerMinute);
  }

  async acquire(): Promise<void> {
    while (true) {
      const now = Date.now();
      const cutoff = now - 60_000;
      this.timestamps = this.timestamps.filter((t) => t > cutoff);
      if (this.timestamps.length < this.maxPerMinute) {
        this.timestamps.push(now);
        return;
      }
      const waitMs = Math.min(1000, Math.max(50, 60_000 - (now - this.timestamps[0])));
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  remaining(): number {
    const cutoff = Date.now() - 60_000;
    const active = this.timestamps.filter((t) => t > cutoff).length;
    return Math.max(0, this.maxPerMinute - active);
  }
}

class Market {
  private cache = new Map<string, { freshUntil: number; staleUntil: number; data: unknown }>();
  private inflight = new Map<string, Promise<unknown>>();
  private limiter: TokenBucketLimiter | null = null;
  private limiterRpm = 0;

  trackedAddresses: string[] = Array.from(new Set(Object.values(CORE_UNIVERSE)));
  universeData = new Map<string, UniverseEntry>();
  universePrices = new Map<string, number | null>();
  universeLastRefreshed: number | null = null;
  universeRefreshCount = 0;
  universeLastError: string | null = null;

  private getLimiter(): TokenBucketLimiter {
    const key = Deno.env.get("COINGECKO_API_KEY")?.trim() || "";
    const defaultRpm = key ? 400 : 25;
    const rpm = parseInt(Deno.env.get("COINGECKO_MAX_RPM") || String(defaultRpm), 10) || defaultRpm;
    if (!this.limiter || this.limiterRpm !== rpm) {
      this.limiter = new TokenBucketLimiter(rpm);
      this.limiterRpm = rpm;
    }
    return this.limiter;
  }

  private cacheTtls(): { freshMs: number; staleMs: number } {
    const freshSec = Math.max(5, Number(Deno.env.get("COINGECKO_CACHE_TTL_SECONDS") || "30") || 30);
    const staleSec = Math.max(freshSec, Number(Deno.env.get("COINGECKO_STALE_TTL_SECONDS") || "300") || 300);
    return { freshMs: freshSec * 1000, staleMs: staleSec * 1000 };
  }

  refreshIntervalSeconds(): number {
    return Number(Deno.env.get("UNIVERSE_REFRESH_SECONDS") || "30") || 30;
  }

  endpoint(): { base: string; headers: Record<string, string>; source: string; tier: string } {
    const key = Deno.env.get("COINGECKO_API_KEY")?.trim() || "";
    const tierEnv = (Deno.env.get("COINGECKO_API_TIER") || "demo").trim().toLowerCase();
    if (key && (tierEnv === "pro" || tierEnv === "analyst")) {
      return {
        base: "https://pro-api.coingecko.com/api/v3/onchain",
        headers: { "x-cg-pro-api-key": key },
        source: "CoinGecko Analyst/Pro onchain",
        tier: tierEnv,
      };
    }
    if (key) {
      return {
        base: "https://api.coingecko.com/api/v3/onchain",
        headers: { "x-cg-demo-api-key": key },
        source: "CoinGecko demo onchain",
        tier: "demo",
      };
    }
    return {
      base: "https://api.geckoterminal.com/api/v2",
      headers: {},
      source: "GeckoTerminal public",
      tier: "public",
    };
  }

  tierInfo() {
    const { source, tier } = this.endpoint();
    const key = Deno.env.get("COINGECKO_API_KEY")?.trim() || "";
    const limiter = this.getLimiter();
    return {
      tier,
      source,
      api_key_configured: Boolean(key),
      max_rpm: limiter.maxPerMinute,
      remaining_rpm: limiter.remaining(),
    };
  }

  trackAddress(address: string) {
    if (!address || this.trackedAddresses.includes(address)) return;
    this.trackedAddresses.push(address);
    if (this.trackedAddresses.length > 30) {
      const core = new Set(Object.values(CORE_UNIVERSE));
      const idx = this.trackedAddresses.findIndex((a) => !core.has(a));
      if (idx !== -1) this.trackedAddresses.splice(idx, 1);
    }
  }

  private async fetchUpstream(
    url: string,
    headers: Record<string, string>,
    staleData: unknown | undefined,
  ): Promise<unknown> {
    const limiter = this.getLimiter();
    for (let attempt = 0; attempt < 3; attempt++) {
      await limiter.acquire();
      try {
        const res = await fetch(url, {
          headers,
          signal: AbortSignal.timeout(12_000),
        });
        if ((res.status === 429 || res.status >= 500) && attempt < 2) {
          await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
          continue;
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = await res.json();
        const { freshMs, staleMs } = this.cacheTtls();
        const now = Date.now();
        this.cache.set(url, { freshUntil: now + freshMs, staleUntil: now + staleMs, data });
        return data;
      } catch (err) {
        if (attempt === 2) {
          if (staleData !== undefined) return staleData;
          throw err;
        }
        await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
      }
    }
    throw new Error("Upstream fetch failed");
  }

  async get<T = Record<string, unknown>>(
    url: string,
    headers: Record<string, string> = {},
    forceRefresh = false,
  ): Promise<T> {
    const now = Date.now();
    const cached = this.cache.get(url);
    let staleData: unknown | undefined;
    if (cached) {
      if (!forceRefresh && cached.freshUntil > now) {
        return cached.data as T;
      }
      if (cached.staleUntil > now) {
        staleData = cached.data;
      }
    }

    let pending = this.inflight.get(url);
    if (!pending) {
      pending = this.fetchUpstream(url, headers, staleData);
      this.inflight.set(url, pending);
    }
    try {
      return (await pending) as T;
    } finally {
      if (this.inflight.get(url) === pending) {
        this.inflight.delete(url);
      }
    }
  }

  async refreshUniverse(): Promise<ReturnType<Market["universeSnapshot"]>> {
    const addresses = Array.from(new Set(this.trackedAddresses)).slice(0, 30);
    if (addresses.length === 0) return this.universeSnapshot();
    const { base, headers, source } = this.endpoint();
    const joined = addresses.join(",");
    try {
      const [multiRes, priceRes] = await Promise.allSettled([
        this.get<Record<string, unknown>>(`${base}/networks/solana/tokens/multi/${joined}`, headers, true),
        this.get<Record<string, unknown>>(`${base}/simple/networks/solana/token_price/${joined}`, headers, true),
      ]);
      const nowEpoch = Date.now() / 1000;

      if (priceRes.status === "fulfilled") {
        const attrs = (priceRes.value?.data as Record<string, unknown> | undefined)?.attributes as
          | Record<string, unknown>
          | undefined;
        const tokenPrices = (attrs?.token_prices as Record<string, unknown> | undefined) || {};
        for (const [addr, val] of Object.entries(tokenPrices)) {
          this.universePrices.set(addr, asNumber(val));
        }
      }

      if (multiRes.status === "fulfilled") {
        const items = (multiRes.value?.data as Array<Record<string, unknown>> | undefined) || [];
        for (const item of items) {
          const attrs = (item?.attributes as Record<string, unknown> | undefined) || {};
          const addr = typeof attrs.address === "string" ? attrs.address : null;
          if (!addr) continue;
          const price = asNumber(attrs.price_usd) ?? this.universePrices.get(addr) ?? null;
          if (price !== null) this.universePrices.set(addr, price);
          const pct = (attrs.price_change_percentage as Record<string, unknown> | undefined) || {};
          const vol = (attrs.volume_usd as Record<string, unknown> | undefined) || {};
          this.universeData.set(addr, {
            address: addr,
            name: (attrs.name as string | null) ?? null,
            symbol: (attrs.symbol as string | null) ?? null,
            price_usd: price,
            liquidity_usd: asNumber(attrs.total_reserve_in_usd),
            gt_score: asNumber(attrs.gt_score),
            price_change_24h_pct: asNumber(pct.h24),
            volume_24h_usd: asNumber(vol.h24),
            data_source: source,
            updated_at: nowEpoch,
          });
        }
      }

      if (multiRes.status === "rejected" && priceRes.status === "rejected") {
        const err = multiRes.reason;
        this.universeLastError = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      } else {
        this.universeLastRefreshed = nowEpoch;
        this.universeRefreshCount += 1;
        this.universeLastError = null;
      }
    } catch (err) {
      this.universeLastError = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    }
    return this.universeSnapshot();
  }

  async ensureUniverseFresh(force = false): Promise<void> {
    const interval = this.refreshIntervalSeconds();
    const nowSec = Date.now() / 1000;
    if (
      force ||
      this.universeLastRefreshed === null ||
      nowSec - this.universeLastRefreshed >= Math.max(10, interval)
    ) {
      await this.refreshUniverse();
    }
  }

  universeSnapshot() {
    const reverseCore = new Map<string, string>();
    for (const [k, v] of Object.entries(CORE_UNIVERSE)) {
      reverseCore.set(v, k);
    }
    const tokens: UniverseEntry[] = this.trackedAddresses.map((addr) => {
      const baseEntry = this.universeData.get(addr);
      const entry: UniverseEntry = baseEntry ? { ...baseEntry } : { address: addr };
      if (this.universePrices.has(addr) && (entry.price_usd === undefined || entry.price_usd === null)) {
        entry.price_usd = this.universePrices.get(addr) ?? null;
      }
      const coreId = reverseCore.get(addr);
      if (coreId) entry.core_id = coreId;
      return entry;
    });
    return {
      tokens,
      tracked_count: this.trackedAddresses.length,
      last_refreshed_at: this.universeLastRefreshed,
      refresh_count: this.universeRefreshCount,
      refresh_interval_seconds: this.refreshIntervalSeconds(),
      last_error: this.universeLastError,
      attribution: ATTRIBUTION,
    };
  }

  async token(address: string): Promise<TokenData> {
    this.trackAddress(address);
    const { base, headers, source, tier } = this.endpoint();
    const url = `${base}/networks/solana/tokens/${address}`;
    const [dataRes, infoRes, poolsRes] = await Promise.allSettled([
      this.get<Record<string, unknown>>(url, headers),
      this.get<Record<string, unknown>>(`${url}/info`, headers),
      this.get<Record<string, unknown>>(`${url}/pools`, headers),
    ]);
    if (dataRes.status === "rejected") {
      throw dataRes.reason;
    }

    const attrs = ((dataRes.value?.data as Record<string, unknown>)?.attributes as Record<string, unknown>) || {};
    const infoAttrs =
      infoRes.status === "fulfilled"
        ? (((infoRes.value?.data as Record<string, unknown> | undefined)?.attributes as Record<string, unknown>) || {})
        : {};
    const holders = (infoAttrs.holders as Record<string, unknown> | undefined) || {};
    const distribution = (holders.distribution_percentage as Record<string, unknown> | undefined) || {};
    const poolData =
      poolsRes.status === "fulfilled"
        ? ((poolsRes.value?.data as Array<Record<string, unknown>> | undefined) || [])
        : [];

    const poolSummaries = poolData.slice(0, 5).map((p) => {
      const pa = (p?.attributes as Record<string, unknown> | undefined) || {};
      const pChange = (pa.price_change_percentage as Record<string, unknown> | undefined) || {};
      return {
        address: (pa.address as string | null) ?? null,
        name: (pa.name as string | null) ?? null,
        reserve_usd: asNumber(pa.reserve_in_usd),
        price_change_24h_pct: asNumber(pChange.h24),
      };
    });

    const attrChange = (attrs.price_change_percentage as Record<string, unknown> | undefined) || {};
    let priceChange24h = asNumber(attrChange.h24);
    if (priceChange24h === null && poolSummaries.length > 0) {
      priceChange24h = poolSummaries[0].price_change_24h_pct;
    }

    const result: TokenData = {
      address,
      name: (attrs.name as string | null) ?? null,
      symbol: (attrs.symbol as string | null) ?? null,
      price_usd: asNumber(attrs.price_usd),
      price_change_24h_pct: priceChange24h,
      liquidity_usd: asNumber(attrs.total_reserve_in_usd),
      gt_score: asNumber(infoAttrs.gt_score ?? attrs.gt_score),
      top_10_holder_pct: asNumber(distribution.top_10 ?? attrs.top_10_holder_pct),
      mint_authority_active: authorityActive(infoAttrs.mint_authority),
      freeze_authority_active: authorityActive(infoAttrs.freeze_authority),
      pools: poolSummaries,
      data_source: [source],
      updated_at: Date.now() / 1000,
    };

    const apiKey = Deno.env.get("COINGECKO_API_KEY")?.trim() || "";
    if (apiKey && (tier === "pro" || tier === "analyst") && result.top_10_holder_pct === null) {
      try {
        const holdersResp = await this.get<Record<string, unknown>>(`${url}/top_holders`, headers);
        const items = (holdersResp?.data as Array<Record<string, unknown>> | undefined) || [];
        const values = items.slice(0, 10).map((x) => {
          const xa = (x?.attributes as Record<string, unknown> | undefined) || {};
          return asNumber(xa.percentage);
        });
        if (values.length === 10 && values.every((v): v is number => v !== null)) {
          result.top_10_holder_pct = values.reduce((a, b) => a + b, 0);
        }
      } catch {
        // Ignore optional top_holders error
      }
    }

    return result;
  }

  async prices(addresses: string[]): Promise<Record<string, number | null>> {
    if (addresses.length === 0) return {};
    for (const addr of addresses) this.trackAddress(addr);
    const { base, headers } = this.endpoint();
    const data = await this.get<Record<string, unknown>>(
      `${base}/simple/networks/solana/token_price/${addresses.join(",")}`,
      headers,
    );
    const raw =
      ((data?.data as Record<string, unknown> | undefined)?.attributes as Record<string, unknown> | undefined)
        ?.token_prices as Record<string, unknown> | undefined;
    const parsed: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(raw || {})) {
      const n = asNumber(v);
      parsed[k] = n;
      if (n !== null) this.universePrices.set(k, n);
    }
    return parsed;
  }

  async counterPick(exclude: string, preferStocks = false): Promise<CounterPick | null> {
    const candidates = Object.entries(SAFE).filter(([, addr]) => addr !== exclude);
    if (preferStocks) {
      candidates.sort(([a], [b]) => {
        const aStock = a === "NVDAX" || a === "TSLAX" ? 0 : 1;
        const bStock = b === "NVDAX" || b === "TSLAX" ? 0 : 1;
        return aStock - bStock;
      });
    }
    if (candidates.length === 0) return null;

    const { base, headers, source } = this.endpoint();
    try {
      const joined = candidates.map(([, addr]) => addr).join(",");
      const data = await this.get<Record<string, unknown>>(
        `${base}/networks/solana/tokens/multi/${joined}`,
        headers,
      );
      const byAddress = new Map<string, Record<string, unknown>>();
      for (const item of (data?.data as Array<Record<string, unknown>> | undefined) || []) {
        const attrs = (item?.attributes as Record<string, unknown> | undefined) || {};
        if (typeof attrs.address === "string") byAddress.set(attrs.address, attrs);
      }
      for (const [symbol, address] of candidates) {
        const a = byAddress.get(address) || {};
        const price = asNumber(a.price_usd);
        if (price) {
          const pct = (a.price_change_percentage as Record<string, unknown> | undefined) || {};
          return {
            symbol,
            name: (a.name as string | null) || symbol,
            address,
            price_usd: price,
            price_change_24h_pct: asNumber(pct.h24),
            liquidity_usd: asNumber(a.total_reserve_in_usd),
            gt_score: asNumber(a.gt_score),
            data_source: source,
            note: "Established counter-pick; safety is not guaranteed.",
          };
        }
      }
    } catch {
      for (const [symbol, address] of candidates) {
        const cached = this.universeData.get(address);
        if (cached && cached.price_usd) {
          return {
            symbol,
            name: cached.name || symbol,
            address,
            price_usd: cached.price_usd,
            price_change_24h_pct: cached.price_change_24h_pct ?? null,
            liquidity_usd: cached.liquidity_usd ?? null,
            gt_score: cached.gt_score ?? null,
            data_source: cached.data_source || source,
            note: "Established counter-pick (cached); safety is not guaranteed.",
          };
        }
      }
    }
    return null;
  }
}

const market = new Market();

// =============================================================================
// Optional LLM Roast (DeepSeek -> OpenAI-Compat -> Groq -> Gemini -> Fallback)
// =============================================================================

const ROAST_SYSTEM_PROMPT =
  "You are Ray, a sharp, no-nonsense Solana trading reality check. " +
  "Write exactly two short, punchy plain-English sentences explaining the deterministic token verdict. " +
  "Never invent numbers, never contradict the verdict, and mention the safer counter-pick if provided.";

function fallbackRoast(verdict: RiskEvaluation, pick: CounterPick | null, token?: Partial<TokenData> | null): string {
  const symbol = token?.symbol || "this token";
  const reasons = verdict.flags.length > 0 ? verdict.flags.join(", ") : "no guardrail flags triggered";
  const alternative = pick?.symbol || "a liquid Solana asset";
  return (
    `Ray's verdict on ${symbol} is ${verdict.verdict}: ${reasons}. ` +
    `Consider ${alternative} instead, and always verify risks before signing.`
  );
}

function providerOrder(): string[] {
  const forced = (Deno.env.get("LLM_PROVIDER") || "auto").trim().toLowerCase();
  if (forced === "none") return [];
  const defaults = ["deepseek", "openai_compat", "groq", "gemini"];
  if (defaults.includes(forced)) {
    return [forced, ...defaults.filter((p) => p !== forced)];
  }
  return defaults;
}

function activeLlmProvider(): string {
  for (const provider of providerOrder()) {
    if (provider === "deepseek" && Deno.env.get("DEEPSEEK_API_KEY")?.trim()) {
      const model = (Deno.env.get("DEEPSEEK_MODEL") || "deepseek-chat").trim();
      return `deepseek (${model})`;
    }
    if (
      provider === "openai_compat" &&
      Deno.env.get("OPENAI_COMPAT_API_KEY")?.trim() &&
      Deno.env.get("OPENAI_COMPAT_BASE_URL")?.trim()
    ) {
      const model = (Deno.env.get("OPENAI_COMPAT_MODEL") || "deepseek/deepseek-chat-v3-0324:free").trim();
      return `openai_compat (${model})`;
    }
    if (provider === "groq" && Deno.env.get("GROQ_API_KEY")?.trim()) {
      const model = (Deno.env.get("GROQ_MODEL") || "llama-3.3-70b-versatile").trim();
      return `groq (${model})`;
    }
    if (provider === "gemini" && Deno.env.get("GEMINI_API_KEY")?.trim()) {
      return "gemini (gemini-2.5-flash)";
    }
  }
  return "deterministic_fallback";
}

async function callOpenAiChat(
  baseUrl: string,
  apiKey: string,
  model: string,
  userPrompt: string,
  timeoutMs: number,
): Promise<string | null> {
  let url = baseUrl.replace(/\/+$/, "");
  if (!url.endsWith("/chat/completions")) url = `${url}/chat/completions`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  if (url.includes("openrouter.ai")) {
    headers["HTTP-Referer"] = "https://ray-seeker.app";
    headers["X-Title"] = "Ray Solana Reality Check";
  }
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: ROAST_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.4,
      max_tokens: 140,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  return typeof content === "string" && content.trim() ? content.trim() : null;
}

async function generateRoast(
  verdict: RiskEvaluation,
  pick: CounterPick | null,
  token?: Partial<TokenData> | null,
): Promise<string> {
  const baseSummary = fallbackRoast(verdict, pick, token);
  const userPrompt = `Explain this deterministic verdict in exactly two short sentences without inventing any data: ${baseSummary}`;
  const timeoutMs = (Number(Deno.env.get("LLM_TIMEOUT_SECONDS") || "8") || 8) * 1000;

  for (const provider of providerOrder()) {
    try {
      if (provider === "deepseek") {
        const key = Deno.env.get("DEEPSEEK_API_KEY")?.trim();
        if (!key) continue;
        const base = (Deno.env.get("DEEPSEEK_BASE_URL") || "https://api.deepseek.com/v1").trim();
        const model = (Deno.env.get("DEEPSEEK_MODEL") || "deepseek-chat").trim();
        const text = await callOpenAiChat(base, key, model, userPrompt, timeoutMs);
        if (text) return text;
      } else if (provider === "openai_compat") {
        const key = Deno.env.get("OPENAI_COMPAT_API_KEY")?.trim();
        const base = Deno.env.get("OPENAI_COMPAT_BASE_URL")?.trim();
        if (!key || !base) continue;
        const model = (Deno.env.get("OPENAI_COMPAT_MODEL") || "deepseek/deepseek-chat-v3-0324:free").trim();
        const text = await callOpenAiChat(base, key, model, userPrompt, timeoutMs);
        if (text) return text;
      } else if (provider === "groq") {
        const key = Deno.env.get("GROQ_API_KEY")?.trim();
        if (!key) continue;
        const model = (Deno.env.get("GROQ_MODEL") || "llama-3.3-70b-versatile").trim();
        const text = await callOpenAiChat("https://api.groq.com/openai/v1", key, model, userPrompt, timeoutMs);
        if (text) return text;
      } else if (provider === "gemini") {
        const key = Deno.env.get("GEMINI_API_KEY")?.trim();
        if (!key) continue;
        const res = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
          {
            method: "POST",
            headers: {
              "x-goog-api-key": key,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${ROAST_SYSTEM_PROMPT}\n\n${userPrompt}` }] }],
            }),
            signal: AbortSignal.timeout(timeoutMs),
          },
        );
        if (!res.ok) continue;
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof text === "string" && text.trim()) return text.trim();
      }
    } catch {
      continue;
    }
  }
  return baseSummary;
}

// =============================================================================
// Solana RPC, Treasury & Mirror Helpers
// =============================================================================

function devnetRpcUrl(): string {
  return (
    Deno.env.get("SOLANA_RPC_URL")?.trim() ||
    Deno.env.get("SOLANA_DEVNET_RPC")?.trim() ||
    "https://api.devnet.solana.com"
  );
}

function mainnetRpcUrl(): string {
  return Deno.env.get("SOLANA_MAINNET_RPC_URL")?.trim() || "https://api.mainnet-beta.solana.com";
}

function getConnection(): Connection {
  return new Connection(devnetRpcUrl(), "confirmed");
}

function getTreasuryKeypair(): Keypair {
  const secret =
    Deno.env.get("TREASURY_SECRET_KEY")?.trim() ||
    Deno.env.get("TREASURY_PRIVATE_KEY_BASE58")?.trim() ||
    "";
  if (!secret) {
    throw new Error("Treasury key is not configured");
  }
  const raw = secret.startsWith("[") ? Uint8Array.from(JSON.parse(secret)) : bs58.decode(secret);
  return raw.length === 32 ? Keypair.fromSeed(raw) : Keypair.fromSecretKey(raw);
}

function treasuryConfigured(): boolean {
  try {
    getTreasuryKeypair();
    return true;
  } catch {
    return false;
  }
}

function assertValidPubkey(address: string): PublicKey {
  try {
    if (!address || typeof address !== "string") throw new Error("empty");
    const pk = new PublicKey(address);
    if (pk.toBytes().length !== 32) throw new Error("bad length");
    return pk;
  } catch {
    throw new HttpError(422, "Invalid Solana public key");
  }
}

async function rpcJsonCall<T = unknown>(rpcUrl: string, method: string, params: unknown[], timeoutMs = 15_000): Promise<T> {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const payload = await res.json();
  if (payload?.error) {
    throw new Error(payload.error.message || "RPC error");
  }
  return payload.result as T;
}

async function mintAuthorities(address: string): Promise<[boolean | null, boolean | null]> {
  const result = await rpcJsonCall<{ value: { data?: { parsed?: { info?: Record<string, unknown> } } } | null }>(
    mainnetRpcUrl(),
    "getAccountInfo",
    [address, { encoding: "jsonParsed" }],
    12_000,
  );
  const value = result?.value;
  if (!value) return [null, null];
  const info = value.data?.parsed?.info;
  if (!info) return [null, null];
  return [info.mintAuthority !== null && info.mintAuthority !== undefined, info.freezeAuthority !== null && info.freezeAuthority !== undefined];
}

async function confirmSignatureHttp(connection: Connection, signature: string, timeoutMs = 25_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
    const status = res?.value?.[0];
    if (status) {
      if (status.err) {
        throw new Error(`Transaction failed: ${JSON.stringify(status.err)}`);
      }
      if (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized") {
        return;
      }
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  throw new Error("Transaction confirmation timeout");
}

const MIRROR_COLUMNS = "mainnet_address, devnet_mint, symbol, name, decimals, created_at";

function formatMirror(row: MirrorRow) {
  return {
    mainnet_address: row.mainnet_address,
    devnet_mint: row.devnet_mint,
    symbol: row.symbol,
    name: row.name || row.symbol,
    decimals: row.decimals ?? 6,
    created_at: row.created_at ?? null,
    explorer_url: `https://explorer.solana.com/address/${row.devnet_mint}?cluster=devnet`,
  };
}

async function getMirror(address: string): Promise<ReturnType<typeof formatMirror> | null> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("ray_mirrors")
    .select(MIRROR_COLUMNS)
    .eq("mainnet_address", address)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return formatMirror(data as MirrorRow);
}

async function getMirrorMap(): Promise<Map<string, MirrorRow>> {
  const map = new Map<string, MirrorRow>();
  try {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("ray_mirrors")
      .select(MIRROR_COLUMNS);
    if (error || !data) return map;
    for (const row of data as MirrorRow[]) {
      map.set(row.mainnet_address, row);
    }
  } catch {
    // Allow non-DB endpoints like /universe to still return market data if Supabase is unconfigured
  }
  return map;
}

async function createMirrorMintFast(connection: Connection, payer: Keypair, decimals = 6): Promise<PublicKey> {
  const mintKp = Keypair.generate();
  const rent = await connection.getMinimumBalanceForRentExemption(MINT_LEN, "confirmed");
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({
    feePayer: payer.publicKey,
    recentBlockhash: blockhash,
  });
  tx.add(
    SystemProgram.createAccount({
      fromPubkey: payer.publicKey,
      newAccountPubkey: mintKp.publicKey,
      lamports: rent,
      space: MINT_LEN,
      programId: TOKEN_PROGRAM_ID,
    }),
    initializeMintInstruction(mintKp.publicKey, decimals, payer.publicKey),
  );
  tx.sign(payer, mintKp);
  const sig = await connection.sendRawTransaction(tx.serialize(), {
    skipPreflight: false,
    preflightCommitment: "confirmed",
  });
  await confirmSignatureHttp(connection, sig);
  return mintKp.publicKey;
}

const inflightResolves = new Map<string, Promise<MirrorRow>>();

async function resolveMint(address: string, symbol?: string | null, name?: string | null): Promise<MirrorRow> {
  const sb = getSupabase();
  const { data: existing, error: fetchErr } = await sb
    .from("ray_mirrors")
    .select(MIRROR_COLUMNS)
    .eq("mainnet_address", address)
    .maybeSingle();
  if (fetchErr) throw new Error(fetchErr.message);
  if (existing) return existing as MirrorRow;

  const pending = inflightResolves.get(address);
  if (pending) return pending;

  const task = (async () => {
    const { data: recheck } = await sb
      .from("ray_mirrors")
      .select(MIRROR_COLUMNS)
      .eq("mainnet_address", address)
      .maybeSingle();
    if (recheck) return recheck as MirrorRow;

    const payer = getTreasuryKeypair();
    const connection = getConnection();
    const mintPk = await createMirrorMintFast(connection, payer, 6);

    const cleanSymbol = (symbol || address.slice(0, 6)).trim() || address.slice(0, 6);
    const cleanName = (typeof name === "string" ? name.trim() : "") || symbol || address.slice(0, 6);
    const entry: MirrorRow = {
      mainnet_address: address,
      devnet_mint: mintPk.toBase58(),
      symbol: cleanSymbol.startsWith("d") ? cleanSymbol : `d${cleanSymbol}`,
      name: cleanName,
      decimals: 6,
      created_at: Date.now() / 1000,
    };

    const { error: upsertErr } = await sb
      .from("ray_mirrors")
      .upsert(entry, { onConflict: "mainnet_address", ignoreDuplicates: true });
    if (upsertErr) throw new Error(upsertErr.message);

    const { data: saved } = await sb
      .from("ray_mirrors")
      .select(MIRROR_COLUMNS)
      .eq("mainnet_address", address)
      .maybeSingle();
    return (saved as MirrorRow) || entry;
  })();

  inflightResolves.set(address, task);
  try {
    return await task;
  } finally {
    if (inflightResolves.get(address) === task) {
      inflightResolves.delete(address);
    }
  }
}

function quoteUnits(
  solAmount: number,
  solPrice: number,
  tokenPrice: number,
  decimals: number,
): { lamports: number; units: bigint } {
  const lamports = Math.floor(Number((solAmount * 1e9).toFixed(6)));
  const rawUnits = (lamports / 1e9) * (solPrice / tokenPrice) * 10 ** decimals;
  if (!Number.isFinite(rawUnits) || lamports <= 0 || rawUnits < 1) {
    throw new Error("Trade amount is outside supported range");
  }
  const units = BigInt(Math.floor(rawUnits));
  if (units <= 0n || units > 18446744073709551615n) {
    throw new Error("Trade amount is outside supported range");
  }
  return { lamports, units };
}

function buildTradeTransaction(
  wallet: string,
  mint: string,
  treasuryKey: Keypair,
  blockhash: string,
  lamports: number,
  units: bigint,
): { encoded: string; tx: Transaction } {
  const user = new PublicKey(wallet);
  const mintPk = new PublicKey(mint);
  const ata = getAssociatedTokenAddress(user, mintPk);

  const tx = new Transaction({
    feePayer: user,
    recentBlockhash: blockhash,
  });
  tx.add(
    SystemProgram.transfer({
      fromPubkey: user,
      toPubkey: treasuryKey.publicKey,
      lamports,
    }),
    createAssociatedTokenAccountIdempotentInstruction(user, user, mintPk),
    mintToInstruction(mintPk, ata, treasuryKey.publicKey, units),
  );
  tx.partialSign(treasuryKey);
  const raw = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  return { encoded: toBase64(raw), tx };
}

// =============================================================================
// Request Body Parsing
// =============================================================================

async function parseJsonBody(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(422, "Invalid JSON request body");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(422, "Request body must be a JSON object");
  }
  return body as Record<string, unknown>;
}

function extractCheckText(body: Record<string, unknown>): string {
  const candidate = body.text ?? body.address ?? body.raw_text;
  if (typeof candidate !== "string" || candidate.trim().length === 0 || candidate.length > 10_000) {
    throw new HttpError(422, "Field 'text' (or 'address') must be a non-empty string up to 10000 characters");
  }
  return candidate;
}

// =============================================================================
// Route Handlers
// =============================================================================

async function handleHealth(): Promise<Response> {
  let mirrorMintsCount = 0;
  try {
    const sb = getSupabase();
    const { count } = await sb.from("ray_mirrors").select("mainnet_address", { count: "exact", head: true });
    if (typeof count === "number") mirrorMintsCount = count;
  } catch {
    mirrorMintsCount = 0;
  }
  return jsonResponse({
    status: "ok",
    version: "2.0.0",
    coingecko: market.tierInfo(),
    llm_provider: activeLlmProvider(),
    treasury_configured: treasuryConfigured(),
    mirror_mints_count: mirrorMintsCount,
    universe: {
      tracked_count: market.trackedAddresses.length,
      last_refreshed_at: market.universeLastRefreshed,
      refresh_count: market.universeRefreshCount,
      refresh_interval_seconds: market.refreshIntervalSeconds(),
      last_error: market.universeLastError,
    },
    attribution: ATTRIBUTION,
  });
}

async function handleUniverse(url: URL): Promise<Response> {
  const refreshParam = (url.searchParams.get("refresh") || "").trim().toLowerCase();
  const forceRefresh = refreshParam === "true" || refreshParam === "1";
  await market.ensureUniverseFresh(forceRefresh);
  const snap = market.universeSnapshot();
  const mirrors = await getMirrorMap();
  for (const item of snap.tokens) {
    const mirror = mirrors.get(item.address);
    item.mirror_mint = mirror ? mirror.devnet_mint : null;
    item.mirror_symbol = mirror ? mirror.symbol : null;
  }
  return jsonResponse(snap);
}

async function handleDemoScenarios(): Promise<Response> {
  if (market.universeLastRefreshed === null) {
    try {
      await market.ensureUniverseFresh(false);
    } catch {
      // Serve scenarios even if upstream market fetch fails
    }
  }
  const items: Array<Record<string, unknown>> = [
    {
      id: "JUP",
      name: "Jupiter",
      address: JUP,
      description: "Established DeFi token; current verdict depends on live metrics and your rules.",
    },
    {
      id: "RUGME",
      name: "LIBRA",
      address: RUGME,
      description: "Real LIBRA token used as the high-risk example; RUGME is a demo label.",
    },
    {
      id: "NVDAX",
      name: "NVIDIA xStock",
      address: SAFE.NVDAX,
      description: "Tokenized stock",
    },
    {
      id: "TSLAX",
      name: "Tesla xStock",
      address: SAFE.TSLAX,
      description: "Tokenized stock",
    },
  ];
  for (const item of items) {
    const addr = item.address as string;
    const cached = market.universeData.get(addr);
    item.price_usd = cached?.price_usd ?? market.universePrices.get(addr) ?? null;
    item.price_change_24h_pct = cached?.price_change_24h_pct ?? null;
    item.gt_score = cached?.gt_score ?? null;
  }
  return jsonResponse({
    scenarios: items,
    universe_last_refreshed_at: market.universeLastRefreshed,
    attribution: ATTRIBUTION,
    note: "Verdicts are computed from live data and may change.",
  });
}

async function handleMirrors(): Promise<Response> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("ray_mirrors")
    .select(MIRROR_COLUMNS);
  if (error) throw new HttpError(503, "Mirror registry unavailable");

  const rows = ((data as MirrorRow[] | null) || []).slice().sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
  if (rows.length > 0 && market.universeLastRefreshed === null) {
    try {
      for (const row of rows) market.trackAddress(row.mainnet_address);
      await market.ensureUniverseFresh(false);
    } catch {
      // Optional price enrichment
    }
  }

  const items = rows.map((row) => {
    const formatted = formatMirror(row);
    const cached = market.universeData.get(row.mainnet_address);
    const priceUsd = cached?.price_usd ?? market.universePrices.get(row.mainnet_address) ?? null;
    return {
      ...formatted,
      name: (!formatted.name || formatted.name === formatted.symbol) && cached?.name ? cached.name : formatted.name,
      price_usd: priceUsd,
      price_change_24h_pct: cached?.price_change_24h_pct ?? null,
      gt_score: cached?.gt_score ?? null,
    };
  });

  return jsonResponse({
    mirrors: items,
    count: items.length,
    label: LABEL,
    attribution: ATTRIBUTION,
  });
}

async function handleResolveMirror(req: Request): Promise<Response> {
  const body = await parseJsonBody(req);
  const text = extractCheckText(body);
  const address = extractAddress(text);
  if (!address) throw new HttpError(422, "No Solana address found");
  assertValidPubkey(address);

  const t0 = performance.now();
  let already: ReturnType<typeof formatMirror> | null = null;
  try {
    already = await getMirror(address);
  } catch (err) {
    throw new HttpError(503, err instanceof Error ? err.message : "Devnet treasury unavailable");
  }

  let tokenInfo: { symbol: string | null; name: string | null; price_usd: number | null } = {
    symbol: null,
    name: null,
    price_usd: null,
  };
  try {
    const t = await market.token(address);
    tokenInfo = { symbol: t.symbol, name: t.name, price_usd: t.price_usd };
  } catch {
    // Proceed even if CoinGecko token lookup fails
  }

  let entry: MirrorRow;
  try {
    entry = await resolveMint(address, tokenInfo.symbol, tokenInfo.name);
  } catch {
    throw new HttpError(503, "Devnet treasury unavailable");
  }

  return jsonResponse({
    status: already ? "existing" : "deployed",
    mainnet_address: address,
    devnet_mint: entry.devnet_mint,
    symbol: entry.symbol,
    name: tokenInfo.name || entry.name || entry.symbol,
    decimals: entry.decimals ?? 6,
    price_usd: tokenInfo.price_usd,
    deploy_ms: Math.round(performance.now() - t0),
    explorer_url: `https://explorer.solana.com/address/${entry.devnet_mint}?cluster=devnet`,
    label: LABEL,
    attribution: ATTRIBUTION,
  });
}

async function handleCheck(req: Request): Promise<Response> {
  const body = await parseJsonBody(req);
  const text = extractCheckText(body);
  const rules = body.rules && typeof body.rules === "object" && !Array.isArray(body.rules)
    ? (body.rules as Record<string, unknown>)
    : {};
  const address = extractAddress(text);
  if (!address) throw new HttpError(422, "No Solana address found");
  assertValidPubkey(address);

  try {
    const [tokenRes, authRes, pickRes] = await Promise.allSettled([
      market.token(address),
      mintAuthorities(address),
      market.counterPick(address, Boolean(rules.prefer_tokenized_stocks)),
    ]);

    if (tokenRes.status === "rejected") {
      const err = tokenRes.reason;
      const errName = err instanceof Error ? err.name : "Error";
      throw new HttpError(502, `Market data unavailable: ${errName}`);
    }

    const token = tokenRes.value;
    if (authRes.status === "fulfilled") {
      const [mintAuth, freezeAuth] = authRes.value;
      if (mintAuth !== null) token.mint_authority_active = mintAuth;
      if (freezeAuth !== null) token.freeze_authority_active = freezeAuth;
      if (mintAuth !== null || freezeAuth !== null) {
        token.data_source.push("Solana mainnet RPC getAccountInfo");
      }
    }

    const pick = pickRes.status === "fulfilled" ? pickRes.value : null;
    const missing = (
      ["gt_score", "top_10_holder_pct", "liquidity_usd", "mint_authority_active", "freeze_authority_active"] as const
    ).filter((k) => token[k] === null || token[k] === undefined);

    const risk = evaluateRisk(token, rules);
    const roastText = await generateRoast(risk, pick, token);

    let existing: ReturnType<typeof formatMirror> | null = null;
    try {
      existing = await getMirror(address);
    } catch {
      existing = null;
    }

    const mirror = existing
      ? {
          is_deployed: true,
          mainnet_address: address,
          devnet_mint: existing.devnet_mint,
          symbol: existing.symbol,
          explorer_url: existing.explorer_url,
        }
      : {
          is_deployed: false,
          mainnet_address: address,
          devnet_mint: null,
          symbol: `d${token.symbol || address.slice(0, 6)}`,
          explorer_url: null,
        };

    return jsonResponse({
      token,
      verdict: risk.verdict,
      flags: risk.flags,
      counter_pick: pick,
      roast: roastText,
      mirror,
      missing_fields: missing,
      data_source: token.data_source,
      attribution: ATTRIBUTION,
    });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const errName = err instanceof Error ? err.name : "Error";
    throw new HttpError(502, `Market data unavailable: ${errName}`);
  }
}

async function handlePrices(url: URL): Promise<Response> {
  const raw = url.searchParams.get("addresses") || "";
  const values = Array.from(
    new Set(
      raw
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  );
  if (values.length > 30) throw new HttpError(422, "At most 30 addresses");
  for (const addr of values) assertValidPubkey(addr);
  try {
    return jsonResponse({
      prices: await market.prices(values),
      attribution: ATTRIBUTION,
    });
  } catch {
    throw new HttpError(502, "Market data unavailable");
  }
}

async function handleTreasury(): Promise<Response> {
  try {
    const key = getTreasuryKeypair();
    const connection = getConnection();
    const lamports = await connection.getBalance(key.publicKey, "confirmed");
    return jsonResponse({
      address: key.publicKey.toBase58(),
      balance_sol: lamports / 1e9,
      faucet_drip_sol: Number(Deno.env.get("FAUCET_DRIP_SOL") || "0.20"),
      network: "devnet",
      rpc_url: devnetRpcUrl(),
    });
  } catch {
    throw new HttpError(503, "Treasury unavailable or not configured");
  }
}

async function handleFaucetClaim(req: Request): Promise<Response> {
  const body = await parseJsonBody(req);
  const wallet = typeof body.wallet === "string" ? body.wallet.trim() : "";
  const destination = assertValidPubkey(wallet);

  const sb = getSupabase();
  const { data: existing, error: readErr } = await sb
    .from("ray_claims")
    .select("claimed_at")
    .eq("wallet", wallet)
    .maybeSingle();
  if (readErr) {
    throw new HttpError(503, "Faucet unavailable; a submitted claim may require checking Devnet before retrying");
  }
  const nowSec = Date.now() / 1000;
  if (existing && typeof existing.claimed_at === "number" && nowSec - existing.claimed_at < 86_400) {
    throw new HttpError(429, "One faucet claim per wallet per 24 hours");
  }

  // Reserve before submission: if RPC outcome is ambiguous, never risk a duplicate payment.
  const { error: upsertErr } = await sb
    .from("ray_claims")
    .upsert({ wallet, claimed_at: nowSec }, { onConflict: "wallet" });
  if (upsertErr) {
    throw new HttpError(503, "Faucet unavailable; a submitted claim may require checking Devnet before retrying");
  }

  try {
    const key = getTreasuryKeypair();
    const connection = getConnection();
    const dripSol = Number(Deno.env.get("FAUCET_DRIP_SOL") || "0.20");
    const lamports = Math.floor(Number((dripSol * 1e9).toFixed(6)));
    if (lamports <= 0) throw new Error("Invalid faucet drip amount");

    const { blockhash } = await connection.getLatestBlockhash("confirmed");
    const tx = new Transaction({
      feePayer: key.publicKey,
      recentBlockhash: blockhash,
    });
    tx.add(
      SystemProgram.transfer({
        fromPubkey: key.publicKey,
        toPubkey: destination,
        lamports,
      }),
    );
    tx.sign(key);
    const sig = await connection.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });
    await confirmSignatureHttp(connection, sig);
    const treasuryLamports = await connection.getBalance(key.publicKey, "confirmed");
    return jsonResponse({
      signature: sig,
      treasury_balance_sol: treasuryLamports / 1e9,
      amount_sol: lamports / 1e9,
      network: "devnet",
    });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(503, "Faucet unavailable; a submitted claim may require checking Devnet before retrying");
  }
}

async function handleTradeBuild(req: Request): Promise<Response> {
  const body = await parseJsonBody(req);
  const wallet = typeof body.wallet === "string" ? body.wallet.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const solAmount = body.sol_amount === undefined ? 0.05 : Number(body.sol_amount);
  const decision = typeof body.decision === "string" ? body.decision : "";

  assertValidPubkey(wallet);
  assertValidPubkey(address);
  if (!Number.isFinite(solAmount) || solAmount <= 0 || solAmount > 10) {
    throw new HttpError(422, "sol_amount must be > 0 and <= 10");
  }
  if (decision !== "follow" && decision !== "override") {
    throw new HttpError(422, "decision must be 'follow' or 'override'");
  }

  const t0 = performance.now();
  let token: TokenData;
  let quotes: Record<string, number | null>;
  try {
    [token, quotes] = await Promise.all([market.token(address), market.prices([SOL, address])]);
  } catch (err) {
    const errName = err instanceof Error ? err.name : "Error";
    throw new HttpError(502, `Trade quote or build unavailable: ${errName}`);
  }

  const solPrice = quotes[SOL];
  const tokenPrice = quotes[address];
  if (!solPrice || !tokenPrice || solPrice <= 0 || tokenPrice <= 0) {
    throw new HttpError(502, "Trade quote or build unavailable: ValueError");
  }

  let entry: MirrorRow;
  let key: Keypair;
  let blockhash: string;
  let encoded: string;
  let tx: Transaction;
  let lamports: number;
  let units: bigint;
  try {
    entry = await resolveMint(address, token.symbol, token.name);
    ({ lamports, units } = quoteUnits(solAmount, solPrice, tokenPrice, entry.decimals ?? 6));
    key = getTreasuryKeypair();
    const connection = getConnection();
    ({ blockhash } = await connection.getLatestBlockhash("confirmed"));
    ({ encoded, tx } = buildTradeTransaction(wallet, entry.devnet_mint, key, blockhash, lamports, units));
  } catch (err) {
    if (err instanceof Error && err.message === "Trade amount is outside supported range") {
      throw new HttpError(502, "Trade quote or build unavailable: ValueError");
    }
    throw new HttpError(503, "Devnet treasury unavailable");
  }

  const decimals = entry.decimals ?? 6;
  const tokenAmount = Number(units) / 10 ** decimals;
  const costUsd = (lamports / 1e9) * solPrice;
  const messageHash = await sha256Hex(tx.serializeMessage());

  const sb = getSupabase();
  const pendingRow: PendingRow = {
    message_hash: messageHash,
    wallet,
    mint: entry.devnet_mint,
    address,
    amount: tokenAmount,
    cost_usd: costUsd,
    decision,
    created_at: Date.now() / 1000,
  };
  const { error: insertErr } = await sb.from("ray_pending").upsert(pendingRow, { onConflict: "message_hash" });
  if (insertErr) {
    throw new HttpError(503, "Devnet treasury unavailable");
  }

  return jsonResponse({
    transaction: encoded,
    mint: entry.devnet_mint,
    symbol: entry.symbol,
    token_amount: tokenAmount,
    sol_amount: lamports / 1e9,
    sol_price_usd: solPrice,
    token_price_usd: tokenPrice,
    build_ms: Math.round(performance.now() - t0),
    label: LABEL,
    attribution: ATTRIBUTION,
    expires_at_block_height: null,
  });
}

async function handleTradeConfirm(req: Request): Promise<Response> {
  const body = await parseJsonBody(req);
  const wallet = typeof body.wallet === "string" ? body.wallet.trim() : "";
  const signature = typeof body.signature === "string" ? body.signature.trim() : "";

  assertValidPubkey(wallet);
  if (!signature) throw new HttpError(422, "Invalid signature");

  let result: { meta?: { err: unknown } | null; transaction?: [string, string] } | null;
  try {
    result = await rpcJsonCall(
      devnetRpcUrl(),
      "getTransaction",
      [signature, { encoding: "base64", commitment: "confirmed", maxSupportedTransactionVersion: 0 }],
      15_000,
    );
  } catch {
    throw new HttpError(502, "Devnet transaction lookup failed");
  }

  if (!result || result.meta?.err !== null) {
    throw new HttpError(400, "Transaction not confirmed successfully");
  }
  const encodedTx = result.transaction?.[0];
  if (!encodedTx) {
    throw new HttpError(400, "Transaction not confirmed successfully");
  }

  const tx = Transaction.from(Buffer.from(fromBase64(encodedTx)));
  const firstSigBytes = tx.signatures[0]?.signature;
  const firstSig = firstSigBytes ? bs58.encode(firstSigBytes) : "";
  if (firstSig !== signature) {
    throw new HttpError(400, "Signature mismatch");
  }

  const digest = await sha256Hex(tx.serializeMessage());
  const sb = getSupabase();
  const { data: row, error: lookupErr } = await sb
    .from("ray_pending")
    .select("message_hash, wallet, mint, address, amount, cost_usd, decision, created_at")
    .eq("message_hash", digest)
    .maybeSingle();

  if (lookupErr) throw new HttpError(503, "Database lookup failed");
  if (!row || (row as PendingRow).wallet !== wallet) {
    throw new HttpError(404, "No matching built trade for wallet");
  }

  const pendingRow = row as PendingRow;
  const tradeRow: TradeRow = {
    signature,
    wallet: pendingRow.wallet,
    mint: pendingRow.mint,
    address: pendingRow.address,
    amount: pendingRow.amount,
    cost_usd: pendingRow.cost_usd,
    decision: pendingRow.decision,
    created_at: pendingRow.created_at,
  };
  const { error: tradeErr } = await sb
    .from("ray_trades")
    .upsert(tradeRow, { onConflict: "signature", ignoreDuplicates: true });
  if (tradeErr) throw new HttpError(503, "Failed to record trade");

  return jsonResponse({ signature, recorded: true });
}

async function handleScoreboard(url: URL): Promise<Response> {
  const wallet = (url.searchParams.get("wallet") || "").trim();
  assertValidPubkey(wallet);

  let accounts: Array<{
    account?: {
      data?: {
        parsed?: {
          info?: {
            mint?: string;
            tokenAmount?: { uiAmountString?: string };
          };
        };
      };
    };
  }>;
  try {
    const res = await rpcJsonCall<{ value: typeof accounts }>(
      devnetRpcUrl(),
      "getTokenAccountsByOwner",
      [wallet, { programId: TOKEN_PROGRAM_ID.toBase58() }, { encoding: "jsonParsed" }],
      15_000,
    );
    accounts = res?.value || [];
  } catch {
    throw new HttpError(502, "Scoreboard data unavailable");
  }

  const balances = new Map<string, number>();
  for (const account of accounts) {
    const info = account?.account?.data?.parsed?.info;
    if (!info?.mint) continue;
    const uiAmount = parseFloat(info.tokenAmount?.uiAmountString || "0") || 0;
    balances.set(info.mint, (balances.get(info.mint) ?? 0) + uiAmount);
  }

  const sb = getSupabase();
  const { data: rowsData, error: rowsErr } = await sb
    .from("ray_trades")
    .select("mint, address, amount, cost_usd, decision, signature")
    .eq("wallet", wallet);
  if (rowsErr) throw new HttpError(502, "Scoreboard data unavailable");

  const rows = (rowsData || []) as Array<Pick<TradeRow, "mint" | "address" | "amount" | "cost_usd" | "decision" | "signature">>;
  const uniqueAddresses = Array.from(new Set(rows.map((r) => r.address)));
  let quotes: Record<string, number | null> = {};
  try {
    quotes = await market.prices(uniqueAddresses);
  } catch {
    throw new HttpError(502, "Scoreboard data unavailable");
  }

  const groups = new Map<
    string,
    {
      mint: string;
      address: string;
      recorded_amount: number;
      cost_usd: number;
      decisions: string[];
      signatures: string[];
      on_chain_amount?: number;
      price_usd?: number | null;
      pnl_usd?: number | null;
      roi_pct?: number | null;
    }
  >();

  for (const row of rows) {
    let g = groups.get(row.mint);
    if (!g) {
      g = {
        mint: row.mint,
        address: row.address,
        recorded_amount: 0,
        cost_usd: 0,
        decisions: [],
        signatures: [],
      };
      groups.set(row.mint, g);
    }
    g.recorded_amount += Number(row.amount);
    g.cost_usd += Number(row.cost_usd);
    g.decisions.push(row.decision);
    g.signatures.push(row.signature);
  }

  const holdings = Array.from(groups.values()).map((g) => {
    const onChainAmount = balances.get(g.mint) ?? 0;
    const priceUsd = quotes[g.address] ?? null;
    let pnlUsd: number | null = null;
    let roiPct: number | null = null;
    if (priceUsd !== null && Math.abs(onChainAmount - g.recorded_amount) < 1e-6) {
      pnlUsd = onChainAmount * priceUsd - g.cost_usd;
      roiPct = g.cost_usd ? (pnlUsd / g.cost_usd) * 100.0 : null;
    }
    return {
      ...g,
      on_chain_amount: onChainAmount,
      price_usd: priceUsd,
      pnl_usd: pnlUsd,
      roi_pct: roiPct,
    };
  });

  const totals: Record<
    "you" | "ray",
    { pnl_usd: number | null; roi_pct: number | null; cost_usd: number; trade_count: number }
  > = {
    you: { pnl_usd: null, roi_pct: null, cost_usd: 0, trade_count: 0 },
    ray: { pnl_usd: null, roi_pct: null, cost_usd: 0, trade_count: 0 },
  };

  for (const [decision, label] of [
    ["override", "you"],
    ["follow", "ray"],
  ] as const) {
    const relevant = rows.filter((r) => r.decision === decision);
    if (relevant.length === 0) {
      totals[label] = { pnl_usd: null, roi_pct: null, cost_usd: 0.0, trade_count: 0 };
      continue;
    }
    const valid = relevant.every(
      (r) =>
        holdings.some((h) => h.mint === r.mint && h.pnl_usd !== null) &&
        quotes[r.address] !== null &&
        quotes[r.address] !== undefined,
    );
    const cost = relevant.reduce((sum, r) => sum + Number(r.cost_usd), 0);
    const pnl = valid
      ? relevant.reduce((sum, r) => sum + Number(r.amount) * (quotes[r.address] as number) - Number(r.cost_usd), 0)
      : null;
    totals[label] = {
      pnl_usd: pnl,
      roi_pct: cost && pnl !== null ? (pnl / cost) * 100.0 : null,
      cost_usd: cost,
      trade_count: relevant.length,
    };
  }

  return jsonResponse({
    wallet,
    holdings,
    you: totals.you,
    ray: totals.ray,
    note: "PnL is unavailable if recorded units were transferred or mixed; follow/override decisions are shown per trade.",
    label: LABEL,
    attribution: ATTRIBUTION,
  });
}

// =============================================================================
// Edge Function Entrypoint
// =============================================================================

function normalizePath(pathname: string): string {
  let path = pathname;
  if (path.startsWith("/functions/v1/ray-api")) {
    path = path.slice("/functions/v1/ray-api".length);
  } else if (path.startsWith("/ray-api")) {
    path = path.slice("/ray-api".length);
  }
  if (!path) return "/";
  if (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }
  return path;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    const url = new URL(req.url);
    const path = normalizePath(url.pathname);
    const method = req.method.toUpperCase();

    if (method === "GET" && path === "/health") return await handleHealth();
    if (method === "GET" && path === "/universe") return await handleUniverse(url);
    if (method === "GET" && path === "/demo/scenarios") return await handleDemoScenarios();
    if (method === "GET" && path === "/mirrors") return await handleMirrors();
    if (method === "POST" && path === "/mirrors/resolve") return await handleResolveMirror(req);
    if (method === "POST" && path === "/check") return await handleCheck(req);
    if (method === "GET" && path === "/prices") return await handlePrices(url);
    if (method === "GET" && path === "/treasury") return await handleTreasury();
    if (method === "POST" && path === "/faucet/claim") return await handleFaucetClaim(req);
    if (method === "POST" && path === "/trade/build") return await handleTradeBuild(req);
    if (method === "POST" && path === "/trade/confirm") return await handleTradeConfirm(req);
    if (method === "GET" && path === "/scoreboard") return await handleScoreboard(url);

    return jsonResponse({ detail: `Not found: ${method} ${path}` }, 404);
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse({ detail: err.message }, err.status);
    }
    const message = err instanceof Error ? err.message : "Internal server error";
    return jsonResponse({ detail: message }, 500);
  }
});
