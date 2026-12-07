import asyncio
import base64
import hashlib
import os
import time
from decimal import Decimal
import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from solders.pubkey import Pubkey
from solders.transaction import Transaction
from coingecko import market, extract_address, evaluate_risk, ATTRIBUTION, SOL, JUP, SAFE, RUGME
from llm_roast import roast
import solana_treasury as treasury

app = FastAPI(title='Ray API', version='1.0.0')

class CheckRequest(BaseModel):
    text: str = Field(min_length=1, max_length=10000, validation_alias=__import__('pydantic').AliasChoices('text', 'address', 'raw_text'))
    rules: dict = Field(default_factory=dict)
class WalletRequest(BaseModel): wallet: str
class TradeRequest(BaseModel):
    wallet: str
    address: str
    sol_amount: float = Field(default=0.05, gt=0, le=10)
    decision: str = Field(pattern='^(follow|override)$')
class ConfirmRequest(BaseModel):
    wallet: str
    signature: str

async def mint_authorities(address):
    async with httpx.AsyncClient(timeout=12) as client:
        r = await client.post(os.getenv('SOLANA_MAINNET_RPC_URL', 'https://api.mainnet-beta.solana.com'), json={'jsonrpc': '2.0', 'id': 1, 'method': 'getAccountInfo', 'params': [address, {'encoding': 'jsonParsed'}]})
        r.raise_for_status()
        info = r.json()['result']['value']['data']['parsed']['info']
        return info.get('mintAuthority') is not None, info.get('freezeAuthority') is not None

def invalid_address(address):
    try: Pubkey.from_string(address)
    except ValueError: raise HTTPException(422, 'Invalid Solana public key')

@app.get('/health')
def health(): return {'status': 'ok', 'attribution': ATTRIBUTION}

@app.get('/demo/scenarios')
def demo_scenarios():
    return {'scenarios': [
        {'id': 'JUP', 'name': 'Jupiter', 'address': JUP, 'description': 'Established DeFi token; current verdict depends on live metrics and your rules.'},
        {'id': 'RUGME', 'name': 'LIBRA', 'address': RUGME, 'description': 'Real LIBRA token used as the high-risk example; RUGME is a demo label.'},
        {'id': 'NVDAX', 'name': 'NVIDIA xStock', 'address': SAFE['NVDAX'], 'description': 'Tokenized stock'},
        {'id': 'TSLAX', 'name': 'Tesla xStock', 'address': SAFE['TSLAX'], 'description': 'Tokenized stock'},
    ], 'attribution': ATTRIBUTION, 'note': 'Verdicts are computed from live data and may change.'}

@app.post('/check')
async def check(req: CheckRequest):
    address = extract_address(req.text)
    if not address: raise HTTPException(422, 'No Solana address found')
    invalid_address(address)
    try:
        token, authorities, pick = await asyncio.gather(market.token(address), mint_authorities(address), market.counter_pick(address, bool(req.rules.get('prefer_tokenized_stocks'))), return_exceptions=True)
        if isinstance(token, Exception): raise token
        if not isinstance(authorities, Exception):
            token['mint_authority_active'], token['freeze_authority_active'] = authorities
            token['data_source'].append('Solana mainnet RPC getAccountInfo')
        if isinstance(pick, Exception): pick = None
        missing = [k for k in ('gt_score', 'top_10_holder_pct', 'liquidity_usd', 'mint_authority_active', 'freeze_authority_active') if token[k] is None]
        risk = evaluate_risk(token, req.rules)
        return {'token': token, **risk, 'counter_pick': pick, 'roast': await roast(risk, pick), 'missing_fields': missing, 'data_source': token['data_source'], 'attribution': ATTRIBUTION}
    except (httpx.HTTPError, KeyError, ValueError) as exc: raise HTTPException(502, f'Market data unavailable: {type(exc).__name__}') from exc

