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
const METAPLEX_METADATA_PROGRAM_ID = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");

const SOL = "So11111111111111111111111111111111111111112";
const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const RUGME = "Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU";
const NVDAX_MINT = Deno.env.get("NVDAX_MINT")?.trim() || "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
const TSLAX_MINT = Deno.env.get("TSLAX_MINT")?.trim() || "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB";
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

const TOKENIZED_STOCKS: Record<string, { address: string; name: string }> = {
  NVDAx: { address: NVDAX_MINT, name: "NVIDIA xStock" },
  TSLAx: { address: TSLAX_MINT, name: "Tesla xStock" },
  SPYx: { address: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", name: "SP500 xStock" },
  QQQx: { address: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", name: "Nasdaq xStock" },
  GOOGLx: { address: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", name: "Alphabet xStock" },
  METAx: { address: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu", name: "Meta xStock" },
  AMZNx: { address: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg", name: "Amazon xStock" },
  MSFTx: { address: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", name: "Microsoft xStock" },
  COINx: { address: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu", name: "Coinbase xStock" },
  HOODx: { address: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg", name: "Robinhood xStock" },
  MSTRx: { address: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ", name: "Strategy xStock" },
  CRCLx: { address: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1", name: "Circle xStock" },
  GLDx: { address: "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re", name: "Gold xStock" },
};

const STOCK_ADDRESS_SET = new Set<string>(Object.values(TOKENIZED_STOCKS).map((s) => s.address));
const STABLECOIN_MINTS = new Set<string>([
  USDC_MINT,
  USDT_MINT,
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", // PYUSD
  "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB", // USD1
  "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", // USDS
]);

const SAFE_CANDIDATES: Record<string, string> = {
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  PYTH: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
  W: "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ",
  JUP,
  RAY: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
  JTO: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL",
  RENDER: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof",
  ORCA: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZEk",
  DRIFT: "DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7",
  SOL,
  ...Object.fromEntries(Object.entries(TOKENIZED_STOCKS).map(([sym, info]) => [sym.toUpperCase(), info.address])),
};

const REGULATED_RWA_MINTS = new Set<string>([
  ...STOCK_ADDRESS_SET,
  USDC_MINT,
  USDT_MINT,
]);

const KNOWN_ALIASES: Record<string, string> = {
  sol: SOL,
  solana: SOL,
  wsol: SOL,
  jup: JUP,
  jupiter: JUP,
  nvdax: NVDAX_MINT,
  nvidia: NVDAX_MINT,
  nvda: NVDAX_MINT,
  tslax: TSLAX_MINT,
  tesla: TSLAX_MINT,
  tsla: TSLAX_MINT,
  spyx: TOKENIZED_STOCKS.SPYx.address,
  spy: TOKENIZED_STOCKS.SPYx.address,
  sp500: TOKENIZED_STOCKS.SPYx.address,
  qqqx: TOKENIZED_STOCKS.QQQx.address,
  qqq: TOKENIZED_STOCKS.QQQx.address,
  nasdaq: TOKENIZED_STOCKS.QQQx.address,
  googlx: TOKENIZED_STOCKS.GOOGLx.address,
  googl: TOKENIZED_STOCKS.GOOGLx.address,
  alphabet: TOKENIZED_STOCKS.GOOGLx.address,
  google: TOKENIZED_STOCKS.GOOGLx.address,
  metax: TOKENIZED_STOCKS.METAx.address,
  meta: TOKENIZED_STOCKS.METAx.address,
  amznx: TOKENIZED_STOCKS.AMZNx.address,
  amzn: TOKENIZED_STOCKS.AMZNx.address,
  amazon: TOKENIZED_STOCKS.AMZNx.address,
  msftx: TOKENIZED_STOCKS.MSFTx.address,
  msft: TOKENIZED_STOCKS.MSFTx.address,
  microsoft: TOKENIZED_STOCKS.MSFTx.address,
  coinx: TOKENIZED_STOCKS.COINx.address,
  coin: TOKENIZED_STOCKS.COINx.address,
  coinbase: TOKENIZED_STOCKS.COINx.address,
  hoodx: TOKENIZED_STOCKS.HOODx.address,
  hood: TOKENIZED_STOCKS.HOODx.address,
  robinhood: TOKENIZED_STOCKS.HOODx.address,
  mstrx: TOKENIZED_STOCKS.MSTRx.address,
  mstr: TOKENIZED_STOCKS.MSTRx.address,
  strategy: TOKENIZED_STOCKS.MSTRx.address,
  microstrategy: TOKENIZED_STOCKS.MSTRx.address,
  crclx: TOKENIZED_STOCKS.CRCLx.address,
  crcl: TOKENIZED_STOCKS.CRCLx.address,
  circle: TOKENIZED_STOCKS.CRCLx.address,
  gldx: TOKENIZED_STOCKS.GLDx.address,
  gld: TOKENIZED_STOCKS.GLDx.address,
  gold: TOKENIZED_STOCKS.GLDx.address,
  orca: SAFE_CANDIDATES.ORCA,
  drift: SAFE_CANDIDATES.DRIFT,
  bonk: SAFE_CANDIDATES.BONK,
  pyth: SAFE_CANDIDATES.PYTH,
  w: SAFE_CANDIDATES.W,
  wormhole: SAFE_CANDIDATES.W,
  ray: SAFE_CANDIDATES.RAY,
  raydium: SAFE_CANDIDATES.RAY,
  jto: SAFE_CANDIDATES.JTO,
  jito: SAFE_CANDIDATES.JTO,
  render: SAFE_CANDIDATES.RENDER,
  rndr: SAFE_CANDIDATES.RENDER,
  usdc: USDC_MINT,
  usdt: USDT_MINT,
  libra: RUGME,
  rugme: RUGME,
};

const CORE_UNIVERSE: Record<string, string> = {
  SOL,
  JUP,
  RUGME,
  NVDAX: NVDAX_MINT,
  TSLAX: TSLAX_MINT,
};

const LABEL = "Devnet Mirror Mode · Live CoinGecko Pricing";
const ATTRIBUTION = "Market data powered by CoinGecko and GeckoTerminal";
const MINT_LEN = 82;
const ADDRESS_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/g;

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
  rec_address?: string | null;
  rec_symbol?: string | null;
  rec_price_usd?: number | null;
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
  rec_address?: string | null;
  rec_symbol?: string | null;
  rec_price_usd?: number | null;
}

interface TokenSocials {
  websites: string[];
  twitter: string | null;
  telegram: string | null;
  discord: string | null;
  count: number;
}

interface LaunchpadDetails {
  graduation_percentage: number | null;
  completed: boolean;
  completed_at: string | null;
}

interface RiskFactor {
  key: string;
  label: string;
  value: string;
  impact: number;
  status: "pass" | "warn" | "fail" | "info";
  reason: string;
}

interface TokenData {
  address: string;
  name: string | null;
  symbol: string | null;
  price_usd: number | null;
  price_change_24h_pct: number | null;
  liquidity_usd: number | null;
  fdv_usd?: number | null;
  market_cap_usd?: number | null;
  gt_score: number | null;
  gt_verified?: boolean | null;
  gt_score_details?: Record<string, number> | null;
  top_10_holder_pct: number | null;
  holders_count?: number | null;
  holders_indexing?: boolean;
  mint_authority_active: boolean | null;
  freeze_authority_active: boolean | null;
  is_honeypot?: boolean | null;
  developer_holding_percentage?: number | null;
  socials?: TokenSocials | null;
  launchpad_details?: LaunchpadDetails | null;
  pool_created_at?: string | null;
  pool_age_hours?: number | null;
  locked_liquidity_percentage?: number | null;
  buys_1h?: number | null;
  sells_1h?: number | null;
  buys_24h?: number | null;
  sells_24h?: number | null;
  buyers_24h?: number | null;
  sellers_24h?: number | null;
  buy_volume_1h_usd?: number | null;
  sell_volume_1h_usd?: number | null;
  buy_volume_24h_usd?: number | null;
  sell_volume_24h_usd?: number | null;
  net_buy_volume_24h_usd?: number | null;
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
  safety_score: number;
  flags: string[];
  asset_class: "regulated_rwa" | "bluechip" | "standard";
  risk_breakdown: RiskFactor[];
  grading_summary: string;
}

interface CounterPick {
  symbol: string;
  name: string;
  address: string;
  price_usd: number;
  price_change_24h_pct: number | null;
  liquidity_usd: number | null;
  market_cap_usd?: number | null;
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

function truncateUtf8(str: string, maxBytes: number): Uint8Array {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(str);
  if (bytes.length <= maxBytes) return bytes;
  const sliced = bytes.slice(0, maxBytes);
  // Decode cleanly ignoring trailing partial UTF-8 sequence if any
  const clean = new TextDecoder("utf-8", { fatal: false }).decode(sliced).replace(/\uFFFD+$/g, "");
  return encoder.encode(clean);
}

function borshString(str: string, maxBytes: number): Uint8Array {
  const utf8 = truncateUtf8(str, maxBytes);
  const out = new Uint8Array(4 + utf8.length);
  new DataView(out.buffer).setUint32(0, utf8.length, true);
  out.set(utf8, 4);
  return out;
}

function createMetadataV3Instruction(
  mint: PublicKey,
  authority: PublicKey,
  payer: PublicKey,
  name: string,
  symbol: string,
): TransactionInstruction {
  const [metadataPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("metadata"), METAPLEX_METADATA_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    METAPLEX_METADATA_PROGRAM_ID,
  );
  const nameBytes = borshString(name || symbol || "Ray Mirror", 32);
  const symBytes = borshString(symbol || "dRAY", 10);
  const uriBytes = borshString("", 200);
  const tail = new Uint8Array(7);
  // seller_fee_basis_points (u16 = 0) -> bytes 0..1 = 0
  // creators (Option::None = 0) -> byte 2 = 0
  // collection (Option::None = 0) -> byte 3 = 0
  // uses (Option::None = 0) -> byte 4 = 0
  tail[5] = 1; // is_mutable = true
  tail[6] = 0; // collection_details (Option::None = 0)

  const totalLen = 1 + nameBytes.length + symBytes.length + uriBytes.length + tail.length;
  const data = new Uint8Array(totalLen);
  let offset = 0;
  data[offset++] = 33; // CreateMetadataAccountV3 discriminator
  data.set(nameBytes, offset);
  offset += nameBytes.length;
  data.set(symBytes, offset);
  offset += symBytes.length;
  data.set(uriBytes, offset);
  offset += uriBytes.length;
  data.set(tail, offset);

  return new TransactionInstruction({
    programId: METAPLEX_METADATA_PROGRAM_ID,
    keys: [
      { pubkey: metadataPda, isSigner: false, isWritable: true },
      { pubkey: mint, isSigner: false, isWritable: false },
      { pubkey: authority, isSigner: true, isWritable: false },
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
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

function isValidSolanaPubkey(candidate: string): boolean {
  try {
    const pk = new PublicKey(candidate);
    return pk.toBytes().length === 32;
  } catch {
    return false;
  }
}

function extractAddress(text: string): string | null {
  const trimmed = text.trim();
  // Prefer explicit URL token paths first
  const urlPatterns = [
    /pump\.fun\/(?:coin\/)?([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /dexscreener\.com\/solana\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /birdeye\.so\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /solscan\.io\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /gmgn\.ai\/sol\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/i,
    /jup\.ag\/swap\/[^?\s]*-([1-9A-HJ-NP-Za-km-z]{32,44})/i,
  ];
  for (const re of urlPatterns) {
    const m = re.exec(trimmed);
    if (m && isValidSolanaPubkey(m[1])) return m[1];
  }
  const matches = trimmed.match(ADDRESS_RE) || [];
  for (const m of matches) {
    if (isValidSolanaPubkey(m)) return m;
  }
  return null;
}

function extractSearchQuery(text: string): string | null {
  const dollar = /\$([A-Za-z][A-Za-z0-9]{1,14})\b/.exec(text);
  if (dollar) return dollar[1].trim();
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[^A-Za-z0-9\s.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 48) return null;
  return cleaned;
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
  const breakdown: RiskFactor[] = [];
  const address = tokenData.address || "";
  const symbol = (tokenData.symbol || "").trim();
  const name = (tokenData.name || "").trim();

  const rawScore = tokenData.gt_score ?? null;
  const rawTop = tokenData.top_10_holder_pct ?? null;
  const rawLiquidity = tokenData.liquidity_usd ?? null;
  const rawMint = tokenData.mint_authority_active ?? null;
  const rawFreeze = tokenData.freeze_authority_active ?? null;
  const rawHoneypot = tokenData.is_honeypot ?? null;
  const devPct = tokenData.developer_holding_percentage ?? null;
  const socials = tokenData.socials ?? null;
  const launchpad = tokenData.launchpad_details ?? null;
  const ageHours = tokenData.pool_age_hours ?? null;
  const lockedLp = tokenData.locked_liquidity_percentage ?? null;
  const holdersIndexing = Boolean(tokenData.holders_indexing);

  const liquidity = rawLiquidity ?? 0;
  const top = rawTop ?? 100;
  const mint = rawMint ?? true;

  const isRegulatedRwa =
    REGULATED_RWA_MINTS.has(address) ||
    (/x$/i.test(symbol) && /xstock/i.test(name) && liquidity >= 250_000 && (rawScore ?? 0) >= 65);
  const isDeepBluechip =
    !isRegulatedRwa && (rawScore ?? 0) >= 75 && liquidity >= 1_000_000 && mint === false;
  const assetClass: RiskEvaluation["asset_class"] = isRegulatedRwa
    ? "regulated_rwa"
    : isDeepBluechip
      ? "bluechip"
      : "standard";

  const minLiquidityUsd = asNumber(rules.min_liquidity_usd) ?? 100_000;
  const maxTop10Pct = asNumber(rules.max_top10_pct) ?? 60;
  const blockMintAuth = rules.block_mint_auth === undefined ? true : Boolean(rules.block_mint_auth);

  // 1. CoinGecko GT Base Score
  let scoreVal = rawScore !== null ? rawScore : 48;
  if (rawScore === null) {
    flags.push("GT Score unavailable");
    breakdown.push({
      key: "gt_score",
      label: "CoinGecko GT Score",
      value: "Indexing",
      impact: 0,
      status: "warn",
      reason: "CoinGecko GT composite score is not indexed yet (baseline 48/100 used).",
    });
  } else {
    breakdown.push({
      key: "gt_score",
      label: "CoinGecko GT Score",
      value: `${Math.round(rawScore)}/100`,
      impact: 0,
      status: rawScore >= 70 ? "pass" : rawScore >= 50 ? "warn" : "fail",
      reason: "Base score from CoinGecko Onchain pool, transaction, creation, info & holder telemetry.",
    });
  }

  // 2. Liquidity & LP Lock evaluation
  if (rawLiquidity === null) {
    scoreVal -= 20;
    flags.push("Pool liquidity unavailable");
    breakdown.push({
      key: "liquidity",
      label: "Pool Liquidity",
      value: "Unavailable",
      impact: -20,
      status: "fail",
      reason: "No verifiable liquidity reserve reported on CoinGecko pools.",
    });
  } else if (liquidity < 25_000) {
    scoreVal -= 28;
    const liqLabel = `$${Math.round(liquidity).toLocaleString("en-US")}`;
    flags.push(`Critical thin liquidity (${liqLabel})`);
    breakdown.push({
      key: "liquidity",
      label: "Pool Liquidity",
      value: liqLabel,
      impact: -28,
      status: "fail",
      reason: "Under $25K pool reserve creates severe slippage and easy rug/drain risk.",
    });
  } else if (liquidity < minLiquidityUsd) {
    scoreVal -= 14;
    const liqLabel = `$${Math.round(liquidity).toLocaleString("en-US")}`;
    flags.push(`Thin pool liquidity (${liqLabel})`);
    breakdown.push({
      key: "liquidity",
      label: "Pool Liquidity",
      value: liqLabel,
      impact: -14,
      status: "warn",
      reason: `Below your $${Math.round(minLiquidityUsd).toLocaleString("en-US")} minimum liquidity guardrail.`,
    });
  } else {
    const bonus = liquidity >= 1_000_000 ? 6 : 0;
    const lockBonus = lockedLp !== null && lockedLp >= 80 ? 4 : 0;
    scoreVal += bonus + lockBonus;
    const liqLabel = liquidity >= 1_000_000
      ? `$${(liquidity / 1_000_000).toFixed(2)}M`
      : `$${Math.round(liquidity / 1000)}K`;
    breakdown.push({
      key: "liquidity",
      label: "Pool Liquidity",
      value: lockedLp !== null ? `${liqLabel} (${Math.round(lockedLp)}% locked)` : liqLabel,
      impact: bonus + lockBonus,
      status: "pass",
      reason: lockBonus > 0
        ? `Deep reserve with ${lockedLp!.toFixed(0)}% LP locked on CoinGecko.`
        : "Meets pool depth threshold without severe slippage exposure.",
    });
  }

  // 3. Top-10 Holder Concentration (raw total including LP)
  if (isRegulatedRwa) {
    if (rawTop !== null && top > 95) {
      scoreVal -= 10;
      flags.push(`Extreme custody concentration (${top.toFixed(1)}%)`);
      breakdown.push({
        key: "top10",
        label: "Top 10 Holders (incl. LP)",
        value: `${top.toFixed(1)}%`,
        impact: -10,
        status: "warn",
        reason: "Even for custodial RWAs, top-10 share exceeds 95%.",
      });
    } else {
      breakdown.push({
        key: "top10",
        label: "Top 10 Holders (incl. LP)",
        value: rawTop !== null ? `${top.toFixed(1)}%` : "Custodial",
        impact: 0,
        status: "pass",
        reason: "Regulated tokenized asset with backed institutional custody.",
      });
    }
  } else if (isDeepBluechip) {
    if (rawTop !== null && top > 85) {
      scoreVal -= 18;
      flags.push(`Top 10 wallets hold ${top.toFixed(1)}%`);
      breakdown.push({
        key: "top10",
        label: "Top 10 Holders (incl. LP)",
        value: `${top.toFixed(1)}%`,
        impact: -18,
        status: "warn",
        reason: "Heavy exchange/DAO concentration above 85%.",
      });
    } else {
      breakdown.push({
        key: "top10",
        label: "Top 10 Holders (incl. LP)",
        value: rawTop !== null ? `${top.toFixed(1)}%` : "Bluechip",
        impact: 0,
        status: "pass",
        reason: "Includes CEX/DAO vaults and AMM LP; normal for deep blue-chip Solana assets.",
      });
    }
  } else {
    if (rawTop === null) {
      const pen = holdersIndexing ? 10 : 12;
      scoreVal -= pen;
      flags.push(holdersIndexing ? "Top 10 holders indexing (<60s)" : "Top 10 holder share unavailable");
      breakdown.push({
        key: "top10",
        label: "Top 10 Holders (incl. LP)",
        value: holdersIndexing ? "Indexing (<60s)" : "N/A",
        impact: -pen,
        status: "warn",
        reason: "CoinGecko indexes Solana holder distribution on a 60s cycle; unverified distribution carries launch risk.",
      });
    } else if (top > maxTop10Pct) {
      const penalty = top > 85 ? 32 : top > 75 ? 22 : 12;
      scoreVal -= penalty;
      flags.push(`Top 10 wallets hold ${top.toFixed(1)}%`);
      breakdown.push({
        key: "top10",
        label: "Top 10 Holders (incl. LP)",
        value: `${top.toFixed(1)}%`,
        impact: -penalty,
        status: penalty >= 22 ? "fail" : "warn",
        reason: `Exceeds your ${maxTop10Pct}% Top-10 guardrail (includes LP & largest wallets).`,
      });
    } else {
      scoreVal += 4;
      breakdown.push({
        key: "top10",
        label: "Top 10 Holders (incl. LP)",
        value: `${top.toFixed(1)}%`,
        impact: 4,
        status: "pass",
        reason: `Well-distributed top 10 supply (${top.toFixed(1)}% <= ${maxTop10Pct}% limit).`,
      });
    }
  }

  // 4. Contract Authorities & Honeypot
  if (rawHoneypot === true) {
    scoreVal -= 50;
    flags.push("Honeypot flagged by CoinGecko");
    breakdown.push({
      key: "authorities",
      label: "Contract & Honeypot",
      value: "HONEYPOT",
      impact: -50,
      status: "fail",
      reason: "CoinGecko Security flagged this token as a honeypot — sells may fail.",
    });
  } else if (isRegulatedRwa) {
    breakdown.push({
      key: "authorities",
      label: "Mint & Freeze Authority",
      value: "Custodial RWA",
      impact: 0,
      status: "pass",
      reason: "Issuer-managed mint/freeze authorities are standard for regulated tokenized equities.",
    });
  } else {
    let authImpact = 0;
    const authIssues: string[] = [];
    if (blockMintAuth) {
      if (rawMint === true) {
        authImpact -= 22;
        authIssues.push("Mint active");
        flags.push("Mint authority is still active");
      } else if (rawMint === null) {
        authImpact -= 10;
        authIssues.push("Mint unverified");
        flags.push("Mint authority unavailable");
      }
    }
    if (rawFreeze === true) {
      authImpact -= 12;
      authIssues.push("Freeze active");
      flags.push("Freeze authority is still active");
    }
    if (authIssues.length === 0 && rawMint === false && rawFreeze !== true) {
      authImpact = 4;
    }
    scoreVal += authImpact;
    breakdown.push({
      key: "authorities",
      label: "Mint & Freeze Authority",
      value: authIssues.length > 0 ? authIssues.join(" · ") : rawMint === false ? "Disabled" : "Unknown",
      impact: authImpact,
      status: authImpact <= -12 ? "fail" : authImpact < 0 ? "warn" : "pass",
      reason:
        authImpact > 0
          ? "Mint and freeze authorities are disabled — supply cannot be diluted or wallets frozen."
          : authIssues.length > 0
            ? "Active or unverified authorities let the deployer mint extra supply or freeze trading."
            : "Mint check passed.",
    });
  }

  // 5. Dev / Creator Holding %
  if (!isRegulatedRwa && devPct !== null) {
    if (devPct >= 10) {
      scoreVal -= 20;
      flags.push(`Dev holds ${devPct.toFixed(1)}% of supply`);
      breakdown.push({
        key: "dev_holding",
        label: "Dev Wallet Share",
        value: `${devPct.toFixed(1)}%`,
        impact: -20,
        status: "fail",
        reason: "Creator wallet holds >=10% of supply and can dump on buyers.",
      });
    } else if (devPct >= 5) {
      scoreVal -= 10;
      flags.push(`Elevated dev holding (${devPct.toFixed(1)}%)`);
      breakdown.push({
        key: "dev_holding",
        label: "Dev Wallet Share",
        value: `${devPct.toFixed(1)}%`,
        impact: -10,
        status: "warn",
        reason: "Creator wallet retains 5–10% of supply.",
      });
    } else {
      scoreVal += 3;
      breakdown.push({
        key: "dev_holding",
        label: "Dev Wallet Share",
        value: `${devPct.toFixed(1)}%`,
        impact: 3,
        status: "pass",
        reason: devPct === 0 ? "Developer wallet holds 0% of supply." : "Minimal developer supply (<5%).",
      });
    }
  }

  // 6. Socials & Project Metadata
  if (!isRegulatedRwa && !isDeepBluechip && socials) {
    const activeChannels: string[] = [];
    if (socials.twitter) activeChannels.push("X");
    if (socials.telegram) activeChannels.push("TG");
    if (socials.websites.length > 0) activeChannels.push("Web");
    if (socials.discord) activeChannels.push("Discord");

    if (socials.count === 0 && !tokenData.gt_verified) {
      scoreVal -= 14;
      flags.push("No socials or website verified");
      breakdown.push({
        key: "socials",
        label: "Socials & Identity",
        value: "None found",
        impact: -14,
        status: "fail",
        reason: "No Website, X, Telegram, or Discord indexed on CoinGecko — anonymous launch.",
      });
    } else if (socials.count === 1 && !tokenData.gt_verified) {
      scoreVal -= 4;
      flags.push(`Minimal socials (${activeChannels[0]} only)`);
      breakdown.push({
        key: "socials",
        label: "Socials & Identity",
        value: activeChannels.join(" · "),
        impact: -4,
        status: "warn",
        reason: `Only ${activeChannels[0]} listed; verify project authenticity before buying.`,
      });
    } else {
      scoreVal += 4;
      breakdown.push({
        key: "socials",
        label: "Socials & Identity",
        value: activeChannels.length ? activeChannels.join(" · ") : "GT Verified",
        impact: 4,
        status: "pass",
        reason: tokenData.gt_verified
          ? "GeckoTerminal-verified token metadata with public channels."
          : `${socials.count} public project channels linked (${activeChannels.join(", ")}).`,
      });
    }
  }

  // 7. Live Buy / Sell Count & USD Volume Pressure
  const b1 = tokenData.buys_1h ?? null;
  const s1 = tokenData.sells_1h ?? null;
  const b24 = tokenData.buys_24h ?? null;
  const s24 = tokenData.sells_24h ?? null;
  const use1h = b1 !== null && s1 !== null && b1 + s1 >= 10;
  const buys = use1h ? b1! : b24;
  const sells = use1h ? s1! : s24;
  const winLabel = use1h ? "1h" : "24h";
  const buyVol = use1h ? (tokenData.buy_volume_1h_usd ?? null) : (tokenData.buy_volume_24h_usd ?? null);
  const sellVol = use1h ? (tokenData.sell_volume_1h_usd ?? null) : (tokenData.sell_volume_24h_usd ?? null);

  if (buys !== null && sells !== null) {
    const totalTx = buys + sells;
    if (totalTx === 0) {
      scoreVal -= 6;
      flags.push("Zero recent swaps on primary pool");
      breakdown.push({
        key: "flow",
        label: `Buy/Sell Flow (${winLabel})`,
        value: "0B / 0S",
        impact: -6,
        status: "warn",
        reason: "Dead or brand-new pool with zero recent swap activity.",
      });
    } else {
      const sellRatio = sells / totalTx;
      const heavyVolDump =
        buyVol !== null && sellVol !== null && buyVol + sellVol > 5000 && sellVol > buyVol * 2.5;
      const flowStr = `${buys}B / ${sells}S`;
      if ((sellRatio >= 0.72 && totalTx >= 10) || heavyVolDump) {
        scoreVal -= 12;
        flags.push(`Heavy ${winLabel} sell pressure (${flowStr})`);
        breakdown.push({
          key: "flow",
          label: `Buy/Sell Flow (${winLabel})`,
          value: flowStr,
          impact: -12,
          status: "fail",
          reason: heavyVolDump
            ? `Sell volume ($${Math.round(sellVol!)}) dwarfs buy volume ($${Math.round(buyVol!)}).`
            : `${Math.round(sellRatio * 100)}% of recent transactions are sells.`,
        });
      } else if (buys >= sells && totalTx >= 20) {
        scoreVal += 4;
        breakdown.push({
          key: "flow",
          label: `Buy/Sell Flow (${winLabel})`,
          value: flowStr,
          impact: 4,
          status: "pass",
          reason: `Healthy organic buy demand (${buys} buys vs ${sells} sells).`,
        });
      } else {
        breakdown.push({
          key: "flow",
          label: `Buy/Sell Flow (${winLabel})`,
          value: flowStr,
          impact: 0,
          status: "info",
          reason: `Balanced order flow (${buys} buys / ${sells} sells in last ${winLabel}).`,
        });
      }
    }
  }

  // 8. Launchpad Graduation & Pool Age
  if (!isRegulatedRwa && !isDeepBluechip) {
    if (launchpad && !launchpad.completed) {
      scoreVal -= 12;
      const gradStr =
        launchpad.graduation_percentage !== null
          ? `${launchpad.graduation_percentage.toFixed(0)}% curve`
          : "Pre-graduation";
      flags.push(`Bonding curve (${gradStr})`);
      breakdown.push({
        key: "age_curve",
        label: "Age & Launchpad Curve",
        value: gradStr,
        impact: -12,
        status: "warn",
        reason: "Token is still on Pump.fun/launchpad bonding curve before DEX migration.",
      });
    } else if (ageHours !== null) {
      if (ageHours < 1) {
        scoreVal -= 10;
        flags.push(`Fresh launch (${Math.max(1, Math.round(ageHours * 60))}m old)`);
        breakdown.push({
          key: "age_curve",
          label: "Pool Age",
          value: `${Math.max(1, Math.round(ageHours * 60))}m old`,
          impact: -10,
          status: "warn",
          reason: "Created under 1 hour ago — highest rug and sniper volatility window.",
        });
      } else if (ageHours < 24) {
        scoreVal -= 4;
        breakdown.push({
          key: "age_curve",
          label: "Pool Age",
          value: `${ageHours.toFixed(1)}h old`,
          impact: -4,
          status: "info",
          reason: "Under 24 hours old; early price discovery phase.",
        });
      } else {
        const ageDays = ageHours / 24;
        const ageBonus = ageDays >= 7 ? 3 : 0;
        scoreVal += ageBonus;
        breakdown.push({
          key: "age_curve",
          label: "Pool Age",
          value: ageDays >= 2 ? `${Math.round(ageDays)}d old` : `${Math.round(ageHours)}h old`,
          impact: ageBonus,
          status: "pass",
          reason: ageDays >= 7 ? "Established trading history (>= 7 days live)." : "Survived initial 24h launch window.",
        });
      }
    }
  }

  const safetyScore = Math.max(0, Math.min(100, Math.round(scoreVal)));
  const safeThresholdRaw = asNumber(rules.min_safety_score) ?? asNumber(rules.min_gt_score) ?? 75;
  const safeThreshold = Math.max(55, Math.min(90, safeThresholdRaw));
  const highRiskCutoff = Math.min(60, safeThreshold - 10);

  const verdict: RiskEvaluation["verdict"] =
    rawHoneypot === true || safetyScore < highRiskCutoff || (rawScore !== null && rawScore < 45)
      ? "HIGH_RISK"
      : safetyScore < safeThreshold
        ? "CAUTION"
        : "SAFE";

  const negLabels = breakdown.filter((b) => b.impact < 0).map((b) => `${b.label} (${b.impact})`);
  const posLabels = breakdown.filter((b) => b.impact > 0).map((b) => `${b.label} (+${b.impact})`);
  const gradingSummary =
    `Graded ${safetyScore}/100 (${verdict}) via CoinGecko Onchain across ${breakdown.length} signals` +
    (negLabels.length ? `. Deductions: ${negLabels.join(", ")}` : "") +
    (posLabels.length ? `. Bonuses: ${posLabels.join(", ")}` : "") +
    ".";

  return {
    verdict,
    safety_score: safetyScore,
    flags,
    asset_class: assetClass,
    risk_breakdown: breakdown,
    grading_summary: gradingSummary,
  };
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
    const apiKey = Deno.env.get("COINGECKO_API_KEY")?.trim() || "";
    const isPaid = Boolean(apiKey && (tier === "pro" || tier === "analyst"));

    const [dataRes, infoRes, holdersRes] = await Promise.allSettled([
      this.get<Record<string, unknown>>(`${url}?include=top_pools`, headers),
      this.get<Record<string, unknown>>(`${url}/info`, headers),
      isPaid
        ? this.get<Record<string, unknown>>(`${url}/top_holders?holders=10`, headers)
        : Promise.resolve(null),
    ]);
    if (dataRes.status === "rejected") {
      throw dataRes.reason;
    }

    const attrs = ((dataRes.value?.data as Record<string, unknown>)?.attributes as Record<string, unknown>) || {};
    const includedPools = (dataRes.value?.included as Array<Record<string, unknown>> | undefined) || [];
    const infoAttrs =
      infoRes.status === "fulfilled"
        ? (((infoRes.value?.data as Record<string, unknown> | undefined)?.attributes as Record<string, unknown>) || {})
        : {};
    const holders = (infoAttrs.holders as Record<string, unknown> | undefined) || {};
    const distribution = (holders.distribution_percentage as Record<string, unknown> | undefined) || {};

    let poolData = includedPools.filter((p) => p?.type === "pool" || Boolean((p?.attributes as Record<string, unknown>)?.address));
    if (poolData.length === 0) {
      try {
        const poolsRes = await this.get<Record<string, unknown>>(`${url}/pools`, headers);
        poolData = (poolsRes?.data as Array<Record<string, unknown>> | undefined) || [];
      } catch {
        poolData = [];
      }
    }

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

    const primaryPoolAttrs = (poolData[0]?.attributes as Record<string, unknown> | undefined) || {};
    const primaryPoolAddr = typeof primaryPoolAttrs.address === "string" ? primaryPoolAttrs.address : null;

    let volAttrs: Record<string, unknown> = {};
    if (primaryPoolAddr) {
      try {
        const pv = await this.get<Record<string, unknown>>(
          `${base}/networks/solana/pools/${primaryPoolAddr}?include_volume_breakdown=true`,
          headers,
        );
        volAttrs = ((pv?.data as Record<string, unknown> | undefined)?.attributes as Record<string, unknown>) || {};
      } catch {
        volAttrs = {};
      }
    }

    const mergedPoolAttrs = { ...primaryPoolAttrs, ...volAttrs };
    const txns = (mergedPoolAttrs.transactions as Record<string, Record<string, unknown>> | undefined) || {};
    const tx1h = txns.h1 || {};
    const tx24h = txns.h24 || {};
    const buyVolMap = (mergedPoolAttrs.buy_volume_usd as Record<string, unknown> | undefined) || {};
    const sellVolMap = (mergedPoolAttrs.sell_volume_usd as Record<string, unknown> | undefined) || {};
    const netVolMap = (mergedPoolAttrs.net_buy_volume_usd as Record<string, unknown> | undefined) || {};

    const poolCreatedAt = typeof mergedPoolAttrs.pool_created_at === "string" ? mergedPoolAttrs.pool_created_at : null;
    let poolAgeHours: number | null = null;
    if (poolCreatedAt) {
      const parsedMs = Date.parse(poolCreatedAt);
      if (Number.isFinite(parsedMs)) {
        poolAgeHours = Math.max(0, (Date.now() - parsedMs) / 3_600_000);
      }
    }

    // Parse Top 10 holders from /info or /top_holders (raw total INCLUDING LP)
    let top10Pct = asNumber(distribution.top_10 ?? attrs.top_10_holder_pct);
    let parsedHoldersCount = asNumber(holders.count);
    let holdersIndexing = false;

    if (top10Pct === null) {
      let holderItems: Array<Record<string, unknown>> = [];
      if (holdersRes.status === "fulfilled" && holdersRes.value) {
        const hData = holdersRes.value.data as Record<string, unknown> | Array<Record<string, unknown>> | undefined;
        if (Array.isArray(hData)) {
          holderItems = hData;
        } else if (hData && typeof hData === "object") {
          const hAttrs = (hData.attributes as Record<string, unknown> | undefined) || {};
          if (Array.isArray(hAttrs.holders)) {
            holderItems = hAttrs.holders as Array<Record<string, unknown>>;
          }
        }
      }
      if (holderItems.length > 0) {
        const pctVals = holderItems
          .slice(0, 10)
          .map((item) => {
            const inner = (item.attributes as Record<string, unknown> | undefined) || item;
            return asNumber(inner.percentage);
          })
          .filter((v): v is number => v !== null);
        if (pctVals.length > 0) {
          top10Pct = Math.min(100, pctVals.reduce((a, b) => a + b, 0));
          if (parsedHoldersCount === null) parsedHoldersCount = holderItems.length;
        }
      }
      if (top10Pct === null && holderItems.length === 0) {
        holdersIndexing = true;
      }
    }

    const hasSocialFields =
      "websites" in infoAttrs ||
      "twitter_handle" in infoAttrs ||
      "telegram_handle" in infoAttrs ||
      "discord_url" in infoAttrs;
    const websitesRaw = Array.isArray(infoAttrs.websites)
      ? infoAttrs.websites.filter((w): w is string => typeof w === "string" && w.trim().length > 0)
      : [];
    const twitter = typeof infoAttrs.twitter_handle === "string" && infoAttrs.twitter_handle.trim()
      ? infoAttrs.twitter_handle.trim()
      : null;
    const telegram = typeof infoAttrs.telegram_handle === "string" && infoAttrs.telegram_handle.trim()
      ? infoAttrs.telegram_handle.trim()
      : null;
    const discord = typeof infoAttrs.discord_url === "string" && infoAttrs.discord_url.trim()
      ? infoAttrs.discord_url.trim()
      : null;
    const socialsCount =
      (websitesRaw.length > 0 ? 1 : 0) + (twitter ? 1 : 0) + (telegram ? 1 : 0) + (discord ? 1 : 0);

    const lpRaw = (infoAttrs.launchpad_details ?? attrs.launchpad_details) as Record<string, unknown> | null | undefined;
    const launchpadDetails: LaunchpadDetails | null = lpRaw && typeof lpRaw === "object"
      ? {
          graduation_percentage: asNumber(lpRaw.graduation_percentage),
          completed: Boolean(lpRaw.completed),
          completed_at: typeof lpRaw.completed_at === "string" ? lpRaw.completed_at : null,
        }
      : null;

    const attrChange = (attrs.price_change_percentage as Record<string, unknown> | undefined) || {};
    let priceChange24h = asNumber(attrChange.h24);
    if (priceChange24h === null && poolSummaries.length > 0) {
      priceChange24h = poolSummaries[0].price_change_24h_pct;
    }

    const gtDetailsRaw = infoAttrs.gt_score_details as Record<string, unknown> | undefined;
    const gtDetails: Record<string, number> | null = gtDetailsRaw && typeof gtDetailsRaw === "object"
      ? Object.fromEntries(
          Object.entries(gtDetailsRaw)
            .map(([k, v]) => [k, asNumber(v)])
            .filter((entry): entry is [string, number] => entry[1] !== null),
        )
      : null;

    const liqFallback = asNumber(attrs.total_reserve_in_usd) ?? asNumber(mergedPoolAttrs.reserve_in_usd);

    const result: TokenData = {
      address,
      name: (attrs.name as string | null) ?? null,
      symbol: (attrs.symbol as string | null) ?? null,
      price_usd: asNumber(attrs.price_usd),
      price_change_24h_pct: priceChange24h,
      liquidity_usd: liqFallback,
      fdv_usd: asNumber(attrs.fdv_usd),
      market_cap_usd: asNumber(attrs.market_cap_usd) ?? asNumber(attrs.fdv_usd),
      gt_score: asNumber(infoAttrs.gt_score ?? attrs.gt_score),
      gt_verified: typeof infoAttrs.gt_verified === "boolean" ? infoAttrs.gt_verified : null,
      gt_score_details: gtDetails,
      top_10_holder_pct: top10Pct,
      holders_count: parsedHoldersCount,
      holders_indexing: holdersIndexing,
      mint_authority_active: authorityActive(infoAttrs.mint_authority),
      freeze_authority_active: authorityActive(infoAttrs.freeze_authority),
      is_honeypot: authorityActive(infoAttrs.is_honeypot),
      developer_holding_percentage: asNumber(infoAttrs.developer_holding_percentage),
      socials: infoRes.status === "fulfilled" && hasSocialFields
        ? {
            websites: websitesRaw,
            twitter,
            telegram,
            discord,
            count: socialsCount,
          }
        : null,
      launchpad_details: launchpadDetails,
      pool_created_at: poolCreatedAt,
      pool_age_hours: poolAgeHours,
      locked_liquidity_percentage: asNumber(mergedPoolAttrs.locked_liquidity_percentage),
      buys_1h: asNumber(tx1h.buys),
      sells_1h: asNumber(tx1h.sells),
      buys_24h: asNumber(tx24h.buys),
      sells_24h: asNumber(tx24h.sells),
      buyers_24h: asNumber(tx24h.buyers),
      sellers_24h: asNumber(tx24h.sellers),
      buy_volume_1h_usd: asNumber(buyVolMap.h1),
      sell_volume_1h_usd: asNumber(sellVolMap.h1),
      buy_volume_24h_usd: asNumber(buyVolMap.h24),
      sell_volume_24h_usd: asNumber(sellVolMap.h24),
      net_buy_volume_24h_usd: asNumber(netVolMap.h24),
      pools: poolSummaries,
      data_source: [source],
      updated_at: Date.now() / 1000,
    };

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

  async resolveTokenAddress(rawText: string): Promise<string | null> {
    const direct = extractAddress(rawText);
    if (direct) return direct;

    const query = extractSearchQuery(rawText);
    if (!query || query.length < 2) return null;

    const normalized = query.toLowerCase();
    if (KNOWN_ALIASES[normalized]) return KNOWN_ALIASES[normalized];
    const firstWord = normalized.split(/\s+/)[0];
    if (KNOWN_ALIASES[firstWord]) return KNOWN_ALIASES[firstWord];

    const { base, headers } = this.endpoint();
    try {
      const searchUrl = `${base}/search/pools?query=${encodeURIComponent(query)}&network=solana`;
      const resp = await this.get<Record<string, unknown>>(searchUrl, headers);
      const pools = (resp?.data as Array<Record<string, unknown>> | undefined) || [];
      let bestAddr: string | null = null;
      let bestReserve = -1;

      for (const pool of pools) {
        const attrs = (pool?.attributes as Record<string, unknown> | undefined) || {};
        const rels = (pool?.relationships as Record<string, unknown> | undefined) || {};
        const baseRel = (rels?.base_token as Record<string, unknown> | undefined)?.data as
          | Record<string, unknown>
          | undefined;
        const rawId = typeof baseRel?.id === "string" ? baseRel.id : "";
        if (!rawId.startsWith("solana_")) continue;
        const mint = rawId.slice("solana_".length);
        if (!isValidSolanaPubkey(mint)) continue;
        const reserve = asNumber(attrs.reserve_in_usd) ?? 0;
        if (reserve > bestReserve) {
          bestReserve = reserve;
          bestAddr = mint;
        }
      }
      if (bestAddr) return bestAddr;
    } catch {
      // Ignore upstream search errors and let caller return 422
    }
    return null;
  }

  async counterPick(
    exclude: string,
    preferStocks = false,
    targetPriceUsd?: number | null,
    targetMcapUsd?: number | null,
  ): Promise<CounterPick | null> {
    const candidates = Object.entries(SAFE_CANDIDATES)
      .filter(([, addr]) => addr !== exclude && !STABLECOIN_MINTS.has(addr))
      .slice(0, 30);

    const formatCompactUsd = (val: number | null): string => {
      if (val === null || val <= 0) return "";
      if (val >= 1e9) return `MCap $${(val / 1e9).toFixed(1)}B`;
      if (val >= 1e6) return `MCap $${(val / 1e6).toFixed(1)}M`;
      return `MCap $${Math.round(val / 1e3)}K`;
    };

    const scoreCandidate = (
      address: string,
      price: number,
      gtScore: number | null,
      liquidity: number | null,
      mcapUsd: number | null,
      change24h: number | null,
    ): number => {
      const isStock = STOCK_ADDRESS_SET.has(address);
      const effectiveMcap = mcapUsd ?? (liquidity ? liquidity * 3 : null);
      let mcapScore = 18;
      if (targetMcapUsd && targetMcapUsd > 0 && effectiveMcap && effectiveMcap > 0) {
        mcapScore = Math.max(0, 42 - Math.abs(Math.log10(effectiveMcap / targetMcapUsd)) * 14);
        if (targetMcapUsd < 500_000_000 && effectiveMcap > 5_000_000_000) {
          mcapScore -= 12;
        }
      } else if (targetPriceUsd && targetPriceUsd > 0 && price > 0) {
        mcapScore = Math.max(0, 34 - Math.abs(Math.log10(price / targetPriceUsd)) * 12);
      }

      const safetyBonus = ((gtScore ?? 75) / 100) * 22 + ((liquidity ?? 0) >= 1_000_000 ? 6 : 2);
      let rewardBonus = 0;
      if (change24h !== null) {
        if (change24h < -12) rewardBonus = -8;
        else if (change24h > 300) rewardBonus = 4;
        else rewardBonus = Math.max(-5, Math.min(22, change24h * 0.65));
      }
      const stockBoost = isStock ? (preferStocks ? 26 : 4) : 0;
      return mcapScore + safetyBonus + rewardBonus + stockBoost;
    };

    interface PoolCandidate {
      symbol: string;
      name: string;
      address: string;
      price: number;
      change24h: number | null;
      liquidity: number | null;
      mcap: number | null;
      gtScore: number | null;
    }

    const { base, headers, source } = this.endpoint();
    const pool = new Map<string, PoolCandidate>();

    try {
      const joined = candidates.map(([, addr]) => addr).join(",");
      const [multiRes, trendingRes] = await Promise.allSettled([
        joined
          ? this.get<Record<string, unknown>>(`${base}/networks/solana/tokens/multi/${joined}`, headers)
          : Promise.resolve(null),
        this.get<Record<string, unknown>>(`${base}/networks/solana/trending_pools`, headers),
      ]);

      if (multiRes.status === "fulfilled" && multiRes.value) {
        const items = (multiRes.value.data as Array<Record<string, unknown>> | undefined) || [];
        const symbolByAddr = new Map(candidates.map(([sym, addr]) => [addr, sym]));
        for (const item of items) {
          const attrs = (item?.attributes as Record<string, unknown> | undefined) || {};
          const addr = typeof attrs.address === "string" ? attrs.address : "";
          if (!addr || addr === exclude || STABLECOIN_MINTS.has(addr)) continue;
          const price = asNumber(attrs.price_usd);
          if (!price || price <= 0) continue;
          const pct = (attrs.price_change_percentage as Record<string, unknown> | undefined) || {};
          const liquidity = asNumber(attrs.total_reserve_in_usd);
          const mcap = asNumber(attrs.market_cap_usd) ?? asNumber(attrs.fdv_usd);
          const gtScore = asNumber(attrs.gt_score);
          const stockEntry = Object.entries(TOKENIZED_STOCKS).find(([, s]) => s.address === addr);
          const sym = stockEntry ? stockEntry[0] : (attrs.symbol as string | null) || symbolByAddr.get(addr) || addr.slice(0, 6);
          const name = stockEntry ? stockEntry[1].name : (attrs.name as string | null) || sym;
          pool.set(addr, {
            symbol: sym,
            name,
            address: addr,
            price,
            change24h: asNumber(pct.h24),
            liquidity,
            mcap,
            gtScore,
          });
        }
      }

      if (trendingRes.status === "fulfilled" && trendingRes.value) {
        const items = (trendingRes.value.data as Array<Record<string, unknown>> | undefined) || [];
        for (const item of items) {
          const attrs = (item?.attributes as Record<string, unknown> | undefined) || {};
          const rels = (item?.relationships as Record<string, unknown> | undefined) || {};
          const baseRel = (rels?.base_token as Record<string, unknown> | undefined)?.data as
            | Record<string, unknown>
            | undefined;
          const rawId = typeof baseRel?.id === "string" ? baseRel.id : "";
          if (!rawId.startsWith("solana_")) continue;
          const addr = rawId.slice("solana_".length);
          if (!isValidSolanaPubkey(addr) || addr === exclude || STABLECOIN_MINTS.has(addr)) continue;
          if (pool.has(addr)) continue;
          const price = asNumber(attrs.base_token_price_usd);
          if (!price || price <= 0) continue;
          const liquidity = asNumber(attrs.reserve_in_usd);
          const mcap = asNumber(attrs.market_cap_usd) ?? asNumber(attrs.fdv_usd);
          const gtScore = asNumber(attrs.gt_score);
          const pct = (attrs.price_change_percentage as Record<string, unknown> | undefined) || {};
          const rawName = typeof attrs.name === "string" ? attrs.name : "";
          const baseSym = rawName.includes("/") ? rawName.split("/")[0].trim() : rawName.trim();
          const sym = baseSym || addr.slice(0, 6);
          pool.set(addr, {
            symbol: sym,
            name: sym,
            address: addr,
            price,
            change24h: asNumber(pct.h24),
            liquidity,
            mcap,
            gtScore,
          });
        }
      }

      let bestPick: CounterPick | null = null;
      let bestScore = -Infinity;

      for (const c of pool.values()) {
        const liq = c.liquidity ?? 0;
        if (liq < 150_000) continue;
        const mcapVal = c.mcap ?? liq;
        if (mcapVal < 1_000_000 && liq < 350_000) continue;
        const isStock = STOCK_ADDRESS_SET.has(c.address);
        if (!isStock && c.gtScore !== null && c.gtScore < 55) continue;

        const s = scoreCandidate(c.address, c.price, c.gtScore, c.liquidity, c.mcap, c.change24h);
        if (s > bestScore) {
          bestScore = s;
          const mcapTag = formatCompactUsd(c.mcap);
          const gtTag = isStock ? "Tokenized Stock" : c.gtScore !== null ? `GT ${Math.round(c.gtScore)}` : "Trending";
          const momTag =
            c.change24h !== null ? ` · ${c.change24h > 0 ? "+" : ""}${c.change24h.toFixed(1)}% 24h` : "";
          const parts = [mcapTag, gtTag].filter(Boolean).join(" · ");
          bestPick = {
            symbol: c.symbol,
            name: c.name,
            address: c.address,
            price_usd: c.price,
            price_change_24h_pct: c.change24h,
            liquidity_usd: c.liquidity,
            market_cap_usd: c.mcap,
            gt_score: c.gtScore,
            data_source: source,
            note: `${parts}${momTag}`,
          };
        }
      }
      if (bestPick) return bestPick;
    } catch {
      // Fall through to cached universe fallback
    }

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
          market_cap_usd: null,
          gt_score: cached.gt_score ?? null,
          data_source: cached.data_source || source,
          note: "Same-tier verified alternative (cached); verify risks before signing.",
        };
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
  "You are Ray, a sharp Solana smart-contract risk analyst. " +
  "Write exactly two concrete, high-signal sentences referencing the provided on-chain numbers (Safety Score, GT Score, Top 10 holder share, liquidity, or mint/freeze authority). " +
  "Never output generic filler and never invent numbers. " +
  "If verdict is SAFE, confirm why the contract and liquidity look clean without telling the user to buy another coin. " +
  "If verdict is CAUTION or HIGH_RISK, explain the specific smart-chain threat and why the counter-pick offers cleaner risk-reward.";

function fallbackRoast(verdict: RiskEvaluation, pick: CounterPick | null, token?: Partial<TokenData> | null): string {
  const symbol = token?.symbol || "this token";
  const liqStr =
    token?.liquidity_usd != null ? `$${Math.round(token.liquidity_usd).toLocaleString("en-US")}` : "unknown";
  if (verdict.verdict === "SAFE") {
    const extra =
      verdict.asset_class === "regulated_rwa"
        ? "Regulated tokenized asset with institutional custody."
        : `Mint authority is ${token?.mint_authority_active ? "active" : "disabled"} and top-10 concentration sits at ${token?.top_10_holder_pct != null ? `${token.top_10_holder_pct.toFixed(1)}%` : "N/A"}.`;
    return (
      `${symbol} passes Ray smart-chain checks (${verdict.safety_score}/100 Safety, ${liqStr} liquidity). ` +
      extra
    );
  }
  const reasons = verdict.flags.length > 0 ? verdict.flags.join(", ") : "elevated contract risk";
  const alternative = pick?.symbol || "a liquid Solana asset";
  return (
    `${symbol} flagged ${verdict.verdict} (${verdict.safety_score}/100): ${reasons}. ` +
    `Consider ${alternative} (${pick?.note || "higher safety tier"}) instead.`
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
      temperature: 0.35,
      max_tokens: 160,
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
  const socials = token?.socials;
  const socialsStr = socials
    ? `${socials.count} (${[socials.twitter ? "X" : "", socials.telegram ? "TG" : "", socials.websites.length ? "Web" : "", socials.discord ? "Discord" : ""].filter(Boolean).join(", ") || "None"})`
    : "N/A";
  const top10Str =
    token?.top_10_holder_pct != null
      ? `${token.top_10_holder_pct.toFixed(1)}%`
      : token?.holders_indexing
        ? "Indexing (<60s)"
        : "N/A";
  const flowStr =
    token?.buys_24h != null && token?.sells_24h != null
      ? `${token.buys_24h}B / ${token.sells_24h}S (24h)`
      : "N/A";
  const gradeFactors = (verdict.risk_breakdown || [])
    .filter((f) => f.impact !== 0)
    .map((f) => `${f.label}: ${f.value} (${f.impact > 0 ? `+${f.impact}` : f.impact})`)
    .join("; ");

  const metricsLines = [
    `Token: ${token?.name || token?.symbol || "Unknown"} (${token?.symbol || "N/A"})`,
    `Asset Class: ${verdict.asset_class}`,
    `Verdict: ${verdict.verdict} (Safety Score: ${verdict.safety_score}/100)`,
    `GT Score: ${token?.gt_score ?? "N/A"} | Liquidity USD: ${token?.liquidity_usd != null ? Math.round(token.liquidity_usd) : "N/A"}`,
    `Price USD: ${token?.price_usd ?? "N/A"} | 24h Change: ${token?.price_change_24h_pct ?? "N/A"}%`,
    `Top 10 Holders (incl. LP): ${top10Str} | Dev Holding: ${token?.developer_holding_percentage != null ? `${token.developer_holding_percentage.toFixed(1)}%` : "N/A"} | Mint Active: ${token?.mint_authority_active ?? "N/A"} | Freeze Active: ${token?.freeze_authority_active ?? "N/A"}`,
    `Socials: ${socialsStr} | Swap Flow: ${flowStr} | Age (h): ${token?.pool_age_hours != null ? token.pool_age_hours.toFixed(1) : "N/A"}`,
    `Grading Factors: ${gradeFactors || "Standard baseline"}`,
    `Triggered Flags: ${verdict.flags.length ? verdict.flags.join("; ") : "None"}`,
  ];
  if (verdict.verdict !== "SAFE" && pick) {
    metricsLines.push(
      `Ray Recommendation: ${pick.symbol} ($${pick.price_usd}, GT ${pick.gt_score ?? "N/A"}, 24h ${pick.price_change_24h_pct ?? "N/A"}%)`,
    );
  }
  const userPrompt = `Analyze this Solana asset strictly from the metrics below in 2 crisp sentences:\n${metricsLines.join("\n")}`;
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

async function createMirrorMintFast(
  connection: Connection,
  payer: Keypair,
  decimals = 6,
  meta?: { name?: string | null; symbol?: string | null },
): Promise<PublicKey> {
  const mintKp = Keypair.generate();
  const rent = await connection.getMinimumBalanceForRentExemption(MINT_LEN, "confirmed");
  const cleanSym = (meta?.symbol || "dRAY").trim() || "dRAY";
  const cleanName = (meta?.name || cleanSym).trim() || cleanSym;

  // Attempt single-tx SPL mint + Metaplex Token Metadata V3 so wallets render real names/symbols
  try {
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
      createMetadataV3Instruction(mintKp.publicKey, payer.publicKey, payer.publicKey, cleanName, cleanSym),
    );
    tx.sign(payer, mintKp);
    const sig = await connection.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      preflightCommitment: "confirmed",
    });
    await confirmSignatureHttp(connection, sig);
    return mintKp.publicKey;
  } catch {
    // Best-effort fallback: deploy bare SPL mint immediately so Devnet auto-deploy never fails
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

    const cleanSymbol = (symbol || address.slice(0, 6)).trim() || address.slice(0, 6);
    const mirrorSymbol = cleanSymbol.startsWith("d") ? cleanSymbol : `d${cleanSymbol}`;
    const cleanName = (typeof name === "string" ? name.trim() : "") || symbol || address.slice(0, 6);

    const payer = getTreasuryKeypair();
    const connection = getConnection();
    const mintPk = await createMirrorMintFast(connection, payer, 6, {
      name: `${cleanName} (Devnet)`,
      symbol: mirrorSymbol,
    });

    const entry: MirrorRow = {
      mainnet_address: address,
      devnet_mint: mintPk.toBase58(),
      symbol: mirrorSymbol,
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
      address: NVDAX_MINT,
      description: "Tokenized stock",
    },
    {
      id: "TSLAX",
      name: "Tesla xStock",
      address: TSLAX_MINT,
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
  const address = await market.resolveTokenAddress(text);
  if (!address) throw new HttpError(422, "No Solana token found for input");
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

async function handleStocks(): Promise<Response> {
  const entries = Object.entries(TOKENIZED_STOCKS);
  const addresses = entries.map(([, info]) => info.address);
  const { base, headers, source } = market.endpoint();
  const byAddress = new Map<string, Record<string, unknown>>();

  try {
    const data = await market.get<Record<string, unknown>>(
      `${base}/networks/solana/tokens/multi/${addresses.join(",")}`,
      headers,
      true,
    );
    for (const item of (data?.data as Array<Record<string, unknown>> | undefined) || []) {
      const attrs = (item?.attributes as Record<string, unknown> | undefined) || {};
      if (typeof attrs.address === "string") {
        byAddress.set(attrs.address, attrs);
      }
    }
  } catch {
    // Fall back to cached universe data if upstream throttles
  }

  const stocks = entries.map(([symbol, info]) => {
    const a = byAddress.get(info.address);
    const cached = market.universeData.get(info.address);
    const pct = (a?.price_change_percentage as Record<string, unknown> | undefined) || {};
    const priceUsd =
      (a ? asNumber(a.price_usd) : null) ??
      cached?.price_usd ??
      market.universePrices.get(info.address) ??
      null;
    if (priceUsd !== null) market.universePrices.set(info.address, priceUsd);
    return {
      symbol,
      name: info.name,
      address: info.address,
      price_usd: priceUsd,
      price_change_24h_pct:
        (a ? asNumber(pct.h24) : null) ?? cached?.price_change_24h_pct ?? null,
      liquidity_usd:
        (a ? asNumber(a.total_reserve_in_usd) : null) ?? cached?.liquidity_usd ?? null,
      market_cap_usd: a ? asNumber(a.market_cap_usd) ?? asNumber(a.fdv_usd) : null,
      gt_score: (a ? asNumber(a.gt_score) : null) ?? cached?.gt_score ?? null,
      data_source: source,
    };
  });

  return jsonResponse({
    stocks,
    count: stocks.length,
    updated_at: Date.now() / 1000,
    attribution: ATTRIBUTION,
  });
}

async function handleCheck(req: Request): Promise<Response> {
  const body = await parseJsonBody(req);
  const text = extractCheckText(body);
  const rules = body.rules && typeof body.rules === "object" && !Array.isArray(body.rules)
    ? (body.rules as Record<string, unknown>)
    : {};
  const address = await market.resolveTokenAddress(text);
  if (!address) throw new HttpError(422, "No Solana token found. Paste a contract address, post link, or token name.");
  assertValidPubkey(address);

  try {
    const [tokenRes, authRes, solPriceRes] = await Promise.allSettled([
      market.token(address),
      mintAuthorities(address),
      market.prices([SOL]),
    ]);

    if (tokenRes.status === "rejected") {
      const err = tokenRes.reason;
      const errName = err instanceof Error ? err.name : "Error";
      throw new HttpError(502, `Market data unavailable: ${errName}`);
    }

    const token = tokenRes.value;
    if (authRes.status === "fulfilled") {
      const [mintAuth, freezeAuth] = authRes.value;
      if (token.mint_authority_active === null && mintAuth !== null) token.mint_authority_active = mintAuth;
      if (token.freeze_authority_active === null && freezeAuth !== null) token.freeze_authority_active = freezeAuth;
    }

    const solPriceUsd =
      (solPriceRes.status === "fulfilled" ? solPriceRes.value[SOL] : null) ??
      market.universePrices.get(SOL) ??
      null;

    const missing = (
      ["gt_score", "top_10_holder_pct", "liquidity_usd", "mint_authority_active", "freeze_authority_active"] as const
    ).filter((k) => token[k] === null || token[k] === undefined);

    const risk = evaluateRisk(token, rules);
    const pick =
      risk.verdict === "SAFE"
        ? null
        : await market
            .counterPick(
              address,
              Boolean(rules.prefer_tokenized_stocks),
              token.price_usd,
              token.market_cap_usd ?? token.fdv_usd,
            )
            .catch(() => null);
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
      safety_score: risk.safety_score,
      asset_class: risk.asset_class,
      sol_price_usd: solPriceUsd,
      flags: risk.flags,
      risk_breakdown: risk.risk_breakdown,
      grading_summary: risk.grading_summary,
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
  const recommendedAddress =
    typeof body.recommended_address === "string" ? body.recommended_address.trim() : "";

  assertValidPubkey(wallet);
  assertValidPubkey(address);
  if (!Number.isFinite(solAmount) || solAmount <= 0 || solAmount > 10) {
    throw new HttpError(422, "sol_amount must be > 0 and <= 10");
  }
  if (decision !== "follow" && decision !== "override") {
    throw new HttpError(422, "decision must be 'follow' or 'override'");
  }
  if (recommendedAddress) {
    assertValidPubkey(recommendedAddress);
  }

  const t0 = performance.now();
  const trackRecommendation =
    decision === "override" && recommendedAddress.length > 0 && recommendedAddress !== address;
  const priceTargets = trackRecommendation ? [SOL, address, recommendedAddress] : [SOL, address];
  let token: TokenData;
  let recToken: TokenData | null = null;
  let quotes: Record<string, number | null>;
  try {
    const [tokenRes, quotesRes, recRes] = await Promise.all([
      market.token(address),
      market.prices(priceTargets),
      trackRecommendation ? market.token(recommendedAddress).catch(() => null) : Promise.resolve(null),
    ]);
    token = tokenRes;
    quotes = quotesRes;
    recToken = recRes;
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

  const recPrice = trackRecommendation ? quotes[recommendedAddress] ?? recToken?.price_usd ?? null : null;
  const saveRec = Boolean(trackRecommendation && recPrice && recPrice > 0);
  const recSymbol = saveRec
    ? (recToken?.symbol ||
        Object.entries(TOKENIZED_STOCKS).find(([, s]) => s.address === recommendedAddress)?.[0] ||
        recommendedAddress.slice(0, 6))
    : null;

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
    rec_address: saveRec ? recommendedAddress : null,
    rec_symbol: recSymbol,
    rec_price_usd: saveRec ? recPrice : null,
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
    .select("message_hash, wallet, mint, address, amount, cost_usd, decision, created_at, rec_address, rec_symbol, rec_price_usd")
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
    rec_address: pendingRow.rec_address ?? null,
    rec_symbol: pendingRow.rec_symbol ?? null,
    rec_price_usd: pendingRow.rec_price_usd ?? null,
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
    .select("mint, address, amount, cost_usd, decision, signature, created_at, rec_address, rec_symbol, rec_price_usd")
    .eq("wallet", wallet);
  if (rowsErr) throw new HttpError(502, "Scoreboard data unavailable");

  const rows = (rowsData || []) as Array<
    Pick<
      TradeRow,
      "mint" | "address" | "amount" | "cost_usd" | "decision" | "signature" | "created_at" | "rec_address" | "rec_symbol" | "rec_price_usd"
    >
  >;
  const uniqueAddresses = Array.from(
    new Set(rows.flatMap((r) => (r.rec_address ? [r.address, r.rec_address] : [r.address]))),
  );
  let quotes: Record<string, number | null> = {};
  try {
    for (let i = 0; i < uniqueAddresses.length; i += 30) {
      const chunk = uniqueAddresses.slice(i, i + 30);
      const chunkQuotes = await market.prices(chunk);
      Object.assign(quotes, chunkQuotes);
    }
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

  const recommendations = rows
    .filter(
      (r) =>
        r.decision === "override" &&
        typeof r.rec_address === "string" &&
        r.rec_address.length > 0 &&
        typeof r.rec_symbol === "string" &&
        r.rec_symbol.length > 0 &&
        typeof r.rec_price_usd === "number" &&
        r.rec_price_usd > 0,
    )
    .map((r) => {
      const entryPrice = Number(r.rec_price_usd);
      const currentPrice = quotes[r.rec_address as string] ?? null;
      const costUsd = Number(r.cost_usd);
      const hypotheticalAmount = costUsd / entryPrice;
      const pnlUsd = currentPrice !== null ? hypotheticalAmount * currentPrice - costUsd : null;
      const roiPct = costUsd && pnlUsd !== null ? (pnlUsd / costUsd) * 100.0 : null;
      return {
        signature: r.signature,
        override_address: r.address,
        rec_address: r.rec_address as string,
        rec_symbol: r.rec_symbol as string,
        entry_price_usd: entryPrice,
        current_price_usd: currentPrice,
        cost_usd: costUsd,
        hypothetical_amount: hypotheticalAmount,
        pnl_usd: pnlUsd,
        roi_pct: roiPct,
        created_at: r.created_at,
      };
    });

  const totals: Record<
    "you" | "ray",
    { pnl_usd: number | null; roi_pct: number | null; cost_usd: number; trade_count: number }
  > = {
    you: { pnl_usd: null, roi_pct: null, cost_usd: 0, trade_count: 0 },
    ray: { pnl_usd: null, roi_pct: null, cost_usd: 0, trade_count: 0 },
  };

  // Compute "you" from actual override trades
  const overrideRows = rows.filter((r) => r.decision === "override");
  if (overrideRows.length > 0) {
    const validYou = overrideRows.every(
      (r) =>
        holdings.some((h) => h.mint === r.mint && h.pnl_usd !== null) &&
        quotes[r.address] !== null &&
        quotes[r.address] !== undefined,
    );
    const youCost = overrideRows.reduce((sum, r) => sum + Number(r.cost_usd), 0);
    const youPnl = validYou
      ? overrideRows.reduce((sum, r) => sum + Number(r.amount) * (quotes[r.address] as number) - Number(r.cost_usd), 0)
      : null;
    totals.you = {
      pnl_usd: youPnl,
      roi_pct: youCost && youPnl !== null ? (youPnl / youCost) * 100.0 : null,
      cost_usd: youCost,
      trade_count: overrideRows.length,
    };
  }

  // Compute "ray" from both followed trades and Ray Recommendations on overrides
  const followRows = rows.filter((r) => r.decision === "follow");
  const rayTradeCount = followRows.length + recommendations.length;
  if (rayTradeCount > 0) {
    const validFollows = followRows.every(
      (r) =>
        holdings.some((h) => h.mint === r.mint && h.pnl_usd !== null) &&
        quotes[r.address] !== null &&
        quotes[r.address] !== undefined,
    );
    const validRecs = recommendations.every((rec) => rec.pnl_usd !== null);
    const rayCost =
      followRows.reduce((sum, r) => sum + Number(r.cost_usd), 0) +
      recommendations.reduce((sum, rec) => sum + rec.cost_usd, 0);
    let rayPnl: number | null = null;
    if (validFollows && validRecs) {
      const followPnl = followRows.reduce(
        (sum, r) => sum + Number(r.amount) * (quotes[r.address] as number) - Number(r.cost_usd),
        0,
      );
      const recPnl = recommendations.reduce((sum, rec) => sum + (rec.pnl_usd as number), 0);
      rayPnl = followPnl + recPnl;
    }
    totals.ray = {
      pnl_usd: rayPnl,
      roi_pct: rayCost && rayPnl !== null ? (rayPnl / rayCost) * 100.0 : null,
      cost_usd: rayCost,
      trade_count: rayTradeCount,
    };
  }

  return jsonResponse({
    wallet,
    holdings,
    recommendations,
    you: totals.you,
    ray: totals.ray,
    note: "PnL is unavailable if recorded units were transferred or mixed; Ray Recommendations track overrides when a recommendation existed.",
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
    if (method === "GET" && path === "/stocks") return await handleStocks();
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
