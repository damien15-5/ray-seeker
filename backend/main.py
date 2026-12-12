import asyncio
import base64
import hashlib
import os
import time
from collections import defaultdict
from contextlib import asynccontextmanager
from pathlib import Path

try:
    from dotenv import load_dotenv

    _backend_dir = Path(__file__).resolve().parent
    load_dotenv(_backend_dir.parent / '.env', override=False)
    load_dotenv(_backend_dir / '.env', override=False)
except ImportError:
    pass

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import AliasChoices, BaseModel, Field
from solders.pubkey import Pubkey
from solders.transaction import Transaction
from solana.rpc.commitment import Confirmed

from coingecko import (
    ATTRIBUTION,
    CORE_UNIVERSE,
    JUP,
    RUGME,
    SAFE,
    SOL,
    TOKENIZED_STOCKS,
    evaluate_risk,
    extract_address,
    market,
    number,
)
from llm_roast import active_llm_provider, roast
import solana_treasury as treasury


@asynccontextmanager
async def lifespan(_app: FastAPI):
    market.start_background_refresher()
    if os.getenv('AUTO_PREMINT_ON_STARTUP', '').strip().lower() in ('1', 'true', 'yes') and treasury.treasury_configured():
        try:
            await asyncio.to_thread(treasury.premint_universe, CORE_UNIVERSE)
        except Exception:
            pass
    try:
        yield
    finally:
        await market.stop_background_refresher()


app = FastAPI(title='Ray API', version='2.0.0', lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=['*'],
    allow_credentials=False,
    allow_methods=['*'],
    allow_headers=['*'],
)

# Lightweight per-IP sliding-window rate limiter to protect upstream quota during judging
_ip_hits: dict[str, list[float]] = defaultdict(list)


@app.middleware('http')
async def ip_rate_limit(request: Request, call_next):
    if request.url.path in ('/health', '/docs', '/openapi.json'):
        return await call_next(request)
    limit = int(os.getenv('API_RATE_LIMIT_RPM', '120'))
    if limit > 0:
        client_ip = (request.headers.get('x-forwarded-for') or '').split(',')[0].strip() or (
            request.client.host if request.client else 'unknown'
        )
        now = time.monotonic()
        cutoff = now - 60.0
        hits = [t for t in _ip_hits[client_ip] if t > cutoff]
        if len(hits) >= limit:
            _ip_hits[client_ip] = hits
            return JSONResponse(status_code=429, content={'detail': 'Rate limit exceeded; please retry shortly'})
        hits.append(now)
        _ip_hits[client_ip] = hits
    return await call_next(request)


class CheckRequest(BaseModel):
    text: str = Field(
        min_length=1,
        max_length=10000,
        validation_alias=AliasChoices('text', 'address', 'raw_text'),
    )
    rules: dict = Field(default_factory=dict)


class WalletRequest(BaseModel):
    wallet: str


class TradeRequest(BaseModel):
    wallet: str
    address: str
    sol_amount: float = Field(default=0.05, gt=0, le=10)
    decision: str = Field(pattern='^(follow|override)$')
    recommended_address: str | None = None


class ConfirmRequest(BaseModel):
    wallet: str
    signature: str


async def mint_authorities(address: str):
    async with httpx.AsyncClient(timeout=12) as client:
        r = await client.post(
            os.getenv('SOLANA_MAINNET_RPC_URL', 'https://api.mainnet-beta.solana.com'),
            json={
                'jsonrpc': '2.0',
                'id': 1,
                'method': 'getAccountInfo',
                'params': [address, {'encoding': 'jsonParsed'}],
            },
        )
        r.raise_for_status()
        value = r.json()['result']['value']
        if not value:
            return None, None
        info = value['data']['parsed']['info']
        return info.get('mintAuthority') is not None, info.get('freezeAuthority') is not None


def invalid_address(address: str):
    try:
        Pubkey.from_string(address)
    except ValueError:
        raise HTTPException(422, 'Invalid Solana public key')


