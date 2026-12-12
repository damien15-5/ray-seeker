# 017 — Minimalist Editorial Ray Website Redesign

**Date:** 2026-12-12  
**Files Changed:** `web/index.html`, `web/styles.css`, `web/app.js`  
**Live Deployment:** `https://ray-website-five.vercel.app` (Vercel project `ray-website`)

## Summary of Changes

Replaced the previous neon-orb / Liquid Glass website design with a clean, restrained editorial fintech layout inspired by Linear, Stripe, and Apple minimalism while resolving all mobile layout overlaps down to `320px–360px` viewports.

### UI & Layout Improvements
- **Minimalist Design System (`web/styles.css`)**:
  - Daylight editorial default (`#FAFAFA` background, `#FFFFFF` cards, `1px solid #E4E4E7` hairline borders, `#09090B` primary ink) paired with an accessible obsidian dark mode toggle (`data-theme="dark"` persisted to `localStorage`).
  - Removed all `.mesh-orb` radial blur blobs, rainbow gradient text fills, nested decorative glass pills, and decorative emojis outside the requested `You vs. Ray` widget mood face (`😂` / `😡`).
  - Applied `min-width: 0`, `overflow-wrap: anywhere`, `box-sizing: border-box`, and mobile-first responsive grids (`2×2` metrics, `2-column` mobile xStocks grid -> `4-column` desktop, stacked scanner form below `560px`, sticky `64px` header with compact `Get APK`).
- **Preserved Full Product & Hackathon Functionality (`web/index.html`, `web/app.js`)**:
  - Live CoinGecko Onchain Analyst + DeepSeek token scanner (`POST .../ray-api/check`) with presets (`LIBRA`, `Pippin`, `JUP`, `NVDAx`), verdict/score header, Ray Recommendation counter-pick card (for `CAUTION` / `HIGH_RISK`), and collapsible `<details>` 8-factor grading breakdown.
  - Responsive 16:9 YouTube walkthrough embed (`-sW5wy_T8Rk`) + direct link (`https://youtu.be/-sW5wy_T8Rk?si=664twraLEgwBnikk`).
  - Architectural specifications covering the 4 joined CoinGecko Pro endpoints, 8 graded signals, Solana Mobile MWA v2 / Devnet SPL Mirror deployment (~3s), and official APK v1.0.0 download CTA (`125.30 MB`).
  - Live 13 Solana Tokenized xStocks grid (`GET .../ray-api/stocks`) with click-to-scan integration.
  - Interactive `You vs. Ray` 4×2 Android home-screen widget simulator (`Follow Ray`, `Override & Losing 😂`, `Override & Winning 😡`) and numbered `01–04` Android cross-app entry flows (notification shortcut, floating `RayBubbleService.kt`, `ACTION_SEND`/`PROCESS_TEXT`, and ML Kit Camera QR + OCR).

## Verification
- `node --check c:\Users\user\Desktop\Ray\web\app.js` passed (exit `0`).
- Static HTML/CSS/JS assertion script verified zero forbidden gradient/orb patterns, zero leaked keys/tokens, responsive `min-width: 0` / `overflow-wrap: anywhere` rules, and presence of all required hackathon assets/links.
