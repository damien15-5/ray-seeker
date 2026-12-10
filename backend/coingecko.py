"""CoinGecko/GeckoTerminal market data, 30s live universe refresher, rate limiting, and deterministic guardrails."""
import asyncio
import os
import re
import time
import httpx

ADDRESS_RE = re.compile(r'[1-9A-HJ-NP-Za-km-z]{32,44}')
JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
SOL = 'So11111111111111111111111111111111111111112'
RUGME = 'Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU'  # LIBRA, live market data; demo label only
# Additional assets can be configured by mainnet mint without shipping guessed addresses.
SAFE = {
    'JUP': JUP,
    'SOL': SOL,
    'NVDAX': 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    'TSLAX': 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
}
for _symbol in ('NVDAX', 'TSLAX'):
    if os.getenv(f'{_symbol}_MINT'):
        SAFE[_symbol] = os.environ[f'{_symbol}_MINT']

CORE_UNIVERSE = {
    'SOL': SOL,
    'JUP': JUP,
    'RUGME': RUGME,
    'NVDAX': SAFE['NVDAX'],
    'TSLAX': SAFE['TSLAX'],
}
ATTRIBUTION = 'Market data powered by CoinGecko and GeckoTerminal'


def extract_address(text):
    match = ADDRESS_RE.search(text.strip())
    return match.group(0) if match else None


def evaluate_risk(token_data, rules):
    flags = []
    # Unknown values take the blueprint's conservative defaults, without presenting them as observations.
    raw_score = token_data.get('gt_score')
    raw_top = token_data.get('top_10_holder_pct')
    raw_liquidity = token_data.get('liquidity_usd')
    raw_mint = token_data.get('mint_authority_active')

    score = 0 if raw_score is None else raw_score
    top = 100.0 if raw_top is None else raw_top
    liquidity = 0.0 if raw_liquidity is None else raw_liquidity
    mint = True if raw_mint is None else raw_mint

    if score < rules.get('min_gt_score', 70):
        flags.append(f'Low GT Score ({score}/100)' if raw_score is not None else 'GT Score unavailable')
    if top > rules.get('max_top10_pct', 50):
        flags.append(f'Top 10 wallets hold {top:.1f}%' if raw_top is not None else 'Top 10 holder share unavailable')
    if liquidity < rules.get('min_liquidity_usd', 100000):
        flags.append(f'Thin pool liquidity (${liquidity:,.0f})' if raw_liquidity is not None else 'Pool liquidity unavailable')
    if rules.get('block_mint_auth', True) and mint:
        flags.append('Mint authority is still active' if raw_mint is not None else 'Mint authority unavailable')

    verdict = 'HIGH_RISK' if len(flags) >= 2 or score < 45 else 'CAUTION' if flags else 'SAFE'
    return {'verdict': verdict, 'flags': flags}


def number(value):
    try:
        return float(value) if value is not None else None
    except (TypeError, ValueError):
        return None


def authority_active(value):
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        value = value.strip().lower()
        if value in ('yes', 'true'):
            return True
        if value in ('no', 'false'):
            return False
    return None


class TokenBucketLimiter:
    """Async sliding-window / token-bucket limiter to protect upstream CoinGecko quota."""

    def __init__(self, max_per_minute: int):
        self.max_per_minute = max(1, max_per_minute)
        self._timestamps: list[float] = []
        self._lock = asyncio.Lock()

    async def acquire(self):
        while True:
            async with self._lock:
                now = time.monotonic()
                cutoff = now - 60.0
                self._timestamps = [t for t in self._timestamps if t > cutoff]
                if len(self._timestamps) < self.max_per_minute:
                    self._timestamps.append(now)
                    return
                wait_for = max(0.05, 60.0 - (now - self._timestamps[0]))
            await asyncio.sleep(min(wait_for, 1.0))

    @property
    def remaining(self) -> int:
        now = time.monotonic()
        active = sum(1 for t in self._timestamps if t > now - 60.0)
        return max(0, self.max_per_minute - active)


