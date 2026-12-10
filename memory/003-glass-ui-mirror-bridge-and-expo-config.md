# 003 — Overlay Bug Fix, Mainnet-to-Devnet Mirror Bridge, Liquid Glass UI & Expo Cloud Config

## Summary of Changes

1. **Overlay Dismiss Bug Fix & Glass Native Android Widget**
   - `mobile/android-native/RayPackage.kt`: Guarded `closeOverlay()` with `if (currentActivity?.javaClass?.simpleName == "OverlayActivity") { currentActivity?.finish() }` so React Native can safely call `closeOverlay()` on every dismiss without closing `MainActivity`. Added `updateUniverse(you, ray, ticker)`.
   - `mobile/android-native/drawable/`: Added 4 glass XML drawables (`ray_widget_glass_bg.xml`, `ray_widget_tile_glass.xml`, `ray_widget_live_pill.xml`, `ray_widget_cta_pill.xml`).
   - `mobile/android-native/layout/ray_widget.xml`, `xml/ray_widget_info.xml`, `RayWidgetProvider.kt`: Redesigned home-screen widget with glass card styling, `LIVE · 30s` badge, 2-column `YOU (OVERRIDES)` / `RAY (FOLLOWED)` ROI tiles, live CoinGecko `/universe` ticker, and `Scan Clipboard` button.
   - `mobile/plugins/withRayNativeAndroid.js`: Updated native asset copy loop to include `drawable` alongside `layout`, `xml`, and `values`.

2. **Mainnet ↔ Devnet Contract Mirror Bridge (Backend)**
   - `backend/solana_treasury.py`: Enriched `resolve_mint()` to persist `name` and `mainnet_address` while keeping backwards compatibility with legacy `mirror_registry.json` entries; added `get_mirror()` and `list_mirrors()`.
   - `backend/main.py`: Added `GET /mirrors`, `POST /mirrors/resolve` (auto-deploys unknown Mainnet CAs to Devnet SPL mirrors even when CoinGecko metadata is sparse), and `mirror` metadata inside `POST /check`.
   - `backend/tests/test_backend.py`: Added tests for `get_mirror`, `list_mirrors`, `GET /mirrors`, `POST /mirrors/resolve`, and `POST /check` mirror metadata.

3. **Liquid Glassmorphism Design System & Modular Expo Screens (`mobile/src/`)**
   - `mobile/src/theme/glassTheme.ts`: Added `LIGHT_GLASS` (default) and `DARK_GLASS` semantic palettes with `ThemeProvider` + `AsyncStorage` (`ray.theme`) persistence.
   - `mobile/src/services/api.ts`: Added typed interfaces and methods for `/health`, `/universe`, `/mirrors`, and `/mirrors/resolve`.
   - `mobile/src/components/glass/`: Built `AmbientBackground`, `GlassCard`, `GlassButton`, `GlassSlider`, `GlassSegmentedControl`, and `FloatingGlassDock` using `expo-blur`, `expo-linear-gradient`, `@expo/vector-icons` (`Ionicons`, zero emojis), and spring press animations.
   - `mobile/src/screens/`: Built `RayHomeScreen.tsx`, `MirrorsScreen.tsx`, `OverlaySheet.tsx`, `ScoreboardScreen.tsx` (with `react-native-svg` cumulative ROI chart), and `RulesScreen.tsx`.
   - `mobile/App.tsx`: Wired all 4 screens, translucent `OverlaySheet`, 30s `/universe` polling, native widget sync, seamless auto-MWA authorization on `claim`/`trade`, and unconditional `closeOverlay()` call on dismiss.

4. **Expo Cloud Deployment Configuration**
   - `mobile/package.json`: Added `expo-blur`, `expo-linear-gradient`, `@expo/vector-icons`, `react-native-svg`, plus `build:apk` and `build:prod-apk` scripts.
   - `mobile/app.json` & `mobile/eas.json`: Configured `userInterfaceStyle: "automatic"`, `#EEF2F8` light-glass splash/icon background, and `"android": { "buildType": "apk" }` for `preview` and `production` EAS cloud builds.

## Verification
- `pytest -v backend/tests`: **19 passed, 0 failed**.
- `node -c mobile/plugins/withRayNativeAndroid.js`: Syntax valid.
- Validated JSON syntax for `mobile/app.json`, `mobile/eas.json`, `mobile/package.json` and resolved all relative imports across `mobile/App.tsx`, `mobile/src/screens/*.tsx`, and `mobile/src/components/glass/*.{ts,tsx}`.
