#!/usr/bin/env python3
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from coingecko import SAFE
from solana_treasury import resolve_mint

if __name__ == '__main__':
    for symbol, address in SAFE.items():
        print(symbol, resolve_mint(address, symbol)['mint'])
    print('Set NVDAX_MINT and TSLAX_MINT to verified mainnet addresses; arbitrary tokens can be minted lazily.')
