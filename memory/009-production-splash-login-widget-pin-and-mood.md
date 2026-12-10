# 009 — Production Splash MWA Login, 1-Tap Widget Pinning, Widget Mood & Live Cloud Verification

## Summary of Changes

1. **Splash Screen MWA Wallet Login (`mobile/src/components/glass/LiquidSplashView.tsx`, `mobile/App.tsx`)**
   - Upgraded `LiquidSplashView` into the app's real Solana Mobile Wallet Adapter login front door:
     - Returning users (`wallet` hydrated from `AsyncStorage`) see `"Connected · <short_addr>"` and smoothly transition into the app.
     - Unconnected users see a frosted Liquid Glass login card on the splash screen with `"Connect Solana Wallet"` (invoking MWA `connectWallet()`) and `"Explore Live Prices First"`.
   - Added `handleWalletPress` in `mobile/App.tsx` supporting Copy Address, Switch Wallet, and Disconnect (returning cleanly to the splash login gate).

2. **1-Tap Pin Ray Widget to Home Screen (`RayPackage.kt`, `RayHomeScreen.tsx`, `ScoreboardScreen.tsx`, `App.tsx`)**
   - Added `@ReactMethod fun requestPinWidget(promise: Promise)` in `mobile/android-native/RayPackage.kt` using `AppWidgetManager.requestPinAppWidget` (Android O+), with a clean fallback instruction dialog on older/custom launchers.
   - Added `"Pin Widget"` glass card in `RayHomeScreen.tsx` and `"Pin You vs. Ray Widget to Home Screen"` CTA in `ScoreboardScreen.tsx`.

3. **Widget Override Mood (`😂` / `😡`) (`ray_widget.xml`, `RayPackage.kt`, `RayWidgetProvider.kt`, `App.tsx`)**
   - Added `@+id/ray_tile_label` to `mobile/android-native/layout/ray_widget.xml`.
   - Added `@ReactMethod fun updateWidgetState(you, ray, ticker, mood)` in `RayPackage.kt`.
   - In both `RayWidgetProvider.kt` (`onUpdate`) and `App.tsx` (`computeOverrideMood`), when the user has gone against Ray (`you.trade_count > 0` and non-null `roi_pct`), the widget header renders `"Ray 😂"` if Ray is beating the user's overrides or `"Ray 😡"` if Ray is losing against the user's overrides (neutral `"Ray"` otherwise).

4. **Zero-Demo Production Polish (`ScoreboardScreen.tsx`, `RayHomeScreen.tsx`)**
   - Removed fake preview curves and `(Preview)` labels in `ScoreboardScreen.tsx` (flat `0%` baseline until real confirmed Devnet trades exist) and removed `"Demo"` label in `RayHomeScreen.tsx`.

5. **Logo, Splash Art & Interactive Preview**
   - Generated custom optical glass prism logo (`mobile/assets/icon.png`, `adaptive-icon.png`, `favicon.png`) and Daylight Silk splash (`mobile/assets/splash.png`); deleted unused `mobile/assets/background.png`.
   - Updated `ray_glass_ui_preview.html` with splash MWA login, Pin Widget button, and interactive widget mood toggles.
