# 004 — Native Android Glass Widget & Overlay Dismiss Fix

## Summary
Upgraded the native Android home-screen widget to a glassmorphic Universe layout, added live `/universe` ticker fetching in the widget provider, fixed `RayModule.closeOverlay()` so dismissing from `MainActivity` is a safe no-op, and updated the Expo config plugin to copy the new `drawable` resources.

## Files Changed
- `mobile/android-native/RayPackage.kt`
  - Guarded `closeOverlay()` with `currentActivity?.javaClass?.simpleName == "OverlayActivity"` before calling `finish()`.
  - Added `@ReactMethod fun updateUniverse(you: String, ray: String, ticker: String)` storing `you_roi_str`, `ray_roi_str`, and `ticker_str` in `SharedPreferences("ray_widget", 0)` and broadcasting `ACTION_APPWIDGET_UPDATE`.
  - Kept `@ReactMethod fun update(you: String, ray: String)` backwards compatible and extracted `broadcastWidgetUpdate()`.
- `mobile/android-native/drawable/ray_widget_glass_bg.xml`
- `mobile/android-native/drawable/ray_widget_tile_glass.xml`
- `mobile/android-native/drawable/ray_widget_live_pill.xml`
- `mobile/android-native/drawable/ray_widget_cta_pill.xml`
  - Created glassmorphic card, tile, live badge pill, and emerald CTA pill XML drawables.
- `mobile/android-native/xml/ray_widget_info.xml`
  - Updated `android:minWidth` to `250dp`.
- `mobile/android-native/layout/ray_widget.xml`
  - Built 2-column glass Universe widget layout with `RAY · UNIVERSE`, `live_badge`, `you_roi` (`YOU (OVERRIDES)`), `ray_roi` (`RAY (FOLLOWED)`), `universe_ticker`, clickable `scan` CTA pill, and CoinGecko attribution.
- `mobile/android-native/RayWidgetProvider.kt`
  - Updated `render(...)` to bind `you_roi_str`, `ray_roi_str`, and `ticker_str` directly (without redundant `"YOU  "`/`"RAY  "` prefixes).
  - Updated `onUpdate(...)` to fetch `/universe` for top 3 priced tokens into `ticker_str` and, when `wallet` is non-empty, fetch `/scoreboard?wallet=...` for `you_roi_str` and `ray_roi_str`.
- `mobile/plugins/withRayNativeAndroid.js`
  - Added `'drawable'` to the resource directory copy loop (`['drawable','layout','xml','values']`).

## Verification
- All 8 XML files under `mobile/android-native/` parsed cleanly as well-formed XML.
- `node --check mobile/plugins/withRayNativeAndroid.js` exited with `0`.
- `node -e "require('.../mobile/plugins/withRayNativeAndroid.js')"` failed with `Cannot find module '@expo/config-plugins'` because `mobile/node_modules` is not installed in the workspace.
