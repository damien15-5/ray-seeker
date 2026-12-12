# Memory 016 — Ray Product Website, Public GitHub Store & Pages Hosting

- **Date**: 2026-12-12
- **Web Folder**: `c:\Users\user\Desktop\Ray\web\` (`index.html`, `styles.css`, `app.js`, `vercel.json`, `assets/icon.png`)
- **APK Download Asset**: `https://github.com/damien15-5/ray-seeker/releases/download/v1.0.0/Ray-v1.0.0.apk` (`125.30 MB`, build `b4a363b5-2cb8-462b-a731-821f82ef12f1`)
- **Live Vercel Production URL**: `https://ray-website-five.vercel.app` (project `ray-website` / `prj_Ep9bdPKrF5TSN2vzx9vystWb2jSU`, deployment `dpl_3i2jNWRrAcQGqzypfqyJXF4hKcXo`, `READY`, unauthenticated `HTTP 200`)
- **Live GitHub Pages URL**: `https://damien15-5.github.io/ray-website/`

## What Was Built
1. **Ray Liquid Glass Product Website (`web/`)**
   - Built with matching Midnight Obsidian & Daylight Silk glassmorphism tokens (`styles.css`), theme switcher, responsive layout, tabular numerals, and inline vector icons.
   - **Interactive Hero Scanner**: Lets visitors test `LIBRA`, `Pippin`, `JUP`, `NVDAx`, or any Solana CA live against `https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api/check` (with offline snapshot fallback) showing the Safety Score ring, 8-factor grading breakdown, and dynamic Ray Recommendation.
   - **YouTube Walkthrough Embed**: Embedded `https://youtu.be/-sW5wy_T8Rk?si=664twraLEgwBnikk` (`youtube.com/embed/-sW5wy_T8Rk`) with 4-step walkthrough timeline.
   - **Deep-Dive Sections**:
     - **CoinGecko Onchain Analyst + Solana Mobile MWA v2 Architecture** detailing all 4 joined CoinGecko endpoints, 8 graded risk factors, backend quota protection, ~3s Devnet SPL mirror auto-deployment with Metaplex Token Metadata V3, Mainnet pricing inside Devnet wallets, and the 0.20 SOL faucet.
     - **Live 13 Solana Tokenized xStocks Shelf** hydrated from `GET /stocks` with click-to-scan.
     - **You vs. Ray Interactive Widget Mood Simulator** explaining when Ray laughs (`😂`) vs. reacts angrily/cries (`😡`) on overrides, paired with a live 4×2 Android glass widget replica.
     - **Cross-App Paste-to-Ray Guide** covering the Status-Bar Notification shortcut, Floating Ray Bubble (`RayBubbleService.kt`), Share/Export intents (`ACTION_SEND` + `ACTION_PROCESS_TEXT`), and Camera QR + ML Kit OCR.
     - **Download APK Banner & Attribution Footer** linking directly to the public GitHub Release APK (`125.30 MB`) with zero Expo login required, plus prominent CoinGecko and Solana attribution.
   - Added `web/vercel.json` for 1-click Vercel deployment and published both `damien15-5/ray-seeker` and standalone `damien15-5/ray-website` (with GitHub Pages enabled).
