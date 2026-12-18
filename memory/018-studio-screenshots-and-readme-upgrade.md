# 018 — Studio Showcase Screenshots & README Upgrade

**Date:** 2026-12-18  
**Files Changed:** `docs/screenshots/01-home-and-xstocks.png`, `docs/screenshots/02-verdict-and-audit.png`, `docs/screenshots/03-cross-app-and-ocr.png`, `docs/screenshots/04-you-vs-ray-and-mwa.png`, `README.md`  
**Removed:** 5 legacy v0.1 preview images (`home-treasury.png`, `verdict-libra-overlay.png`, `process-text-current.png`, `fake-wallet-ready.png`, `fake-wallet-setup.png`)

## Summary of Changes

1. **4 High-Resolution Studio Showcase Screenshots (`1760×2480` PNGs)**:
   - Built `scratch/render_screenshots.py` and captured 4 Retina-scale (`2x`) artboards via headless Google Chrome framed inside brushed titanium Solana Seeker hardware bezels over a light architectural studio canvas.
   - `01-home-and-xstocks.png`: Liquid Glass workspace showing `7xKp...9fQa` MWA connection, `+ Add Widget`, `0.20 SOL` gasless faucet, QR/OCR scanner, and 6 live Solana Tokenized xStocks cards with sparklines.
   - `02-verdict-and-audit.png`: `LIBRA` `HIGH RISK` audit with radial `21/100` safety gauge, tabular telemetry grid, 8-factor CoinGecko breakdown, DeepSeek verdict, `JUP` matched counter-pick (`92/100`), custom SOL sizing, and MWA follow/override buttons.
   - `03-cross-app-and-ocr.png`: Android status-bar shortcut, floating clipboard bubble (`RayBubbleService.kt`), `PROCESS_TEXT`/`ACTION_SEND` intents, live ML Kit Camera OCR locking onto a Base58 mint on a single line, and translucent overlay sheet.
   - `04-you-vs-ray-and-mwa.png`: Native `4×2` Android mood widget (`😂` when overriding & losing, `😡` when overriding & winning), confirmed `You vs. Ray` comparison (`rec_*`), and Devnet SPL Mirror receipt (`2.8s · Metaplex V3`) with printed Explorer proof.

2. **`README.md` Conflict Fix & Production Upgrade**:
   - Resolved all remaining Git merge conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`) cleanly.
   - Added direct download link to `Ray-v1.0.0.apk` (`125.30 MB`), `v1.0.0` GitHub Release link, live Vercel website (`https://ray-website-five.vercel.app`), YouTube walkthrough (`https://youtu.be/-sW5wy_T8Rk?si=664twraLEgwBnikk`), 2×2 screenshot showcase gallery, and updated architecture/setup docs without exposing any credentials.
