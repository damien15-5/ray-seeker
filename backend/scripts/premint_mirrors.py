#!/usr/bin/env python3
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from coingecko import SAFE, RUGME
from solana_treasury import resolve_mint

if __name__ == '__main__':
    for symbol, address in {**SAFE, 'RUGME': RUGME}.items():
        print(symbol, resolve_mint(address, symbol)['mint'])
    print('RUGME is the demo label for LIBRA; arbitrary tokens can be minted lazily.')