class Market:
    def __init__(self):
        # key -> (fresh_until, stale_until, data)
        self.cache: dict[tuple, tuple[float, float, dict]] = {}
        self._inflight: dict[tuple, asyncio.Task] = {}
        self._limiter: TokenBucketLimiter | None = None
        self._limiter_rpm: int = 0
        # Live universe state refreshed every UNIVERSE_REFRESH_SECONDS
        self.tracked_addresses: list[str] = list(dict.fromkeys(CORE_UNIVERSE.values()))
        self.universe_data: dict[str, dict] = {}
        self.universe_prices: dict[str, float | None] = {}
        self.universe_last_refreshed: float | None = None
        self.universe_refresh_count: int = 0
        self.universe_last_error: str | None = None
        self._refresh_task: asyncio.Task | None = None

    def _get_limiter(self) -> TokenBucketLimiter:
        key = os.getenv('COINGECKO_API_KEY', '').strip()
        default_rpm = 400 if key else 25
        rpm = int(os.getenv('COINGECKO_MAX_RPM', str(default_rpm)))
        if self._limiter is None or self._limiter_rpm != rpm:
            self._limiter = TokenBucketLimiter(rpm)
            self._limiter_rpm = rpm
        return self._limiter

    def _cache_ttls(self) -> tuple[float, float]:
        fresh = float(os.getenv('COINGECKO_CACHE_TTL_SECONDS', '30'))
        stale = float(os.getenv('COINGECKO_STALE_TTL_SECONDS', '300'))
        return max(5.0, fresh), max(fresh, stale)

    def endpoint(self):
        key = os.getenv('COINGECKO_API_KEY', '').strip()
        tier = os.getenv('COINGECKO_API_TIER', 'demo').strip().lower()
        if key and tier in ('pro', 'analyst'):
            return 'https://pro-api.coingecko.com/api/v3/onchain', {'x-cg-pro-api-key': key}, 'CoinGecko Analyst/Pro onchain'
        if key:
            return 'https://api.coingecko.com/api/v3/onchain', {'x-cg-demo-api-key': key}, 'CoinGecko demo onchain'
        return 'https://api.geckoterminal.com/api/v2', {}, 'GeckoTerminal public'

    def tier_info(self) -> dict:
        _, _, source = self.endpoint()
        key = os.getenv('COINGECKO_API_KEY', '').strip()
        tier = os.getenv('COINGECKO_API_TIER', 'demo').strip().lower() if key else 'public'
        limiter = self._get_limiter()
        return {
            'tier': tier,
            'source': source,
            'api_key_configured': bool(key),
            'max_rpm': limiter.max_per_minute,
            'remaining_rpm': limiter.remaining,
        }

    def track_address(self, address: str):
        """Remember recently scanned/traded mints in the live universe (capped at 30 for single batch call)."""
        if address and address not in self.tracked_addresses:
            self.tracked_addresses.append(address)
            if len(self.tracked_addresses) > 30:
                core = set(CORE_UNIVERSE.values())
                for i, addr in enumerate(self.tracked_addresses):
                    if addr not in core:
                        self.tracked_addresses.pop(i)
                        break

    async def _fetch_upstream(self, url: str, headers: dict | None, params: dict | None, stale_data: dict | None):
        limiter = self._get_limiter()
        async with httpx.AsyncClient(timeout=12) as client:
            for attempt in range(3):
                await limiter.acquire()
                try:
                    response = await client.get(url, headers=headers, params=params)
                    if response.status_code == 429 or response.status_code >= 500:
                        if attempt < 2:
                            await asyncio.sleep(0.3 * 2**attempt)
                            continue
                    response.raise_for_status()
                    data = response.json()
                    fresh_ttl, stale_ttl = self._cache_ttls()
                    now = time.monotonic()
                    key = (url, tuple(sorted((params or {}).items())))
                    self.cache[key] = (now + fresh_ttl, now + stale_ttl, data)
                    return data
                except (httpx.TimeoutException, httpx.NetworkError, httpx.HTTPStatusError):
                    if attempt == 2:
                        if stale_data is not None:
                            return stale_data
                        raise
                    await asyncio.sleep(0.3 * 2**attempt)

    async def get(self, url, headers=None, params=None, force_refresh: bool = False):
        key = (url, tuple(sorted((params or {}).items())))
        now = time.monotonic()
        cached = self.cache.get(key)
        stale_data = None
        if cached:
            fresh_until, stale_until, data = cached
            if not force_refresh and fresh_until > now:
                return data
            if stale_until > now:
                stale_data = data

        # Single-flight deduplication: concurrent callers share one upstream request.
        task = self._inflight.get(key)
        if task is None or task.done():
            task = asyncio.create_task(self._fetch_upstream(url, headers, params, stale_data))
            self._inflight[key] = task
        try:
            return await task
        finally:
            if self._inflight.get(key) is task:
                self._inflight.pop(key, None)

    async def refresh_universe(self) -> dict:
        """Batch-refresh the live token universe in 1–2 CoinGecko calls."""
        addresses = list(dict.fromkeys(self.tracked_addresses))[:30]
        if not addresses:
            return {}
        base, headers, source = self.endpoint()
        try:
            multi_resp, price_resp = await asyncio.gather(
                self.get(f"{base}/networks/solana/tokens/multi/{','.join(addresses)}", headers, force_refresh=True),
                self.get(f"{base}/simple/networks/solana/token_price/{','.join(addresses)}", headers, force_refresh=True),
                return_exceptions=True,
            )
            now_epoch = time.time()
            if isinstance(price_resp, dict):
                raw_prices = price_resp.get('data', {}).get('attributes', {}).get('token_prices', {})
                for addr, val in raw_prices.items():
                    self.universe_prices[addr] = number(val)

            if isinstance(multi_resp, dict):
                for item in multi_resp.get('data', []):
                    attrs = item.get('attributes') or {}
                    addr = attrs.get('address')
                    if not addr:
                        continue
                    price = number(attrs.get('price_usd')) or self.universe_prices.get(addr)
                    if price is not None:
                        self.universe_prices[addr] = price
                    self.universe_data[addr] = {
                        'address': addr,
                        'name': attrs.get('name'),
                        'symbol': attrs.get('symbol'),
                        'price_usd': price,
                        'liquidity_usd': number(attrs.get('total_reserve_in_usd')),
                        'gt_score': number(attrs.get('gt_score')),
                        'price_change_24h_pct': number((attrs.get('price_change_percentage') or {}).get('h24')),
                        'volume_24h_usd': number((attrs.get('volume_usd') or {}).get('h24')),
                        'data_source': source,
                        'updated_at': now_epoch,
                    }

            if isinstance(multi_resp, Exception) and isinstance(price_resp, Exception):
                self.universe_last_error = f'{type(multi_resp).__name__}: {multi_resp}'
            else:
                self.universe_last_refreshed = now_epoch
                self.universe_refresh_count += 1
                self.universe_last_error = None
        except Exception as exc:
            self.universe_last_error = f'{type(exc).__name__}: {exc}'
        return self.universe_snapshot()

    def universe_snapshot(self) -> dict:
        tokens = []
        reverse_core = {v: k for k, v in CORE_UNIVERSE.items()}
        for addr in self.tracked_addresses:
            entry = dict(self.universe_data.get(addr) or {'address': addr})
            if addr in self.universe_prices and entry.get('price_usd') is None:
                entry['price_usd'] = self.universe_prices[addr]
            if addr in reverse_core:
                entry['core_id'] = reverse_core[addr]
            tokens.append(entry)
        return {
            'tokens': tokens,
            'tracked_count': len(self.tracked_addresses),
            'last_refreshed_at': self.universe_last_refreshed,
            'refresh_count': self.universe_refresh_count,
            'refresh_interval_seconds': float(os.getenv('UNIVERSE_REFRESH_SECONDS', '30')),
            'last_error': self.universe_last_error,
            'attribution': ATTRIBUTION,
        }

    def start_background_refresher(self):
        if os.getenv('DISABLE_BACKGROUND_REFRESH', '').lower() in ('1', 'true', 'yes'):
            return
        if self._refresh_task is not None and not self._refresh_task.done():
            return
        interval = max(10.0, float(os.getenv('UNIVERSE_REFRESH_SECONDS', '30')))

        async def _loop():
            while True:
                try:
                    await self.refresh_universe()
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    self.universe_last_error = f'{type(exc).__name__}: {exc}'
                await asyncio.sleep(interval)

        self._refresh_task = asyncio.create_task(_loop())

    async def stop_background_refresher(self):
        if self._refresh_task is not None and not self._refresh_task.done():
            self._refresh_task.cancel()
            try:
                await self._refresh_task
            except asyncio.CancelledError:
                pass
        self._refresh_task = None

    async def token(self, address):
        self.track_address(address)
        base, headers, source = self.endpoint()
        url = f'{base}/networks/solana/tokens/{address}'
        data, info, pools = await asyncio.gather(
            self.get(url, headers),
            self.get(url + '/info', headers),
            self.get(url + '/pools', headers),
            return_exceptions=True,
        )
        if isinstance(data, Exception):
            raise data
        attrs = data['data']['attributes']
        info_attrs = info.get('data', {}).get('attributes', {}) if isinstance(info, dict) else {}
        distribution = (info_attrs.get('holders') or {}).get('distribution_percentage') or {}
        pool_data = pools.get('data', []) if isinstance(pools, dict) else []
        pool_summaries = [
            {
                'address': p.get('attributes', {}).get('address'),
                'name': p.get('attributes', {}).get('name'),
                'reserve_usd': number(p.get('attributes', {}).get('reserve_in_usd')),
                'price_change_24h_pct': number((p.get('attributes', {}).get('price_change_percentage') or {}).get('h24')),
            }
            for p in pool_data[:5]
        ]
        price_change_24h = number((attrs.get('price_change_percentage') or {}).get('h24'))
        if price_change_24h is None and pool_summaries:
            price_change_24h = pool_summaries[0].get('price_change_24h_pct')

        result = {
            'address': address,
            'name': attrs.get('name'),
            'symbol': attrs.get('symbol'),
            'price_usd': number(attrs.get('price_usd')),
            'price_change_24h_pct': price_change_24h,
            'liquidity_usd': number(attrs.get('total_reserve_in_usd')),
            'gt_score': number(info_attrs.get('gt_score', attrs.get('gt_score'))),
            'top_10_holder_pct': number(distribution.get('top_10', attrs.get('top_10_holder_pct'))),
            'mint_authority_active': authority_active(info_attrs.get('mint_authority')),
            'freeze_authority_active': authority_active(info_attrs.get('freeze_authority')),
            'pools': pool_summaries,
            'data_source': [source],
            'updated_at': time.time(),
        }
        tier = os.getenv('COINGECKO_API_TIER', 'demo').strip().lower()
        if os.getenv('COINGECKO_API_KEY') and tier in ('pro', 'analyst') and result['top_10_holder_pct'] is None:
            try:
                holders = await self.get(f'{url}/top_holders', headers)
                items = holders.get('data', [])
                values = [number(x.get('attributes', {}).get('percentage')) for x in items[:10]]
                if len(values) == 10 and all(x is not None for x in values):
                    result['top_10_holder_pct'] = sum(values)
            except (httpx.HTTPError, ValueError, KeyError):
                pass
        return result

    async def prices(self, addresses):
        if not addresses:
            return {}
        for addr in addresses:
            self.track_address(addr)
        base, headers, _ = self.endpoint()
        data = await self.get(f"{base}/simple/networks/solana/token_price/{','.join(addresses)}", headers)
        parsed = {k: number(v) for k, v in data.get('data', {}).get('attributes', {}).get('token_prices', {}).items()}
        for k, v in parsed.items():
            if v is not None:
                self.universe_prices[k] = v
        return parsed

    async def counter_pick(self, exclude, prefer_stocks=False):
        candidates = [(k, v) for k, v in SAFE.items() if v != exclude]
        if prefer_stocks:
            candidates.sort(key=lambda x: x[0] not in ('NVDAX', 'TSLAX'))
        if not candidates:
            return None
        base, headers, source = self.endpoint()
        try:
            data = await self.get(f"{base}/networks/solana/tokens/multi/{','.join(v for _, v in candidates)}", headers)
            by_address = {x['attributes'].get('address'): x['attributes'] for x in data.get('data', [])}
            for symbol, address in candidates:
                a = by_address.get(address, {})
                price = number(a.get('price_usd'))
                if price:
                    return {
                        'symbol': symbol,
                        'name': a.get('name') or symbol,
                        'address': address,
                        'price_usd': price,
                        'price_change_24h_pct': number((a.get('price_change_percentage') or {}).get('h24')),
                        'liquidity_usd': number(a.get('total_reserve_in_usd')),
                        'gt_score': number(a.get('gt_score')),
                        'data_source': source,
                        'note': 'Established counter-pick; safety is not guaranteed.',
                    }
        except (httpx.HTTPError, KeyError, ValueError):
            # Fall back to cached universe snapshot if available
            for symbol, address in candidates:
                cached = self.universe_data.get(address)
                if cached and cached.get('price_usd'):
                    return {
                        'symbol': symbol,
                        'name': cached.get('name') or symbol,
                        'address': address,
                        'price_usd': cached['price_usd'],
                        'price_change_24h_pct': cached.get('price_change_24h_pct'),
                        'liquidity_usd': cached.get('liquidity_usd'),
                        'gt_score': cached.get('gt_score'),
                        'data_source': cached.get('data_source', source),
                        'note': 'Established counter-pick (cached); safety is not guaranteed.',
                    }
        return None


market = Market()
