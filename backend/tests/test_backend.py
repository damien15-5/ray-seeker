import asyncio
import base64
import hashlib
import json
import os
import sys
import time
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ['DISABLE_BACKGROUND_REFRESH'] = '1'

import httpx
import pytest
import respx
from fastapi.testclient import TestClient
from solders.hash import Hash
from solders.keypair import Keypair
from solders.transaction import Transaction

from coingecko import extract_address, evaluate_risk, Market, JUP, SOL, RUGME
import llm_roast
import solana_treasury as treasury
import main as main_mod
from main import app


@pytest.fixture
def anyio_backend():
    return 'asyncio'


@pytest.fixture(autouse=True)
def _reset_ip_hits():
    main_mod._ip_hits.clear()
    yield
    main_mod._ip_hits.clear()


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
    tx = Transaction.from_bytes(
        base64.b64decode(
            treasury.build_transaction(str(user.pubkey()), str(mint.pubkey()), key, Hash.new_unique(), 50000000, 123456)
        )
    )
    assert len(tx.message.instructions) == 3
    programs = [str(tx.message.account_keys[i.program_id_index]) for i in tx.message.instructions]
    assert programs == [
        '11111111111111111111111111111111',
        'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
        str(treasury.TOKEN_PROGRAM_ID),
    ]
    assert tx.message.instructions[1].data == bytes([1])
    assert tx.message.instructions[2].data[0] == 7
    assert tx.signatures[1].verify(key.pubkey(), bytes(tx.message))


def test_faucet_limit(tmp_path, monkeypatch):
    monkeypatch.setenv('RAY_DB_PATH', str(tmp_path / 'test.sqlite'))
    key = Keypair()
    wallet = str(Keypair().pubkey())
    monkeypatch.setattr(treasury, 'treasury_keypair', lambda: key)
    con = treasury.db()
    con.execute('INSERT INTO claims VALUES (?,?)', (wallet, time.time()))
    con.commit()
    con.close()
    with pytest.raises(PermissionError):
        treasury.claim(wallet)


def test_fast_mirror_auto_deploy_and_cache(tmp_path, monkeypatch):
    monkeypatch.setenv('MIRROR_REGISTRY_PATH', str(tmp_path / 'mirror_registry.json'))
    payer = Keypair()
    fake_mint = Keypair().pubkey()
    calls = {'count': 0}

    def fake_create(client, key, decimals=6):
        calls['count'] += 1
        return fake_mint

    monkeypatch.setattr(treasury, 'treasury_keypair', lambda: payer)
    monkeypatch.setattr(treasury, 'rpc', lambda: SimpleNamespace())
    monkeypatch.setattr(treasury, '_create_mirror_mint_fast', fake_create)

    first = treasury.resolve_mint(JUP, 'JUP')
    second = treasury.resolve_mint(JUP, 'JUP')
    assert first['mint'] == str(fake_mint)
    assert first['symbol'] == 'dJUP'
    assert second == first
    assert calls['count'] == 1  # Cached on disk, never double-minted


@pytest.mark.anyio
async def test_counter_pick_includes_24h_change():
    market = Market()
    with respx.mock:
        route = respx.get(url__regex=r'.*/tokens/multi/.*').mock(
            return_value=httpx.Response(
                200,
                json={
                    'data': [
                        {
                            'attributes': {
                                'address': JUP,
                                'name': 'Jupiter',
                                'price_usd': '0.52',
                                'gt_score': 94,
                                'total_reserve_in_usd': '5000000',
                                'price_change_percentage': {'h24': '6.4'},
                            }
                        }
                    ]
                },
            )
        )
        result = await market.counter_pick('different')
        assert route.called
        assert result['symbol'] == 'JUP'
        assert result['price_change_24h_pct'] == 6.4
        assert result['gt_score'] == 94.0


