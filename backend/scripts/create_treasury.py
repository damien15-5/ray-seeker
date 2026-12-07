#!/usr/bin/env python3
import argparse
import json
import os
from pathlib import Path
from solders.keypair import Keypair

parser = argparse.ArgumentParser(description='Create a new treasury keypair outside the repository')
parser.add_argument('path', help='New keypair file path outside the repository')
args = parser.parse_args()
path = Path(args.path).expanduser().resolve()
if path.is_relative_to(Path(__file__).resolve().parents[2]): parser.error('Path must be outside the repository')
key = Keypair()
fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
with os.fdopen(fd, 'w') as f: json.dump(list(bytes(key)), f)
print(key.pubkey())
