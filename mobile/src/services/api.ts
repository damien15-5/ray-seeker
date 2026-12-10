// Expo replaces this public environment variable at bundle time.
// @ts-ignore Expo environment typing varies between SDK tooling versions.
export const BASE = process.env.EXPO_PUBLIC_RAY_API_URL || 'https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api';

export interface UniverseToken {
  address: string;
  core_id?: string;
  name?: string | null;
  symbol?: string | null;
  price_usd?: number | null;
  liquidity_usd?: number | null;
  gt_score?: number | null;
  price_change_24h_pct?: number | null;
  mirror_mint?: string | null;
  mirror_symbol?: string | null;
}

export interface UniverseResponse {
  tokens: UniverseToken[];
  tracked_count: number;
  last_refreshed_at: number | null;
  refresh_count: number;
  refresh_interval_seconds: number;
  attribution: string;
}

export interface MirrorEntry {
  mainnet_address: string;
  devnet_mint: string;
  symbol: string;
  name?: string | null;
  decimals: number;
  created_at?: number | null;
  explorer_url: string;
  price_usd?: number | null;
  price_change_24h_pct?: number | null;
  gt_score?: number | null;
}

export interface MirrorsResponse {
  mirrors: MirrorEntry[];
  count: number;
  label: string;
  attribution: string;
}

export interface ResolveMirrorResponse {
  status: 'existing' | 'deployed';
  mainnet_address: string;
  devnet_mint: string;
  symbol: string;
  name?: string | null;
  decimals: number;
  price_usd?: number | null;
  deploy_ms: number;
  explorer_url: string;
  label: string;
  attribution: string;
}

export interface CheckPoolSummary {
  address: string | null;
  name: string | null;
  reserve_usd: number | null;
  price_change_24h_pct: number | null;
}

export interface CheckToken {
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
  pools?: CheckPoolSummary[];
  data_source?: string[];
  updated_at?: number;
}

export interface CounterPick {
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

export interface CheckResult {
  token: CheckToken;
  verdict: 'SAFE' | 'CAUTION' | 'HIGH_RISK';
  flags: string[];
  counter_pick: CounterPick | null;
  roast: string;
  missing_fields: string[];
  data_source: string[];
  attribution: string;
  mirror?: {
    is_deployed: boolean;
    mainnet_address: string;
    devnet_mint: string | null;
    symbol: string;
    explorer_url: string | null;
  };
}

export interface TreasuryStatus {
  address: string;
  balance_sol: number;
  faucet_drip_sol?: number;
  network: string;
}

export interface ScoreboardHolding {
  mint: string;
  address: string;
  recorded_amount: number;
  cost_usd: number;
  decisions: Array<'follow' | 'override' | string>;
  signatures: string[];
  on_chain_amount: number;
  price_usd: number | null;
  pnl_usd: number | null;
  roi_pct: number | null;
}

export interface ScoreboardBucket {
  pnl_usd: number | null;
  roi_pct: number | null;
  cost_usd: number;
  trade_count: number;
}

export interface ScoreboardResult {
  wallet: string;
  holdings: ScoreboardHolding[];
  you: ScoreboardBucket;
  ray: ScoreboardBucket;
  note: string;
  label: string;
  attribution: string;
}

async function request<T = any>(path: string, body?: unknown): Promise<T> {
  if (!BASE) throw new Error('Set EXPO_PUBLIC_RAY_API_URL to your Ray backend URL.');
  const response = await fetch(
    `${BASE.replace(/\/$/, '')}${path}`,
    body === undefined
      ? undefined
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  );
  const rawText = await response.text();
  let result: any = null;
  try {
    result = rawText ? JSON.parse(rawText) : null;
  } catch {
    result = { detail: rawText || `HTTP ${response.status}` };
  }
  if (!response.ok) {
    throw new Error(typeof result?.detail === 'string' ? result.detail : JSON.stringify(result?.detail ?? result));
  }
  return result as T;
}

export const api = {
  health: () => request('/health'),
  universe: (refresh = false) =>
    request<UniverseResponse>(refresh ? '/universe?refresh=true' : '/universe'),
  mirrors: () => request<MirrorsResponse>('/mirrors'),
  resolveMirror: (address: string) =>
    request<ResolveMirrorResponse>('/mirrors/resolve', { address }),
  treasury: () => request<TreasuryStatus>('/treasury'),
  claim: (wallet: string) => request('/faucet/claim', { wallet }),
  check: (address: string, rules: unknown) => request<CheckResult>('/check', { address, rules }),
  trade: (wallet: string, address: string, sol_amount: number, decision: 'follow' | 'override') =>
    request('/trade/build', { wallet, address, sol_amount, decision }),
  confirm: (wallet: string, signature: string) => request('/trade/confirm', { wallet, signature }),
  scoreboard: (wallet: string) =>
    request<ScoreboardResult>(`/scoreboard?wallet=${encodeURIComponent(wallet)}`),
  prices: (addresses: string[]) =>
    request(`/prices?addresses=${encodeURIComponent(addresses.join(','))}`),
};
