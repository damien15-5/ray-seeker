# 003 — Backend Mirror Bridge Endpoints & Registry Helpers

## What Changed
- `backend/solana_treasury.py`:
  - Updated `resolve_mint(address, symbol, name=None)` to also persist `name` and `mainnet_address` in `mirror_registry.json` while keeping backwards compatibility with legacy entries containing only `mint`, `symbol`, `decimals`, and `created_at`.
  - Added `get_mirror(address)` and `list_mirrors()` (backed by shared `_format_mirror` helper) returning standardized mirror metadata including `explorer_url` and newest-first ordering (handling `None` `created_at` safely as `0`).
- `backend/main.py`:
  - Added `GET /mirrors` returning `mirrors`, `count`, `label`, and `attribution`, enriched with `price_usd`, `price_change_24h_pct`, `gt_score`, and `universe_data` `name` fallback.
  - Added `POST /mirrors/resolve` accepting `CheckRequest`, fetching CoinGecko metadata best-effort (falling back cleanly on errors so unknown mints still auto-deploy), deploying/resolving the Devnet SPL mirror, and returning `'status': 'deployed'` vs `'existing'`.
  - Updated `POST /check` to include `'mirror'` metadata (`is_deployed`, `mainnet_address`, `devnet_mint`, `symbol`, `explorer_url`).
- `backend/tests/test_backend.py`:
  - Added `test_mirror_registry_backwards_compat_and_helpers`, `test_mirrors_get_and_resolve_endpoints`, and `test_check_includes_mirror_metadata`.
  - Cleared `COINGECKO_API_KEY` / `COINGECKO_API_TIER` in `test_public_info_and_pools` and `test_missing_info_is_not_fabricated` so `.env` does not interfere with mocked GeckoTerminal routes.

## Verification
- Ran `& "c:\Users\user\Desktop\Ray\backend\.venv\Scripts\pytest.exe" -v "c:\Users\user\Desktop\Ray\backend\tests"` -> `19 passed, 1 warning in 21.34s`.