@pytest.mark.anyio
async def test_single_flight_deduplication_and_stale_fallback():
    market = Market()
    url = 'https://api.geckoterminal.com/api/v2/networks/solana/tokens/test'
    with respx.mock:
        route = respx.get(url).mock(return_value=httpx.Response(200, json={'ok': True}))
        results = await asyncio.gather(*[market.get(url) for _ in range(10)])
        assert all(r == {'ok': True} for r in results)
        assert route.call_count == 1

        # Expire fresh window but keep stale window valid, then simulate upstream 429
        key = (url, ())
        _, stale_until, data = market.cache[key]
        market.cache[key] = (time.monotonic() - 1, stale_until, data)
        respx.get(url).mock(return_value=httpx.Response(429))
        fallback_result = await market.get(url)
        assert fallback_result == {'ok': True}


@pytest.mark.anyio
async def test_universe_refresher():
    market = Market()
    with respx.mock:
        respx.get(url__regex=r'.*/tokens/multi/.*').mock(
            return_value=httpx.Response(
                200,
                json={
                    'data': [
                        {
                            'attributes': {
                                'address': JUP,
                                'name': 'Jupiter',
                                'symbol': 'JUP',
                                'price_usd': '0.85',
                                'total_reserve_in_usd': '10000000',
                                'gt_score': 91,
                                'price_change_percentage': {'h24': '3.2'},
                            }
                        }
                    ]
                },
            )
        )
        respx.get(url__regex=r'.*/simple/networks/solana/token_price/.*').mock(
            return_value=httpx.Response(
                200, json={'data': {'attributes': {'token_prices': {SOL: '150.0', JUP: '0.85'}}}}
            )
        )
        snap = await market.refresh_universe()
        assert snap['refresh_count'] == 1
        assert snap['last_refreshed_at'] is not None
        jup_entry = next(t for t in snap['tokens'] if t['address'] == JUP)
        assert jup_entry['price_usd'] == 0.85
        assert jup_entry['price_change_24h_pct'] == 3.2


@pytest.mark.anyio
async def test_llm_deepseek_and_openai_compat_routing(monkeypatch):
    verdict = {'verdict': 'HIGH_RISK', 'flags': ['Top 10 wallets hold 84.0%']}
    pick = {'symbol': 'JUP'}

    # Clear all keys -> deterministic fallback
    for var in ('DEEPSEEK_API_KEY', 'OPENAI_COMPAT_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY'):
        monkeypatch.delenv(var, raising=False)
    assert llm_roast.active_llm_provider() == 'deterministic_fallback'
    fb = await llm_roast.roast(verdict, pick, {'symbol': 'RUGME'})
    assert 'HIGH_RISK' in fb and 'JUP' in fb

    # Plug in DeepSeek official key -> calls DeepSeek endpoint
    monkeypatch.setenv('DEEPSEEK_API_KEY', 'sk-test-deepseek')
    assert 'deepseek' in llm_roast.active_llm_provider()
    with respx.mock:
        route = respx.post('https://api.deepseek.com/v1/chat/completions').mock(
            return_value=httpx.Response(
                200, json={'choices': [{'message': {'content': 'DeepSeek says stay away. Buy JUP instead.'}}]}
            )
        )
        out = await llm_roast.roast(verdict, pick, {'symbol': 'RUGME'})
        assert route.called
        assert out == 'DeepSeek says stay away. Buy JUP instead.'

    # Fallback to OpenAI-compatible (e.g. OpenRouter free DeepSeek) when DeepSeek fails
    monkeypatch.setenv('OPENAI_COMPAT_API_KEY', 'sk-or-test')
    monkeypatch.setenv('OPENAI_COMPAT_BASE_URL', 'https://openrouter.ai/api/v1')
    with respx.mock:
        respx.post('https://api.deepseek.com/v1/chat/completions').mock(return_value=httpx.Response(500))
        or_route = respx.post('https://openrouter.ai/api/v1/chat/completions').mock(
            return_value=httpx.Response(
                200, json={'choices': [{'message': {'content': 'OpenRouter DeepSeek roast. Pick JUP.'}}]}
            )
        )
        out2 = await llm_roast.roast(verdict, pick, {'symbol': 'RUGME'})
        assert or_route.called
        assert out2 == 'OpenRouter DeepSeek roast. Pick JUP.'


