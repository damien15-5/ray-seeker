# 001 — Backend Upgrade (Plug-and-Play, Live Universe, DeepSeek, Fast Devnet Mirror)

## What Changed

1. **`backend/coingecko.py`**
   - Added plug-and-play support for `COINGECKO_API_TIER=analyst|pro|demo` plus automatic public GeckoTerminal fallback when `COINGECKO_API_KEY` is blank.
   - Added `TokenBucketLimiter` (`COINGECKO_MAX_RPM`, default 400 RPM with key / 25 RPM public) to prevent upstream 429s during judging.
   - Added single-flight in-flight deduplication (`_inflight`) so concurrent judge requests share one upstream HTTP call.
   - Added stale-while-revalidate caching (`COINGECKO_CACHE_TTL_SECONDS=30`, `COINGECKO_STALE_TTL_SECONDS=300`) so transient upstream errors return cached data instead of failing.
   - Added background 30-second live `UniverseRefresher` (`refresh_universe()`, `universe_snapshot()`, `start_background_refresher()`, `stop_background_refresher()`) tracking `SOL`, `JUP`, `RUGME` (LIBRA), `NVDAx`, `TSLAx`, and recently scanned tokens.
   - Enriched `counter_pick()` with `price_change_24h_pct`, `name`, `liquidity_usd`, `gt_score`, and cached universe fallback.

2. **`backend/llm_roast.py`**
   - Replaced Google AI Studio-first routing with plug-and-play provider chain (configurable via `LLM_PROVIDER=auto|deepseek|openai_compat|groq|gemini|none`):
     1. DeepSeek Official (`DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL`)
     2. Any OpenAI-compatible endpoint (`OPENAI_COMPAT_API_KEY`, `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_MODEL` — e.g., OpenRouter free DeepSeek)
     3. Groq (`GROQ_API_KEY`, `GROQ_MODEL`)
     4. Optional Gemini (`GEMINI_API_KEY`)
     5. Deterministic fallback (zero network, never fails)
   - Added `active_llm_provider()` for safe `/health` diagnostics.

3. **`backend/solana_treasury.py`**
   - Switched faucet transfers and Devnet SPL mirror mint auto-deployment to `Confirmed` commitment (`_create_mirror_mint_fast`) for ~2–5s confirmation instead of ~20–30s `Finalized`.
   - Added per-address locking in `resolve_mint()` so simultaneous first-time buys of the same unknown mint never double-deploy.
   - Added plug-and-play env var aliases (`SOLANA_RPC_URL` / `SOLANA_DEVNET_RPC`, `TREASURY_SECRET_KEY` / `TREASURY_PRIVATE_KEY_BASE58` / `TREASURY_KEYPAIR_PATH`).
   - Added `premint_universe()` and `treasury_configured()`.

4. **`backend/main.py` & `backend/requirements.txt`**
   - Added `python-dotenv` auto-loading for `.env`.
   - Added `CORSMiddleware`, FastAPI `lifespan` starting/stopping the 30s universe refresher (and optional `AUTO_PREMINT_ON_STARTUP`), and per-IP sliding-window rate limiter (`API_RATE_LIMIT_RPM=120`).
   - Added `GET /universe`, enriched `GET /demo/scenarios` with live cached prices, enriched `GET /health` with full safe diagnostics, and fixed `/scoreboard` `pnl_usd` when `trade_count == 0` plus per-holding `roi_pct`.

5. **`.env.example`, `render.yaml`, `render.free.yaml`, `backend/tests/test_backend.py`**
   - Documented all plug-and-play variables in `.env.example` and updated Render configs to `COINGECKO_API_TIER=analyst` and `UNIVERSE_REFRESH_SECONDS=30`.
   - Expanded `backend/tests/test_backend.py` to 16 unit/integration tests covering all new features.

## Verification
- `pytest -v backend/tests`: **16 passed, 0 failed**.
