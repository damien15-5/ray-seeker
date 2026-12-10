# Ray — Solana Mobile Reality Check

<<<<<<< HEAD
[![Powered by CoinGecko](https://img.shields.io/badge/Market%20Data-CoinGecko%20Analyst%20API-8DC63F?style=for-the-badge&logo=coingecko&logoColor=white)](https://www.coingecko.com/en/api)
[![Solana Mobile](https://img.shields.io/badge/Solana%20Mobile-Seeker%20%7C%20MWA%202.2-14F195?style=for-the-badge&logo=solana&logoColor=black)](https://solanamobile.com/)
[![Network](https://img.shields.io/badge/Mode-Devnet%20Mirror%20%C2%B7%20Live%20Pricing-0EA5E9?style=for-the-badge)](https://explorer.solana.com/?cluster=devnet)

**Ray is an Android-native Solana trading reality check that intercepts token addresses from any app on Seeker, scores rug risk live with the CoinGecko Analyst API, and lets you prove your conviction with real Devnet SPL Mirror trades signed via Mobile Wallet Adapter.**

> *Market data powered by CoinGecko and GeckoTerminal.*

---

## APK Download (Android / Solana Seeker)

Install the standalone Android `.apk` on a Solana Seeker device, Android phone, or Android emulator with an MWA-compatible Devnet wallet (Seed Vault, Phantom, Solflare, or Solana Mobile Fake Wallet):

| Artifact | Profile | Link Slot |
|---|---|---|
| **Ray Android Release (`.apk`)** | `production` / `preview` | **[Download Latest APK — GitHub Releases](../../releases/latest)** |
| **Expo EAS Cloud Build** | `eas.json` (`buildType: apk`) | **[Expo EAS Android Artifact Slot](https://expo.dev/)** *(replace with your `eas build` artifact URL)* |

```sh
# Install directly over USB / ADB on Seeker or Android
adb install -r ray-android.apk
```

> **Note:** Ray executes real Devnet transactions labeled **`Devnet Mirror Mode · Live CoinGecko Pricing`**. Make sure your mobile wallet is switched to **Solana Devnet**.

---

## Screenshots

| Home & Gasless Devnet Treasury | Reality Check Verdict Overlay (`LIBRA` / `RUGME`) | MWA Wallet Ready (`Fake Wallet` / Seeker) |
| :---: | :---: | :---: |
| ![Ray Home & Treasury](docs/screenshots/home-treasury.png) | ![Ray Verdict Overlay](docs/screenshots/verdict-libra-overlay.png) | ![MWA Wallet Ready](docs/screenshots/fake-wallet-ready.png) |
| *Liquid Glass home screen, 0.20 SOL gasless faucet, contract scanner, and Quick-Test Bench (`RUGME`, `JUP`, `NVDAx`).* | *Translucent overlay launched directly via Android `PROCESS_TEXT` / `SEND` without leaving your feed.* | *Solana Mobile Wallet Adapter (`signAndSendTransactions`) signing Devnet SPL mirror trades.* |

---

## How CoinGecko Analyst API Drives Every Decision

Ray's backend (`supabase/functions/ray-api/index.ts` and `backend/coingecko.py`) uses the CoinGecko Onchain Analyst API (`https://pro-api.coingecko.com/api/v3/onchain` via `x-cg-pro-api-key` when `COINGECKO_API_TIER=analyst` or `pro`, with automatic fallback to public GeckoTerminal if unkeyed) alongside Solana Mainnet RPC `getAccountInfo` checks:

1. **Multi-Endpoint Token & Holder Telemetry (`POST /check`)**
   - Queries `/networks/solana/tokens/{address}`, `/info`, `/pools` (top 5 liquidity pools), and `/simple/networks/solana/token_price/{addresses}`.
   - Extracts **GT Score**, **Pool Liquidity (`total_reserve_in_usd`)**, **24h Price Change**, and **Top-10 Holder Concentration** (using `/top_holders` on Analyst/Pro tiers whenever `/info` omits holder distribution).
   - Combines CoinGecko telemetry with Solana Mainnet `getAccountInfo` (`jsonParsed`) to inspect live `mintAuthority` and `freezeAuthority` status.
2. **Tokenized Stocks (`NVDAx` / `TSLAx`) & Counter-Picks**
   - Ray tracks a curated `CORE_UNIVERSE` featuring `SOL`, `JUP`, `RUGME` (real `LIBRA` mint `Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU`), and Solana tokenized equities **`NVDAx`** (`Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`) and **`TSLAx`** (`XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB`).
   - When a scanned token triggers risk flags, `counter_pick` queries `/networks/solana/tokens/multi/...` to surface a liquid alternative (`NVDAx`, `TSLAx`, `JUP`, or `SOL`), prioritizing tokenized stocks when `prefer_tokenized_stocks` is enabled.
3. **30s Live Universe & Quota Protection (`GET /universe`)**
   - Tracks `CORE_UNIVERSE` plus recently scanned/traded mints (up to 30 addresses for single-batch `/multi` refreshes) on a `UNIVERSE_REFRESH_SECONDS=30` cycle.
   - Protects API quota with a sliding-window token bucket (`COINGECKO_MAX_RPM=400`), single-flight request deduplication, and stale-while-revalidate caching (`COINGECKO_CACHE_TTL_SECONDS=30`, `COINGECKO_STALE_TTL_SECONDS=300`).
4. **Deterministic Guardrails + Optional LLM Roast**
   - Risk verdicts are computed deterministically in `evaluate_risk` / `evaluateRisk`—**never** by an LLM—using conservative null defaults when fields are missing:
     - **GT Score** `< min_gt_score` (default `70`)
     - **Top-10 Holder Share** `> max_top10_pct` (default `50%`)
     - **Pool Liquidity** `< min_liquidity_usd` (default `$100,000`)
     - **Mint Authority Active** when `block_mint_auth` is enabled (default `true`)
   - Produces **`SAFE`** (`0` flags), **`CAUTION`** (`1` flag), or **`HIGH_RISK`** (`>= 2` flags or `gt_score < 45`).
   - An optional LLM layer (`LLM_PROVIDER=auto` across DeepSeek, OpenAI-compatible/OpenRouter, Groq, or Gemini, with a zero-network deterministic fallback) generates a two-sentence plain-English roast without ever overriding the verdict or inventing numbers.

---

## How Solana Mobile Wallet Adapter (MWA) Executes Real Devnet Mirror Trades

Ray proves whether your overrides beat Ray's counter-picks using **real on-chain Devnet SPL balances** and **live CoinGecko Mainnet prices**, clearly labeled **`Devnet Mirror Mode · Live CoinGecko Pricing`**.

```
User taps Follow (Ray) or Override (Token)
        │
        ▼
[1] POST /faucet/claim ──► Treasury sends 0.20 Devnet SOL (gasless onboarding, 1 claim/wallet)
        │
        ▼
[2] POST /trade/build  ──► Resolves Mainnet ↔ Devnet SPL Mirror mint (e.g. JUP → dJUP, NVDAx → dNVDAX)
        │                  Quotes exact units from live CoinGecko USD prices
        │                  Returns partially signed 3-instruction Devnet tx + stores pending message hash
        ▼
[3] MWA transact()     ──► wallet.authorize() + wallet.signAndSendTransactions([tx]) on Seeker / Android
        │
        ▼
[4] POST /trade/confirm ─► Verifies confirmed Devnet tx & SHA-256 message hash, records to Scoreboard
```

### Key Mechanics
- **Gasless `0.20 SOL` Treasury Faucet (`POST /faucet/claim`):** Users with zero Devnet SOL can claim `FAUCET_DRIP_SOL=0.20` directly from the funded Ray Devnet Treasury without leaving the app.
- **`Mainnet ↔ Devnet Mirror Conduit` (`GET /mirrors`, `POST /mirrors/resolve`):** Maps Solana Mainnet contract addresses 1:1 to 6-decimal Devnet SPL Token mints (`dSOL`, `dJUP`, `dNVDAX`, `dTSLAX`, `dRUGME`). Core mirrors are pre-minted for instant builds; any newly scanned Mainnet token is lazily deployed on Devnet via `createAccount` + `initializeMint` at `Confirmed` commitment under a per-address lock.
- **3-Instruction Atomic Devnet SPL Mirror Mint (`POST /trade/build`):**
  1. `SystemProgram.transfer`: Transfers `sol_amount` lamports from the user's MWA wallet to the Devnet Treasury.
  2. `createAssociatedTokenAccountIdempotent`: Idempotently initializes the user's ATA for the Devnet Mirror SPL mint.
  3. `SPL Token mintTo`: Treasury (mint authority) mints the exact live-quoted mirror token units (`6` decimals) directly to the user's ATA.
- **On-Chain Scoreboard (`GET /scoreboard?wallet=...`):** Compares **You** (`override` trades) vs. **Ray** (`follow` counter-picks) by combining confirmed trade history, live Devnet SPL token account balances, and real-time CoinGecko USD valuations.

---

## Native Android Engineering

Ray includes a custom Expo config plugin ([`mobile/plugins/withRayNativeAndroid.js`](mobile/plugins/withRayNativeAndroid.js)) that injects native Kotlin components, manifest intent filters, and XML resources directly into the Android build:

- **`ACTION_PROCESS_TEXT` + `ACTION_SEND` Translucent Overlay ([`OverlayActivity.kt`](mobile/android-native/OverlayActivity.kt), [`ray_styles.xml`](mobile/android-native/values/ray_styles.xml)):**
  - Registers **"Check with Ray"** in Android's system text-selection menu (`ACTION_PROCESS_TEXT`) and share sheet (`ACTION_SEND`, `text/plain`).
  - Launches over the host app (X, Telegram, Phantom, Chrome) using `Theme.RayTranslucent` (`android:windowIsTranslucent="true"`, transparent window background with `0.55` dim) and routes extracted text—or `ray://scan-clipboard` deep links—into `OverlaySheet` via React Native launch options (`raySharedText`).
- **Translucent Liquid Glass Home-Screen Widget ([`RayWidgetProvider.kt`](mobile/android-native/RayWidgetProvider.kt), [`ray_widget.xml`](mobile/android-native/layout/ray_widget.xml)):**
  - Displays live **You vs. Ray ROI**, a **`Live 30s`** CoinGecko universe ticker (`SOL · JUP · NVDAx`), and a one-tap **Scan** pill (`ray://scan-clipboard`) styled with frosted glass drawables (`ray_widget_glass_bg.xml`, `ray_widget_tile_glass.xml`, `ray_widget_live_pill.xml`, `ray_widget_cta_pill.xml`).
  - Synced from the React Native app through [`RayPackage.kt`](mobile/android-native/RayPackage.kt) (`SharedPreferences`) and asynchronously updated against `/universe` and `/scoreboard`.

---

## Cloud Architecture & Setup

Ray ships with a serverless **Supabase Edge Function** (`ray-api`) as its primary cloud backend and a feature-identical **FastAPI** service (`backend/`) for local or Render deployments.

### 1. Environment Configuration (`.env.example`)

Copy the root template and populate keys **locally or in your cloud secret manager only**:

```sh
cp .env.example .env
```

> **Security Critical:** **NEVER commit `.env`, API keys (`COINGECKO_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), or Treasury private keys (`TREASURY_SECRET_KEY`, keypair JSON files) to git.** If using `TREASURY_KEYPAIR_PATH`, store the keypair JSON **outside** this repository. The mobile app only reads the public `EXPO_PUBLIC_RAY_API_URL` variable.

### 2. Primary Cloud Backend: Supabase Edge Function (`ray-api`)

[`supabase/functions/ray-api/index.ts`](supabase/functions/ray-api/index.ts) ports every backend route (`/health`, `/universe`, `/demo/scenarios`, `/mirrors`, `/mirrors/resolve`, `/check`, `/prices`, `/treasury`, `/faucet/claim`, `/trade/build`, `/trade/confirm`, `/scoreboard`) to Deno with raw `@solana/web3.js` SPL token instructions, Web Crypto `SHA-256` message verification, and Supabase Postgres persistence (`mirrors`, `claims`, `pending`, `trades` tables). Public/MWA access is enabled in [`supabase/config.toml`](supabase/config.toml) (`verify_jwt = false`).

```sh
# Set required secrets in Supabase (never commit values)
supabase secrets set \
  COINGECKO_API_KEY=your_analyst_key \
  COINGECKO_API_TIER=analyst \
  SOLANA_RPC_URL=https://api.devnet.solana.com \
  SOLANA_MAINNET_RPC_URL=https://api.mainnet-beta.solana.com \
  TREASURY_SECRET_KEY=your_devnet_treasury_base58_or_json_array

# Deploy the Edge Function
supabase functions deploy ray-api --no-verify-jwt
```

Point `EXPO_PUBLIC_RAY_API_URL` to `https://<your-project-ref>.supabase.co/functions/v1/ray-api`.

### 3. Alternative Backend: Python FastAPI (`backend/`)

For local development or container/Render hosting (see [`render.yaml`](render.yaml) for persistent disk or [`render.free.yaml`](render.free.yaml) for ephemeral demo hosting):

```sh
# 1. Create virtualenv & install dependencies from repo root
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements-dev.txt

# 2. Generate a Devnet Treasury keypair OUTSIDE the repository and fund it with Devnet SOL
backend/.venv/bin/python backend/scripts/create_treasury.py /secure/path/ray-treasury.json
# Set TREASURY_KEYPAIR_PATH=/secure/path/ray-treasury.json (or TREASURY_SECRET_KEY) in .env

# 3. Pre-mint core Devnet SPL mirrors (dSOL, dJUP, dNVDAX, dTSLAX, dRUGME)
backend/.venv/bin/python backend/scripts/premint_mirrors.py

# 4. Run the FastAPI server (interactive docs at /docs)
cd backend
../backend/.venv/bin/uvicorn main:app --reload

# 5. Run backend test suite from repo root
backend/.venv/bin/pytest -q backend/tests
```

### 4. Mobile App & Expo EAS `.apk` Build (`mobile/`)

[`mobile/eas.json`](mobile/eas.json) configures standalone Android `.apk` builds (`buildType: "apk"`) for both `preview` and `production` profiles.

```sh
cd mobile
npm ci

# Point mobile to your Supabase Edge Function or FastAPI URL (no secrets)
export EXPO_PUBLIC_RAY_API_URL="https://<your-project-ref>.supabase.co/functions/v1/ray-api"

# Verify TypeScript and address extraction tests
npx tsc --noEmit
npm test

# Build a standalone Android .apk via Expo EAS Cloud
npm run build:apk        # preview profile (.apk)
npm run build:prod-apk   # production profile (.apk)

# Or build locally with Expo Prebuild + Gradle
npx expo prebuild -p android --clean
cd android && ./gradlew assembleDebug --max-workers=4
```

---

## Project Structure

- [`mobile/`](mobile/) — Expo SDK 52 / React Native Android app, Liquid Glass UI, MWA integration, and Kotlin native plugin (`withRayNativeAndroid.js`, `OverlayActivity.kt`, `RayWidgetProvider.kt`).
- [`supabase/functions/ray-api/`](supabase/functions/ray-api/) — Serverless Deno Edge Function API & Postgres integration.
- [`backend/`](backend/) — FastAPI alternative with CoinGecko/GeckoTerminal router, Devnet Treasury minter, optional LLM roast providers, and pytest suite.
- [`docs/screenshots/`](docs/screenshots/) — Hackathon submission screenshots.
=======
## Download the Devnet preview

[**Download Ray for Android — ray-seeker-v0.1.0.apk**](https://github.com/damien15-5/ray-seeker/releases/download/v0.1.0-preview/ray-seeker-v0.1.0.apk) · [Release notes](https://github.com/damien15-5/ray-seeker/releases/tag/v0.1.0-preview)

This is a **Devnet preview**, debug-signed for sideloading. It has no public Ray backend URL baked in. Live verdicts and scoreboard data require a reachable backend URL configured as `EXPO_PUBLIC_RAY_API_URL` when building the app; see [backend setup](backend/README.md). The root [.env.example](.env.example) lists supported configuration names and contains placeholders, not credentials.

## What Ray does

Ray checks a Solana token before you act on a shared contract address. Its Reality Check card shows available risk signals, flags, a verdict, and a counter-pick. Home shows the real Devnet treasury and faucet state. The scoreboard compares confirmed wallet activity, and guardrail rules persist on the device. Missing or unconfirmed on-chain data stays unavailable; Ray does not invent trades, balances, or returns.

![Ray home and Devnet treasury](docs/screenshots/home-treasury.png)

![Open Ray from shared text](docs/screenshots/process-text-current.png)

![Reality Check verdict overlay](docs/screenshots/verdict-libra-overlay.png)

![MWA test wallet setup](docs/screenshots/fake-wallet-ready.png)

## Market data and verdicts

Ray combines live CoinGecko market data with GeckoTerminal pool and token-security data. Available liquidity, GT score, holder concentration, and mint/freeze authority signals feed the configured guardrails. Data availability depends on the API tier and token coverage. Analyst-only fields such as GT score or holder distribution are returned as unavailable and listed in `missing_fields` when the configured service cannot provide them; Ray never fills them with invented numbers. Verdicts can therefore be conservative when signals are missing.

**Market data powered by CoinGecko and GeckoTerminal.**

## Devnet mirror trades and wallet signing

Trade surfaces are labeled **Devnet Mirror Mode · Live CoinGecko Pricing**. Ray asks its backend to build the Devnet mirror transaction, then uses Solana Mobile Wallet Adapter (MWA) `signAndSendTransactions` to request the connected wallet's authorization and signature. The backend verifies a submitted transaction before recording it. A submitted mirror trade is a real Devnet transaction; token values use live market pricing and do not represent a mainnet purchase.

## Run the backend

For environment variables, treasury setup, API routes, and local run instructions, see [backend/README.md](backend/README.md). Set `EXPO_PUBLIC_RAY_API_URL` to the reachable backend base URL when building the mobile app. Keep API credentials and treasury key material outside git; never put secrets in the app bundle.

**Market data powered by CoinGecko and GeckoTerminal.**
>>>>>>> 1807d77266d9a6670ca226406525be8c4bdc9775