@app.get('/health')
def health():
    return {
        'status': 'ok',
        'version': '2.0.0',
        'coingecko': market.tier_info(),
        'llm_provider': active_llm_provider(),
        'treasury_configured': treasury.treasury_configured(),
        'mirror_mints_count': len(treasury.registry()),
        'universe': {
            'tracked_count': len(market.tracked_addresses),
            'last_refreshed_at': market.universe_last_refreshed,
            'refresh_count': market.universe_refresh_count,
            'refresh_interval_seconds': float(os.getenv('UNIVERSE_REFRESH_SECONDS', '30')),
            'last_error': market.universe_last_error,
        },
        'attribution': ATTRIBUTION,
    }


@app.get('/universe')
async def universe(refresh: bool = False):
    if refresh or market.universe_last_refreshed is None:
        await market.refresh_universe()
    snap = market.universe_snapshot()
    reg = treasury.registry()
    for item in snap['tokens']:
        mirror = reg.get(item['address'])
        item['mirror_mint'] = mirror['mint'] if mirror else None
        item['mirror_symbol'] = mirror['symbol'] if mirror else None
    return snap


@app.get('/demo/scenarios')
def demo_scenarios():
    items = [
        {'id': 'JUP', 'name': 'Jupiter', 'address': JUP, 'description': 'Established DeFi token; current verdict depends on live metrics and your rules.'},
        {'id': 'RUGME', 'name': 'LIBRA', 'address': RUGME, 'description': 'Real LIBRA token used as the high-risk example; RUGME is a demo label.'},
        {'id': 'NVDAX', 'name': 'NVIDIA xStock', 'address': SAFE['NVDAX'], 'description': 'Tokenized stock'},
        {'id': 'TSLAX', 'name': 'Tesla xStock', 'address': SAFE['TSLAX'], 'description': 'Tokenized stock'},
    ]
    for item in items:
        cached = market.universe_data.get(item['address']) or {}
        item['price_usd'] = cached.get('price_usd', market.universe_prices.get(item['address']))
        item['price_change_24h_pct'] = cached.get('price_change_24h_pct')
        item['gt_score'] = cached.get('gt_score')
    return {
        'scenarios': items,
        'universe_last_refreshed_at': market.universe_last_refreshed,
        'attribution': ATTRIBUTION,
        'note': 'Verdicts are computed from live data and may change.',
    }


@app.get('/mirrors')
def mirrors():
    items = treasury.list_mirrors()
    for item in items:
        addr = item['mainnet_address']
        cached = market.universe_data.get(addr) or {}
        price_usd = cached.get('price_usd')
        if price_usd is None:
            price_usd = market.universe_prices.get(addr)
        item['price_usd'] = price_usd
        item['price_change_24h_pct'] = cached.get('price_change_24h_pct')
        item['gt_score'] = cached.get('gt_score')
        if (not item.get('name') or item['name'] == item['symbol']) and cached.get('name'):
            item['name'] = cached['name']
    return {
        'mirrors': items,
        'count': len(items),
        'label': treasury.LABEL,
        'attribution': ATTRIBUTION,
    }


@app.get('/stocks')
async def stocks():
    entries = list(TOKENIZED_STOCKS.items())
    addresses = [info['address'] for _, info in entries]
    base, headers, source = market.endpoint()
    by_address = {}
    try:
        data = await market.get(f"{base}/networks/solana/tokens/multi/{','.join(addresses)}", headers)
        for item in data.get('data') or []:
            attrs = item.get('attributes') or {}
            if isinstance(attrs.get('address'), str):
                by_address[attrs['address']] = attrs
    except Exception:
        pass
    stock_rows = []
    for symbol, info in entries:
        addr = info['address']
        a = by_address.get(addr) or {}
        cached = market.universe_data.get(addr) or {}
        pct = a.get('price_change_percentage') or {}
        price_usd = number(a.get('price_usd')) or cached.get('price_usd') or market.universe_prices.get(addr)
        if price_usd is not None:
            market.universe_prices[addr] = price_usd
        stock_rows.append(
            {
                'symbol': symbol,
                'name': info['name'],
                'address': addr,
                'price_usd': price_usd,
                'price_change_24h_pct': number(pct.get('h24')) if a else cached.get('price_change_24h_pct'),
                'liquidity_usd': number(a.get('total_reserve_in_usd')) if a else cached.get('liquidity_usd'),
                'market_cap_usd': (number(a.get('market_cap_usd')) or number(a.get('fdv_usd'))) if a else None,
                'gt_score': number(a.get('gt_score')) if a else cached.get('gt_score'),
                'data_source': source,
            }
        )
    return {
        'stocks': stock_rows,
        'count': len(stock_rows),
        'updated_at': time.time(),
        'attribution': ATTRIBUTION,
    }


