# `006` — Supabase Edge Function (`ray-api`)

## Files Created
- [supabase/config.toml](file:///c:/Users/user/Desktop/Ray/supabase/config.toml): Disables JWT verification (`verify_jwt = false`) for `[functions.ray-api]` so the mobile client can call public and MWA-signed routes directly.
- [supabase/functions/ray-api/index.ts](file:///c:/Users/user/Desktop/Ray/supabase/functions/ray-api/index.ts): Deno-compatible Supabase Edge Function porting the FastAPI backend (`backend/main.py`, `backend/coingecko.py`, `backend/solana_treasury.py`, `backend/llm_roast.py`) with 100% route and payload parity with `mobile/src/services/api.ts`.

## Implementation Summary
- **SPL Token Helpers (zero CJS `@solana/spl-token`)**: Implemented raw `getAssociatedTokenAddress`, `createAssociatedTokenAccountIdempotentInstruction`, `initializeMintInstruction` (`MINT_LEN = 82`), and `mintToInstruction` using `npm:@solana/web3.js@1.95.8` and `node:buffer`.
- **Market Data & Guardrails**: Implemented `Market` with CoinGecko Analyst/Demo/GeckoTerminal routing, sliding-window rate limiting, 30s fresh / 300s stale in-memory cache with single-flight deduplication, deterministic `evaluateRisk`, and optional LLM roast (`DEEPSEEK_API_KEY` -> `OPENAI_COMPAT_API_KEY` -> `GROQ_API_KEY` -> `GEMINI_API_KEY` -> deterministic fallback).
- **Supabase Postgres Persistence**: Uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` via `npm:@supabase/supabase-js@2` against `mirrors`, `claims`, `pending`, and `trades` tables.
- **Routes**: `OPTIONS` CORS preflight, `/health`, `/universe`, `/demo/scenarios`, `/mirrors`, `/mirrors/resolve`, `/check`, `/prices`, `/treasury`, `/faucet/claim`, `/trade/build`, `/trade/confirm` (SHA-256 of `tx.serializeMessage()` via `crypto.subtle.digest`), and `/scoreboard`, with `normalizePath` stripping `/functions/v1/ray-api` or `/ray-api` and structured `{"detail": message}` errors.

## Verification
- Verified TypeScript and ESM syntax using Node `v24.11.1` `module.stripTypeScriptTypes` + `vm.SourceTextModule` (`ESM + TS syntax OK`).
