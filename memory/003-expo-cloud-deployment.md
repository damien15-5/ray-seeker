# 003 — Expo Cloud Deployment & SDK 52 APK Configuration

## What Changed
- [mobile/package.json](file:///c:/Users/user/Desktop/Ray/mobile/package.json):
  - Kept all existing dependencies and scripts intact.
  - Added Expo SDK 52 compatible dependencies: `@expo/vector-icons` (`~14.0.4`), `expo-blur` (`~14.0.3`), `expo-linear-gradient` (`~14.0.2`), and `react-native-svg` (`15.8.0`).
  - Added EAS APK build scripts: `build:apk` (`npx eas-cli build --platform android --profile preview`) and `build:prod-apk` (`npx eas-cli build --platform android --profile production`).
- [mobile/app.json](file:///c:/Users/user/Desktop/Ray/mobile/app.json):
  - Formatted cleanly with `name: "Ray"`, `slug: "ray"`, `version: "1.0.0"`, `orientation: "portrait"`, `scheme: "ray"`, `userInterfaceStyle: "automatic"`, `icon: "./assets/icon.png"`.
  - Updated `splash` (`./assets/splash.png`, `contain`, `#EEF2F8`) and `android` (`package: "app.ray.seeker"`, `adaptiveIcon` with `./assets/adaptive-icon.png` and `#EEF2F8`), preserving `plugins: ["./plugins/withRayNativeAndroid"]`.
- [mobile/eas.json](file:///c:/Users/user/Desktop/Ray/mobile/eas.json):
  - Configured `preview` and `production` build profiles with `"android": { "buildType": "apk" }` for sideloadable APK builds while keeping `development` (`developmentClient: true`, `distribution: "internal"`).

## Verification
- Validated `mobile/package.json`, `mobile/app.json`, and `mobile/eas.json` with `node -e` `JSON.parse(...)`; all 3 files parsed cleanly (exit code 0).
