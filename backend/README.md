# Ray backend

Market data powered by CoinGecko and GeckoTerminal. The service calls GeckoTerminal without a key; set `COINGECKO_API_TIER=demo` and `COINGECKO_API_KEY` for CoinGecko demo, or `pro` and a key for Pro. Security data unavailable to the selected tier is returned as null in `missing_fields`. The blueprint's conservative defaults can therefore yield HIGH_RISK for an established token when security data is missing; this is not a claim that the token is malicious. Mint and freeze authorities come from mainnet RPC.

Run from the repository root:

```sh
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements-dev.txt
cd backend
../backend/.venv/bin/uvicorn main:app --reload
```

Configure the variables in the root `.env.example` in your shell or hosting provider. Generate a key only outside the repository: `backend/.venv/bin/python backend/scripts/create_treasury.py /secure/path/ray-keypair.json`, set `TREASURY_KEYPAIR_PATH` to that path, and fund its public address with Devnet SOL. Alternatively provide `TREASURY_SECRET_KEY` as a base58 secret or JSON byte array. Never upload the keypair. Run `backend/.venv/bin/python backend/scripts/premint_mirrors.py` after funding. RUGME requires a real mainnet mint with a live price; arbitrary addresses are created lazily when trade quotes are available. NVDAX_MINT and TSLAX_MINT may override the CoinGecko xStocks addresses.

`POST /check` takes `{"text":"...", "rules":{}}`. `GET /prices?addresses=mint1,mint2`, `GET /treasury`, and `POST /faucet/claim` (`{"wallet":"..."}`) provide market and real Devnet data. `POST /trade/build` takes `wallet`, mainnet token `address`, `sol_amount` and `decision` (`follow` or `override`). Submit its partially signed `transaction` with Mobile Wallet Adapter `signAndSendTransactions`, then call `POST /trade/confirm` with `wallet` and transaction `signature` so the backend can verify the matching confirmed transaction before recording it. `GET /scoreboard?wallet=...` combines confirmed records with actual on-chain token balances and live CoinGecko prices. PnL is unavailable where transfers or unrecorded tokens make cost allocation uncertain. You means overrides, Ray means follows; this compares actual positions, not a hypothetical portfolio. All mirror trades are **Devnet Mirror Mode · Live CoinGecko Pricing**.

Use a persistent disk for `RAY_DB_PATH` and `MIRROR_REGISTRY_PATH`; rate limits, trade records, and generated mint identities cannot survive an ephemeral filesystem. The provided Render configuration uses a disk, which may require a paid instance. Run only one service instance: mint creation is protected in-process, and a shared multi-instance deployment needs distributed locking. RPC failures after submission may leave a faucet claim reserved; inspect Devnet before administrative recovery. Fund and monitor the treasury separately. Faucet and mint operations incur real Devnet costs; run behind appropriate service-level abuse controls before public use.

Run tests: `backend/.venv/bin/pytest -q backend/tests` from the repository root. Interactive API docs: `/docs`.

## Live demo scenarios and hosting

`GET /demo/scenarios` returns JUP, RUGME, NVDAx and TSLAx addresses. RUGME is a demo label for the real LIBRA mint `Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU`, whose launch and subsequent collapse are documented by [TRM Labs](https://www.trmlabs.com/resources/blog/the-libra-affair-tracking-the-memecoin-that-launched-a-scandal-in-argentina). It is not an invented token; outcomes and live risk metrics can change. GeckoTerminal `/info` supplies available GT score and top-ten distribution, and `/pools` supplies pool details. JUP is an established token but may be CAUTION under the default 50% top-ten limit; no verdict is guaranteed in advance.

The root `render.free.yaml` is an optional free demo blueprint (select it in Render). Its filesystem is ephemeral: claims, confirmed trades and newly generated mint registry entries are lost on restart, so it is unsuitable for a funded public faucet or reliable scoreboard. The default `render.yaml` configures a persistent disk, which requires a paid plan. For a production deployment, provision durable shared storage and enforce abuse controls; never commit credentials.
