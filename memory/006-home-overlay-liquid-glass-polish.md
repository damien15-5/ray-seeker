# 006 — Liquid Glass Polish: Home & Overlay

## Files Modified
- `mobile/src/screens/RayHomeScreen.tsx`
- `mobile/src/screens/OverlaySheet.tsx`

## Changes Made
1. **`RayHomeScreen.tsx`** (preserving `RayHomeScreenProps` 100% intact):
   - Added smooth pulsing breathing animation (`Animated.loop` with `Easing.inOut(Easing.sin)` on `opacity` and `transform: [{ scale }]`, `useNativeDriver: true`) on `liveDot` next to `Ray`, honoring `AccessibilityInfo.isReduceMotionEnabled()`.
   - Added animated frosted glass shimmer placeholder bars (`shimmerBarPrice`, `shimmerBarBadge`) inside Live Universe rows when `universe === null` instead of static dashes.
   - Enforced `>=44x44pt` touch targets (`conduitPill`, `explorerRow`, `iconDroplet`, `walletDroplet`, `circleBtn`, `scanCircleBtn`, `quickChip`, `dripPill`) and mode-aware high-contrast foreground tones for light and dark glass (`tones`), with zero emojis.

2. **`OverlaySheet.tsx`** (preserving `OverlaySheetProps` 100% intact):
   - Replaced the bare loading spinner in `!result && busy` with a structured animated frosted glass skeleton pulse (`Animated.loop`, `useNativeDriver: true`, reduced-motion aware) featuring a live status banner, verdict + GT ring placeholders, 3-column metrics strip placeholders, roast card shimmer lines, and mirror/CTA placeholders.
   - Added spring scale feedback (`Animated.spring`, `useNativeDriver: true`) on `closeDroplet` (44x44pt) and `mirrorPill`, split the mirror copy button and explorer link button into sibling touch targets (`>=44pt`), and tightened `counter_pick` + `mirror` flex constraints (`minWidth: 0`, `flexShrink: 0`, `adjustsFontSizeToFit`) for clean 360dp alignment with WCAG contrast and zero emojis.
