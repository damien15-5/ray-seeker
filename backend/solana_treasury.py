"""Real Devnet treasury operations with fast Confirmed-commitment SPL mirror auto-deployment.
No signing keys are ever persisted or logged by this module.
"""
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
from solders.message import Message
from solders.transaction import Transaction
from solders.system_program import (
    transfer,
    TransferParams,
    create_account,
    CreateAccountParams,
)
from solana.rpc.api import Client
from solana.rpc.commitment import Confirmed
from solana.rpc.types import TxOpts
from spl.token.constants import TOKEN_PROGRAM_ID, MINT_LEN
from spl.token.instructions import (
    create_idempotent_associated_token_account,
    get_associated_token_address,
    initialize_mint,
    InitializeMintParams,
    mint_to,
    MintToParams,
)

ROOT = Path(__file__).resolve().parent
_registry_lock = threading.Lock()
_mint_locks_guard = threading.Lock()
_mint_locks: dict[str, threading.Lock] = {}
LABEL = 'Devnet Mirror Mode · Live CoinGecko Pricing'


def registry_path() -> Path:
    return Path(os.getenv('MIRROR_REGISTRY_PATH', str(ROOT / 'mirror_registry.json')))


def devnet_rpc_url() -> str:
    return (
        os.getenv('SOLANA_RPC_URL', '').strip()
        or os.getenv('SOLANA_DEVNET_RPC', '').strip()
        or 'https://api.devnet.solana.com'
    )


def treasury_keypair() -> Keypair:
    secret = (
        os.getenv('TREASURY_SECRET_KEY', '').strip()
        or os.getenv('TREASURY_PRIVATE_KEY_BASE58', '').strip()
    )
    path = os.getenv('TREASURY_KEYPAIR_PATH', '').strip()
    if path:
        p = Path(path).expanduser().resolve()
        if p.is_relative_to(ROOT.parent.resolve()):
            raise ValueError('TREASURY_KEYPAIR_PATH must be outside the repository')
        secret = p.read_text().strip()
    if not secret:
        raise ValueError('Treasury key is not configured')
    return Keypair.from_bytes(bytes(json.loads(secret))) if secret.startswith('[') else Keypair.from_base58_string(secret)


def treasury_configured() -> bool:
    try:
        treasury_keypair()
        return True
    except Exception:
        return False


def rpc() -> Client:
    return Client(devnet_rpc_url(), commitment=Confirmed, timeout=20)


def db() -> sqlite3.Connection:
    con = sqlite3.connect(os.getenv('RAY_DB_PATH', str(ROOT / 'ray.sqlite3')), timeout=30)
    con.execute('CREATE TABLE IF NOT EXISTS claims (wallet TEXT PRIMARY KEY, claimed_at REAL NOT NULL)')
    con.execute(
        'CREATE TABLE IF NOT EXISTS trades '
        '(signature TEXT PRIMARY KEY, wallet TEXT, mint TEXT, address TEXT, amount REAL, cost_usd REAL, decision TEXT, created_at REAL, rec_address TEXT, rec_symbol TEXT, rec_price_usd REAL)'
    )
    con.execute(
        'CREATE TABLE IF NOT EXISTS pending '
        '(message_hash TEXT PRIMARY KEY, wallet TEXT, mint TEXT, address TEXT, amount REAL, cost_usd REAL, decision TEXT, created_at REAL, rec_address TEXT, rec_symbol TEXT, rec_price_usd REAL)'
    )
    for tbl in ('trades', 'pending'):
        cols = {row[1] for row in con.execute(f'PRAGMA table_info({tbl})').fetchall()}
        for col, typ in (('rec_address', 'TEXT'), ('rec_symbol', 'TEXT'), ('rec_price_usd', 'REAL')):
            if col not in cols:
                con.execute(f'ALTER TABLE {tbl} ADD COLUMN {col} {typ}')
    return con


def treasury_status() -> dict:
    key = treasury_keypair()
    client = rpc()
    balance_sol = client.get_balance(key.pubkey(), commitment=Confirmed).value / 1e9
    return {
        'address': str(key.pubkey()),
        'balance_sol': balance_sol,
        'faucet_drip_sol': float(os.getenv('FAUCET_DRIP_SOL', '0.20')),
        'network': 'devnet',
        'rpc_url': devnet_rpc_url(),
    }


def claim(wallet: str) -> dict:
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
    finally:
        con.close()

    client = rpc()
    blockhash = client.get_latest_blockhash(commitment=Confirmed).value.blockhash
    lamports = int(Decimal(os.getenv('FAUCET_DRIP_SOL', '0.20')) * Decimal(10**9))
    tx = Transaction.new_signed_with_payer(
        [transfer(TransferParams(from_pubkey=key.pubkey(), to_pubkey=destination, lamports=lamports))],
        key.pubkey(),
        [key],
        blockhash,
    )
    sig = client.send_transaction(tx, opts=TxOpts(skip_preflight=False, preflight_commitment=Confirmed)).value
    client.confirm_transaction(sig, commitment=Confirmed)
    return {
        'signature': str(sig),
        'treasury_balance_sol': client.get_balance(key.pubkey(), commitment=Confirmed).value / 1e9,
        'amount_sol': lamports / 1e9,
        'network': 'devnet',
    }


def registry() -> dict:
    p = registry_path()
    if not p.exists():
        return {}
    return json.loads(p.read_text())


def _save_registry(entries: dict):
    p = registry_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix('.tmp')
    tmp.write_text(json.dumps(entries, indent=2) + '\n')
    tmp.replace(p)