def test_coingecko_analyst_tier(monkeypatch):
    market = Market()
    monkeypatch.setenv('COINGECKO_API_KEY', 'CG-test-key')
    monkeypatch.setenv('COINGECKO_API_TIER', 'analyst')
    base, headers, source = market.endpoint()
    assert base == 'https://pro-api.coingecko.com/api/v3/onchain'
    assert headers == {'x-cg-pro-api-key': 'CG-test-key'}
    assert 'Analyst' in source


def test_routes_and_health(monkeypatch):
    client = TestClient(app)
    health = client.get('/health').json()
    assert health['status'] == 'ok'
    assert 'coingecko' in health and 'llm_provider' in health and 'universe' in health
    assert client.post('/check', json={'text': 'nothing'}).status_code == 422
    assert client.get('/prices?addresses=bad').status_code == 422

    async def token(address):
        return {
            'address': address,
            'symbol': 'JUP',
            'gt_score': 80,
            'top_10_holder_pct': 10,
            'liquidity_usd': 200000,
            'mint_authority_active': None,
            'freeze_authority_active': None,
            'data_source': ['mock'],
        }

    async def authority(address):
        return False, False

    async def pick(*args):
        return None

    monkeypatch.setattr('main.market.token', token)
    monkeypatch.setattr('main.mint_authorities', authority)
    monkeypatch.setattr('main.market.counter_pick', pick)
    response = client.post('/check', json={'text': JUP})
    assert response.status_code == 200 and response.json()['verdict'] == 'SAFE'


def test_trade_build_confirm_and_scoreboard(tmp_path, monkeypatch):
    monkeypatch.setenv('RAY_DB_PATH', str(tmp_path / 'trades.sqlite'))
    wallet, key, mint = Keypair(), Keypair(), Keypair()

    async def token(address):
        return {'symbol': 'JUP'}

    async def prices(addresses):
        return {SOL: 100.0, JUP: 1.0}

    monkeypatch.setattr('main.market.token', token)
    monkeypatch.setattr('main.market.prices', prices)
    monkeypatch.setattr(
        treasury,
        'resolve_mint',
        lambda address, symbol: {'mint': str(mint.pubkey()), 'symbol': 'dJUP', 'decimals': 6},
    )
    monkeypatch.setattr(treasury, 'treasury_keypair', lambda: key)
    monkeypatch.setattr(
        treasury,
        'rpc',
        lambda: SimpleNamespace(
            get_latest_blockhash=lambda commitment=None: SimpleNamespace(value=SimpleNamespace(blockhash=Hash.new_unique()))
        ),
    )

    client = TestClient(app)
    r = client.post(
        '/trade/build',
        json={'wallet': str(wallet.pubkey()), 'address': JUP, 'decision': 'follow', 'sol_amount': 0.05},
    )
    assert r.status_code == 200
    body = r.json()
    assert body['token_amount'] == 5.0
    assert 'build_ms' in body

    # Simulate user signing via MWA and confirming on Devnet
    tx = Transaction.from_bytes(base64.b64decode(body['transaction']))
    tx.partial_sign([wallet], tx.message.recent_blockhash)
    sig_str = str(tx.signatures[0])
    signed_b64 = base64.b64encode(bytes(tx)).decode()

    with respx.mock:
        respx.post(treasury.devnet_rpc_url()).mock(
            side_effect=[
                httpx.Response(200, json={'result': {'meta': {'err': None}, 'transaction': [signed_b64, 'base64']}}),
                httpx.Response(
                    200,
                    json={
                        'result': {
                            'value': [
                                {
                                    'account': {
                                        'data': {
                                            'parsed': {
                                                'info': {
                                                    'mint': str(mint.pubkey()),
                                                    'tokenAmount': {'uiAmountString': '5.0'},
                                                }
                                            }
                                        }
                                    }
                                }
                            ]
                        }
                    },
                ),
            ]
        )
        confirm_r = client.post('/trade/confirm', json={'wallet': str(wallet.pubkey()), 'signature': sig_str})
        assert confirm_r.status_code == 200 and confirm_r.json()['recorded'] is True

        # Now JUP doubles to $2.00 -> +100% ROI for Ray, None for You (0 override trades)
        async def higher_prices(addresses):
            return {JUP: 2.0}

        monkeypatch.setattr('main.market.prices', higher_prices)
        sb = client.get(f'/scoreboard?wallet={wallet.pubkey()}').json()
        assert sb['ray']['trade_count'] == 1
        assert sb['ray']['pnl_usd'] == pytest.approx(5.0)
        assert sb['ray']['roi_pct'] == pytest.approx(100.0)
        assert sb['you']['trade_count'] == 0
        assert sb['you']['pnl_usd'] is None


