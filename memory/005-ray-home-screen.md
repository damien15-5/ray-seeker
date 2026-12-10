# 005 — Ray Home & Live Universe Screen

## Summary
Created `mobile/src/screens/RayHomeScreen.tsx` implementing a Liquid Glassmorphism Home & Live Universe screen matched to `glassTheme.ts`, `api.ts`, and `components/glass/index.ts`.

## Files Changed
- `mobile/src/screens/RayHomeScreen.tsx`
  - Exported `RayHomeScreenProps` and `RayHomeScreen` (named and default exports).
  - Implemented the minimalist top header with `RAY` wordmark, `LIVE · 30s` emerald glass pill, 44x44 `sunny-outline`/`moon-outline` theme toggle (`useGlassTheme`), and non-blocking MWA wallet status pill (`7xKp…9mQ2` or `Auto-MWA`).
  - Built the Hero Frosted Reality Check Scanner Card (`GlassCard strong`) with `REALITY CHECK · COINGECKO X-RAY` eyebrow, `"See the risk before the rush."` headline, multiline accessible `TextInput`, and `Paste` + `Scan with Ray` `GlassButton` actions.
  - Built the horizontal Live CoinGecko Universe Strip (`ScrollView` of `148px` `GlassCard` tiles) showing symbol, tabular `price_usd`, 24h `%` badge (`trending-up`/`trending-down`), mirror badge (`dJUP`, `dSOL`, etc. or `Mirror`), and fallback preview items while loading.
  - Built the Quick-Test Bench `GlassCard` with 3 interactive `minHeight: 54` glass rows (`RUGME (LIBRA)`, `JUP`, `NVDAx`) using `Ionicons` only.
  - Built the Devnet Gasless Treasury Faucet `GlassCard` displaying `treasury?.balance_sol` (`toFixed(2)`), gasless claim `GlassButton`, conditional Explorer link for `lastClaimSig`, and `"Inspect Mainnet ↔ Devnet Mirror Bridge"` trigger (`onOpenMirrors`).

## Verification
- Verified imports, prop types, `Ionicons` glyph names, and strict TypeScript narrowing directly against `mobile/src/theme/glassTheme.ts`, `mobile/src/services/api.ts`, and `mobile/src/components/glass/index.ts`.
- `npx tsc --noEmit` could not execute because `mobile/node_modules` is not installed locally in the workspace.