@app.post('/mirrors/resolve')
async def resolve_mirror(req: CheckRequest):
    address = await market.resolve_token_address(req.text)
    if not address:
        raise HTTPException(422, 'No Solana token found')
    invalid_address(address)
    t0 = time.monotonic()
    already = treasury.get_mirror(address)
    try:
        token = await market.token(address)
    except Exception:
        token = {'symbol': None, 'name': None, 'price_usd': None}
    try:
        entry = await asyncio.to_thread(
            treasury.resolve_mint,
            address,
            token.get('symbol'),
            token.get('name'),
        )
    except Exception as exc:
        raise HTTPException(503, 'Devnet treasury unavailable') from exc
    return {
        'status': 'existing' if already else 'deployed',
        'mainnet_address': address,
        'devnet_mint': entry['mint'],
        'symbol': entry['symbol'],
        'name': token.get('name') or entry.get('name') or entry['symbol'],
        'decimals': entry.get('decimals', 6),
        'price_usd': token.get('price_usd'),
        'deploy_ms': round((time.monotonic() - t0) * 1000),
        'explorer_url': f"https://explorer.solana.com/address/{entry['mint']}?cluster=devnet",
        'label': treasury.LABEL,
        'attribution': ATTRIBUTION,
    }


@app.post('/check')
async def check(req: CheckRequest):
    address = await market.resolve_token_address(req.text)
    if not address:
        raise HTTPException(422, 'No Solana token found. Paste a contract address, post link, or token name.')
    invalid_address(address)
    try:
        token, authorities, sol_quotes = await asyncio.gather(
            market.token(address),
            mint_authorities(address),
            market.prices([SOL]),
            return_exceptions=True,
        )
        if isinstance(token, Exception):
            raise token
        if not isinstance(authorities, Exception):
            mint_auth, freeze_auth = authorities
            if token.get('mint_authority_active') is None and mint_auth is not None:
                token['mint_authority_active'] = mint_auth
            if token.get('freeze_authority_active') is None and freeze_auth is not None:
                token['freeze_authority_active'] = freeze_auth
        sol_price_usd = (
            sol_quotes.get(SOL)
            if isinstance(sol_quotes, dict)
            else market.universe_prices.get(SOL)
        )
        missing = [
            k
            for k in ('gt_score', 'top_10_holder_pct', 'liquidity_usd', 'mint_authority_active', 'freeze_authority_active')
            if token[k] is None
        ]
        risk = evaluate_risk(token, req.rules)
        if risk['verdict'] == 'SAFE':
            pick = None
        else:
            try:
                pick = await market.counter_pick(
                    address,
                    bool(req.rules.get('prefer_tokenized_stocks')),
                    token.get('price_usd'),
                    token.get('market_cap_usd') or token.get('fdv_usd'),
                )
            except Exception:
                pick = None
        roast_text = await roast(risk, pick, token)
        existing = treasury.get_mirror(address)
        mirror = (
            {
                'is_deployed': True,
                'mainnet_address': address,
                'devnet_mint': existing['devnet_mint'],
                'symbol': existing['symbol'],
                'explorer_url': existing['explorer_url'],
            }
            if existing
            else {
                'is_deployed': False,
                'mainnet_address': address,
                'devnet_mint': None,
                'symbol': 'd' + (token.get('symbol') or address[:6]),
                'explorer_url': None,
            }
        )
        return {
            'token': token,
            **risk,
            'sol_price_usd': sol_price_usd,
            'counter_pick': pick,
            'roast': roast_text,
            'mirror': mirror,
            'missing_fields': missing,
            'data_source': token['data_source'],
            'attribution': ATTRIBUTION,
        }
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        raise HTTPException(502, f'Market data unavailable: {type(exc).__name__}') from exc


