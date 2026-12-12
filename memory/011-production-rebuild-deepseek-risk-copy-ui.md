# `011` — Production Rebuild: DeepSeek AI, Calibrated Smart-Chain Risk, Metaplex Mirrors & Uncluttered Copy-to-Ray UX

## Summary of Changes

### 1. DeepSeek AI & Supabase Cloud Secrets
- Stored `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL=https://api.deepseek.com/v1`, `DEEPSEEK_MODEL=deepseek-chat`, and `LLM_PROVIDER=deepseek` in gitignored `.env` (UTF-8 without BOM) and pushed to Supabase Cloud project `utyotajopicntbdbkbgk`.
- Verified live DeepSeek API connectivity cleanly. Zero secrets placed in `mobile/`, `memory/`, `README.md`, or `.env.example`.

### 2. Cloud & Local Backend Calibration (`supabase/functions/ray-api/index.ts`, `backend/`)
- **Calibrated Risk Engine (`evaluateRisk`)**: Replaced brittle flag counting with a calibrated 0–100 `safety_score` (`>= 75` `SAFE`, `60–74` `CAUTION`, `< 60` `HIGH_RISK`) that accounts for regulated institutional RWA custodial mints (`NVDAx`, `TSLAx`) and deep-liquidity blue-chip DAO/exchange vault holdings (`JUP`), preventing false `HIGH_RISK` verdicts on `JUP` and `NVDAx` while flagging high-risk traps (`LIBRA`).
- **Smart Input Resolution (`resolveTokenAddress`)**: Added support for Solana contract addresses, DEX/social URLs (`pump.fun`, `dexscreener`, `birdeye`, `solscan`, `gmgn`, `jup.ag`), ticker aliases (`KNOWN_ALIASES`), and live CoinGecko `/search/pools?network=solana` lookup.
- **Same-Price-Tier Counter-Pick (`counterPick`)**: Expanded verified Solana candidate pool (`BONK`, `PYTH`, `W`, `JUP`, `RAY`, `JTO`, `RENDER`, `SOL`, `NVDAX`, `TSLAX`) and ranked alternatives by price proximity (`log10` distance), safety score, and 24h momentum.
- **Metaplex Token Metadata V3**: Updated `createMirrorMintFast` to attach `CreateMetadataAccountV3` (name/symbol) on new Devnet mirror deployments with safe fallback, and backfilled Metaplex metadata on the 5 pre-seeded Devnet mirror mints (`dRUGME`, `dTSLAX`, `dNVDAX`, `dSOL`, `dJUP`).
- Deployed `ray-api` v4 (`ACTIVE`) to Supabase Cloud and synced `backend/coingecko.py`, `backend/llm_roast.py`, `backend/main.py`, and `backend/tests/test_backend.py` (`19 passed` in `pytest`).

### 3. Native Android & Mobile UI Rebuild (`mobile/`)
- **Zero-Friction Copy Detection & Quick Tile**:
  - Created `mobile/android-native/RayTileService.kt` (`TileService` labeled `"Paste to Ray"`) and registered it in `mobile/plugins/withRayNativeAndroid.js`, alongside relabeling `.OverlayActivity` text-selection/share intents to `"Paste to Ray"` and updating `ray_widget.xml` CTA to `"Paste to Ray"`.
  - Added foreground clipboard auto-detection (`detectClipboardCandidate`, `isValidScanInput` in `mobile/src/services/address.ts`) wired in `mobile/App.tsx` via floating `PasteToRayBanner.tsx`.
- **Uncluttered Top-First Consumer UI & Kinetic Splash**:
  - Upgraded `LiquidSplashView.tsx` with continuous native-driver orbital rings, X-ray scan beam sweep, and clean MWA wallet login.
  - Streamlined `FloatingGlassDock.tsx` to 3 tabs (`Scan`, `You vs Ray`, `Settings`), merging `MirrorsScreen` into `ScoreboardScreen` via a top `Scoreboard | Devnet Contracts` segmented switcher and simplifying `RulesScreen.tsx` into essential Settings (`60 | 75` cutoff, tokenized stocks toggle, Light/Dark Glass toggle, wallet, pin widget).
  - Removed the Home CoinGecko universe/stock list from `RayHomeScreen.tsx` and surfaced `Drip 0.2 SOL`, `Add Widget`, and `Contracts` right at the top.
- **Custom Buy Amounts & Verdict-Aware Sheet (`OverlaySheet.tsx`)**:
  - Added `0.01 / 0.05 / 0.10 / 0.20` presets plus arbitrary custom decimal SOL input (e.g., `0.0221`) with live USD & token estimate, inline `Drip 0.20 SOL` action, `Safety` score ring, `"Custodial"` Mint Auth badge for `regulated_rwa`, and verdict-aware CTAs (`Buy X SOL of Token` for `SAFE`, vs `Follow Ray` / `Refuse Ray` for `CAUTION` / `HIGH_RISK`).
- Verified `tsc --noEmit` (`TSC_OK`), 8 Android XML files valid, `SECRET_HYGIENE_OK`, updated `ray_glass_ui_preview.html`, and queued EAS Cloud Android preview `.apk` build `77b1ba4b-3c71-49bb-95ff-aee6534636eb` (`https://expo.dev/accounts/damien15_5/projects/ray/builds/77b1ba4b-3c71-49bb-95ff-aee6534636eb`).
