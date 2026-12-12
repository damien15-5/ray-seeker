import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { tabularStyle, useGlassTheme } from '../../theme/glassTheme';
import { GlassCard } from './GlassCard';
import { GlassButton } from './GlassButton';

export interface LiquidSplashViewProps {
  visible: boolean;
  wallet: string;
  walletHydrated: boolean;
  connecting: boolean;
  onConnectWallet: () => void;
  onSkipToExplore: () => void;
  onFinish: () => void;
}

const ENTRANCE_MS = 320;
const RETURN_HOLD_MS = 650;
const EXIT_MS = 300;
const PRISM_ART = require('../../../assets/icon.png');

function shortWallet(addr: string): string {
  if (!addr || addr.length <= 10) return addr;
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

const CAPABILITIES = [
  { icon: 'shield-checkmark-outline' as const, label: 'CoinGecko Onchain' },
  { icon: 'flash-outline' as const, label: 'Instant X-Ray' },
  { icon: 'layers-outline' as const, label: 'Devnet Mirror' },
] as const;

/**
 * Clean dark-obsidian / frosted-glass launch screen & MWA wallet login gate
 * anchored by Ray's 3D crystal prism artwork and high-contrast glass dock.
 */
export function LiquidSplashView({
  visible,
  wallet,
  walletHydrated,
  connecting,
  onConnectWallet,
  onSkipToExplore,
  onFinish,
}: LiquidSplashViewProps) {
  const { mode, theme } = useGlassTheme();
  const isDark = mode === 'dark';

  const [entranceDone, setEntranceDone] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const overlayScale = useRef(new Animated.Value(1)).current;
  const heroOpacity = useRef(new Animated.Value(0)).current;
  const heroTranslateY = useRef(new Animated.Value(12)).current;
  const dockOpacity = useRef(new Animated.Value(0)).current;
  const dockTranslateY = useRef(new Animated.Value(18)).current;
  const auraPulse = useRef(new Animated.Value(0)).current;

  const exitStartedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const triggerExit = useCallback(
    (delayMs = 0, callback?: () => void) => {
      if (exitStartedRef.current) return;
      exitStartedRef.current = true;

      const startExit = () => {
        setIsExiting(true);
        if (reduceMotion) {
          Animated.timing(overlayOpacity, {
            toValue: 0,
            duration: EXIT_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished) {
              callback?.();
              onFinishRef.current();
            }
          });
          return;
        }
        Animated.parallel([
          Animated.timing(overlayScale, {
            toValue: 1.04,
            duration: EXIT_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(overlayOpacity, {
            toValue: 0,
            duration: EXIT_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (finished) {
            callback?.();
            onFinishRef.current();
          }
        });
      };

      if (delayMs > 0) {
        setTimeout(startExit, delayMs);
      } else {
        startExit();
      }
    },
    [overlayOpacity, overlayScale, reduceMotion],
  );

  useEffect(() => {
    if (!visible) return undefined;
    let cancelled = false;
    exitStartedRef.current = false;
    setEntranceDone(false);
    setIsExiting(false);

    overlayOpacity.setValue(1);
    overlayScale.setValue(1);
    heroOpacity.setValue(0);
    heroTranslateY.setValue(12);
    dockOpacity.setValue(0);
    dockTranslateY.setValue(18);
    auraPulse.setValue(0);

    let auraLoop: Animated.CompositeAnimation | null = null;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (cancelled) return;
        setReduceMotion(Boolean(reduced));
        if (reduced) {
          heroOpacity.setValue(1);
          heroTranslateY.setValue(0);
          setEntranceDone(true);
          return;
        }

        Animated.parallel([
          Animated.timing(heroOpacity, {
            toValue: 1,
            duration: ENTRANCE_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(heroTranslateY, {
            toValue: 0,
            duration: ENTRANCE_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (!cancelled && finished) {
            setEntranceDone(true);
          }
        });

        auraLoop = Animated.loop(
          Animated.sequence([
            Animated.timing(auraPulse, {
              toValue: 1,
              duration: 1800,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(auraPulse, {
              toValue: 0,
              duration: 1800,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ]),
        );
        auraLoop.start();
      })
      .catch(() => {
        if (!cancelled) setEntranceDone(true);
      });

    return () => {
      cancelled = true;
      auraLoop?.stop();
    };
  }, [
    visible,
    overlayOpacity,
    overlayScale,
    heroOpacity,
    heroTranslateY,
    dockOpacity,
    dockTranslateY,
    auraPulse,
  ]);

  useEffect(() => {
    if (!visible || !entranceDone || !walletHydrated) return undefined;

    if (wallet) {
      const timer = setTimeout(() => {
        triggerExit(0);
      }, RETURN_HOLD_MS);
      return () => clearTimeout(timer);
    }

    if (reduceMotion) {
      dockOpacity.setValue(1);
      dockTranslateY.setValue(0);
    } else {
      Animated.parallel([
        Animated.timing(dockOpacity, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(dockTranslateY, {
          toValue: 0,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
    return undefined;
  }, [
    visible,
    entranceDone,
    walletHydrated,
    wallet,
    reduceMotion,
    dockOpacity,
    dockTranslateY,
    triggerExit,
  ]);

  if (!visible) {
    return null;
  }

  const auraScale = auraPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1.08],
  });
  const auraOpacity = auraPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 0.85],
  });

  const bgGradient = isDark
    ? (['#050814', '#081022', '#07141F'] as const)
    : (['#EDF3FF', '#E3ECFD', '#EBF7F4'] as const);
  const auraColors = isDark
    ? (['rgba(56, 189, 248, 0.30)', 'rgba(129, 140, 248, 0.22)', 'rgba(52, 211, 153, 0.0)'] as const)
    : (['rgba(56, 189, 248, 0.34)', 'rgba(167, 139, 250, 0.26)', 'rgba(52, 211, 153, 0.0)'] as const);
  const capTextColor = isDark ? '#E2E8F0' : '#1E293B';
  const capIconColor = isDark ? '#7DD3FC' : '#0284C7';
  const capBgColor = isDark ? 'rgba(15, 23, 42, 0.56)' : 'rgba(255, 255, 255, 0.72)';
  const capBorderColor = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.10)';

  return (
    <Animated.View
      pointerEvents={isExiting ? 'none' : 'auto'}
      accessibilityViewIsModal
      accessibilityLabel="Ray Solana smart-contract wallet login"
      style={[
        styles.overlay,
        {
          opacity: overlayOpacity,
          transform: [{ scale: overlayScale }],
        },
      ]}
    >
      <LinearGradient
        colors={bgGradient}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={StyleSheet.absoluteFill}
      >
        {/* Subtle top atmospheric light */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.topGlowWrap,
            { opacity: auraOpacity, transform: [{ scale: auraScale }] },
          ]}
        >
          <LinearGradient
            colors={auraColors}
            start={{ x: 0.2, y: 0.1 }}
            end={{ x: 0.8, y: 0.9 }}
            style={styles.topGlowDisc}
          />
        </Animated.View>

        <View style={styles.stage}>
          {/* Centered Crisp 3D Prism Hero */}
          <Animated.View
            style={[
              styles.heroCenter,
              {
                opacity: heroOpacity,
                transform: [{ translateY: heroTranslateY }],
              },
            ]}
          >
            <LinearGradient
              colors={[
                'rgba(255, 255, 255, 0.42)',
                'rgba(125, 211, 252, 0.22)',
                'rgba(255, 255, 255, 0.10)',
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.prismRim}
            >
              <View style={styles.prismFrame}>
                <Image
                  source={PRISM_ART}
                  style={styles.prismImage}
                  resizeMode="cover"
                  accessibilityLabel="Ray crystal prism emblem"
                />
              </View>
            </LinearGradient>

            <View style={styles.titleBlock}>
              <View style={styles.wordmarkRow}>
                <Text style={[styles.wordmark, { color: theme.ink }]}>Ray</Text>
                <View style={[styles.liveBeacon, { backgroundColor: theme.safe }]} />
              </View>
              <Text style={[styles.tagline, { color: theme.inkSecondary }]}>
                Solana Reality Check · CoinGecko Powered
              </Text>
            </View>

            {/* Clean 3-pill capability strip */}
            <View style={styles.pillsRow}>
              {CAPABILITIES.map((cap) => (
                <View
                  key={cap.label}
                  style={[styles.capPill, { backgroundColor: capBgColor, borderColor: capBorderColor }]}
                >
                  <Ionicons name={cap.icon} size={13} color={capIconColor} />
                  <Text style={[styles.capPillText, { color: capTextColor }]}>{cap.label}</Text>
                </View>
              ))}
            </View>

            {wallet ? (
              <View
                style={[
                  styles.connectedBadge,
                  {
                    backgroundColor: theme.safeSoft,
                    borderColor: theme.glassBorder,
                  },
                ]}
              >
                <Ionicons name="checkmark-circle" size={15} color={theme.safe} />
                <Text style={[styles.connectedText, tabularStyle, { color: theme.safe }]}>
                  Connected · {shortWallet(wallet)}
                </Text>
              </View>
            ) : null}
          </Animated.View>

          {/* Floating Frosted Auth Dock */}
          {!wallet && walletHydrated ? (
            <Animated.View
              style={[
                styles.loginDock,
                {
                  opacity: dockOpacity,
                  transform: [{ translateY: dockTranslateY }],
                },
              ]}
            >
              <GlassCard strong radius={30} padding={18}>
                <View style={styles.loginInner}>
                  <GlassButton
                    title={connecting ? 'Connecting Wallet…' : 'Connect Solana Wallet'}
                    onPress={onConnectWallet}
                    variant="primary"
                    icon="wallet-outline"
                    loading={connecting}
                  />

                  <GlassButton
                    title="Explore Without Wallet"
                    onPress={() => triggerExit(0, onSkipToExplore)}
                    variant="ghost"
                    disabled={connecting}
                    compact
                  />
                </View>
              </GlassCard>
            </Animated.View>
          ) : null}
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
  },
  topGlowWrap: {
    position: 'absolute',
    top: '18%',
    alignSelf: 'center',
    width: 300,
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topGlowDisc: {
    width: 300,
    height: 300,
    borderRadius: 150,
  },
  stage: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 64,
    paddingBottom: 34,
  },
  heroCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  prismRim: {
    width: 128,
    height: 128,
    borderRadius: 36,
    padding: 1.5,
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.26,
    shadowRadius: 28,
    elevation: 14,
  },
  prismFrame: {
    flex: 1,
    borderRadius: 34.5,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  prismImage: {
    width: '100%',
    height: '100%',
  },
  titleBlock: {
    alignItems: 'center',
    gap: 6,
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  wordmark: {
    color: '#F8FAFC',
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: -1.4,
  },
  liveBeacon: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#34D399',
    marginTop: 6,
  },
  tagline: {
    color: '#CBD5E1',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.1,
    textAlign: 'center',
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  capPill: {
    minHeight: 34,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  capPillText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  connectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.42)',
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
  },
  connectedText: {
    color: '#6EE7B7',
    fontSize: 13,
    fontWeight: '700',
  },
  loginDock: {
    width: '100%',
  },
  loginInner: {
    gap: 10,
  },
});

export default LiquidSplashView;