@app.get('/prices')
async def prices(addresses: str = ''):
    values = list(dict.fromkeys(x.strip() for x in addresses.split(',') if x.strip()))
    if len(values) > 30:
        raise HTTPException(422, 'At most 30 addresses')
    for address in values:
        invalid_address(address)
    try:
        return {'prices': await market.prices(values), 'attribution': ATTRIBUTION}
    except httpx.HTTPError as exc:
        raise HTTPException(502, 'Market data unavailable') from exc


@app.get('/treasury')
def get_treasury():
    try:
        return treasury.treasury_status()
    except Exception as exc:
        raise HTTPException(503, 'Treasury unavailable or not configured') from exc


@app.post('/faucet/claim')
def claim(req: WalletRequest):
    invalid_address(req.wallet)
    try:
        return treasury.claim(req.wallet)
    except PermissionError as exc:
        raise HTTPException(429, str(exc)) from exc
    except Exception as exc:
        raise HTTPException(503, 'Faucet unavailable; a submitted claim may require checking Devnet before retrying') from exc


@app.post('/trade/build')
async def build(req: TradeRequest):
    invalid_address(req.wallet)
    invalid_address(req.address)
    rec_addr = (req.recommended_address or '').strip()
    if rec_addr:
        invalid_address(rec_addr)
    track_rec = req.decision == 'override' and bool(rec_addr) and rec_addr != req.address
    try:
        t0 = time.monotonic()
        price_targets = [SOL, req.address, rec_addr] if track_rec else [SOL, req.address]
        token, quotes = await asyncio.gather(market.token(req.address), market.prices(price_targets))
        rec_token = None
        if track_rec:
            try:
                rec_token = await market.token(rec_addr)
            except Exception:
                rec_token = None
        sol_price, token_price = quotes.get(SOL), quotes.get(req.address)
        if not sol_price or not token_price or sol_price <= 0 or token_price <= 0:
            raise ValueError('Live price unavailable')
        entry = await asyncio.to_thread(treasury.resolve_mint, req.address, token.get('symbol'))
        lamports, units = treasury.quote_units(req.sol_amount, sol_price, token_price, entry['decimals'])
        key = treasury.treasury_keypair()

        def _get_blockhash():
            client = treasury.rpc()
            try:
                return client.get_latest_blockhash(commitment=Confirmed).value.blockhash
            except TypeError:
                return client.get_latest_blockhash().value.blockhash

        blockhash = await asyncio.to_thread(_get_blockhash)
        encoded = treasury.build_transaction(req.wallet, entry['mint'], key, blockhash, lamports, units)
        tx = Transaction.from_bytes(base64.b64decode(encoded))
        message_hash = hashlib.sha256(bytes(tx.message)).hexdigest()

        rec_price = (quotes.get(rec_addr) or (rec_token or {}).get('price_usd')) if track_rec else None
        save_rec = bool(track_rec and rec_price and rec_price > 0)
        stock_sym = next((sym for sym, info in TOKENIZED_STOCKS.items() if info['address'] == rec_addr), None)
        rec_symbol = ((rec_token or {}).get('symbol') or stock_sym or rec_addr[:6]) if save_rec else None

        con = treasury.db()
        con.execute(
            'INSERT OR REPLACE INTO pending (message_hash, wallet, mint, address, amount, cost_usd, decision, created_at, rec_address, rec_symbol, rec_price_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (
                message_hash,
                req.wallet,
                entry['mint'],
                req.address,
                units / 10 ** entry['decimals'],
                lamports / 1e9 * sol_price,
                req.decision,
                time.time(),
                rec_addr if save_rec else None,
                rec_symbol,
                rec_price if save_rec else None,
            ),
        )
        con.commit()
        con.close()
        return {
            'transaction': encoded,
            'mint': entry['mint'],
            'symbol': entry['symbol'],
            'token_amount': units / 10 ** entry['decimals'],
            'sol_amount': lamports / 1e9,
            'sol_price_usd': sol_price,
            'token_price_usd': token_price,
            'build_ms': round((time.monotonic() - t0) * 1000),
            'label': treasury.LABEL,
            'attribution': ATTRIBUTION,
            'expires_at_block_height': None,
        }
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        raise HTTPException(502, f'Trade quote or build unavailable: {type(exc).__name__}') from exc
    except Exception as exc:
        raise HTTPException(503, 'Devnet treasury unavailable') from exc


