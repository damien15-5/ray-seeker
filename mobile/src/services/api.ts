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

export interface TokenSocials {
  websites: string[];
  twitter: string | null;
  telegram: string | null;
  discord: string | null;
  count: number;
}

export interface LaunchpadDetails {
  graduation_percentage: number | null;
  completed: boolean;
  completed_at: string | null;
}

export interface RiskFactor {
  key: string;
  label: string;
  value: string;
  impact: number;
  status: 'pass' | 'warn' | 'fail' | 'info';
  reason: string;
}

export interface CheckToken {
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
  market_cap_usd?: number | null;
  gt_score: number | null;
  data_source: string;
  note: string;
}

export interface StockEntry {
  symbol: string;
  name: string;
  address: string;
  price_usd: number | null;
  price_change_24h_pct: number | null;
  liquidity_usd: number | null;
  market_cap_usd?: number | null;
  gt_score: number | null;
  data_source: string;
}

export interface StocksResponse {
  stocks: StockEntry[];
  count: number;
  updated_at: number;
  attribution: string;
}

export interface CheckResult {
  token: CheckToken;
  verdict: 'SAFE' | 'CAUTION' | 'HIGH_RISK';
  safety_score?: number;
  asset_class?: 'regulated_rwa' | 'bluechip' | 'standard';
  sol_price_usd?: number | null;
  flags: string[];
  risk_breakdown?: RiskFactor[];
  grading_summary?: string;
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

export interface ScoreboardRecommendation {
  signature: string;
  override_address: string;
  rec_address: string;
  rec_symbol: string;
  entry_price_usd: number;
  current_price_usd: number | null;
  cost_usd: number;
  hypothetical_amount: number;
  pnl_usd: number | null;
  roi_pct: number | null;
  created_at: number;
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
  recommendations?: ScoreboardRecommendation[];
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
  stocks: () => request<StocksResponse>('/stocks'),
  mirrors: () => request<MirrorsResponse>('/mirrors'),
  resolveMirror: (address: string) =>
    request<ResolveMirrorResponse>('/mirrors/resolve', { address }),
  treasury: () => request<TreasuryStatus>('/treasury'),
  claim: (wallet: string) => request('/faucet/claim', { wallet }),
  check: (text: string, rules: unknown) => request<CheckResult>('/check', { text, rules }),
  trade: (
    wallet: string,
    address: string,
    sol_amount: number,
    decision: 'follow' | 'override',
    recommended_address?: string | null,
  ) =>
    request('/trade/build', {
      wallet,
      address,
      sol_amount,
      decision,
      ...(recommended_address ? { recommended_address } : {}),
    }),
  confirm: (wallet: string, signature: string) => request('/trade/confirm', { wallet, signature }),
  scoreboard: (wallet: string) =>
    request<ScoreboardResult>(`/scoreboard?wallet=${encodeURIComponent(wallet)}`),
  prices: (addresses: string[]) =>
    request(`/prices?addresses=${encodeURIComponent(addresses.join(','))}`),
};
