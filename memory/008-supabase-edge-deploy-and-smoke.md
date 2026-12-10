# `008` — Supabase Edge Function Deployment & Live Smoke Verification

## Edits Made
- [supabase/functions/ray-api/index.ts](file:///c:/Users/user/Desktop/Ray/supabase/functions/ray-api/index.ts): Aligned Postgres table and column references with the live Supabase `public` schema:
  - Updated `MirrorRow` and queries from `mirrors` / `mint` to `ray_mirrors` / `devnet_mint` (`MIRROR_COLUMNS = "mainnet_address, devnet_mint, symbol, name, decimals, created_at"`).
  - Updated `claims`, `pending`, and `trades` table references to `ray_claims`, `ray_pending`, and `ray_trades`.
- [.env](file:///c:/Users/user/Desktop/Ray/.env): Stripped the leading UTF-8 BOM (`0xEF 0xBB 0xBF`) so `supabase.exe` can parse `.env` cleanly during deployment without modifying any values.

## Deployment & Live Smoke Tests
- Deployed `ray-api` to project `utyotajopicntbdbkbgk` via `supabase functions deploy ray-api --project-ref utyotajopicntbdbkbgk --no-verify-jwt --use-api --workdir "c:\Users\user\Desktop\Ray"`.
- Verified live HTTPS endpoints under `https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api`:
  - `GET /health` -> HTTP `200` (`status: "ok"`, `version: "2.0.0"`, `coingecko.tier: "analyst"`, `treasury_configured: true`, `mirror_mints_count: 5`, `universe.tracked_count: 5`)
  - `GET /treasury` -> HTTP `200` (`address: "6GamWAkzs8u3WKCNkKYQ98oPmy6WjVhxXabvDGsBHdC9"`, `balance_sol: 9.99724625`, `network: "devnet"`)
  - `GET /mirrors` -> HTTP `200` (`count: 5`, mirrors `dRUGME`, `dTSLAX`, `dNVDAX`, `dSOL`, `dJUP`)
  - `GET /universe` -> HTTP `200` (`tracked_count: 5`, live prices and `mirror_mint` / `mirror_symbol` populated)
  - `POST /check` (`Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU`) -> HTTP `200` (`verdict: "HIGH_RISK"`, `token.symbol: "LIBRA"`, `mirror.is_deployed: true`, `mirror.symbol: "dRUGME"`)