@app.get('/prices')
async def prices(addresses: str = ''):
    values = list(dict.fromkeys(x.strip() for x in addresses.split(',') if x.strip()))
    if len(values) > 30: raise HTTPException(422, 'At most 30 addresses')
    for address in values: invalid_address(address)
    try: return {'prices': await market.prices(values), 'attribution': ATTRIBUTION}
    except httpx.HTTPError as exc: raise HTTPException(502, 'Market data unavailable') from exc

@app.get('/treasury')
def get_treasury():
    try: return treasury.treasury_status()
    except Exception as exc: raise HTTPException(503, 'Treasury unavailable or not configured') from exc

@app.post('/faucet/claim')
def claim(req: WalletRequest):
    invalid_address(req.wallet)
    try: return treasury.claim(req.wallet)
    except PermissionError as exc: raise HTTPException(429, str(exc)) from exc
    except Exception as exc: raise HTTPException(503, 'Faucet unavailable; a submitted claim may require checking Devnet before retrying') from exc

@app.post('/trade/build')
async def build(req: TradeRequest):
    invalid_address(req.wallet); invalid_address(req.address)
    try:
        token, quotes = await asyncio.gather(market.token(req.address), market.prices([SOL, req.address]))
        sol_price, token_price = quotes.get(SOL), quotes.get(req.address)
        if not sol_price or not token_price or sol_price <= 0 or token_price <= 0: raise ValueError('Live price unavailable')
        entry = await asyncio.to_thread(treasury.resolve_mint, req.address, token.get('symbol'))
        lamports, units = treasury.quote_units(req.sol_amount, sol_price, token_price, entry['decimals'])
        key = treasury.treasury_keypair()
        blockhash = await asyncio.to_thread(lambda: treasury.rpc().get_latest_blockhash().value.blockhash)
        encoded = treasury.build_transaction(req.wallet, entry['mint'], key, blockhash, lamports, units)
        tx = Transaction.from_bytes(base64.b64decode(encoded))
        message_hash = hashlib.sha256(bytes(tx.message)).hexdigest()
        con = treasury.db()
        con.execute('CREATE TABLE IF NOT EXISTS pending (message_hash TEXT PRIMARY KEY, wallet TEXT, mint TEXT, address TEXT, amount REAL, cost_usd REAL, decision TEXT, created_at REAL)')
        con.execute('INSERT OR REPLACE INTO pending VALUES (?, ?, ?, ?, ?, ?, ?, ?)', (message_hash, req.wallet, entry['mint'], req.address, units / 10**entry['decimals'], lamports / 1e9 * sol_price, req.decision, time.time()))
        con.commit(); con.close()
        return {'transaction': encoded, 'mint': entry['mint'], 'symbol': entry['symbol'], 'token_amount': units / 10**entry['decimals'], 'sol_amount': lamports / 1e9, 'sol_price_usd': sol_price, 'token_price_usd': token_price, 'label': treasury.LABEL, 'attribution': ATTRIBUTION, 'expires_at_block_height': None}
    except (httpx.HTTPError, ValueError, KeyError) as exc: raise HTTPException(502, f'Trade quote or build unavailable: {type(exc).__name__}') from exc
    except Exception as exc: raise HTTPException(503, 'Devnet treasury unavailable') from exc

