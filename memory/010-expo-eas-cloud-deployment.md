# 010 — Expo EAS Cloud Android APK Deployment (`@damien15_5/ray`)

## Summary of Changes

1. **EAS Upload & Lockfile Preparation**
   - Created `mobile/.easignore` excluding `node_modules/`, `.expo/`, `dist/`, `web-build/`, `*.apk`, `*.aab`, and `.env*` so cloud build archives stay lightweight (~6.5 MB).
   - Synced `mobile/package-lock.json` and installed dependencies via `npm ci` in `mobile/` so Expo SDK 52 (`52.0.0`) and `./plugins/withRayNativeAndroid` resolve cleanly.
   - Ran `.\node_modules\.bin\tsc.cmd --noEmit` in `mobile/` (`TSC_OK` — 0 TypeScript errors).

2. **EAS Project Initialization & Cloud Build**
   - Linked `@damien15_5/ray` in `mobile/app.json` (`extra.eas.projectId = "adafa625-e8f3-43c4-bd1d-803220186339"`).
   - Generated remote Android Keystore in Expo Cloud and queued an Android `.apk` build (`preview` profile, `INTERNAL` distribution, `EXPO_PUBLIC_RAY_API_URL = https://utyotajopicntbdbkbgk.supabase.co/functions/v1/ray-api`).
   - **Build ID**: `a3770e88-64d8-4daf-8ced-c5667da34c78`
   - **Build Dashboard URL**: `https://expo.dev/accounts/damien15_5/projects/ray/builds/a3770e88-64d8-4daf-8ced-c5667da34c78`
   - Verified via Expo GraphQL API: `status: "IN_QUEUE"`, `platform: "ANDROID"`, `buildProfile: "preview"`.
