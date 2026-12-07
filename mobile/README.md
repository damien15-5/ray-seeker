# Ray mobile

Ray starts from the official [Solana Mobile Expo template](https://github.com/solana-mobile/solana-mobile-expo-template). It uses Mobile Wallet Adapter on Devnet and credits CoinGecko and GeckoTerminal for market data. Devnet Mirror tokens are not mainnet assets.

Set `EXPO_PUBLIC_RAY_API_URL` to the public URL of the Ray backend before starting Expo or building. The app contains no backend keys. Install dependencies with `npm ci`; run `npx expo prebuild -p android --clean`, then `cd android && ./gradlew assembleDebug --max-workers=4`. A debug build uses the Expo development server (`npx expo start --dev-client`); it is not a standalone release build. Install a compatible Android wallet configured for Devnet. A funded backend treasury is required for real faucet claims and mirror trades.

The Android config plugin regenerates the text-selection/share activity, widget and native bridge. The widget reflects the most recent scoreboard refresh in the app; its periodic update redraws cached values. Run `npx tsc --noEmit` and `npm test` for the TypeScript and address-extractor checks.