@pytest.mark.anyio
async def test_public_info_and_pools(monkeypatch):
    monkeypatch.delenv('COINGECKO_API_KEY', raising=False)
    monkeypatch.delenv('COINGECKO_API_TIER', raising=False)
    market = Market()
    prefix = f'https://api.geckoterminal.com/api/v2/networks/solana/tokens/{JUP}'
    with respx.mock:
        respx.get(prefix).mock(
            return_value=httpx.Response(
                200, json={'data': {'attributes': {'symbol': 'JUP', 'price_usd': '1', 'total_reserve_in_usd': '123456'}}}
            )
        )
        respx.get(prefix + '/info').mock(
            return_value=httpx.Response(
                200,
                json={
                    'data': {
                        'attributes': {
                            'gt_score': 89.5,
                            'holders': {'distribution_percentage': {'top_10': '64.6'}},
                            'mint_authority': 'no',
                            'freeze_authority': 'yes',
                        }
                    }
                },
            )
        )
        respx.get(prefix + '/pools').mock(
            return_value=httpx.Response(
                200,
                json={'data': [{'attributes': {'address': 'pool', 'reserve_in_usd': '123', 'price_change_percentage': {'h24': '-1'}}}]},
            )
        )
        result = await market.token(JUP)
    assert result['gt_score'] == 89.5 and result['top_10_holder_pct'] == 64.6
    assert result['mint_authority_active'] is False and result['freeze_authority_active'] is True
    assert result['pools'][0]['reserve_usd'] == 123
    assert evaluate_risk(result, {})['verdict'] == 'CAUTION'


@pytest.mark.anyio
async def test_missing_info_is_not_fabricated(monkeypatch):
    monkeypatch.delenv('COINGECKO_API_KEY', raising=False)
    monkeypatch.delenv('COINGECKO_API_TIER', raising=False)
    market = Market()
    prefix = f'https://api.geckoterminal.com/api/v2/networks/solana/tokens/{JUP}'
    with respx.mock:
        respx.get(prefix).mock(return_value=httpx.Response(200, json={'data': {'attributes': {}}}))
        respx.get(prefix + '/info').mock(return_value=httpx.Response(404))
        respx.get(prefix + '/pools').mock(return_value=httpx.Response(404))
        result = await market.token(JUP)
    assert result['gt_score'] is None and result['top_10_holder_pct'] is None
    assert result['mint_authority_active'] is None and result['pools'] == []


def test_demo_scenarios():
    data = TestClient(app).get('/demo/scenarios').json()
    assert {item['id'] for item in data['scenarios']} == {'JUP', 'RUGME', 'NVDAX', 'TSLAX'}
    assert next(item for item in data['scenarios'] if item['id'] == 'RUGME')['name'] == 'LIBRA'


def test_ip_rate_limiter(monkeypatch):
    monkeypatch.setenv('API_RATE_LIMIT_RPM', '2')
    client = TestClient(app)
    assert client.get('/demo/scenarios').status_code == 200
    assert client.get('/demo/scenarios').status_code == 200
    assert client.get('/demo/scenarios').status_code == 429