@app.post('/trade/confirm')
async def confirm(req: ConfirmRequest):
    invalid_address(req.wallet)
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(os.getenv('SOLANA_RPC_URL', 'https://api.devnet.solana.com'), json={'jsonrpc': '2.0', 'id': 1, 'method': 'getTransaction', 'params': [req.signature, {'encoding': 'base64', 'commitment': 'confirmed', 'maxSupportedTransactionVersion': 0}]})
            r.raise_for_status(); result = r.json().get('result')
        if not result or result['meta']['err'] is not None: raise HTTPException(400, 'Transaction not confirmed successfully')
        tx = Transaction.from_bytes(base64.b64decode(result['transaction'][0]))
        if str(tx.signatures[0]) != req.signature: raise HTTPException(400, 'Signature mismatch')
        digest = hashlib.sha256(bytes(tx.message)).hexdigest()
        con = treasury.db()
        con.execute('CREATE TABLE IF NOT EXISTS pending (message_hash TEXT PRIMARY KEY, wallet TEXT, mint TEXT, address TEXT, amount REAL, cost_usd REAL, decision TEXT, created_at REAL)')
        row = con.execute('SELECT wallet, mint, address, amount, cost_usd, decision, created_at FROM pending WHERE message_hash=?', (digest,)).fetchone()
        if not row or row[0] != req.wallet:
            con.close(); raise HTTPException(404, 'No matching built trade for wallet')
        con.execute('INSERT OR IGNORE INTO trades VALUES (?, ?, ?, ?, ?, ?, ?, ?)', (req.signature, *row))
        con.commit(); con.close()
        return {'signature': req.signature, 'recorded': True}
    except httpx.HTTPError as exc: raise HTTPException(502, 'Devnet transaction lookup failed') from exc

@app.get('/scoreboard')
async def scoreboard(wallet: str):
    invalid_address(wallet)
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(os.getenv('SOLANA_RPC_URL', 'https://api.devnet.solana.com'), json={'jsonrpc': '2.0', 'id': 1, 'method': 'getTokenAccountsByOwner', 'params': [wallet, {'programId': str(treasury.TOKEN_PROGRAM_ID)}, {'encoding': 'jsonParsed'}]})
            r.raise_for_status(); accounts = r.json()['result']['value']
        balances = {}
        for account in accounts:
            info = account['account']['data']['parsed']['info']
            balances[info['mint']] = balances.get(info['mint'], 0) + float(info['tokenAmount']['uiAmountString'])
        con = treasury.db()
        rows = con.execute('SELECT mint,address,amount,cost_usd,decision,signature FROM trades WHERE wallet=?', (wallet,)).fetchall(); con.close()
        quotes = await market.prices(list(dict.fromkeys(row[1] for row in rows)))
        # Cost basis allocation is reliable only while all recorded units remain in the wallet.
        groups = {}
        for mint, address, amount, cost, decision, signature in rows:
            g = groups.setdefault(mint, {'mint': mint, 'address': address, 'recorded_amount': 0., 'cost_usd': 0., 'decisions': [], 'signatures': []})
            g['recorded_amount'] += amount; g['cost_usd'] += cost; g['decisions'].append(decision); g['signatures'].append(signature)
        holdings = []
        for g in groups.values():
            g['on_chain_amount'] = balances.get(g['mint'], 0.)
            g['price_usd'] = quotes.get(g['address'])
            g['pnl_usd'] = (g['on_chain_amount'] * g['price_usd'] - g['cost_usd']) if g['price_usd'] is not None and abs(g['on_chain_amount'] - g['recorded_amount']) < 1e-6 else None
            holdings.append(g)
        totals = {}
        for decision, label in [('override', 'you'), ('follow', 'ray')]:
            relevant = [row for row in rows if row[4] == decision]
            valid = all(any(g['mint'] == row[0] and g['pnl_usd'] is not None for g in holdings) and quotes.get(row[1]) is not None for row in relevant)
            cost = sum(row[3] for row in relevant)
            pnl = sum(row[2] * quotes[row[1]] - row[3] for row in relevant) if valid else None
            totals[label] = {'pnl_usd': pnl, 'roi_pct': (pnl / cost * 100 if cost and pnl is not None else None), 'cost_usd': cost, 'trade_count': len(relevant)}
        return {'wallet': wallet, 'holdings': holdings, **totals, 'note': 'PnL is unavailable if recorded units were transferred or mixed; follow/override decisions are shown per trade.', 'label': treasury.LABEL, 'attribution': ATTRIBUTION}
    except (httpx.HTTPError, KeyError, ValueError) as exc: raise HTTPException(502, 'Scoreboard data unavailable') from exc
