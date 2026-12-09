# Ray — Solana Mobile Reality Check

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