def test_mirror_registry_backwards_compat_and_helpers(tmp_path, monkeypatch):
    reg_path = tmp_path / 'mirror_registry.json'
    monkeypatch.setenv('MIRROR_REGISTRY_PATH', str(reg_path))
    legacy_mint = str(Keypair().pubkey())
    null_ts_mint = str(Keypair().pubkey())
    reg_path.write_text(
        json.dumps(
            {
                JUP: {
                    'mint': legacy_mint,
                    'symbol': 'dJUP',
                    'decimals': 6,
                    'created_at': 100.0,
                },
                RUGME: {
                    'mint': null_ts_mint,
                    'symbol': 'dRUGME',
                    'decimals': 6,
                    'created_at': None,
                },
            }
        )
    )

    assert treasury.get_mirror(SOL) is None
    jup_mirror = treasury.get_mirror(JUP)
    assert jup_mirror == {
        'mainnet_address': JUP,
        'devnet_mint': legacy_mint,
        'symbol': 'dJUP',
        'name': 'dJUP',
        'decimals': 6,
        'created_at': 100.0,
        'explorer_url': f'https://explorer.solana.com/address/{legacy_mint}?cluster=devnet',
    }

    payer = Keypair()
    new_mint = Keypair().pubkey()
    monkeypatch.setattr(treasury, 'treasury_keypair', lambda: payer)
    monkeypatch.setattr(treasury, 'rpc', lambda: SimpleNamespace())
    monkeypatch.setattr(treasury, '_create_mirror_mint_fast', lambda client, key, decimals=6: new_mint)

    entry = treasury.resolve_mint(SOL, 'SOL', name='Wrapped SOL')
    assert entry['name'] == 'Wrapped SOL'
    assert entry['mainnet_address'] == SOL
    assert entry['symbol'] == 'dSOL'

    saved = json.loads(reg_path.read_text())
    assert saved[SOL]['name'] == 'Wrapped SOL'
    assert saved[SOL]['mainnet_address'] == SOL

    mirrors = treasury.list_mirrors()
    assert [m['mainnet_address'] for m in mirrors] == [SOL, JUP, RUGME]
    assert mirrors[0]['name'] == 'Wrapped SOL'
    assert mirrors[2]['created_at'] is None


def test_mirrors_get_and_resolve_endpoints(tmp_path, monkeypatch):
    reg_path = tmp_path / 'mirror_registry.json'
    monkeypatch.setenv('MIRROR_REGISTRY_PATH', str(reg_path))
    payer = Keypair()
    mint_jup = Keypair().pubkey()
    mint_unknown = Keypair().pubkey()
    created_mints = [mint_jup, mint_unknown]
    deploy_calls = {'count': 0}

    def fake_create(client, key, decimals=6):
        idx = deploy_calls['count']
        deploy_calls['count'] += 1
        return created_mints[idx]

    monkeypatch.setattr(treasury, 'treasury_keypair', lambda: payer)
    monkeypatch.setattr(treasury, 'rpc', lambda: SimpleNamespace())
    monkeypatch.setattr(treasury, '_create_mirror_mint_fast', fake_create)
    monkeypatch.setattr(
        main_mod.market,
        'universe_data',
        {
            JUP: {
                'name': 'Jupiter',
                'price_usd': 0.85,
                'price_change_24h_pct': 4.5,
                'gt_score': 91.0,
            }
        },
    )
    monkeypatch.setattr(main_mod.market, 'universe_prices', {RUGME: 0.0012})

    client = TestClient(app)

    empty_resp = client.get('/mirrors')
    assert empty_resp.status_code == 200
    assert empty_resp.json()['count'] == 0
    assert empty_resp.json()['mirrors'] == []
    assert empty_resp.json()['label'] == treasury.LABEL

    async def mock_token(address):
        if address == JUP:
            return {'address': address, 'symbol': 'JUP', 'name': 'Jupiter', 'price_usd': 0.85}
        raise httpx.HTTPStatusError('not found', request=None, response=None)

    monkeypatch.setattr('main.market.token', mock_token)

    assert client.post('/mirrors/resolve', json={'text': 'no address'}).status_code == 422
    assert client.post('/mirrors/resolve', json={'text': '0OIl' * 10}).status_code == 422

    first = client.post('/mirrors/resolve', json={'text': JUP})
    assert first.status_code == 200
    first_body = first.json()
    assert first_body['status'] == 'deployed'
    assert first_body['mainnet_address'] == JUP
    assert first_body['devnet_mint'] == str(mint_jup)
    assert first_body['symbol'] == 'dJUP'
    assert first_body['name'] == 'Jupiter'
    assert first_body['decimals'] == 6
    assert first_body['price_usd'] == 0.85
    assert isinstance(first_body['deploy_ms'], int)
    assert first_body['explorer_url'] == f'https://explorer.solana.com/address/{mint_jup}?cluster=devnet'
    assert first_body['label'] == treasury.LABEL
    assert deploy_calls['count'] == 1

    # Second call returns 'existing' without re-creating the mint
    second = client.post('/mirrors/resolve', json={'address': JUP})
    assert second.status_code == 200
    second_body = second.json()
    assert second_body['status'] == 'existing'
    assert second_body['devnet_mint'] == str(mint_jup)
    assert deploy_calls['count'] == 1

    # Unknown / brand-new mint where CoinGecko fails still auto-deploys
    unknown = client.post('/mirrors/resolve', json={'text': RUGME})
    assert unknown.status_code == 200
    unknown_body = unknown.json()
    assert unknown_body['status'] == 'deployed'
    assert unknown_body['mainnet_address'] == RUGME
    assert unknown_body['devnet_mint'] == str(mint_unknown)
    assert unknown_body['symbol'] == 'd' + RUGME[:6]
    assert unknown_body['price_usd'] is None
    assert deploy_calls['count'] == 2

    # GET /mirrors returns newest first with universe_data / universe_prices enrichment
    listed = client.get('/mirrors')
    assert listed.status_code == 200
    listed_body = listed.json()
    assert listed_body['count'] == 2
    assert [m['mainnet_address'] for m in listed_body['mirrors']] == [RUGME, JUP]
    assert listed_body['mirrors'][0]['price_usd'] == 0.0012
    assert listed_body['mirrors'][1]['price_usd'] == 0.85
    assert listed_body['mirrors'][1]['price_change_24h_pct'] == 4.5
    assert listed_body['mirrors'][1]['gt_score'] == 91.0

    # Legacy entry without 'name' falls back to universe_data name in GET /mirrors
    reg_data = json.loads(reg_path.read_text())
    reg_data[JUP].pop('name', None)
    reg_path.write_text(json.dumps(reg_data))
    legacy_listed = client.get('/mirrors').json()
    jup_item = next(m for m in legacy_listed['mirrors'] if m['mainnet_address'] == JUP)
    assert jup_item['name'] == 'Jupiter'

    # Treasury failure during new deployment returns 503
    monkeypatch.setattr(treasury, 'resolve_mint', lambda *a, **kw: (_ for _ in ()).throw(ValueError('no key')))
    assert client.post('/mirrors/resolve', json={'text': SOL}).status_code == 503


