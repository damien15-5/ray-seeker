# `012` — Live Camera QR + Google ML Kit Text OCR Scanner & Printed Explorer Transaction URLs

## Summary of Changes

1. **Camera + On-Device OCR Native Setup (`mobile/`)**
   - Installed `expo-camera@~16.0.18` in `mobile/package.json` and `mobile/package-lock.json` and configured the `expo-camera` permission plugin in `mobile/app.json`.
   - Updated `mobile/plugins/withRayNativeAndroid.js` using `withAppBuildGradle` to inject `implementation("com.google.mlkit:text-recognition:16.0.1")`.
   - Added `@ReactMethod fun recognizeTextFromImage(imageUri: String, promise: Promise)` in `mobile/android-native/RayPackage.kt` using Google ML Kit `TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)` and `InputImage.fromFilePath(...)`.

2. **QR & OCR Parsing + Liquid Glass Viewfinder (`mobile/src/services/address.ts`, `CameraScannerModal.tsx`)**
   - Added `extractCameraPayload` (`solana:<CA>` URIs, raw Base58 CAs, DEX/social links, line-wrapped multi-line OCR Base58 CAs) and `extractOcrCandidates` (deduplicated CA / `$TICKER` / token-symbol chips).
   - Created `mobile/src/components/glass/CameraScannerModal.tsx` (exported in `index.ts`) featuring live QR auto-scanning (`CameraView`), torch toggle, animated reticle laser (`useNativeDriver: true`), manual `Read Text (OCR)` capture, `Auto` live OCR polling mode, and tappable detected token chips that route straight into Ray's X-Ray & Custom Buy sheet.

3. **Printed On-Chain Transaction URLs (`RayHomeScreen.tsx`, `ScoreboardScreen.tsx`, `App.tsx`)**
   - Replaced the drip pill in `RayHomeScreen.tsx` with a selectable monospace **On-Chain Receipt** card printing the full `https://explorer.solana.com/tx/<sig>?cluster=devnet` URL with 1-tap `Open Explorer` and `Copy URL` actions, plus `Camera Scan` pill in the top utility strip and a camera button in the search bar.
   - Updated `Signed Activity` in `ScoreboardScreen.tsx` and drip/trade confirmation alerts in `App.tsx` to display the full `explorer.solana.com/tx/...?cluster=devnet` URLs.
   - Updated `ray_glass_ui_preview.html` to reflect Camera Scan + printed Devnet receipt URL.
   - Verified `tsc --noEmit` (`TSC_EXIT:0`), `node -c plugins/withRayNativeAndroid.js`, JSON + 8 Android XMLs valid, `SECRET_HYGIENE_OK`, and queued EAS Cloud Android `.apk` build `a43422ee-20c7-4c16-b58b-e23f653710d9` (`https://expo.dev/accounts/damien15_5/projects/ray/builds/a43422ee-20c7-4c16-b58b-e23f653710d9`).
