import base64
import os
import sys
import time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import httpx
import pytest
import respx
from fastapi.testclient import TestClient
from solders.hash import Hash
from solders.keypair import Keypair
from solders.transaction import Transaction
from coingecko import extract_address, evaluate_risk, Market, JUP
import solana_treasury as treasury
from main import app

def test_extract():
    assert extract_address('Check ' + JUP + '!') == JUP
    assert extract_address('no address 0OIl') is None

def test_risk():
    token = {'gt_score': 80, 'top_10_holder_pct': 40, 'liquidity_usd': 200000, 'mint_authority_active': False}
    assert evaluate_risk(token, {})['verdict'] == 'SAFE'
    assert evaluate_risk({**token, 'gt_score': 69}, {})['verdict'] == 'CAUTION'
    assert evaluate_risk({**token, 'gt_score': 44}, {})['verdict'] == 'HIGH_RISK'
    assert 'GT Score unavailable' in evaluate_risk({}, {})['flags']

def test_build_transaction():
    user, key, mint = Keypair(), Keypair(), Keypair()
    tx = Transaction.from_bytes(base64.b64decode(treasury.build_transaction(str(user.pubkey()), str(mint.pubkey()), key, Hash.new_unique(), 50000000, 123456)))
    assert len(tx.message.instructions) == 3
    programs = [str(tx.message.account_keys[i.program_id_index]) for i in tx.message.instructions]
    assert programs == ['11111111111111111111111111111111', 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', str(treasury.TOKEN_PROGRAM_ID)]
    assert tx.message.instructions[1].data == bytes([1])
    assert tx.message.instructions[2].data[0] == 7
    assert tx.signatures[1].verify(key.pubkey(), bytes(tx.message))

def test_faucet_limit(tmp_path, monkeypatch):
    monkeypatch.setenv('RAY_DB_PATH', str(tmp_path / 'test.sqlite'))
    key = Keypair(); wallet = str(Keypair().pubkey())
    monkeypatch.setattr(treasury, 'treasury_keypair', lambda: key)
    con = treasury.db(); con.execute('INSERT INTO claims VALUES (?,?)', (wallet, time.time())); con.commit(); con.close()
    with pytest.raises(PermissionError): treasury.claim(wallet)

@pytest.mark.anyio
async def test_counter_pick():
    market = Market()
    with respx.mock:
        route = respx.get(url__regex=r'.*/tokens/multi/.*').mock(return_value=httpx.Response(200, json={'data': [{'attributes': {'address': JUP, 'price_usd': '0.2'}}]}))
        result = await market.counter_pick('different')
        assert result['symbol'] == 'JUP' and route.called

@pytest.fixture
def anyio_backend(): return 'asyncio'

def test_routes(monkeypatch):
    client = TestClient(app)
    assert client.get('/health').json()['status'] == 'ok'
    assert client.post('/check', json={'text': 'nothing'}).status_code == 422
    assert client.get('/prices?addresses=bad').status_code == 422
    async def token(address): return {'address': address, 'gt_score': 80, 'top_10_holder_pct': 10, 'liquidity_usd': 200000, 'mint_authority_active': None, 'freeze_authority_active': None, 'data_source': ['mock']}
    async def authority(address): return False, False
    async def pick(*args): return None
    monkeypatch.setattr('main.market.token', token); monkeypatch.setattr('main.mint_authorities', authority); monkeypatch.setattr('main.market.counter_pick', pick)
    response = client.post('/check', json={'text': JUP})
    assert response.status_code == 200 and response.json()['verdict'] == 'SAFE'