@app.post('/trade/confirm')
async def confirm(req: ConfirmRequest):
    invalid_address(req.wallet)
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                treasury.devnet_rpc_url(),
                json={
                    'jsonrpc': '2.0',
                    'id': 1,
                    'method': 'getTransaction',
                    'params': [req.signature, {'encoding': 'base64', 'commitment': 'confirmed', 'maxSupportedTransactionVersion': 0}],
                },
            )
            r.raise_for_status()
            result = r.json().get('result')
        if not result or result['meta']['err'] is not None:
            raise HTTPException(400, 'Transaction not confirmed successfully')
        tx = Transaction.from_bytes(base64.b64decode(result['transaction'][0]))
        if str(tx.signatures[0]) != req.signature:
            raise HTTPException(400, 'Signature mismatch')
        digest = hashlib.sha256(bytes(tx.message)).hexdigest()
        con = treasury.db()
        row = con.execute(
            'SELECT wallet, mint, address, amount, cost_usd, decision, created_at, rec_address, rec_symbol, rec_price_usd FROM pending WHERE message_hash=?',
            (digest,),
        ).fetchone()
        if not row or row[0] != req.wallet:
            con.close()
            raise HTTPException(404, 'No matching built trade for wallet')
        con.execute(
            'INSERT OR IGNORE INTO trades (signature, wallet, mint, address, amount, cost_usd, decision, created_at, rec_address, rec_symbol, rec_price_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (req.signature, *row),
        )
        con.commit()
        con.close()
        return {'signature': req.signature, 'recorded': True}
    except httpx.HTTPError as exc:
        raise HTTPException(502, 'Devnet transaction lookup failed') from exc


