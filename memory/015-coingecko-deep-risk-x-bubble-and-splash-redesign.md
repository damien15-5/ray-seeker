# Memory 015 — CoinGecko-Only Deep Risk Engine, Grading Breakdown, X Bubble & Splash Redesign

- **Date**: 2026-12-12
- **Backend Deploy**: Supabase Edge Function `ray-api` (`version: 7`, status `ACTIVE`, project `utyotajopicntbdbkbgk`)
- **EAS Build Queued**: Android Preview `.apk` build `b4a363b5-2cb8-462b-a731-821f82ef12f1` (`https://expo.dev/accounts/damien15_5/projects/ray/builds/b4a363b5-2cb8-462b-a731-821f82ef12f1`)

## What Was Built

1. **Upgrade A — CoinGecko-Only Deep Meme-Coin Telemetry & Risk Engine (`supabase/functions/ray-api/index.ts`, `backend/coingecko.py`, `backend/main.py`, `backend/llm_roast.py`)**
   - Uses **100% CoinGecko Analyst API** (`pro-api.coingecko.com/api/v3/onchain`) without Helius or any second market/holder API.
   - Fetches `${url}?include=top_pools`, `${url}/info`, `${url}/top_holders?holders=10`, and primary `${base}/networks/solana/pools/${pool}?include_volume_breakdown=true`.
   - Fixed `/top_holders` parser (`data.attributes.holders[]`) summing raw top-10 percentages **including LP** (explicitly preserving LP share per user preference), and sets `holders_indexing: true` (`"Indexing (<60s)"`) on brand-new Pump.fun launches during CoinGecko's initial 60s holder indexing window.
   - Extracts `socials` (`websites`, `twitter_handle`, `telegram_handle`, `discord_url`), `developer_holding_percentage`, `is_honeypot`, `gt_verified`, `launchpad_details`, `pool_created_at` / `pool_age_hours`, `locked_liquidity_percentage`, and `buys`/`sells` + buy/sell USD volume (`h1` & `h24`).
   - Upgraded `evaluateRisk` / `evaluate_risk` to grade across 8 CoinGecko dimensions (`GT Base Score`, `Pool Liquidity & LP Lock`, `Top 10 Holders incl. LP`, `Mint & Freeze Authority / Honeypot`, `Dev Wallet Share`, `Socials & Identity`, `Buy/Sell Flow`, `Pool Age & Launchpad Curve`), returning structured `risk_breakdown` + `grading_summary` and passing them to DeepSeek (`generateRoast` / `llm_roast.py`).

2. **Upgrade B — Transparent Grading Breakdown Card (`mobile/src/services/api.ts`, `mobile/src/screens/OverlaySheet.tsx`)**
   - Updated `CheckToken` and `CheckResult` TypeScript types with `RiskFactor`, `TokenSocials`, `LaunchpadDetails`, `holders_indexing`, `buys_*`/`sells_*`, `developer_holding_percentage`, `risk_breakdown`, and `grading_summary`.
   - Added `"Top 10 · LP"` indexing status display, a compact 2nd telemetry strip (`Socials`, `Flow (24h)`, `Dev Share`), and an expandable **"How Ray Graded This (`score/100`)"** Liquid Glass breakdown card inside `OverlaySheet.tsx` showing each factor's icon, live metric value, point delta (`+6` / `-14` / `Pass`), and explanation.

3. **Upgrade C — Universal "Paste to Ray" Over X & Other Apps (`mobile/plugins/withRayNativeAndroid.js`, `mobile/android-native/`, `mobile/App.tsx`, `mobile/src/screens/RulesScreen.tsx`, `mobile/src/screens/RayHomeScreen.tsx`)**
   - Broadened `OverlayActivity` intent filters in `withRayNativeAndroid.js` to both `text/plain` and `text/*` across `PROCESS_TEXT` and `ACTION_SEND`, and updated `OverlayActivity.kt` to combine `EXTRA_SUBJECT` + `EXTRA_TEXT` (for X post sharing).
   - Added `SYSTEM_ALERT_WINDOW` permission and created `mobile/android-native/RayBubbleService.kt` + bridge methods (`canDrawOverlays`, `requestOverlayPermission`, `showFloatingBubble`, `hideFloatingBubble`) in `RayPackage.kt` for a draggable translucent **"Ray"** floating bubble over X, Telegram, and browsers.
   - Auto-enabled 1-tap Status-Bar `"Paste to Ray"` notification by default unless explicitly toggled off, and wired the **"Floating Bubble Over X & Apps"** toggle in `RulesScreen.tsx` and Home guide card in `RayHomeScreen.tsx`.

4. **Upgrade D — Splash Screen Redesign (`mobile/assets/splash.png`, `mobile/app.json`, `mobile/src/components/glass/LiquidSplashView.tsx`)**
   - Replaced the water-drop splash asset with a clean 1284×2778 Obsidian (`#070B14`) splash centering Ray's 3D prism artwork cleanly inside Android 12's safe zone, and updated `mobile/app.json` `splash.backgroundColor` to `#070B14`.
   - Redesigned `LiquidSplashView.tsx` removing noisy rotating dashed rings in favor of a clean theme-aware Liquid Glass hero around `icon.png`, editorial wordmark, 3-pill capability strip, and frosted bottom wallet auth dock.

## Verification
- Live `ray-api` v7 deploy: `DEPLOY_STATUS: 201` (`ACTIVE`), smoke-tested live on CoinGecko `<1m` `new_pools` token (`Moe` `9/100 HIGH_RISK`), `Pippin` (`78/100 SAFE`, `69.4%` Top 10 incl. LP, `1042B/1131S`), `LIBRA` (`25/100 HIGH_RISK`), `JUP` (`100/100 SAFE`), `NVDAx` (`85/100 SAFE`).
- Python pytest ([test_backend.py](file:///c:/Users/user/Desktop/Ray/backend/tests/test_backend.py)): **22 passed** (`15.06s`).
- Mobile static & plugin checks: `tsc --noEmit` (`TSC_CODE=0`), `expo-doctor` (`18/18 checks passed`, `DOCTOR_CODE=0`), `PLUGIN_SYNTAX_OK`, `KOTLIN_FILES_OK`, and `SECRET_HYGIENE_OK`.
