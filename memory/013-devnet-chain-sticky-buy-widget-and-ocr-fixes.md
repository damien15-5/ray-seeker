# `013` — MWA v2 `solana:devnet` Chain Fix, Sticky Buy Sheet, 4×2 Widget, & Camera OCR/Clipboard Fixes

## Summary of Changes

1. **MWA 2.0 Devnet Network Fix (`mobile/src/hooks/useMwaWallet.ts`, `mobile/App.tsx`)**
   - Switched deprecated `cluster: 'devnet'` to official MWA 2.0 `chain: 'solana:devnet'` in both `connectWallet` and `signAndSendMirrorTrade` so Phantom/Android wallets no longer default to Mainnet when signing Devnet mirror buys.
   - Added `AsyncStorage` caching for `auth_token` (`ray.mwa_auth_token_devnet`) with automatic invalidation on retry or wallet disconnect (`clearWalletAuthToken()`).

2. **Scrollable Verdict Sheet + 20-Word Expandable Summary + Sticky Buy Footer (`mobile/src/screens/OverlaySheet.tsx`)**
   - Added `flexShrink: 1` / `maxHeight: '100%'` and `nestedScrollEnabled` across sheet wrappers and `ScrollView` so the report scrolls smoothly on Android instead of clipping off-screen.
   - Added `truncateWords(..., 20)` + `Expand` / `Close` pill toggle on Ray Analysis.
   - Pinned the custom SOL buy amount selector (`0.01`, `0.05`, `0.10`, `0.20` + custom decimal input), inline `Drip 0.20 SOL` pill, live USD/token estimate, and Verdict CTAs (`Buy`, `Follow Ray`, `Refuse Ray`) inside a sticky bottom footer outside the scroll area.

3. **Compact 4×2 Android Home-Screen Widget (`mobile/android-native/xml/ray_widget_info.xml`, `layout/ray_widget.xml`)**
   - Configured `android:targetCellWidth="4"`, `android:targetCellHeight="2"`, `android:minWidth="250dp"`, `android:minHeight="136dp"`, and tightened padding/font sizing in `ray_widget.xml` so the widget lands readable without manual resizing or excessive height.

4. **Phone-to-Phone Camera OCR & Status-Bar Paste-to-Ray Shortcut**
   - Upgraded `RayPackage.kt` `recognizeTextFromImage` (clean URI/file resolution, line-by-line newline join, temp photo deletion) and added `showQuickScanNotification()` / `hideQuickScanNotification()` + `POST_NOTIFICATIONS` permission in `withRayNativeAndroid.js` (toggled via **"Status Bar Paste-to-Ray"** in `RulesScreen.tsx`).
   - Updated `address.ts` `extractCameraPayload` with per-line whitespace stripping, 2/3-line Base58 joins, and `I`/`l` → `1` OCR lookalike repair.
   - Updated `CameraScannerModal.tsx` to enable live Auto-OCR (`1800ms`) by default, remove `skipProcessing: true` (preserving EXIF orientation), and show live `"Seen: ..."` OCR feedback.
   - Added `readClipboardWithFocusRetry()` in `App.tsx` to handle Android 12–16 window-focus clipboard timing cleanly.

5. **Verification & EAS Cloud `.apk` Build**
   - Aligned `package.json` (`expo@~52.0.49`, `jest@~29.7.0`, `@types/jest@^29.5.14`, `ts-jest@^29.2.5`) and verified: `TSC_EXIT:0`, `PLUGIN_SYNTAX_EXIT:0`, `npx -y expo-doctor` (**18/18 checks passed**), `JSON_OK`, `XML_OK_COUNT: 8`, `SECRET_HYGIENE_OK`.
   - Queued new Expo EAS Cloud Android preview `.apk` build `5d9a214b-07bc-4306-b551-ada0dec7bd98` (`https://expo.dev/accounts/damien15_5/projects/ray/builds/5d9a214b-07bc-4306-b551-ada0dec7bd98`).
