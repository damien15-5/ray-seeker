# Ray — Pre-Trade Solana Risk Gatekeeper

[![Powered by CoinGecko](https://img.shields.io/badge/Market%20Data-CoinGecko%20Analyst%20API-8DC63F?style=for-the-badge&logo=coingecko&logoColor=white)](https://www.coingecko.com/en/api)
[![Solana Mobile](https://img.shields.io/badge/Solana%20Mobile-Seeker%20%7C%20MWA%202.2-14F195?style=for-the-badge&logo=solana&logoColor=black)](https://solanamobile.com/)
[![Release](https://img.shields.io/badge/Android%20APK-v1.0.0-09090B?style=for-the-badge)](https://github.com/damien15-5/ray-seeker/releases/download/v1.0.0/Ray-v1.0.0.apk)

**Ray is an Android-native Solana trading reality check built for Solana Mobile Seeker. Intercept any Solana meme coin, Pump.fun launch, or tokenized equity across your phone, score rug risk live with the CoinGecko Onchain Analyst API, and settle verifiable Devnet SPL Mirror trades via Mobile Wallet Adapter (MWA 2.2).**

> *Market data powered by CoinGecko and GeckoTerminal.*

---

## Quick Links

| Resource | Details | Link |
|---|---|---|
| **Installable Android APK (`v1.0.0`)** | Standalone release APK (`125.30 MB`) | **[Download `Ray-v1.0.0.apk`](https://github.com/damien15-5/ray-seeker/releases/download/v1.0.0/Ray-v1.0.0.apk)** · [Release `v1.0.0`](https://github.com/damien15-5/ray-seeker/releases/tag/v1.0.0) |
| **Live Product Website** | Live CoinGecko token scanner & 13 xStocks feed | **[ray-website-five.vercel.app](https://ray-website-five.vercel.app)** · [Website Repo](https://github.com/damien15-5/ray-website) |
| **Demo Walkthrough** | MWA signing, OCR scanning, & Devnet SPL Mirrors | **[Watch on YouTube](https://youtu.be/-sW5wy_T8Rk?si=664twraLEgwBnikk)** |

```sh
# Install directly over USB / ADB on Solana Seeker or Android
adb install -r Ray-v1.0.0.apk
```

> **Judge Note:** Ray runs honest Devnet execution clearly labeled **`Devnet Mirror Mode · Live CoinGecko Pricing`**. Connect Phantom, Solflare, Seed Vault, or Solana Mobile Fake Wallet on **Solana Devnet**—and use the built-in **Claim `0.20 SOL` Gasless Faucet** if testing from a fresh `0 SOL` wallet.

---

## Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/01-home-and-xstocks.png" alt="Ray Liquid Glass Home, Devnet Faucet & 13 Tokenized xStocks" width="100%" /><br />
      <strong>Home &amp; 13 Tokenized xStocks</strong><br />
      <sub>Live CoinGecko Mainnet valuations, one-tap <code>0.20 SOL</code> gasless faucet, OCR input, and 13 Solana tokenized equities.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/02-verdict-and-audit.png" alt="Ray 8-Factor Reality Check & Counter-Pick" width="100%" /><br />
      <strong>8-Factor Reality Check &amp; Counter-Pick</strong><br />
      <sub>Deterministic safety gauge, LP-inclusive Top 10 concentration, DeepSeek verdict, matched safer pick, and custom SOL sizing.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/03-cross-app-and-ocr.png" alt="Cross-App Entry, Floating Bubble & Camera OCR" width="100%" /><br />
      <strong>Zero App-Switching &amp; ML Kit Camera OCR</strong><br />
      <sub>Status-bar shortcut, floating clipboard bubble (<code>RayBubbleService.kt</code>), <code>PROCESS_TEXT</code>/<code>ACTION_SEND</code>, and live Base58 camera OCR.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/04-you-vs-ray-and-mwa.png" alt="You vs. Ray Widget Moods & Devnet SPL Mirror Receipt" width="100%" /><br />
      <strong>You vs. Ray Widget &amp; Devnet Explorer Proof</strong><br />
      <sub>Reactive <code>😂</code> / <code>😡</code> override home-screen widget paired with Metaplex V3 Devnet SPL Mirror receipts.</sub>
    </td>
  </tr>
</table>

---

## How CoinGecko Analyst API Drives Every Decision

Ray's cloud backend (`supabase/functions/ray-api/index.ts` and `backend/coingecko.py`) keeps all API keys server-side and joins four **CoinGecko Onchain Analyst** endpoints (`https://pro-api.coingecko.com/api/v3/onchain` via `x-cg-pro-api-key`) per lookup:

1. **Joined On-Chain Token & Holder Telemetry (`POST /check`)**
   - Combines `/networks/solana/tokens/{mint}`, `/info`, `/top_holders` (preserving LP pools cleanly), and `/pools/trending_pools`.
   - Extracts **GT Score**, **Pool Liquidity (`reserve_in_usd`)**, **Mint & Freeze Authority status**, **Developer Holding %**, **LP-inclusive Top 10 Holder Concentration**, **Social Channels**, and **24h Buy/Sell counts & USD volume**.
   - Handles Pump.fun beta holder indexing delays (`holders: null` → `"Indexing..."`) and normalizes unverified `market_cap_usd` to `fdv_usd` cleanly without crashing or fabricating metrics.
2. **8-Factor Deterministic Safety Grading + Dynamic Counter-Picks**
   - Verdicts (`SAFE`, `CAUTION`, `HIGH_RISK`) and `0–100` Safety Scores are computed deterministically across 8 transparent factors—never hallucinated by an LLM.
   - When a scanned token triggers `CAUTION` or `HIGH_RISK`, `counter_pick` matches a safer liquid asset in a similar market-cap tier from live `/trending_pools` and CoinGecko xStocks; `SAFE` tokens keep `counter_pick: null`.
   - An optional DeepSeek layer explains the risk breakdown in plain English without modifying the deterministic score.
3. **Live 13 Solana Tokenized xStocks (`GET /stocks`) & 30s Universe Refresh (`GET /universe`)**
   - Serves live CoinGecko pricing and 24h changes for 13 Solana tokenized equities (`NVDAx`, `AAPLx`, `TSLAx`, `MSFTx`, `GOOGLx`, `AMZNx`, and more) alongside trending tokens on a 30-second cache/token-bucket cycle to protect API quota.

---

## How Solana Mobile Wallet Adapter (MWA) Executes Devnet SPL Mirrors

Ray tracks whether overriding Ray outperforms Ray's advice (`You vs. Ray`) using **real Devnet SPL Mirror tokens** priced at **live CoinGecko Mainnet USD**—never fake local balances:

```text
User taps Follow (Ray) or Override (Token) with custom SOL size (0.01 / 0.05 / 0.10 / Custom)
        │
        ▼
[1] POST /faucet/claim ──► Treasury drips 0.20 Devnet SOL (gasless onboarding for judges)
        │
        ▼
[2] POST /trade/build  ──► Auto-deploys Devnet SPL Mirror with Metaplex Metadata V3 (~3s if new)
        │                  Quotes exact units from live CoinGecko Mainnet USD price
        │                  Returns partially signed Devnet SPL mint + transfer transaction
        ▼
[3] MWA transact()     ──► wallet.authorize() + wallet.signAndSendTransactions([tx]) on Seeker
        │
        ▼
[4] POST /trade/confirm ─► Verifies on-chain Devnet tx + printed Explorer URL, logs rec_* pair
```

- **Instant Auto-Deployment (`~3s`)**: Scanning and buying any newly launched Mainnet token lazily deploys its 6-decimal Devnet SPL Mirror with Metaplex Metadata V3 on demand and delivers it straight to the connected wallet.
- **Accountability (`rec_*` Tracking & Reactive `😂` / `😡` Widget)**: Overriding Ray logs both your token entry and Ray's rejected recommendation, driving the live **4×2 Android home-screen widget** (laughing `😂` when your override loses vs. angry `😡` when your override beats Ray).

---

## Native Android Engineering

[`mobile/plugins/withRayNativeAndroid.js`](mobile/plugins/withRayNativeAndroid.js) injects custom Kotlin modules and Android manifest intents directly during Expo prebuild:

- **Status-Bar Quick-Scan Notification**: Persistent notification shortcut for one-tap clipboard scanning from any screen.
- **Floating Clipboard Bubble ([`RayBubbleService.kt`](mobile/android-native/RayBubbleService.kt))**: `SYSTEM_ALERT_WINDOW` overlay detecting copied Solana CAs or X/Telegram URLs and surfacing a *Forward to Ray* pill without app-switching.
- **System Share & Text Selection ([`OverlayActivity.kt`](mobile/android-native/OverlayActivity.kt))**: Registers `ACTION_SEND` (`text/*`) and `ACTION_PROCESS_TEXT` so highlighting text in X or Telegram launches Ray's translucent overlay directly over the host app.
- **Camera QR + On-Device ML Kit OCR**: Live `expo-camera` + Google ML Kit text recognition reads raw 32–44 character Base58 Solana addresses directly off nearby phone/laptop screens or QR codes.
- **Home-Screen Mood Widget ([`RayWidgetProvider.kt`](mobile/android-native/RayWidgetProvider.kt))**: Native 4×2 Android widget synced via `SharedPreferences` ([`RayPackage.kt`](mobile/android-native/RayPackage.kt)).

---

## Cloud & Mobile Setup (`.env.example`)

Never commit `.env`, API keys, or Treasury private keys to git. Copy `.env.example` locally or configure secrets in Supabase / EAS:

```sh
cp .env.example .env
```

### 1. Supabase Edge Function (`supabase/functions/ray-api/`)
Primary serverless backend (`verify_jwt = false` configured in [`supabase/config.toml`](supabase/config.toml) for mobile MWA access):

```sh
supabase secrets set \
  COINGECKO_API_KEY=your_analyst_key \
  COINGECKO_API_TIER=analyst \
  DEEPSEEK_API_KEY=your_deepseek_key \
  SOLANA_RPC_URL=https://api.devnet.solana.com \
  SOLANA_MAINNET_RPC_URL=https://api.mainnet-beta.solana.com \
  TREASURY_SECRET_KEY=your_devnet_treasury_key

supabase functions deploy ray-api --no-verify-jwt
```

### 2. Local FastAPI Backend Alternative (`backend/`)

```sh
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements-dev.txt
backend/.venv/bin/pytest -q backend/tests
```

### 3. Expo React Native Android App (`mobile/`)

```sh
cd mobile
npm ci
export EXPO_PUBLIC_RAY_API_URL="https://<your-project-ref>.supabase.co/functions/v1/ray-api"
npx tsc --noEmit
npm run build:prod-apk
```

---

## Repository Structure

- [`mobile/`](mobile/) — Expo SDK 52 / React Native Android app, Liquid Glass UI, MWA 2.2 wallet flow, ML Kit OCR camera, and custom Android Kotlin plugin.
- [`supabase/functions/ray-api/`](supabase/functions/ray-api/) — Production Deno Edge Function (`Check`, `Stocks`, `Universe`, `Trade/Build`, `Trade/Confirm`, `Faucet`, `Scoreboard`).
- [`backend/`](backend/) — Feature-synced Python FastAPI service and pytest verification suite.
- [`web/`](web/) — Public minimalist product website deployed at [ray-website-five.vercel.app](https://ray-website-five.vercel.app).
- [`docs/screenshots/`](docs/screenshots/) — `v1.0.0` studio showcase screenshots.

---

*Built for the Superteam × CoinGecko Long Tail Solana Mobile Hackathon · Powered by **CoinGecko Analyst API** & **Solana Mobile MWA**.*
