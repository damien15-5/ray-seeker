#!/usr/bin/env python3
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT.parent / '.env', override=False)
    load_dotenv(ROOT / '.env', override=False)
except ImportError:
    pass

from coingecko import SAFE, RUGME
from solana_treasury import resolve_mint

if __name__ == '__main__':
    for symbol, address in {**SAFE, 'RUGME': RUGME}.items():
        t0 = time.monotonic()
        entry = resolve_mint(address, symbol)
        elapsed = time.monotonic() - t0
        print(f"{symbol:6s} -> {entry['symbol']:7s} mint={entry['mint']} ({elapsed:.2f}s)")
    print('RUGME is the demo label for LIBRA; arbitrary tokens can be minted lazily.')
