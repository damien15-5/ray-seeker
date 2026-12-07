"""CoinGecko/GeckoTerminal data and deterministic guardrails."""
import asyncio
import os
import re
import time
import httpx

ADDRESS_RE = re.compile(r'[1-9A-HJ-NP-Za-km-z]{32,44}')
JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
SOL = 'So11111111111111111111111111111111111111112'
RUGME = 'Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU' # LIBRA, live market data; demo label only
# Additional assets can be configured by mainnet mint without shipping guessed addresses.
SAFE = {'JUP': JUP, 'SOL': SOL, 'NVDAX': 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', 'TSLAX': 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'}
for _symbol in ('NVDAX', 'TSLAX'):
    if os.getenv(f'{_symbol}_MINT'):
        SAFE[_symbol] = os.environ[f'{_symbol}_MINT']
ATTRIBUTION = 'Market data powered by CoinGecko and GeckoTerminal'

def extract_address(text):
    match = ADDRESS_RE.search(text.strip())
    return match.group(0) if match else None

def evaluate_risk(token_data, rules):
    flags = []
    # Unknown values take the blueprint's conservative defaults, without presenting them as observations.
    score = token_data.get('gt_score')
    top = token_data.get('top_10_holder_pct')
    liquidity = token_data.get('liquidity_usd')
    mint = token_data.get('mint_authority_active')
    score = 0 if score is None else score
    top = 100.0 if top is None else top
    liquidity = 0.0 if liquidity is None else liquidity
    mint = True if mint is None else mint
    if score < rules.get('min_gt_score', 70): flags.append(f'Low GT Score ({score}/100)' if token_data.get('gt_score') is not None else 'GT Score unavailable')
    if top > rules.get('max_top10_pct', 50): flags.append(f'Top 10 wallets hold {top:.1f}%' if token_data.get('top_10_holder_pct') is not None else 'Top 10 holder share unavailable')
    if liquidity < rules.get('min_liquidity_usd', 100000): flags.append(f'Thin pool liquidity (${liquidity:,.0f})' if token_data.get('liquidity_usd') is not None else 'Pool liquidity unavailable')
    if rules.get('block_mint_auth', True) and mint: flags.append('Mint authority is still active' if token_data.get('mint_authority_active') is not None else 'Mint authority unavailable')
    return {'verdict': 'HIGH_RISK' if len(flags) >= 2 or score < 45 else 'CAUTION' if flags else 'SAFE', 'flags': flags}

def number(value):
    try: return float(value) if value is not None else None
    except (TypeError, ValueError): return None

def authority_active(value):
    if isinstance(value, bool): return value
    if isinstance(value, str):
        value = value.strip().lower()
        if value in ('yes', 'true'): return True
        if value in ('no', 'false'): return False
    return None

class Market:
    def __init__(self): self.cache = {}
    async def get(self, url, headers=None, params=None):
        key = (url, tuple(sorted((params or {}).items())))
        cached = self.cache.get(key)
        if cached and cached[0] > time.monotonic(): return cached[1]
        async with httpx.AsyncClient(timeout=12) as client:
            for attempt in range(3):
                try:
                    response = await client.get(url, headers=headers, params=params)
                    if response.status_code == 429 or response.status_code >= 500:
                        if attempt < 2:
                            await asyncio.sleep(0.3 * 2**attempt)
                            continue
                    response.raise_for_status()
                    data = response.json()
                    self.cache[key] = (time.monotonic() + 60, data)
                    return data
                except (httpx.TimeoutException, httpx.NetworkError):
                    if attempt == 2: raise
                    await asyncio.sleep(0.3 * 2**attempt)
    def endpoint(self):
        key = os.getenv('COINGECKO_API_KEY', '')
        tier = os.getenv('COINGECKO_API_TIER', 'demo').lower()
        if key and tier == 'pro': return 'https://pro-api.coingecko.com/api/v3/onchain', {'x-cg-pro-api-key': key}, 'CoinGecko Pro onchain'
        if key: return 'https://api.coingecko.com/api/v3/onchain', {'x-cg-demo-api-key': key}, 'CoinGecko demo onchain'
        return 'https://api.geckoterminal.com/api/v2', {}, 'GeckoTerminal public'
    async def token(self, address):
        base, headers, source = self.endpoint()
        url = f'{base}/networks/solana/tokens/{address}'
        data, info, pools = await asyncio.gather(
            self.get(url, headers), self.get(url + '/info', headers),
            self.get(url + '/pools', headers), return_exceptions=True)
        if isinstance(data, Exception): raise data
        attrs = data['data']['attributes']
        info_attrs = info.get('data', {}).get('attributes', {}) if isinstance(info, dict) else {}
        distribution = (info_attrs.get('holders') or {}).get('distribution_percentage') or {}
        pool_data = pools.get('data', []) if isinstance(pools, dict) else []
        pool_summaries = [{'address': p.get('attributes', {}).get('address'), 'name': p.get('attributes', {}).get('name'), 'reserve_usd': number(p.get('attributes', {}).get('reserve_in_usd')), 'price_change_24h_pct': number((p.get('attributes', {}).get('price_change_percentage') or {}).get('h24'))} for p in pool_data[:5]]
        result = {'address': address, 'name': attrs.get('name'), 'symbol': attrs.get('symbol'), 'price_usd': number(attrs.get('price_usd')), 'liquidity_usd': number(attrs.get('total_reserve_in_usd')), 'gt_score': number(info_attrs.get('gt_score', attrs.get('gt_score'))), 'top_10_holder_pct': number(distribution.get('top_10', attrs.get('top_10_holder_pct'))), 'mint_authority_active': authority_active(info_attrs.get('mint_authority')), 'freeze_authority_active': authority_active(info_attrs.get('freeze_authority')), 'pools': pool_summaries, 'data_source': [source]}
        if os.getenv('COINGECKO_API_KEY') and os.getenv('COINGECKO_API_TIER', 'demo').lower() == 'pro' and result['top_10_holder_pct'] is None:
            try:
                holders = await self.get(f'{url}/top_holders', headers)
                items = holders.get('data', [])
                values = [number(x.get('attributes', {}).get('percentage')) for x in items[:10]]
                if len(values) == 10 and all(x is not None for x in values): result['top_10_holder_pct'] = sum(values)
            except (httpx.HTTPError, ValueError, KeyError): pass
        return result
    async def prices(self, addresses):
        if not addresses: return {}
        base, headers, _ = self.endpoint()
        data = await self.get(f"{base}/simple/networks/solana/token_price/{','.join(addresses)}", headers)
        return {k: number(v) for k, v in data.get('data', {}).get('attributes', {}).get('token_prices', {}).items()}
    async def counter_pick(self, exclude, prefer_stocks=False):
        candidates = [(k, v) for k, v in SAFE.items() if v != exclude]
        if prefer_stocks: candidates.sort(key=lambda x: x[0] not in ('NVDAX', 'TSLAX'))
        if not candidates: return None
        base, headers, source = self.endpoint()
        try:
            data = await self.get(f"{base}/networks/solana/tokens/multi/{','.join(v for _, v in candidates)}", headers)
            by_address = {x['attributes'].get('address'): x['attributes'] for x in data.get('data', [])}
            for symbol, address in candidates:
                a = by_address.get(address, {})
                if number(a.get('price_usd')):
                    return {'symbol': symbol, 'address': address, 'price_usd': number(a['price_usd']), 'gt_score': number(a.get('gt_score')), 'data_source': source, 'note': 'Established counter-pick; safety is not guaranteed.'}
        except (httpx.HTTPError, KeyError, ValueError): pass
        return None

market = Market()
