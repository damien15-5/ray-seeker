"""Real Devnet treasury operations. No signing keys are persisted by this module."""
import base64
import json
import os
import sqlite3
import threading
import time
from decimal import Decimal, ROUND_DOWN
from pathlib import Path
from solders.keypair import Keypair
from solders.pubkey import Pubkey
from solders.hash import Hash
from solders.message import Message
from solders.transaction import Transaction
from solders.system_program import transfer, TransferParams
from solana.rpc.api import Client
from spl.token.constants import TOKEN_PROGRAM_ID
from spl.token.instructions import create_idempotent_associated_token_account, mint_to, MintToParams
from spl.token.client import Token

ROOT = Path(__file__).resolve().parent
REGISTRY_PATH = Path(os.getenv('MIRROR_REGISTRY_PATH', str(ROOT / 'mirror_registry.json')))
_registry_lock = threading.Lock()
LABEL = 'Devnet Mirror Mode · Live CoinGecko Pricing'

def treasury_keypair():
    secret = os.getenv('TREASURY_SECRET_KEY', '').strip()
    path = os.getenv('TREASURY_KEYPAIR_PATH', '').strip()
    if path:
        p = Path(path).expanduser().resolve()
        if p.is_relative_to(ROOT.parent.resolve()): raise ValueError('TREASURY_KEYPAIR_PATH must be outside the repository')
        secret = p.read_text().strip()
    if not secret: raise ValueError('Treasury key is not configured')
    return Keypair.from_bytes(bytes(json.loads(secret))) if secret.startswith('[') else Keypair.from_base58_string(secret)

def rpc(): return Client(os.getenv('SOLANA_RPC_URL', 'https://api.devnet.solana.com'), timeout=20)
def db():
    con = sqlite3.connect(os.getenv('RAY_DB_PATH', str(ROOT / 'ray.sqlite3')), timeout=30)
    con.execute('CREATE TABLE IF NOT EXISTS claims (wallet TEXT PRIMARY KEY, claimed_at REAL NOT NULL)')
    con.execute('CREATE TABLE IF NOT EXISTS trades (signature TEXT PRIMARY KEY, wallet TEXT, mint TEXT, address TEXT, amount REAL, cost_usd REAL, decision TEXT, created_at REAL)')
    return con

def treasury_status():
    key = treasury_keypair()
    return {'address': str(key.pubkey()), 'balance_sol': rpc().get_balance(key.pubkey()).value / 1e9, 'network': 'devnet'}

def claim(wallet):
    destination = Pubkey.from_string(wallet)
    key = treasury_keypair()
    con = db()
    try:
        con.execute('BEGIN IMMEDIATE')
        row = con.execute('SELECT claimed_at FROM claims WHERE wallet=?', (wallet,)).fetchone()
        if row and time.time() - row[0] < 86400:
            con.rollback()
            raise PermissionError('One faucet claim per wallet per 24 hours')
        # Reserve before submission: if RPC outcome is ambiguous, never risk a duplicate payment.
        con.execute('INSERT OR REPLACE INTO claims VALUES (?, ?)', (wallet, time.time()))
        con.commit()
    finally: con.close()
    client = rpc()
    blockhash = client.get_latest_blockhash().value.blockhash
    lamports = int(Decimal(os.getenv('FAUCET_DRIP_SOL', '0.20')) * Decimal(10**9))
    tx = Transaction.new_signed_with_payer([transfer(TransferParams(from_pubkey=key.pubkey(), to_pubkey=destination, lamports=lamports))], key.pubkey(), [key], blockhash)
    sig = client.send_transaction(tx).value
    client.confirm_transaction(sig)
    return {'signature': str(sig), 'treasury_balance_sol': client.get_balance(key.pubkey()).value / 1e9, 'amount_sol': lamports / 1e9, 'network': 'devnet'}

def registry():
    if not REGISTRY_PATH.exists(): return {}
    return json.loads(REGISTRY_PATH.read_text())

def resolve_mint(address, symbol):
    with _registry_lock:
        entries = registry()
        if address in entries: return entries[address]
        key = treasury_keypair()
        token = Token.create_mint(rpc(), key, key.pubkey(), 6, TOKEN_PROGRAM_ID)
        entry = {'mint': str(token.pubkey), 'symbol': 'd' + (symbol or address[:6]), 'decimals': 6}
        entries[address] = entry
        REGISTRY_PATH.parent.mkdir(parents=True, exist_ok=True)
        tmp = REGISTRY_PATH.with_suffix('.tmp')
        tmp.write_text(json.dumps(entries, indent=2) + '\n')
        tmp.replace(REGISTRY_PATH)
        return entry

def build_transaction(wallet, mint, key, blockhash, lamports, units):
    user = Pubkey.from_string(wallet)
    mint = Pubkey.from_string(mint)
    instructions = [
        transfer(TransferParams(from_pubkey=user, to_pubkey=key.pubkey(), lamports=lamports)),
        create_idempotent_associated_token_account(user, user, mint, TOKEN_PROGRAM_ID),
        mint_to(MintToParams(program_id=TOKEN_PROGRAM_ID, mint=mint, dest=__import__('spl.token.instructions', fromlist=['get_associated_token_address']).get_associated_token_address(user, mint), mint_authority=key.pubkey(), amount=units, signers=[])),
    ]
    message = Message.new_with_blockhash(instructions, user, blockhash)
    tx = Transaction.new_unsigned(message)
    tx.partial_sign([key], blockhash)
    return base64.b64encode(bytes(tx)).decode()

def quote_units(sol_amount, sol_price, token_price, decimals):
    lamports = int((Decimal(str(sol_amount)) * Decimal(10**9)).to_integral_value(rounding=ROUND_DOWN))
    units = int((Decimal(lamports) / Decimal(10**9) * Decimal(str(sol_price)) / Decimal(str(token_price)) * Decimal(10**decimals)).to_integral_value(rounding=ROUND_DOWN))
    if lamports <= 0 or units <= 0 or units > 2**64 - 1: raise ValueError('Trade amount is outside supported range')
    return lamports, units