def _get_address_lock(address: str) -> threading.Lock:
    with _mint_locks_guard:
        lock = _mint_locks.get(address)
        if lock is None:
            lock = threading.Lock()
            _mint_locks[address] = lock
        return lock


def _create_mirror_mint_fast(client: Client, payer: Keypair, decimals: int = 6) -> Pubkey:
    """Create and initialize a Devnet SPL mint in one tx using Confirmed commitment (~2–5s)."""
    mint_kp = Keypair()
    rent = client.get_minimum_balance_for_rent_exemption(MINT_LEN, commitment=Confirmed).value
    blockhash = client.get_latest_blockhash(commitment=Confirmed).value.blockhash
    ixs = [
        create_account(
            CreateAccountParams(
                from_pubkey=payer.pubkey(),
                to_pubkey=mint_kp.pubkey(),
                lamports=rent,
                space=MINT_LEN,
                owner=TOKEN_PROGRAM_ID,
            )
        ),
        initialize_mint(
            InitializeMintParams(
                program_id=TOKEN_PROGRAM_ID,
                mint=mint_kp.pubkey(),
                decimals=decimals,
                mint_authority=payer.pubkey(),
                freeze_authority=None,
            )
        ),
    ]
    tx = Transaction.new_signed_with_payer(ixs, payer.pubkey(), [payer, mint_kp], blockhash)
    sig = client.send_transaction(tx, opts=TxOpts(skip_preflight=False, preflight_commitment=Confirmed)).value
    client.confirm_transaction(sig, commitment=Confirmed)
    return mint_kp.pubkey()


def _format_mirror(address: str, entry: dict) -> dict:
    mint = entry['mint']
    symbol = entry['symbol']
    return {
        'mainnet_address': entry.get('mainnet_address') or address,
        'devnet_mint': mint,
        'symbol': symbol,
        'name': entry.get('name') or symbol,
        'decimals': entry.get('decimals', 6),
        'created_at': entry.get('created_at'),
        'explorer_url': f'https://explorer.solana.com/address/{mint}?cluster=devnet',
    }


def get_mirror(address: str) -> dict | None:
    with _registry_lock:
        entry = registry().get(address)
    if not entry:
        return None
    return _format_mirror(address, entry)


def list_mirrors() -> list[dict]:
    with _registry_lock:
        entries = registry()
    mirrors = [_format_mirror(address, entry) for address, entry in entries.items()]
    mirrors.sort(key=lambda item: item.get('created_at') or 0, reverse=True)
    return mirrors


def resolve_mint(address: str, symbol: str | None, name: str | None = None) -> dict:
    # Fast path: already pre-minted or cached
    with _registry_lock:
        entries = registry()
        if address in entries:
            return entries[address]

    # Per-address lock so simultaneous first-time buys of the same CA never double-deploy
    with _get_address_lock(address):
        with _registry_lock:
            entries = registry()
            if address in entries:
                return entries[address]

        key = treasury_keypair()
        client = rpc()
        mint_pubkey = _create_mirror_mint_fast(client, key, decimals=6)
        clean_symbol = (symbol or address[:6]).strip() or address[:6]
        clean_name = (name.strip() if isinstance(name, str) else name) or symbol or address[:6]
        entry = {
            'mint': str(mint_pubkey),
            'symbol': clean_symbol if clean_symbol.startswith('d') else 'd' + clean_symbol,
            'name': clean_name,
            'mainnet_address': address,
            'decimals': 6,
            'created_at': time.time(),
        }
        with _registry_lock:
            entries = registry()
            entries[address] = entry
            _save_registry(entries)
        return entry


def premint_universe(symbols_to_addresses: dict[str, str]) -> dict:
    """Pre-mint core demo Devnet SPL mirrors so trades build instantaneously."""
    results = {}
    for symbol, address in symbols_to_addresses.items():
        results[symbol] = resolve_mint(address, symbol)
    return results


def build_transaction(wallet: str, mint: str, key: Keypair, blockhash, lamports: int, units: int) -> str:
    user = Pubkey.from_string(wallet)
    mint_pk = Pubkey.from_string(mint)
    ata = get_associated_token_address(user, mint_pk)
    instructions = [
        transfer(TransferParams(from_pubkey=user, to_pubkey=key.pubkey(), lamports=lamports)),
        create_idempotent_associated_token_account(user, user, mint_pk, TOKEN_PROGRAM_ID),
        mint_to(
            MintToParams(
                program_id=TOKEN_PROGRAM_ID,
                mint=mint_pk,
                dest=ata,
                mint_authority=key.pubkey(),
                amount=units,
                signers=[],
            )
        ),
    ]
    message = Message.new_with_blockhash(instructions, user, blockhash)
    tx = Transaction.new_unsigned(message)
    tx.partial_sign([key], blockhash)
    return base64.b64encode(bytes(tx)).decode()


def quote_units(sol_amount: float, sol_price: float, token_price: float, decimals: int) -> tuple[int, int]:
    lamports = int((Decimal(str(sol_amount)) * Decimal(10**9)).to_integral_value(rounding=ROUND_DOWN))
    units = int(
        (
            Decimal(lamports)
            / Decimal(10**9)
            * Decimal(str(sol_price))
            / Decimal(str(token_price))
            * Decimal(10**decimals)
        ).to_integral_value(rounding=ROUND_DOWN)
    )
    if lamports <= 0 or units <= 0 or units > 2**64 - 1:
        raise ValueError('Trade amount is outside supported range')
    return lamports, units
