# Memory 014 — Dynamic Ray Recommendations, Override Tracking & Tokenized Stocks

- **Date**: 2026-12-11
- **Backend Deploy**: Supabase Edge Function `ray-api` (`version: 5`, status `ACTIVE`, project `utyotajopicntbdbkbgk`)
- **EAS Build Queued**: Android Preview `.apk` build `21b498ef-9cae-467b-8e8c-a465b535b5df` (`https://expo.dev/accounts/damien15_5/projects/ray/builds/21b498ef-9cae-467b-8e8c-a465b535b5df`)

## What Was Built

1. **Dynamic Market-Cap & Trending "Ray Recommendation" Engine (`supabase/functions/ray-api/index.ts`, `backend/coingecko.py`, `backend/main.py`)**
   - Upgraded `Market.counterPick` / `Market.counter_pick` to combine live CoinGecko `/networks/solana/trending_pools` (catching trending memecoins & mid-caps) alongside expanded verified Solana candidates (`BONK`, `PYTH`, `W`, `JUP`, `RAY`, `JTO`, `RENDER`, `ORCA`, `DRIFT`, `SOL`) and all **13 live Solana Tokenized xStocks** (`TOKENIZED_STOCKS`).
   - Excluded stablecoins (`USDC`, `USDT`, `PYUSD`, `USD1`, `USDS`) and dead micro-rugs (`liquidity_usd < $150k`, tiny sub-`$1M` pools without >=`$350k` reserve, non-stock trending coins with `gt_score < 55`).
   - Scored recommendations by **similar Market Cap** (`log10` distance on `market_cap_usd` / `fdv_usd`, penalizing mega-caps `>$5B` when scanning `<$500M` coins), healthy 24h momentum, liquidity/GT safety, and stock preference.
   - Enforced **no recommendation when safe**: when `verdict === "SAFE"`, `counter_pick` returns `null`.
   - Verified live on `ray-api` v5: `POST /check` on `LIBRA` (`HIGH_RISK`) dynamically returned `ETCHY` (`MCap $4.6M · Trending · +70.2% 24h`), while `JUP` and `NVDAx` (`SAFE`) returned `counter_pick: null`.

2. **Ray Recommendation Benchmark Tracking on Overrides (Supabase Postgres + SQLite + `/scoreboard`)**
   - Migrated Supabase Postgres `public.ray_pending` and `public.ray_trades` (HTTP `201`) and local SQLite tables in `backend/solana_treasury.py` with `rec_address`, `rec_symbol`, and `rec_price_usd`.
   - When `decision === "override"` and `recommended_address` is supplied (and differs from the bought token), `/trade/build` records the recommended coin and its live **Mainnet** entry price; `/trade/confirm` copies it into `ray_trades`. If there was no recommendation, nothing is recorded as a Ray Recommendation.
   - `/scoreboard` prices both overridden trades and `recommendations` live against **Mainnet** CoinGecko quotes and merges override benchmarks + followed trades into the `ray` totals.

3. **Scrollable Solana Tokenized Stocks Endpoint & Shelf (`GET /stocks` + `RayHomeScreen.tsx`)**
   - Added `TOKENIZED_STOCKS` (`NVDAx`, `TSLAx`, `SPYx`, `QQQx`, `GOOGLx`, `METAx`, `AMZNx`, `MSFTx`, `COINx`, `HOODx`, `MSTRx`, `CRCLx`, `GLDx`) to `REGULATED_RWA_MINTS` and `KNOWN_ALIASES`.
   - Added `GET /stocks` returning all 13 xStocks with live Mainnet USD prices (`count: 13`, HTTP `200`).
   - Updated `mobile/src/services/api.ts`, `mobile/App.tsx`, `mobile/src/screens/RayHomeScreen.tsx` (horizontal scrollable **Trade Stocks on Solana** glass card shelf), `mobile/src/screens/OverlaySheet.tsx` (**Ray Recommendation**, **Follow Ray Recommendation**, **Override Ray** copy), and `mobile/src/screens/ScoreboardScreen.tsx` (**Ray Recommendations** KPI, chart legend, and benchmark breakdown card).

## Verification
- Live Supabase DB migration: `STATUS: 201`.
- Live `ray-api` v5 deploy: `DEPLOY_STATUS: 201` (`ACTIVE`), smoke-tested `/health`, `/stocks`, `LIBRA`, `JUP`, `NVDAx`.
- Python unit tests: `20 passed` (`pytest -v c:\Users\user\Desktop\Ray\backend\tests`).
- Mobile static & config checks: `tsc --noEmit` (`TSC_CODE=0`), `expo-doctor` (`18/18 checks passed`, `DOCTOR_CODE=0`), and `SECRET_HYGIENE_OK`.
