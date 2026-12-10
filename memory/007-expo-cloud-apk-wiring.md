# 007 — Expo Cloud APK Config & App Wiring

## Summary
Wired the Ray mobile app and Expo EAS cloud APK build profiles to the live 24/7 Supabase Edge Function backend (`https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api`), aligned Daylight Silk splash/adaptive-icon backdrop colors, and integrated `LiquidSplashView` on standard app launch.

## Edits
- `mobile/src/services/api.ts`: Set `BASE` default fallback to `https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api` when `EXPO_PUBLIC_RAY_API_URL` is unset.
- `mobile/eas.json`: Added `env.EXPO_PUBLIC_RAY_API_URL` (`https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api`) to both `preview` and `production` build profiles while preserving `"android": { "buildType": "apk" }`.
- `mobile/app.json`: Updated `expo.splash.backgroundColor` and `expo.android.adaptiveIcon.backgroundColor` to `#E8F0FE` to match the Daylight Silk splash and icon artwork.
- `mobile/App.tsx`: Imported `LiquidSplashView` from `./src/components/glass` and rendered it over `RayShell` on initial mount only when `!raySharedText`, dismissing via `onFinish` so external `OverlayActivity` launches (`raySharedText`) open instantaneously.
- `.env`: Updated `EXPO_PUBLIC_RAY_API_URL` to `https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api` without altering any existing credentials.

## Verification
- Parsed `mobile/eas.json` and `mobile/app.json` via Python `json.load` (`JSON_OK`).
- Note: `mobile/node_modules` is not installed locally in this workspace, so TypeScript (`tsc --noEmit`) was not run locally.
