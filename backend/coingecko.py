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
NVDAX_MINT = os.getenv('NVDAX_MINT', '').strip() or 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh'
TSLAX_MINT = os.getenv('TSLAX_MINT', '').strip() or 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'

TOKENIZED_STOCKS = {
    'NVDAx': {'address': NVDAX_MINT, 'name': 'NVIDIA xStock'},
    'TSLAx': {'address': TSLAX_MINT, 'name': 'Tesla xStock'},
    'SPYx': {'address': 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W', 'name': 'SP500 xStock'},
    'QQQx': {'address': 'Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ', 'name': 'Nasdaq xStock'},
    'GOOGLx': {'address': 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN', 'name': 'Alphabet xStock'},
    'METAx': {'address': 'Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu', 'name': 'Meta xStock'},
    'AMZNx': {'address': 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg', 'name': 'Amazon xStock'},
    'MSFTx': {'address': 'XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX', 'name': 'Microsoft xStock'},
    'COINx': {'address': 'Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu', 'name': 'Coinbase xStock'},
    'HOODx': {'address': 'XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg', 'name': 'Robinhood xStock'},
    'MSTRx': {'address': 'XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ', 'name': 'Strategy xStock'},
    'CRCLx': {'address': 'XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1', 'name': 'Circle xStock'},
    'GLDx': {'address': 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re', 'name': 'Gold xStock'},
}

STOCK_ADDRESS_SET = {info['address'] for info in TOKENIZED_STOCKS.values()}
STABLECOIN_MINTS = {
    USDC_MINT,
    USDT_MINT,
    '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo',
    'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB',
    'USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA',
}

# Expanded verified Solana candidates across price/mcap tiers + tokenized stocks
SAFE = {
    'BONK': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    'PYTH': 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
    'W': '85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ',
    'JUP': JUP,
    'RAY': '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    'JTO': 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
    'RENDER': 'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof',
    'ORCA': 'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZEk',
    'DRIFT': 'DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7',
    'SOL': SOL,
    **{sym.upper(): info['address'] for sym, info in TOKENIZED_STOCKS.items()},
}

REGULATED_RWA_MINTS = {*STOCK_ADDRESS_SET, USDC_MINT, USDT_MINT}

KNOWN_ALIASES = {
    'sol': SOL,
    'solana': SOL,
    'wsol': SOL,
    'jup': JUP,
    'jupiter': JUP,
    'nvdax': NVDAX_MINT,
    'nvidia': NVDAX_MINT,
    'nvda': NVDAX_MINT,
    'tslax': TSLAX_MINT,
    'tesla': TSLAX_MINT,
    'tsla': TSLAX_MINT,
    'spyx': TOKENIZED_STOCKS['SPYx']['address'],
    'spy': TOKENIZED_STOCKS['SPYx']['address'],
    'sp500': TOKENIZED_STOCKS['SPYx']['address'],
    'qqqx': TOKENIZED_STOCKS['QQQx']['address'],
    'qqq': TOKENIZED_STOCKS['QQQx']['address'],
    'nasdaq': TOKENIZED_STOCKS['QQQx']['address'],
    'googlx': TOKENIZED_STOCKS['GOOGLx']['address'],
    'googl': TOKENIZED_STOCKS['GOOGLx']['address'],
    'alphabet': TOKENIZED_STOCKS['GOOGLx']['address'],
    'google': TOKENIZED_STOCKS['GOOGLx']['address'],
    'metax': TOKENIZED_STOCKS['METAx']['address'],
    'meta': TOKENIZED_STOCKS['METAx']['address'],
    'amznx': TOKENIZED_STOCKS['AMZNx']['address'],
    'amzn': TOKENIZED_STOCKS['AMZNx']['address'],
    'amazon': TOKENIZED_STOCKS['AMZNx']['address'],
    'msftx': TOKENIZED_STOCKS['MSFTx']['address'],
    'msft': TOKENIZED_STOCKS['MSFTx']['address'],
    'microsoft': TOKENIZED_STOCKS['MSFTx']['address'],
    'coinx': TOKENIZED_STOCKS['COINx']['address'],
    'coin': TOKENIZED_STOCKS['COINx']['address'],
    'coinbase': TOKENIZED_STOCKS['COINx']['address'],
    'hoodx': TOKENIZED_STOCKS['HOODx']['address'],
    'hood': TOKENIZED_STOCKS['HOODx']['address'],
    'robinhood': TOKENIZED_STOCKS['HOODx']['address'],
    'mstrx': TOKENIZED_STOCKS['MSTRx']['address'],
    'mstr': TOKENIZED_STOCKS['MSTRx']['address'],
    'strategy': TOKENIZED_STOCKS['MSTRx']['address'],
    'microstrategy': TOKENIZED_STOCKS['MSTRx']['address'],
    'crclx': TOKENIZED_STOCKS['CRCLx']['address'],
    'crcl': TOKENIZED_STOCKS['CRCLx']['address'],
    'circle': TOKENIZED_STOCKS['CRCLx']['address'],
    'gldx': TOKENIZED_STOCKS['GLDx']['address'],
    'gld': TOKENIZED_STOCKS['GLDx']['address'],
    'gold': TOKENIZED_STOCKS['GLDx']['address'],
    'orca': SAFE['ORCA'],
    'drift': SAFE['DRIFT'],
    'bonk': SAFE['BONK'],
    'pyth': SAFE['PYTH'],
    'w': SAFE['W'],
    'wormhole': SAFE['W'],
    'ray': SAFE['RAY'],
    'raydium': SAFE['RAY'],
    'jto': SAFE['JTO'],
    'jito': SAFE['JTO'],
    'render': SAFE['RENDER'],
    'rndr': SAFE['RENDER'],
    'usdc': USDC_MINT,
    'usdt': USDT_MINT,
    'libra': RUGME,
    'rugme': RUGME,
}

CORE_UNIVERSE = {
    'SOL': SOL,
    'JUP': JUP,
    'RUGME': RUGME,
    'NVDAX': NVDAX_MINT,
    'TSLAX': TSLAX_MINT,
}
ATTRIBUTION = 'Market data powered by CoinGecko and GeckoTerminal'

_URL_PATTERNS = (
    re.compile(r'pump\.fun/(?:coin/)?([1-9A-HJ-NP-Za-km-z]{32,44})', re.I),
    re.compile(r'dexscreener\.com/solana/([1-9A-HJ-NP-Za-km-z]{32,44})', re.I),
    re.compile(r'birdeye\.so/token/([1-9A-HJ-NP-Za-km-z]{32,44})', re.I),
    re.compile(r'solscan\.io/token/([1-9A-HJ-NP-Za-km-z]{32,44})', re.I),
    re.compile(r'gmgn\.ai/sol/token/([1-9A-HJ-NP-Za-km-z]{32,44})', re.I),
    re.compile(r'jup\.ag/swap/[^?\s]*-([1-9A-HJ-NP-Za-km-z]{32,44})', re.I),
)


def _is_valid_pubkey(candidate: str) -> bool:
    try:
        from solders.pubkey import Pubkey

        Pubkey.from_string(candidate)
        return True
    except Exception:
        return False


def extract_address(text):
    stripped = text.strip()
    for pat in _URL_PATTERNS:
        m = pat.search(stripped)
        if m and _is_valid_pubkey(m.group(1)):
            return m.group(1)
    for m in ADDRESS_RE.findall(stripped):
        if _is_valid_pubkey(m):
            return m
    return None


def extract_search_query(text: str) -> str | None:
    dollar = re.search(r'\$([A-Za-z][A-Za-z0-9]{1,14})\b', text)
    if dollar:
        return dollar.group(1).strip()
    cleaned = re.sub(r'https?://\S+', ' ', text, flags=re.I)
    cleaned = re.sub(r'[^A-Za-z0-9\s.-]', ' ', cleaned)
    cleaned = re.sub(r'\s+', ' ', cleaned).strip()
    if not cleaned or len(cleaned) > 48:
        return None
    return cleaned


def evaluate_risk(token_data, rules):
    flags = []
    breakdown = []
    address = token_data.get('address') or ''
    symbol = (token_data.get('symbol') or '').strip()
    name = (token_data.get('name') or '').strip()

    raw_score = token_data.get('gt_score')
    raw_top = token_data.get('top_10_holder_pct')
    raw_liquidity = token_data.get('liquidity_usd')
    raw_mint = token_data.get('mint_authority_active')
    raw_freeze = token_data.get('freeze_authority_active')
    raw_honeypot = token_data.get('is_honeypot')
    dev_pct = token_data.get('developer_holding_percentage')
    socials = token_data.get('socials')
    launchpad = token_data.get('launchpad_details')
    age_hours = token_data.get('pool_age_hours')
    locked_lp = token_data.get('locked_liquidity_percentage')
    holders_indexing = bool(token_data.get('holders_indexing'))

    liquidity = 0.0 if raw_liquidity is None else raw_liquidity
    top = 100.0 if raw_top is None else raw_top
    mint = True if raw_mint is None else raw_mint

    is_regulated_rwa = (
        address in REGULATED_RWA_MINTS
        or (symbol.lower().endswith('x') and 'xstock' in name.lower() and liquidity >= 250000 and (raw_score or 0) >= 65)
    )
    is_deep_bluechip = (
        not is_regulated_rwa
        and (raw_score or 0) >= 75
        and liquidity >= 1_000_000
        and mint is False
    )
    asset_class = 'regulated_rwa' if is_regulated_rwa else 'bluechip' if is_deep_bluechip else 'standard'

    min_liquidity_usd = float(rules.get('min_liquidity_usd', 100000))
    max_top10_pct = float(rules.get('max_top10_pct', 60))
    block_mint_auth = bool(rules.get('block_mint_auth', True))

    score_val = float(raw_score) if raw_score is not None else 48.0
    if raw_score is None:
        flags.append('GT Score unavailable')
        breakdown.append({
            'key': 'gt_score',
            'label': 'CoinGecko GT Score',
            'value': 'Indexing',
            'impact': 0,
            'status': 'warn',
            'reason': 'CoinGecko GT composite score is not indexed yet (baseline 48/100 used).',
        })
    else:
        breakdown.append({
            'key': 'gt_score',
            'label': 'CoinGecko GT Score',
            'value': f'{round(raw_score)}/100',
            'impact': 0,
            'status': 'pass' if raw_score >= 70 else 'warn' if raw_score >= 50 else 'fail',
            'reason': 'Base score from CoinGecko Onchain pool, transaction, creation, info & holder telemetry.',
        })

    if raw_liquidity is None:
        score_val -= 20.0
        flags.append('Pool liquidity unavailable')
        breakdown.append({
            'key': 'liquidity',
            'label': 'Pool Liquidity',
            'value': 'Unavailable',
            'impact': -20,
            'status': 'fail',
            'reason': 'No verifiable liquidity reserve reported on CoinGecko pools.',
        })
    elif liquidity < 25000:
        score_val -= 28.0
        liq_label = f'${liquidity:,.0f}'
        flags.append(f'Critical thin liquidity ({liq_label})')
        breakdown.append({
            'key': 'liquidity',
            'label': 'Pool Liquidity',
            'value': liq_label,
            'impact': -28,
            'status': 'fail',
            'reason': 'Under $25K pool reserve creates severe slippage and easy rug/drain risk.',
        })
    elif liquidity < min_liquidity_usd:
        score_val -= 14.0
        liq_label = f'${liquidity:,.0f}'
        flags.append(f'Thin pool liquidity ({liq_label})')
        breakdown.append({
            'key': 'liquidity',
            'label': 'Pool Liquidity',
            'value': liq_label,
            'impact': -14,
            'status': 'warn',
            'reason': f'Below your ${min_liquidity_usd:,.0f} minimum liquidity guardrail.',
        })
    else:
        bonus = 6 if liquidity >= 1_000_000 else 0
        lock_bonus = 4 if (locked_lp is not None and locked_lp >= 80) else 0
        score_val += bonus + lock_bonus
        liq_label = f'${liquidity / 1_000_000:.2f}M' if liquidity >= 1_000_000 else f'${round(liquidity / 1000)}K'
        breakdown.append({
            'key': 'liquidity',
            'label': 'Pool Liquidity',
            'value': f'{liq_label} ({round(locked_lp)}% locked)' if locked_lp is not None else liq_label,
            'impact': bonus + lock_bonus,
            'status': 'pass',
            'reason': f'Deep reserve with {locked_lp:.0f}% LP locked on CoinGecko.' if lock_bonus > 0 else 'Meets pool depth threshold without severe slippage exposure.',
        })

    if is_regulated_rwa:
        if raw_top is not None and top > 95:
            score_val -= 10.0
            flags.append(f'Extreme custody concentration ({top:.1f}%)')
            breakdown.append({
                'key': 'top10',
                'label': 'Top 10 Holders (incl. LP)',
                'value': f'{top:.1f}%',
                'impact': -10,
                'status': 'warn',
                'reason': 'Even for custodial RWAs, top-10 share exceeds 95%.',
            })
        else:
            breakdown.append({
                'key': 'top10',
                'label': 'Top 10 Holders (incl. LP)',
                'value': f'{top:.1f}%' if raw_top is not None else 'Custodial',
                'impact': 0,
                'status': 'pass',
                'reason': 'Regulated tokenized asset with backed institutional custody.',
            })
    elif is_deep_bluechip:
        if raw_top is not None and top > 85:
            score_val -= 18.0
            flags.append(f'Top 10 wallets hold {top:.1f}%')
            breakdown.append({
                'key': 'top10',
                'label': 'Top 10 Holders (incl. LP)',
                'value': f'{top:.1f}%',
                'impact': -18,
                'status': 'warn',
                'reason': 'Heavy exchange/DAO concentration above 85%.',
            })
        else:
            breakdown.append({
                'key': 'top10',
                'label': 'Top 10 Holders (incl. LP)',
                'value': f'{top:.1f}%' if raw_top is not None else 'Bluechip',
                'impact': 0,
                'status': 'pass',
                'reason': 'Includes CEX/DAO vaults and AMM LP; normal for deep blue-chip Solana assets.',
            })
    else:
        if raw_top is None:
            pen = 10 if holders_indexing else 12
            score_val -= pen
            flags.append('Top 10 holders indexing (<60s)' if holders_indexing else 'Top 10 holder share unavailable')
            breakdown.append({
                'key': 'top10',
                'label': 'Top 10 Holders (incl. LP)',
                'value': 'Indexing (<60s)' if holders_indexing else 'N/A',
                'impact': -pen,
                'status': 'warn',
                'reason': 'CoinGecko indexes Solana holder distribution on a 60s cycle; unverified distribution carries launch risk.',
            })
        elif top > max_top10_pct:
            penalty = 32 if top > 85 else 22 if top > 75 else 12
            score_val -= penalty
            flags.append(f'Top 10 wallets hold {top:.1f}%')
            breakdown.append({
                'key': 'top10',
                'label': 'Top 10 Holders (incl. LP)',
                'value': f'{top:.1f}%',
                'impact': -penalty,
                'status': 'fail' if penalty >= 22 else 'warn',
                'reason': f'Exceeds your {max_top10_pct:.0f}% Top-10 guardrail (includes LP & largest wallets).',
            })
        else:
            score_val += 4
            breakdown.append({
                'key': 'top10',
                'label': 'Top 10 Holders (incl. LP)',
                'value': f'{top:.1f}%',
                'impact': 4,
                'status': 'pass',
                'reason': f'Well-distributed top 10 supply ({top:.1f}% <= {max_top10_pct:.0f}% limit).',
            })

    if raw_honeypot is True:
        score_val -= 50.0
        flags.append('Honeypot flagged by CoinGecko')
        breakdown.append({
            'key': 'authorities',
            'label': 'Contract & Honeypot',
            'value': 'HONEYPOT',
            'impact': -50,
            'status': 'fail',
            'reason': 'CoinGecko Security flagged this token as a honeypot — sells may fail.',
        })
    elif is_regulated_rwa:
        breakdown.append({
            'key': 'authorities',
            'label': 'Mint & Freeze Authority',
            'value': 'Custodial RWA',
            'impact': 0,
            'status': 'pass',
            'reason': 'Issuer-managed mint/freeze authorities are standard for regulated tokenized equities.',
        })
    else:
        auth_impact = 0
        auth_issues = []
        if block_mint_auth:
            if raw_mint is True:
                auth_impact -= 22
                auth_issues.append('Mint active')
                flags.append('Mint authority is still active')
            elif raw_mint is None:
                auth_impact -= 10
                auth_issues.append('Mint unverified')
                flags.append('Mint authority unavailable')
        if raw_freeze is True:
            auth_impact -= 12
            auth_issues.append('Freeze active')
            flags.append('Freeze authority is still active')
        if not auth_issues and raw_mint is False and raw_freeze is not True:
            auth_impact = 4
        score_val += auth_impact
        breakdown.append({
            'key': 'authorities',
            'label': 'Mint & Freeze Authority',
            'value': ' · '.join(auth_issues) if auth_issues else ('Disabled' if raw_mint is False else 'Unknown'),
            'impact': auth_impact,
            'status': 'fail' if auth_impact <= -12 else 'warn' if auth_impact < 0 else 'pass',
            'reason': (
                'Mint and freeze authorities are disabled — supply cannot be diluted or wallets frozen.'
                if auth_impact > 0
                else 'Active or unverified authorities let the deployer mint extra supply or freeze trading.'
                if auth_issues
                else 'Mint check passed.'
            ),
        })

    if not is_regulated_rwa and dev_pct is not None:
        if dev_pct >= 10:
            score_val -= 20
            flags.append(f'Dev holds {dev_pct:.1f}% of supply')
            breakdown.append({
                'key': 'dev_holding',
                'label': 'Dev Wallet Share',
                'value': f'{dev_pct:.1f}%',
                'impact': -20,
                'status': 'fail',
                'reason': 'Creator wallet holds >=10% of supply and can dump on buyers.',
            })
        elif dev_pct >= 5:
            score_val -= 10
            flags.append(f'Elevated dev holding ({dev_pct:.1f}%)')
            breakdown.append({
                'key': 'dev_holding',
                'label': 'Dev Wallet Share',
                'value': f'{dev_pct:.1f}%',
                'impact': -10,
                'status': 'warn',
                'reason': 'Creator wallet retains 5–10% of supply.',
            })
        else:
            score_val += 3
            breakdown.append({
                'key': 'dev_holding',
                'label': 'Dev Wallet Share',
                'value': f'{dev_pct:.1f}%',
                'impact': 3,
                'status': 'pass',
                'reason': 'Developer wallet holds 0% of supply.' if dev_pct == 0 else 'Minimal developer supply (<5%).',
            })

    if not is_regulated_rwa and not is_deep_bluechip and isinstance(socials, dict):
        active_channels = []
        if socials.get('twitter'):
            active_channels.append('X')
        if socials.get('telegram'):
            active_channels.append('TG')
        if socials.get('websites'):
            active_channels.append('Web')
        if socials.get('discord'):
            active_channels.append('Discord')
        s_count = int(socials.get('count', len(active_channels)))
        gt_verified = bool(token_data.get('gt_verified'))
        if s_count == 0 and not gt_verified:
            score_val -= 14
            flags.append('No socials or website verified')
            breakdown.append({
                'key': 'socials',
                'label': 'Socials & Identity',
                'value': 'None found',
                'impact': -14,
                'status': 'fail',
                'reason': 'No Website, X, Telegram, or Discord indexed on CoinGecko — anonymous launch.',
            })
        elif s_count == 1 and not gt_verified:
            score_val -= 4
            flags.append(f'Minimal socials ({active_channels[0]} only)' if active_channels else 'Minimal socials')
            breakdown.append({
                'key': 'socials',
                'label': 'Socials & Identity',
                'value': ' · '.join(active_channels) or '1 channel',
                'impact': -4,
                'status': 'warn',
                'reason': 'Only 1 social channel listed; verify project authenticity before buying.',
            })
        else:
            score_val += 4
            breakdown.append({
                'key': 'socials',
                'label': 'Socials & Identity',
                'value': ' · '.join(active_channels) if active_channels else 'GT Verified',
                'impact': 4,
                'status': 'pass',
                'reason': 'GeckoTerminal-verified token metadata with public channels.' if gt_verified else f'{s_count} public project channels linked.',
            })

    b1, s1 = token_data.get('buys_1h'), token_data.get('sells_1h')
    b24, s24 = token_data.get('buys_24h'), token_data.get('sells_24h')
    use_1h = b1 is not None and s1 is not None and (b1 + s1) >= 10
    buys = b1 if use_1h else b24
    sells = s1 if use_1h else s24
    win_label = '1h' if use_1h else '24h'
    buy_vol = token_data.get('buy_volume_1h_usd' if use_1h else 'buy_volume_24h_usd')
    sell_vol = token_data.get('sell_volume_1h_usd' if use_1h else 'sell_volume_24h_usd')
    if buys is not None and sells is not None:
        total_tx = buys + sells
        if total_tx == 0:
            score_val -= 6
            flags.append('Zero recent swaps on primary pool')
            breakdown.append({
                'key': 'flow',
                'label': f'Buy/Sell Flow ({win_label})',
                'value': '0B / 0S',
                'impact': -6,
                'status': 'warn',
                'reason': 'Dead or brand-new pool with zero recent swap activity.',
            })
        else:
            sell_ratio = sells / total_tx
            heavy_vol_dump = (
                buy_vol is not None
                and sell_vol is not None
                and (buy_vol + sell_vol) > 5000
                and sell_vol > buy_vol * 2.5
            )
            flow_str = f'{int(buys)}B / {int(sells)}S'
            if (sell_ratio >= 0.72 and total_tx >= 10) or heavy_vol_dump:
                score_val -= 12
                flags.append(f'Heavy {win_label} sell pressure ({flow_str})')
                breakdown.append({
                    'key': 'flow',
                    'label': f'Buy/Sell Flow ({win_label})',
                    'value': flow_str,
                    'impact': -12,
                    'status': 'fail',
                    'reason': (
                        f'Sell volume (${sell_vol:,.0f}) dwarfs buy volume (${buy_vol:,.0f}).'
                        if heavy_vol_dump
                        else f'{round(sell_ratio * 100)}% of recent transactions are sells.'
                    ),
                })
            elif buys >= sells and total_tx >= 20:
                score_val += 4
                breakdown.append({
                    'key': 'flow',
                    'label': f'Buy/Sell Flow ({win_label})',
                    'value': flow_str,
                    'impact': 4,
                    'status': 'pass',
                    'reason': f'Healthy organic buy demand ({int(buys)} buys vs {int(sells)} sells).',
                })
            else:
                breakdown.append({
                    'key': 'flow',
                    'label': f'Buy/Sell Flow ({win_label})',
                    'value': flow_str,
                    'impact': 0,
                    'status': 'info',
                    'reason': f'Balanced order flow ({int(buys)} buys / {int(sells)} sells in last {win_label}).',
                })

    if not is_regulated_rwa and not is_deep_bluechip:
        if isinstance(launchpad, dict) and not launchpad.get('completed'):
            score_val -= 12
            grad = launchpad.get('graduation_percentage')
            grad_str = f'{grad:.0f}% curve' if isinstance(grad, (int, float)) else 'Pre-graduation'
            flags.append(f'Bonding curve ({grad_str})')
            breakdown.append({
                'key': 'age_curve',
                'label': 'Age & Launchpad Curve',
                'value': grad_str,
                'impact': -12,
                'status': 'warn',
                'reason': 'Token is still on Pump.fun/launchpad bonding curve before DEX migration.',
            })
        elif age_hours is not None:
            if age_hours < 1:
                score_val -= 10
                mins = max(1, round(age_hours * 60))
                flags.append(f'Fresh launch ({mins}m old)')
                breakdown.append({
                    'key': 'age_curve',
                    'label': 'Pool Age',
                    'value': f'{mins}m old',
                    'impact': -10,
                    'status': 'warn',
                    'reason': 'Created under 1 hour ago — highest rug and sniper volatility window.',
                })
            elif age_hours < 24:
                score_val -= 4
                breakdown.append({
                    'key': 'age_curve',
                    'label': 'Pool Age',
                    'value': f'{age_hours:.1f}h old',
                    'impact': -4,
                    'status': 'info',
                    'reason': 'Under 24 hours old; early price discovery phase.',
                })
            else:
                age_days = age_hours / 24.0
                age_bonus = 3 if age_days >= 7 else 0
                score_val += age_bonus
                breakdown.append({
                    'key': 'age_curve',
                    'label': 'Pool Age',
                    'value': f'{round(age_days)}d old' if age_days >= 2 else f'{round(age_hours)}h old',
                    'impact': age_bonus,
                    'status': 'pass',
                    'reason': 'Established trading history (>= 7 days live).' if age_days >= 7 else 'Survived initial 24h launch window.',
                })

    safety_score = max(0, min(100, round(score_val)))
    safe_thresh_raw = float(rules.get('min_safety_score', rules.get('min_gt_score', 75)))
    safe_thresh = max(55.0, min(90.0, safe_thresh_raw))
    high_risk_cutoff = min(60.0, safe_thresh - 10.0)

    if raw_honeypot is True or safety_score < high_risk_cutoff or (raw_score is not None and raw_score < 45):
        verdict = 'HIGH_RISK'
    elif safety_score < safe_thresh:
        verdict = 'CAUTION'
    else:
        verdict = 'SAFE'

    neg_labels = [f"{b['label']} ({b['impact']})" for b in breakdown if b['impact'] < 0]
    pos_labels = [f"{b['label']} (+{b['impact']})" for b in breakdown if b['impact'] > 0]
    grading_summary = (
        f'Graded {safety_score}/100 ({verdict}) via CoinGecko Onchain across {len(breakdown)} signals'
        + (f'. Deductions: {", ".join(neg_labels)}' if neg_labels else '')
        + (f'. Bonuses: {", ".join(pos_labels)}' if pos_labels else '')
        + '.'
    )

    return {
        'verdict': verdict,
        'safety_score': safety_score,
        'flags': flags,
        'asset_class': asset_class,
        'risk_breakdown': breakdown,
        'grading_summary': grading_summary,
    }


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
        from datetime import datetime, timezone

        self.track_address(address)
        base, headers, source = self.endpoint()
        url = f'{base}/networks/solana/tokens/{address}'
        tier = os.getenv('COINGECKO_API_TIER', 'demo').strip().lower()
        is_paid = bool(os.getenv('COINGECKO_API_KEY') and tier in ('pro', 'analyst'))

        data, info, holders_resp = await asyncio.gather(
            self.get(f'{url}?include=top_pools', headers),
            self.get(url + '/info', headers),
            self.get(f'{url}/top_holders?holders=10', headers) if is_paid else asyncio.sleep(0, result=None),
            return_exceptions=True,
        )
        if isinstance(data, Exception):
            raise data
        attrs = data['data']['attributes']
        included_pools = data.get('included') or []
        info_ok = isinstance(info, dict)
        info_attrs = info.get('data', {}).get('attributes', {}) if info_ok else {}
        holders = info_attrs.get('holders') or {}
        distribution = holders.get('distribution_percentage') or {}

        pool_data = [
            p for p in included_pools if isinstance(p, dict) and (p.get('type') == 'pool' or (p.get('attributes') or {}).get('address'))
        ]
        if not pool_data:
            try:
                pools_res = await self.get(url + '/pools', headers)
                pool_data = pools_res.get('data', []) if isinstance(pools_res, dict) else []
            except Exception:
                pool_data = []

        pool_summaries = [
            {
                'address': p.get('attributes', {}).get('address'),
                'name': p.get('attributes', {}).get('name'),
                'reserve_usd': number(p.get('attributes', {}).get('reserve_in_usd')),
                'price_change_24h_pct': number((p.get('attributes', {}).get('price_change_percentage') or {}).get('h24')),
            }
            for p in pool_data[:5]
        ]

        primary_pool_attrs = (pool_data[0].get('attributes') or {}) if pool_data else {}
        primary_pool_addr = primary_pool_attrs.get('address')
        vol_attrs = {}
        if isinstance(primary_pool_addr, str) and primary_pool_addr:
            try:
                pv = await self.get(f'{base}/networks/solana/pools/{primary_pool_addr}?include_volume_breakdown=true', headers)
                if isinstance(pv, dict):
                    vol_attrs = (pv.get('data') or {}).get('attributes') or {}
            except Exception:
                vol_attrs = {}

        merged_pool = {**primary_pool_attrs, **vol_attrs}
        txns = merged_pool.get('transactions') or {}
        tx1h = txns.get('h1') or {}
        tx24h = txns.get('h24') or {}
        buy_vol_map = merged_pool.get('buy_volume_usd') or {}
        sell_vol_map = merged_pool.get('sell_volume_usd') or {}
        net_vol_map = merged_pool.get('net_buy_volume_usd') or {}

        pool_created_at = merged_pool.get('pool_created_at') if isinstance(merged_pool.get('pool_created_at'), str) else None
        pool_age_hours = None
        if pool_created_at:
            try:
                dt = datetime.fromisoformat(pool_created_at.replace('Z', '+00:00'))
                pool_age_hours = max(0.0, (datetime.now(timezone.utc) - dt).total_seconds() / 3600.0)
            except Exception:
                pool_age_hours = None

        top_10_pct = number(distribution.get('top_10', attrs.get('top_10_holder_pct')))
        parsed_holders_count = number(holders.get('count'))
        holders_indexing = False
        if top_10_pct is None:
            holder_items = []
            if isinstance(holders_resp, dict):
                h_data = holders_resp.get('data')
                if isinstance(h_data, list):
                    holder_items = h_data
                elif isinstance(h_data, dict):
                    holder_items = (h_data.get('attributes') or {}).get('holders') or []
            if holder_items:
                pct_vals = [
                    v
                    for v in (number((x.get('attributes') or x).get('percentage')) for x in holder_items[:10])
                    if v is not None
                ]
                if pct_vals:
                    top_10_pct = min(100.0, sum(pct_vals))
                    if parsed_holders_count is None:
                        parsed_holders_count = float(len(holder_items))
            if top_10_pct is None and not holder_items:
                holders_indexing = True

        websites_raw = [w.strip() for w in (info_attrs.get('websites') or []) if isinstance(w, str) and w.strip()]
        twitter = info_attrs.get('twitter_handle').strip() if isinstance(info_attrs.get('twitter_handle'), str) and info_attrs.get('twitter_handle').strip() else None
        telegram = info_attrs.get('telegram_handle').strip() if isinstance(info_attrs.get('telegram_handle'), str) and info_attrs.get('telegram_handle').strip() else None
        discord = info_attrs.get('discord_url').strip() if isinstance(info_attrs.get('discord_url'), str) and info_attrs.get('discord_url').strip() else None
        has_social_fields = any(
            k in info_attrs for k in ('websites', 'twitter_handle', 'telegram_handle', 'discord_url')
        )
        socials_obj = (
            {
                'websites': websites_raw,
                'twitter': twitter,
                'telegram': telegram,
                'discord': discord,
                'count': (1 if websites_raw else 0) + (1 if twitter else 0) + (1 if telegram else 0) + (1 if discord else 0),
            }
            if info_ok and has_social_fields
            else None
        )

        lp_raw = info_attrs.get('launchpad_details') or attrs.get('launchpad_details')
        launchpad_details = (
            {
                'graduation_percentage': number(lp_raw.get('graduation_percentage')),
                'completed': bool(lp_raw.get('completed')),
                'completed_at': lp_raw.get('completed_at') if isinstance(lp_raw.get('completed_at'), str) else None,
            }
            if isinstance(lp_raw, dict)
            else None
        )

        price_change_24h = number((attrs.get('price_change_percentage') or {}).get('h24'))
        if price_change_24h is None and pool_summaries:
            price_change_24h = pool_summaries[0].get('price_change_24h_pct')

        result = {
            'address': address,
            'name': attrs.get('name'),
            'symbol': attrs.get('symbol'),
            'price_usd': number(attrs.get('price_usd')),
            'price_change_24h_pct': price_change_24h,
            'liquidity_usd': number(attrs.get('total_reserve_in_usd')) or number(merged_pool.get('reserve_in_usd')),
            'fdv_usd': number(attrs.get('fdv_usd')),
            'market_cap_usd': number(attrs.get('market_cap_usd')) or number(attrs.get('fdv_usd')),
            'gt_score': number(info_attrs.get('gt_score', attrs.get('gt_score'))),
            'gt_verified': info_attrs.get('gt_verified') if isinstance(info_attrs.get('gt_verified'), bool) else None,
            'top_10_holder_pct': top_10_pct,
            'holders_count': parsed_holders_count,
            'holders_indexing': holders_indexing,
            'mint_authority_active': authority_active(info_attrs.get('mint_authority')),
            'freeze_authority_active': authority_active(info_attrs.get('freeze_authority')),
            'is_honeypot': authority_active(info_attrs.get('is_honeypot')),
            'developer_holding_percentage': number(info_attrs.get('developer_holding_percentage')),
            'socials': socials_obj,
            'launchpad_details': launchpad_details,
            'pool_created_at': pool_created_at,
            'pool_age_hours': pool_age_hours,
            'locked_liquidity_percentage': number(merged_pool.get('locked_liquidity_percentage')),
            'buys_1h': number(tx1h.get('buys')),
            'sells_1h': number(tx1h.get('sells')),
            'buys_24h': number(tx24h.get('buys')),
            'sells_24h': number(tx24h.get('sells')),
            'buyers_24h': number(tx24h.get('buyers')),
            'sellers_24h': number(tx24h.get('sellers')),
            'buy_volume_1h_usd': number(buy_vol_map.get('h1')),
            'sell_volume_1h_usd': number(sell_vol_map.get('h1')),
            'buy_volume_24h_usd': number(buy_vol_map.get('h24')),
            'sell_volume_24h_usd': number(sell_vol_map.get('h24')),
            'net_buy_volume_24h_usd': number(net_vol_map.get('h24')),
            'pools': pool_summaries,
            'data_source': [source],
            'updated_at': time.time(),
        }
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

    async def resolve_token_address(self, raw_text: str) -> str | None:
        direct = extract_address(raw_text)
        if direct:
            return direct
        query = extract_search_query(raw_text)
        if not query or len(query) < 2:
            return None
        normalized = query.lower()
        if normalized in KNOWN_ALIASES:
            return KNOWN_ALIASES[normalized]
        first_word = normalized.split()[0]
        if first_word in KNOWN_ALIASES:
            return KNOWN_ALIASES[first_word]
        base, headers, _ = self.endpoint()
        try:
            resp = await self.get(f'{base}/search/pools', headers, params={'query': query, 'network': 'solana'})
            best_addr = None
            best_reserve = -1.0
            for pool in resp.get('data') or []:
                attrs = pool.get('attributes') or {}
                rel = ((pool.get('relationships') or {}).get('base_token') or {}).get('data') or {}
                raw_id = rel.get('id') or ''
                if not isinstance(raw_id, str) or not raw_id.startswith('solana_'):
                    continue
                mint = raw_id[len('solana_'):]
                if not _is_valid_pubkey(mint):
                    continue
                reserve = number(attrs.get('reserve_in_usd')) or 0.0
                if reserve > best_reserve:
                    best_reserve = reserve
                    best_addr = mint
            if best_addr:
                return best_addr
        except Exception:
            pass
        return None

    async def counter_pick(self, exclude, prefer_stocks=False, target_price_usd=None, target_mcap_usd=None):
        import math

        candidates = [(k, v) for k, v in SAFE.items() if v != exclude and v not in STABLECOIN_MINTS][:30]
        if not candidates:
            return None

        def _fmt_mcap(val):
            if val is None or val <= 0:
                return ''
            if val >= 1e9:
                return f'MCap ${val / 1e9:.1f}B'
            if val >= 1e6:
                return f'MCap ${val / 1e6:.1f}M'
            return f'MCap ${round(val / 1e3)}K'

        def _score_candidate(address, price, gt_score, liquidity, mcap_usd, change_24h):
            is_stock = address in STOCK_ADDRESS_SET
            effective_mcap = mcap_usd or (liquidity * 3 if liquidity else None)
            mcap_score = 18.0
            if target_mcap_usd and target_mcap_usd > 0 and effective_mcap and effective_mcap > 0:
                mcap_score = max(0.0, 42.0 - abs(math.log10(effective_mcap / target_mcap_usd)) * 14.0)
                if target_mcap_usd < 500_000_000 and effective_mcap > 5_000_000_000:
                    mcap_score -= 12.0
            elif target_price_usd and target_price_usd > 0 and price > 0:
                mcap_score = max(0.0, 34.0 - abs(math.log10(price / target_price_usd)) * 12.0)

            safety_bonus = ((gt_score if gt_score is not None else 75.0) / 100.0) * 22.0 + (
                6.0 if (liquidity or 0.0) >= 1_000_000 else 2.0
            )
            reward_bonus = 0.0
            if change_24h is not None:
                if change_24h < -12:
                    reward_bonus = -8.0
                elif change_24h > 300:
                    reward_bonus = 4.0
                else:
                    reward_bonus = max(-5.0, min(22.0, change_24h * 0.65))
            stock_boost = (26.0 if prefer_stocks else 4.0) if is_stock else 0.0
            return mcap_score + safety_bonus + reward_bonus + stock_boost

        base, headers, source = self.endpoint()
        pool = {}
        try:
            joined = ','.join(v for _, v in candidates)
            multi_res, trending_res = await asyncio.gather(
                self.get(f'{base}/networks/solana/tokens/multi/{joined}', headers),
                self.get(f'{base}/networks/solana/trending_pools', headers),
                return_exceptions=True,
            )

            if isinstance(multi_res, dict):
                sym_by_addr = {v: k for k, v in candidates}
                stock_by_addr = {info['address']: (sym, info['name']) for sym, info in TOKENIZED_STOCKS.items()}
                for item in multi_res.get('data') or []:
                    attrs = item.get('attributes') or {}
                    addr = attrs.get('address')
                    if not addr or addr == exclude or addr in STABLECOIN_MINTS:
                        continue
                    price = number(attrs.get('price_usd'))
                    if not price or price <= 0:
                        continue
                    pct = attrs.get('price_change_percentage') or {}
                    stock_hit = stock_by_addr.get(addr)
                    sym = stock_hit[0] if stock_hit else attrs.get('symbol') or sym_by_addr.get(addr) or addr[:6]
                    name = stock_hit[1] if stock_hit else attrs.get('name') or sym
                    pool[addr] = {
                        'symbol': sym,
                        'name': name,
                        'address': addr,
                        'price': price,
                        'change24h': number(pct.get('h24')),
                        'liquidity': number(attrs.get('total_reserve_in_usd')),
                        'mcap': number(attrs.get('market_cap_usd')) or number(attrs.get('fdv_usd')),
                        'gt_score': number(attrs.get('gt_score')),
                    }

            if isinstance(trending_res, dict):
                for item in trending_res.get('data') or []:
                    attrs = item.get('attributes') or {}
                    rel = ((item.get('relationships') or {}).get('base_token') or {}).get('data') or {}
                    raw_id = rel.get('id') or ''
                    if not isinstance(raw_id, str) or not raw_id.startswith('solana_'):
                        continue
                    addr = raw_id[len('solana_'):]
                    if not _is_valid_pubkey(addr) or addr == exclude or addr in STABLECOIN_MINTS or addr in pool:
                        continue
                    price = number(attrs.get('base_token_price_usd'))
                    if not price or price <= 0:
                        continue
                    pct = attrs.get('price_change_percentage') or {}
                    raw_name = str(attrs.get('name') or '')
                    base_sym = raw_name.split('/')[0].strip() if '/' in raw_name else raw_name.strip()
                    sym = base_sym or addr[:6]
                    pool[addr] = {
                        'symbol': sym,
                        'name': sym,
                        'address': addr,
                        'price': price,
                        'change24h': number(pct.get('h24')),
                        'liquidity': number(attrs.get('reserve_in_usd')),
                        'mcap': number(attrs.get('market_cap_usd')) or number(attrs.get('fdv_usd')),
                        'gt_score': number(attrs.get('gt_score')),
                    }

            if isinstance(multi_res, Exception) and not pool:
                raise multi_res

            best_pick = None
            best_score = float('-inf')
            for c in pool.values():
                liq = c['liquidity'] or 0.0
                if liq < 150_000:
                    continue
                mcap_val = c['mcap'] or liq
                if mcap_val < 1_000_000 and liq < 350_000:
                    continue
                is_stock = c['address'] in STOCK_ADDRESS_SET
                if not is_stock and c['gt_score'] is not None and c['gt_score'] < 55:
                    continue
                s = _score_candidate(c['address'], c['price'], c['gt_score'], c['liquidity'], c['mcap'], c['change24h'])
                if s > best_score:
                    best_score = s
                    mcap_tag = _fmt_mcap(c['mcap'])
                    gt_tag = 'Tokenized Stock' if is_stock else (f"GT {round(c['gt_score'])}" if c['gt_score'] is not None else 'Trending')
                    mom_tag = (
                        f" · {'+' if c['change24h'] > 0 else ''}{c['change24h']:.1f}% 24h"
                        if c['change24h'] is not None
                        else ''
                    )
                    parts = ' · '.join(p for p in (mcap_tag, gt_tag) if p)
                    best_pick = {
                        'symbol': c['symbol'],
                        'name': c['name'],
                        'address': c['address'],
                        'price_usd': c['price'],
                        'price_change_24h_pct': c['change24h'],
                        'liquidity_usd': c['liquidity'],
                        'market_cap_usd': c['mcap'],
                        'gt_score': c['gt_score'],
                        'data_source': source,
                        'note': f'{parts}{mom_tag}',
                    }
            if best_pick:
                return best_pick
        except (httpx.HTTPError, KeyError, ValueError):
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
                        'market_cap_usd': None,
                        'gt_score': cached.get('gt_score'),
                        'data_source': cached.get('data_source', source),
                        'note': 'Same-tier verified alternative (cached); verify risks before signing.',
                    }
        return None


market = Market()
