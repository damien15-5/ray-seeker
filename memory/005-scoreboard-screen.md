# 005 — Scoreboard & SVG Chart Screen

## Summary
Implemented `mobile/src/screens/ScoreboardScreen.tsx` using the liquid-glass theme (`useGlassTheme`, `tabularStyle`), `GlassCard` / `GlassButton` primitives, `Ionicons` vector icons (zero emojis), and `react-native-svg` cumulative comparison charts.

## Files Changed
- `mobile/src/screens/ScoreboardScreen.tsx`
  - Defined and exported `ScoreboardScreenProps`, `ScoreboardTrade`, `ScoreboardScreen` (named and default export).
  - Header with `"You vs. Ray"`, `"Verified Devnet SPL balances · Live CoinGecko pricing"`, accessible refresh icon button, pull-to-refresh `RefreshControl`, and wallet status pill / connect CTA.
  - Side-by-side glass KPI cards (`"YOUR OVERRIDES"` and `"RAY PICKS"`) displaying tabular ROI %, cost basis (`cost_usd`), PnL, and `trade_count` trades.
  - Responsive `react-native-svg` cumulative ROI chart (`Svg`, `Defs`, `LinearGradient`, `Stop`, `Path`, `Line`, `Circle`) plotting smooth curves for `RAY` (`#10B981`) vs `YOU` (`#EF4444`) with hairline grid lines, legend dots, and an empty-state callout when `trades.length === 0`.
  - On-chain Devnet mirror holdings list (`board?.holdings`) showing `on_chain_amount`, shortened `address`, live `price_usd`, `pnl_usd`, `roi_pct`, `FOLLOWED RAY` / `OVERRIDDEN` decision pill, and 1-tap `Explorer ↗` link.
  - Recent signed activity list (`trades`) with `side`, `sol_amount`, and 1-tap `Explorer ↗` links, plus `"Powered by CoinGecko"` attribution footer.

## Verification
- Verified no surrogate-pair emojis in `mobile/src/screens/ScoreboardScreen.tsx`.
- Note: `tsc` and `mobile/node_modules` are not installed in this environment, so TypeScript compilation was not executed locally.