def test_check_includes_mirror_metadata(tmp_path, monkeypatch):
    reg_path = tmp_path / 'mirror_registry.json'
    monkeypatch.setenv('MIRROR_REGISTRY_PATH', str(reg_path))

    async def token(address):
        return {
            'address': address,
            'symbol': 'JUP',
            'name': 'Jupiter',
            'gt_score': 80,
            'top_10_holder_pct': 10,
            'liquidity_usd': 200000,
            'mint_authority_active': False,
            'freeze_authority_active': False,
            'data_source': ['mock'],
        }

    async def authority(address):
        return False, False

    async def pick(*args):
        return None

    monkeypatch.setattr('main.market.token', token)
    monkeypatch.setattr('main.mint_authorities', authority)
    monkeypatch.setattr('main.market.counter_pick', pick)

    client = TestClient(app)
    before = client.post('/check', json={'text': JUP})
    assert before.status_code == 200
    assert before.json()['mirror'] == {
        'is_deployed': False,
        'mainnet_address': JUP,
        'devnet_mint': None,
        'symbol': 'dJUP',
        'explorer_url': None,
    }

    fake_mint = Keypair().pubkey()
    monkeypatch.setattr(treasury, 'treasury_keypair', lambda: Keypair())
    monkeypatch.setattr(treasury, 'rpc', lambda: SimpleNamespace())
    monkeypatch.setattr(treasury, '_create_mirror_mint_fast', lambda client, key, decimals=6: fake_mint)
    treasury.resolve_mint(JUP, 'JUP', 'Jupiter')

    after = client.post('/check', json={'text': JUP})
    assert after.status_code == 200
    assert after.json()['mirror'] == {
        'is_deployed': True,
        'mainnet_address': JUP,
        'devnet_mint': str(fake_mint),
        'symbol': 'dJUP',
        'explorer_url': f'https://explorer.solana.com/address/{fake_mint}?cluster=devnet',
    }
