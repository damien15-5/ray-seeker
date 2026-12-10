import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { tabularStyle, useGlassTheme } from '../../theme/glassTheme';
import { AmbientBackground } from './AmbientBackground';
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

const ENTRANCE_MS = 260;
const RETURN_HOLD_MS = 650;
const EXIT_MS = 340;

function shortWallet(addr: string): string {
  if (!addr || addr.length <= 10) return addr;
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

/**
 * Apple iOS 26 Daylight/Midnight Silk Liquid Glass launch splash & MWA wallet login screen.
 * Returning users smoothly transition into the live app after warm-up; unconnected users
 * sign in via Solana Mobile Wallet Adapter right from the splash or choose Explore.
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
  const emblemOpacity = useRef(new Animated.Value(0.15)).current;
  const emblemScale = useRef(new Animated.Value(0.92)).current;
  const wordmarkOpacity = useRef(new Animated.Value(0)).current;
  const wordmarkTranslateY = useRef(new Animated.Value(8)).current;
  const rayGlowOpacity = useRef(new Animated.Value(0.4)).current;
  const loginOpacity = useRef(new Animated.Value(0)).current;
  const loginTranslateY = useRef(new Animated.Value(14)).current;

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
            toValue: 1.06,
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

  // Initial entrance animation
  useEffect(() => {
    if (!visible) return undefined;
    let cancelled = false;
    exitStartedRef.current = false;
    setEntranceDone(false);
    setIsExiting(false);

    overlayOpacity.setValue(1);
    overlayScale.setValue(1);
    emblemOpacity.setValue(0.15);
    emblemScale.setValue(0.92);
    wordmarkOpacity.setValue(0);
    wordmarkTranslateY.setValue(8);
    rayGlowOpacity.setValue(0.4);
    loginOpacity.setValue(0);
    loginTranslateY.setValue(14);

    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (cancelled) return;
        setReduceMotion(Boolean(reduced));
        if (reduced) {
          emblemOpacity.setValue(1);
          emblemScale.setValue(1);
          wordmarkOpacity.setValue(1);
          wordmarkTranslateY.setValue(0);
          rayGlowOpacity.setValue(1);
          setEntranceDone(true);
          return;
        }
        Animated.parallel([
          Animated.timing(emblemOpacity, {
            toValue: 1,
            duration: ENTRANCE_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(emblemScale, {
            toValue: 1,
            duration: ENTRANCE_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(wordmarkOpacity, {
            toValue: 1,
            duration: ENTRANCE_MS,
            delay: 60,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(wordmarkTranslateY, {
            toValue: 0,
            duration: ENTRANCE_MS,
            delay: 60,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(rayGlowOpacity, {
            toValue: 1,
            duration: ENTRANCE_MS + 180,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (!cancelled && finished) {
            setEntranceDone(true);
          }
        });
      })
      .catch(() => {
        if (!cancelled) setEntranceDone(true);
      });

    return () => {
      cancelled = true;
    };
  }, [
    visible,
    overlayOpacity,
    overlayScale,
    emblemOpacity,
    emblemScale,
    wordmarkOpacity,
    wordmarkTranslateY,
    rayGlowOpacity,
    loginOpacity,
    loginTranslateY,
  ]);

  // Decide login gate vs smooth auto-exit once wallet state is hydrated
  useEffect(() => {
    if (!visible || !entranceDone || !walletHydrated) return undefined;

    if (wallet) {
      const timer = setTimeout(() => {
        triggerExit(0);
      }, RETURN_HOLD_MS);
      return () => clearTimeout(timer);
    }

    // Show MWA login glass card cleanly
    if (reduceMotion) {
      loginOpacity.setValue(1);
      loginTranslateY.setValue(0);
    } else {
      Animated.parallel([
        Animated.timing(loginOpacity, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(loginTranslateY, {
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
    loginOpacity,
    loginTranslateY,
    triggerExit,
  ]);

  if (!visible) {
    return null;
  }

  const veilColors = isDark
    ? (['rgba(5, 8, 20, 0.36)', 'rgba(9, 17, 36, 0.18)', 'rgba(6, 19, 26, 0.44)'] as const)
    : (['rgba(255, 255, 255, 0.42)', 'rgba(237, 243, 255, 0.18)', 'rgba(235, 247, 244, 0.46)'] as const);

  const haloColors = isDark
    ? (['rgba(56, 189, 248, 0.24)', 'rgba(124, 58, 237, 0.16)', 'rgba(16, 185, 129, 0.0)'] as const)
    : (['rgba(96, 165, 250, 0.28)', 'rgba(167, 139, 250, 0.18)', 'rgba(52, 211, 153, 0.0)'] as const);

  return (
    <Animated.View
      pointerEvents={isExiting ? 'none' : 'auto'}
      accessibilityViewIsModal
      accessibilityLabel="Ray CoinGecko Reality Check wallet login"
      style={[
        styles.overlay,
        {
          opacity: overlayOpacity,
          transform: [{ scale: overlayScale }],
        },
      ]}
    >
      <AmbientBackground style={StyleSheet.absoluteFill}>
        <BlurView
          intensity={isDark ? 42 : 48}
          tint={theme.blurTint}
          style={StyleSheet.absoluteFill}
        />

        <LinearGradient
          pointerEvents="none"
          colors={veilColors}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.stage}>
          <View style={styles.heroCenter}>
            <Animated.View
              style={[
                styles.emblemStack,
                {
                  opacity: emblemOpacity,
                  transform: [{ scale: emblemScale }],
                },
              ]}
            >
              <Animated.View pointerEvents="none" style={[styles.haloWrap, { opacity: rayGlowOpacity }]}>
                <LinearGradient
                  colors={haloColors}
                  start={{ x: 0.15, y: 0.85 }}
                  end={{ x: 0.85, y: 0.15 }}
                  style={styles.haloDisc}
                />
              </Animated.View>

              <View
                style={[
                  styles.medallionShadow,
                  {
                    shadowColor: theme.shadowColor,
                    shadowOpacity: isDark ? 0.5 : 0.16,
                  },
                ]}
              >
                <LinearGradient
                  colors={theme.rimGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.medallionRim}
                >
                  <View
                    style={[
                      styles.medallionShell,
                      { backgroundColor: theme.glassBgStrong },
                    ]}
                  >
                    <BlurView
                      intensity={Math.min(92, theme.blurIntensity + 14)}
                      tint={theme.blurTint}
                      style={styles.medallionBlur}
                    >
                      <LinearGradient
                        pointerEvents="none"
                        colors={theme.sheenGradient}
                        start={{ x: 0.5, y: 0 }}
                        end={{ x: 0.5, y: 1 }}
                        style={styles.medallionSheen}
                      />

                      <Svg width={96} height={96} viewBox="0 0 140 140">
                        <Defs>
                          <SvgLinearGradient id="prismBodyGrad" x1="12%" y1="10%" x2="88%" y2="92%">
                            <Stop
                              offset="0%"
                              stopColor={isDark ? '#E0F2FE' : '#FFFFFF'}
                              stopOpacity={isDark ? 0.42 : 0.78}
                            />
                            <Stop
                              offset="48%"
                              stopColor={isDark ? '#7DD3FC' : '#BAE6FD'}
                              stopOpacity={isDark ? 0.22 : 0.45}
                            />
                            <Stop
                              offset="100%"
                              stopColor={isDark ? '#A78BFA' : '#C4B5FD'}
                              stopOpacity={isDark ? 0.34 : 0.52}
                            />
                          </SvgLinearGradient>

                          <SvgLinearGradient id="prismDepthGrad" x1="0%" y1="15%" x2="100%" y2="85%">
                            <Stop
                              offset="0%"
                              stopColor={isDark ? '#38BDF8' : '#60A5FA'}
                              stopOpacity={isDark ? 0.35 : 0.4}
                            />
                            <Stop
                              offset="55%"
                              stopColor={isDark ? '#818CF8' : '#A78BFA'}
                              stopOpacity={isDark ? 0.32 : 0.36}
                            />
                            <Stop
                              offset="100%"
                              stopColor={isDark ? '#34D399' : '#6EE7B7'}
                              stopOpacity={isDark ? 0.38 : 0.42}
                            />
                          </SvgLinearGradient>

                          <SvgLinearGradient id="prismRimSpectrum" x1="0%" y1="0%" x2="100%" y2="100%">
                            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.95} />
                            <Stop offset="32%" stopColor="#7DD3FC" stopOpacity={0.85} />
                            <Stop offset="66%" stopColor="#C4B5FD" stopOpacity={0.8} />
                            <Stop offset="100%" stopColor="#6EE7B7" stopOpacity={0.9} />
                          </SvgLinearGradient>

                          <SvgLinearGradient id="rayBeamGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                            <Stop offset="0%" stopColor="#34D399" stopOpacity={0.0} />
                            <Stop offset="28%" stopColor="#60A5FA" stopOpacity={0.62} />
                            <Stop offset="62%" stopColor="#FFFFFF" stopOpacity={0.95} />
                            <Stop offset="85%" stopColor="#A5F3FC" stopOpacity={0.75} />
                            <Stop offset="100%" stopColor="#C4B5FD" stopOpacity={0.0} />
                          </SvgLinearGradient>

                          <SvgLinearGradient id="dispersionFanGrad" x1="0%" y1="50%" x2="100%" y2="50%">
                            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.88} />
                            <Stop offset="40%" stopColor="#7DD3FC" stopOpacity={0.48} />
                            <Stop offset="75%" stopColor="#A78BFA" stopOpacity={0.28} />
                            <Stop offset="100%" stopColor="#34D399" stopOpacity={0.0} />
                          </SvgLinearGradient>

                          <RadialGradient id="causticFlare" cx="50%" cy="50%" rx="50%" ry="50%">
                            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={1} />
                            <Stop offset="32%" stopColor="#BAE6FD" stopOpacity={0.82} />
                            <Stop offset="68%" stopColor="#A78BFA" stopOpacity={0.26} />
                            <Stop offset="100%" stopColor="#38BDF8" stopOpacity={0} />
                          </RadialGradient>

                          <RadialGradient id="floorCaustic" cx="50%" cy="50%" rx="50%" ry="50%">
                            <Stop
                              offset="0%"
                              stopColor={isDark ? '#38BDF8' : '#60A5FA'}
                              stopOpacity={isDark ? 0.34 : 0.28}
                            />
                            <Stop
                              offset="55%"
                              stopColor="#34D399"
                              stopOpacity={isDark ? 0.16 : 0.14}
                            />
                            <Stop offset="100%" stopColor="#38BDF8" stopOpacity={0} />
                          </RadialGradient>
                        </Defs>

                        <Ellipse cx="72" cy="119" rx="44" ry="8" fill="url(#floorCaustic)" />

                        <G>
                          <Line
                            x1="6"
                            y1="108"
                            x2="134"
                            y2="40"
                            stroke="url(#rayBeamGrad)"
                            strokeWidth="7"
                            strokeLinecap="round"
                          />
                          <Path
                            d="M 88 64 L 136 28 L 136 52 Z"
                            fill="url(#dispersionFanGrad)"
                            opacity={0.78}
                          />
                        </G>

                        <Path
                          d="M 65 26 Q 73 14 81 26 L 120 96 Q 127 110 112 111 L 34 111 Q 19 110 26 96 Z"
                          fill="url(#prismDepthGrad)"
                          stroke="url(#prismRimSpectrum)"
                          strokeOpacity={0.45}
                          strokeWidth={1.2}
                        />

                        <Path
                          d="M 62 23 Q 70 11 78 23 L 116 93 Q 123 107 108 107 L 30 107 Q 15 107 22 93 Z"
                          fill="url(#prismBodyGrad)"
                          stroke="url(#prismRimSpectrum)"
                          strokeWidth={2}
                        />

                        <Path
                          d="M 65 44 Q 69 37 73 44 L 94 83 Q 98 90 90 90 L 48 90 Q 40 90 44 83 Z"
                          fill={isDark ? 'rgba(6, 14, 30, 0.36)' : 'rgba(255, 255, 255, 0.32)'}
                          stroke="url(#prismRimSpectrum)"
                          strokeOpacity={0.82}
                          strokeWidth={1.6}
                        />

                        <Path
                          d="M 27 91 L 63 26 Q 69 16 75 24"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeOpacity={0.85}
                          strokeWidth={1.6}
                          strokeLinecap="round"
                        />

                        <Circle cx="91" cy="63" r="15" fill="url(#causticFlare)" />
                        <Circle cx="91" cy="63" r="3.2" fill="#FFFFFF" opacity={0.96} />
                      </Svg>
                    </BlurView>
                  </View>
                </LinearGradient>
              </View>
            </Animated.View>

            <Animated.View
              style={[
                styles.copyBlock,
                {
                  opacity: wordmarkOpacity,
                  transform: [{ translateY: wordmarkTranslateY }],
                },
              ]}
            >
              <View style={styles.wordmarkRow}>
                <Text style={[styles.wordmark, { color: theme.ink }]}>Ray</Text>
                <View style={[styles.liveBeacon, { backgroundColor: theme.safe }]} />
              </View>
              <Text style={[styles.caption, { color: theme.inkSecondary }]}>
                CoinGecko Reality Check
              </Text>

              {wallet ? (
                <View
                  style={[
                    styles.connectedBadge,
                    { backgroundColor: theme.safeSoft, borderColor: theme.glassBorder },
                  ]}
                >
                  <Ionicons name="checkmark-circle" size={14} color={theme.safe} />
                  <Text style={[styles.connectedText, tabularStyle, { color: theme.safe }]}>
                    Connected · {shortWallet(wallet)}
                  </Text>
                </View>
              ) : null}
            </Animated.View>
          </View>

          {!wallet && walletHydrated ? (
            <Animated.View
              style={[
                styles.loginDock,
                {
                  opacity: loginOpacity,
                  transform: [{ translateY: loginTranslateY }],
                },
              ]}
            >
              <GlassCard strong radius={32} padding={18}>
                <View style={styles.loginInner}>
                  <View style={styles.loginStatusRow}>
                    <Ionicons name="shield-checkmark-outline" size={16} color={theme.safe} />
                    <Text style={[styles.loginStatusText, { color: theme.inkSecondary }]}>
                      Live CoinGecko Analyst · Solana Devnet
                    </Text>
                  </View>

                  <GlassButton
                    title={connecting ? 'Connecting Wallet…' : 'Connect Solana Wallet'}
                    onPress={onConnectWallet}
                    variant="primary"
                    icon="wallet-outline"
                    loading={connecting}
                  />

                  <GlassButton
                    title="Explore Live Prices First"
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
      </AmbientBackground>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
  },
  stage: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 56,
    paddingBottom: 34,
  },
  heroCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemStack: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  haloWrap: {
    position: 'absolute',
    width: 210,
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloDisc: {
    width: 210,
    height: 210,
    borderRadius: 105,
  },
  medallionShadow: {
    borderRadius: 36,
    shadowOffset: { width: 0, height: 18 },
    shadowRadius: 34,
    elevation: 14,
  },
  medallionRim: {
    borderRadius: 36,
    padding: 1.5,
  },
  medallionShell: {
    borderRadius: 34.5,
    overflow: 'hidden',
  },
  medallionBlur: {
    width: 122,
    height: 122,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  medallionSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 54,
    borderTopLeftRadius: 34.5,
    borderTopRightRadius: 34.5,
  },
  copyBlock: {
    alignItems: 'center',
    gap: 6,
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wordmark: {
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1.4,
  },
  liveBeacon: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 4,
  },
  caption: {
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  connectedBadge: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  connectedText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  loginDock: {
    width: '100%',
  },
  loginInner: {
    gap: 10,
  },
  loginStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 2,
  },
  loginStatusText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