@app.get('/scoreboard')
async def scoreboard(wallet: str):
    invalid_address(wallet)
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                treasury.devnet_rpc_url(),
                json={
                    'jsonrpc': '2.0',
                    'id': 1,
                    'method': 'getTokenAccountsByOwner',
                    'params': [wallet, {'programId': str(treasury.TOKEN_PROGRAM_ID)}, {'encoding': 'jsonParsed'}],
                },
            )
            r.raise_for_status()
            accounts = r.json()['result']['value']
        balances = {}
        for account in accounts:
            info = account['account']['data']['parsed']['info']
            balances[info['mint']] = balances.get(info['mint'], 0.0) + float(info['tokenAmount']['uiAmountString'])
        con = treasury.db()
        rows = con.execute(
            'SELECT mint,address,amount,cost_usd,decision,signature,created_at,rec_address,rec_symbol,rec_price_usd FROM trades WHERE wallet=?',
            (wallet,),
        ).fetchall()
        con.close()
        unique_addrs = list(
            dict.fromkeys(
                addr for row in rows for addr in ((row[1], row[7]) if row[7] else (row[1],))
            )
        )
        quotes = {}
        for idx in range(0, len(unique_addrs), 30):
            quotes.update(await market.prices(unique_addrs[idx : idx + 30]))
        # Cost basis allocation is reliable only while all recorded units remain in the wallet.
        groups = {}
        for mint, address, amount, cost, decision, signature, *_ in rows:
            g = groups.setdefault(
                mint,
                {'mint': mint, 'address': address, 'recorded_amount': 0.0, 'cost_usd': 0.0, 'decisions': [], 'signatures': []},
            )
            g['recorded_amount'] += amount
            g['cost_usd'] += cost
            g['decisions'].append(decision)
            g['signatures'].append(signature)
        holdings = []
        for g in groups.values():
            g['on_chain_amount'] = balances.get(g['mint'], 0.0)
            g['price_usd'] = quotes.get(g['address'])
            if g['price_usd'] is not None and abs(g['on_chain_amount'] - g['recorded_amount']) < 1e-6:
                g['pnl_usd'] = g['on_chain_amount'] * g['price_usd'] - g['cost_usd']
                g['roi_pct'] = (g['pnl_usd'] / g['cost_usd'] * 100.0) if g['cost_usd'] else None
            else:
                g['pnl_usd'] = None
                g['roi_pct'] = None
            holdings.append(g)

        recommendations = []
        for _mint, address, _amount, cost, decision, signature, created_at, rec_addr, rec_sym, rec_entry in rows:
            if decision == 'override' and rec_addr and rec_sym and rec_entry and rec_entry > 0:
                cur_price = quotes.get(rec_addr)
                hyp_amt = float(cost) / float(rec_entry)
                pnl_val = (hyp_amt * cur_price - float(cost)) if cur_price is not None else None
                roi_val = (pnl_val / float(cost) * 100.0) if (cost and pnl_val is not None) else None
                recommendations.append(
                    {
                        'signature': signature,
                        'override_address': address,
                        'rec_address': rec_addr,
                        'rec_symbol': rec_sym,
                        'entry_price_usd': float(rec_entry),
                        'current_price_usd': cur_price,
                        'cost_usd': float(cost),
                        'hypothetical_amount': hyp_amt,
                        'pnl_usd': pnl_val,
                        'roi_pct': roi_val,
                        'created_at': created_at,
                    }
                )

        totals = {}
        override_rows = [row for row in rows if row[4] == 'override']
        if not override_rows:
            totals['you'] = {'pnl_usd': None, 'roi_pct': None, 'cost_usd': 0.0, 'trade_count': 0}
        else:
            valid_you = all(
                any(g['mint'] == row[0] and g['pnl_usd'] is not None for g in holdings) and quotes.get(row[1]) is not None
                for row in override_rows
            )
            you_cost = sum(row[3] for row in override_rows)
            you_pnl = sum(row[2] * quotes[row[1]] - row[3] for row in override_rows) if valid_you else None
            totals['you'] = {
                'pnl_usd': you_pnl,
                'roi_pct': (you_pnl / you_cost * 100.0 if you_cost and you_pnl is not None else None),
                'cost_usd': you_cost,
                'trade_count': len(override_rows),
            }

        follow_rows = [row for row in rows if row[4] == 'follow']
        ray_count = len(follow_rows) + len(recommendations)
        if ray_count == 0:
            totals['ray'] = {'pnl_usd': None, 'roi_pct': None, 'cost_usd': 0.0, 'trade_count': 0}
        else:
            valid_follows = all(
                any(g['mint'] == row[0] and g['pnl_usd'] is not None for g in holdings) and quotes.get(row[1]) is not None
                for row in follow_rows
            )
            valid_recs = all(rec['pnl_usd'] is not None for rec in recommendations)
            ray_cost = sum(row[3] for row in follow_rows) + sum(rec['cost_usd'] for rec in recommendations)
            ray_pnl = (
                (
                    sum(row[2] * quotes[row[1]] - row[3] for row in follow_rows)
                    + sum(rec['pnl_usd'] for rec in recommendations)
                )
                if (valid_follows and valid_recs)
                else None
            )
            totals['ray'] = {
                'pnl_usd': ray_pnl,
                'roi_pct': (ray_pnl / ray_cost * 100.0 if ray_cost and ray_pnl is not None else None),
                'cost_usd': ray_cost,
                'trade_count': ray_count,
            }

        return {
            'wallet': wallet,
            'holdings': holdings,
            'recommendations': recommendations,
            **totals,
            'note': 'PnL is unavailable if recorded units were transferred or mixed; Ray Recommendations track overrides when a recommendation existed.',
            'label': treasury.LABEL,
            'attribution': ATTRIBUTION,
        }
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        raise HTTPException(502, 'Scoreboard data unavailable') from exc
