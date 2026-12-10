import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { GlassButton, GlassCard } from '../components/glass';
import type { CheckResult } from '../services/api';
import { tabularStyle, useGlassTheme } from '../theme/glassTheme';

export interface OverlaySheetProps {
  result: CheckResult | null;
  busy: boolean;
  tradeStep: string | null;
  tradeSizeSol: number;
  wallet: string;
  onFollowRay: () => void;
  onOverrideRay: () => void;
  onClose: () => void;
  onCopyAddress: (addr: string, label: string) => void;
  onOpenExplorerUrl: (url: string) => void;
}

const SHEET_OFFSET = Math.min(520, Math.round(Dimensions.get('window').height * 0.72));

function fmtUsd(v?: number | null): string {
  if (v == null || !Number.isFinite(v)) return 'N/A';
  if (v >= 1000) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v >= 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(6)}`;
}

function fmtLiq(v?: number | null): string {
  if (v == null || !Number.isFinite(v)) return 'N/A';
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${Math.round(v / 1_000)}k`;
  return `$${Math.round(v)}`;
}

function shortAddr(addr?: string | null): string {
  if (!addr) return 'Pending';
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 5)}…${addr.slice(-5)}`;
}

function GtScoreRing({ score, color, trackColor }: { score: number | null; color: string; trackColor: string }) {
  const { theme } = useGlassTheme();
  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const clamped = score == null ? 0 : Math.max(0, Math.min(100, score));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <View style={styles.ringBox}>
      <Svg width={56} height={56} viewBox="0 0 56 56">
        <Circle cx={28} cy={28} r={radius} stroke={trackColor} strokeWidth={4.5} fill="none" />
        <Circle
          cx={28}
          cy={28}
          r={radius}
          stroke={color}
          strokeWidth={4.5}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          rotation="-90"
          origin="28, 28"
          fill="none"
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={[styles.ringNumber, tabularStyle, { color: theme.ink }]}>
          {score == null ? '—' : Math.round(score)}
        </Text>
      </View>
    </View>
  );
}

export function OverlaySheet({
  result,
  busy,
  tradeStep,
  tradeSizeSol,
  onFollowRay,
  onOverrideRay,
  onClose,
  onCopyAddress,
  onOpenExplorerUrl,
}: OverlaySheetProps) {
  const { mode, theme } = useGlassTheme();
  const insets = useSafeAreaInsets();
  const slideY = useRef(new Animated.Value(SHEET_OFFSET)).current;
  const closeScale = useRef(new Animated.Value(1)).current;
  const mirrorScale = useRef(new Animated.Value(1)).current;
  const skeletonPulse = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
    });
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    slideY.setValue(SHEET_OFFSET);
    Animated.spring(slideY, {
      toValue: 0,
      useNativeDriver: true,
      tension: 68,
      friction: 11,
    }).start();
  }, [slideY]);

  const isSkeleton = !result && busy;

  useEffect(() => {
    if (!isSkeleton || reduceMotion) {
      skeletonPulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(skeletonPulse, {
          toValue: 1,
          duration: 920,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(skeletonPulse, {
          toValue: 0,
          duration: 920,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isSkeleton, reduceMotion, skeletonPulse]);

  const skeletonOpacity = skeletonPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.42, 0.9],
  });

  const springScale = useCallback(
    (anim: Animated.Value, toValue: number) => {
      if (reduceMotion) {
        anim.setValue(toValue);
        return;
      }
      Animated.spring(anim, {
        toValue,
        useNativeDriver: true,
        speed: 34,
        bounciness: 6,
      }).start();
    },
    [reduceMotion],
  );

  // High-contrast accessible foregrounds tuned independently for light and dark glass
  const tones = useMemo(
    () => ({
      mutedText: mode === 'light' ? theme.inkMuted : theme.inkSecondary,
      safeText: mode === 'light' ? '#065F46' : '#6EE7B7',
      cautionText: mode === 'light' ? '#92400E' : '#FCD34D',
      dangerText: mode === 'light' ? '#991B1B' : '#FCA5A5',
      azureText: mode === 'light' ? '#075985' : '#7DD3FC',
      shimmerFill: mode === 'light' ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.13)',
      shimmerFillStrong: mode === 'light' ? 'rgba(255, 255, 255, 0.86)' : 'rgba(255, 255, 255, 0.20)',
      shimmerBorder: mode === 'light' ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.16)',
    }),
    [mode, theme.inkMuted, theme.inkSecondary],
  );

  const verdict = result?.verdict;
  const verdictMeta = useMemo(() => {
    if (verdict === 'SAFE') {
      return { label: 'Verified', color: theme.safe, textColor: tones.safeText, soft: theme.safeSoft };
    }
    if (verdict === 'CAUTION') {
      return { label: 'Caution', color: theme.caution, textColor: tones.cautionText, soft: theme.cautionSoft };
    }
    return { label: 'High Risk', color: theme.danger, textColor: tones.dangerText, soft: theme.dangerSoft };
  }, [verdict, theme, tones]);

  const token = result?.token;
  const tokenSymbol = token?.symbol || 'Token';
  const counterSymbol = result?.counter_pick?.symbol || 'JUP';
  const counterChange = result?.counter_pick?.price_change_24h_pct;
  const mintStatus =
    token?.mint_authority_active == null
      ? 'N/A'
      : token.mint_authority_active
        ? 'Active'
        : 'Disabled';

  const shimmerStyle = {
    backgroundColor: tones.shimmerFill,
    borderColor: tones.shimmerBorder,
    opacity: reduceMotion ? 0.68 : skeletonOpacity,
  };
  const shimmerStrongStyle = {
    backgroundColor: tones.shimmerFillStrong,
    borderColor: tones.shimmerBorder,
    opacity: reduceMotion ? 0.76 : skeletonOpacity,
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.scrim }]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss reality check"
      />

      <Animated.View
        style={[
          styles.detachedWrap,
          {
            marginBottom: Math.max(12, insets.bottom + 8),
            transform: [{ translateY: slideY }],
            shadowColor: theme.shadowColor,
            shadowOpacity: theme.shadowOpacity,
          },
        ]}
      >
        <LinearGradient
          colors={theme.rimGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.sheetRim}
        >
          <View style={[styles.sheetShell, { backgroundColor: theme.glassBgStrong }]}>
            <BlurView
              intensity={Math.min(92, theme.blurIntensity + 14)}
              tint={theme.blurTint}
              style={styles.sheetBlur}
            >
              <LinearGradient
                pointerEvents="none"
                colors={theme.sheenGradient}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.topSheen}
              />

              {/* Grabber & Close Droplet */}
              <View style={styles.sheetHeader}>
                <View style={[styles.grabber, { backgroundColor: theme.glassHairline }]} />
                <Animated.View
                  style={[
                    styles.closeDropletWrap,
                    { transform: [{ scale: closeScale }] },
                  ]}
                >
                  <Pressable
                    onPress={onClose}
                    onPressIn={() => springScale(closeScale, 0.9)}
                    onPressOut={() => springScale(closeScale, 1)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Close reality check"
                    style={({ pressed }) => [
                      styles.closeDroplet,
                      {
                        backgroundColor: theme.glassWell,
                        borderColor: theme.glassHairline,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <Ionicons name="close" size={19} color={theme.ink} />
                  </Pressable>
                </Animated.View>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.sheetScroll}
              >
                {isSkeleton ? (
                  <View style={styles.skeletonContainer} accessibilityLabel="Scanning token metrics">
                    {/* Frosted Live Status Pill */}
                    <View
                      style={[
                        styles.skeletonStatusPill,
                        { backgroundColor: theme.glassWell, borderColor: theme.glassHairline },
                      ]}
                    >
                      <ActivityIndicator size="small" color={theme.ink} />
                      <View style={styles.skeletonStatusTextWrap}>
                        <Text style={[styles.skeletonStatusTitle, { color: theme.ink }]}>
                          Scanning CoinGecko &amp; Solana RPC…
                        </Text>
                        <Text style={[styles.skeletonStatusSub, { color: tones.mutedText }]}>
                          Checking GT Score, top-10 holders, and mint authority.
                        </Text>
                      </View>
                    </View>

                    {/* Skeleton Verdict Header + Ring */}
                    <View style={styles.verdictRow}>
                      <View style={styles.verdictLeft}>
                        <Animated.View style={[styles.skelPill, shimmerStrongStyle]} />
                        <Animated.View style={[styles.skelTitle, shimmerStrongStyle]} />
                        <Animated.View style={[styles.skelSubtitle, shimmerStyle]} />
                      </View>
                      <View style={styles.ringWrap}>
                        <Animated.View
                          style={[
                            styles.skelRing,
                            {
                              borderColor: tones.shimmerBorder,
                              backgroundColor: tones.shimmerFill,
                              opacity: reduceMotion ? 0.65 : skeletonOpacity,
                            },
                          ]}
                        />
                        <Animated.View style={[styles.skelRingLabel, shimmerStyle]} />
                      </View>
                    </View>

                    {/* Skeleton 3-Column Recessed Glass Strip */}
                    <View
                      style={[
                        styles.metricsStrip,
                        { backgroundColor: theme.glassWell, borderColor: theme.glassHairline },
                      ]}
                    >
                      <View style={styles.metricCol}>
                        <Animated.View style={[styles.skelMetricLabel, shimmerStyle]} />
                        <Animated.View style={[styles.skelMetricValue, shimmerStrongStyle]} />
                      </View>
                      <View style={[styles.metricDivider, { backgroundColor: theme.glassHairline }]} />
                      <View style={styles.metricCol}>
                        <Animated.View style={[styles.skelMetricLabel, shimmerStyle]} />
                        <Animated.View style={[styles.skelMetricValue, shimmerStrongStyle]} />
                      </View>
                      <View style={[styles.metricDivider, { backgroundColor: theme.glassHairline }]} />
                      <View style={styles.metricCol}>
                        <Animated.View style={[styles.skelMetricLabel, shimmerStyle]} />
                        <Animated.View style={[styles.skelMetricValue, shimmerStrongStyle]} />
                      </View>
                    </View>

                    {/* Skeleton Roast / Verdict Card */}
                    <GlassCard radius={22} padding={14}>
                      <View style={styles.roastHeader}>
                        <Animated.View style={[styles.skelRoastIcon, shimmerStrongStyle]} />
                        <Animated.View style={[styles.skelRoastTitle, shimmerStrongStyle]} />
                      </View>
                      <View style={styles.skelRoastLines}>
                        <Animated.View style={[styles.skelRoastLineFull, shimmerStyle]} />
                        <Animated.View style={[styles.skelRoastLineMid, shimmerStyle]} />
                        <Animated.View style={[styles.skelRoastLineShort, shimmerStyle]} />
                      </View>
                    </GlassCard>

                    {/* Skeleton Mirror & Action Bar */}
                    <Animated.View style={[styles.skelMirrorBar, shimmerStyle]} />
                    <Animated.View style={[styles.skelCtaBar, shimmerStrongStyle]} />
                  </View>
                ) : result ? (
                  <>
                    {/* Hero Verdict Header with SVG GT Ring */}
                    <View style={styles.verdictRow}>
                      <View style={styles.verdictLeft}>
                        <View
                          style={[
                            styles.verdictPill,
                            { backgroundColor: verdictMeta.soft, borderColor: theme.glassHairline },
                          ]}
                        >
                          <Text style={[styles.verdictPillText, { color: verdictMeta.textColor }]}>
                            {verdictMeta.label}
                          </Text>
                        </View>
                        <Text numberOfLines={2} style={[styles.tokenHeading, { color: theme.ink }]}>
                          {token?.name || tokenSymbol}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.tokenPrice, tabularStyle, { color: tones.mutedText }]}
                        >
                          {tokenSymbol} · {fmtUsd(token?.price_usd)}
                        </Text>
                      </View>

                      <View style={styles.ringWrap}>
                        <GtScoreRing
                          score={token?.gt_score ?? null}
                          color={verdictMeta.color}
                          trackColor={theme.glassWell}
                        />
                        <Text style={[styles.ringLabel, { color: tones.mutedText }]}>GT Score</Text>
                      </View>
                    </View>

                    {/* Unified 3-Column Recessed Glass Strip */}
                    <View
                      style={[
                        styles.metricsStrip,
                        { backgroundColor: theme.glassWell, borderColor: theme.glassHairline },
                      ]}
                    >
                      <View style={styles.metricCol}>
                        <Text style={[styles.metricLabel, { color: tones.mutedText }]}>Top 10</Text>
                        <Text style={[styles.metricValue, tabularStyle, { color: theme.ink }]}>
                          {token?.top_10_holder_pct != null
                            ? `${token.top_10_holder_pct.toFixed(1)}%`
                            : 'N/A'}
                        </Text>
                      </View>
                      <View style={[styles.metricDivider, { backgroundColor: theme.glassHairline }]} />
                      <View style={styles.metricCol}>
                        <Text style={[styles.metricLabel, { color: tones.mutedText }]}>Liquidity</Text>
                        <Text style={[styles.metricValue, tabularStyle, { color: theme.ink }]}>
                          {fmtLiq(token?.liquidity_usd)}
                        </Text>
                      </View>
                      <View style={[styles.metricDivider, { backgroundColor: theme.glassHairline }]} />
                      <View style={styles.metricCol}>
                        <Text style={[styles.metricLabel, { color: tones.mutedText }]}>Mint Auth</Text>
                        <Text
                          style={[
                            styles.metricValue,
                            {
                              color:
                                mintStatus === 'Active'
                                  ? tones.dangerText
                                  : mintStatus === 'Disabled'
                                    ? tones.safeText
                                    : theme.ink,
                            },
                          ]}
                        >
                          {mintStatus}
                        </Text>
                      </View>
                    </View>

                    {/* Ray Verdict Prose */}
                    <GlassCard radius={22} padding={14}>
                      <View style={styles.roastHeader}>
                        <Ionicons name="sparkles-outline" size={16} color={verdictMeta.color} />
                        <Text style={[styles.roastTitle, { color: theme.ink }]}>Ray Verdict</Text>
                      </View>
                      <Text style={[styles.roastBody, { color: theme.inkSecondary }]}>
                        {result.roast}
                      </Text>
                      {result.flags?.length ? (
                        <Text style={[styles.flagsLine, { color: verdictMeta.textColor }]}>
                          {result.flags.join(' · ')}
                        </Text>
                      ) : null}
                    </GlassCard>

                    {/* Devnet Mirror Bridge Pill */}
                    {result.mirror ? (
                      <Animated.View
                        style={[
                          styles.mirrorPill,
                          {
                            backgroundColor: theme.glassWell,
                            borderColor: theme.glassHairline,
                            transform: [{ scale: mirrorScale }],
                          },
                        ]}
                      >
                        <Pressable
                          onPress={() => {
                            if (result.mirror?.devnet_mint) {
                              onCopyAddress(result.mirror.devnet_mint, `${result.mirror.symbol} Devnet Mint`);
                            }
                          }}
                          onPressIn={() => springScale(mirrorScale, 0.97)}
                          onPressOut={() => springScale(mirrorScale, 1)}
                          accessibilityRole="button"
                          accessibilityLabel={
                            result.mirror.devnet_mint
                              ? `Copy ${result.mirror.symbol} Devnet mint address`
                              : `${result.mirror.symbol} Devnet mirror info`
                          }
                          style={({ pressed }) => [
                            styles.mirrorCopyBtn,
                            !result.mirror?.explorer_url && styles.mirrorCopyBtnFull,
                            { opacity: pressed ? 0.78 : 1 },
                          ]}
                        >
                          <Ionicons
                            name="git-compare-outline"
                            size={16}
                            color={tones.azureText}
                            style={styles.mirrorIcon}
                          />
                          <Text numberOfLines={2} style={[styles.mirrorText, { color: theme.ink }]}>
                            {result.mirror.is_deployed
                              ? `Devnet Mirror ${result.mirror.symbol} · ${shortAddr(result.mirror.devnet_mint)}`
                              : `Auto-deploys ${result.mirror.symbol} on Devnet (~3s)`}
                          </Text>
                          {result.mirror.devnet_mint ? (
                            <Ionicons
                              name="copy-outline"
                              size={14}
                              color={tones.mutedText}
                              style={styles.mirrorIcon}
                            />
                          ) : null}
                        </Pressable>

                        {result.mirror.explorer_url ? (
                          <Pressable
                            onPress={() => onOpenExplorerUrl(result.mirror!.explorer_url!)}
                            accessibilityRole="link"
                            accessibilityLabel="Open mirror on Devnet Explorer"
                            style={({ pressed }) => [
                              styles.mirrorExplorerBtn,
                              {
                                borderLeftColor: theme.glassHairline,
                                opacity: pressed ? 0.68 : 1,
                              },
                            ]}
                          >
                            <Ionicons name="open-outline" size={16} color={tones.azureText} />
                          </Pressable>
                        ) : null}
                      </Animated.View>
                    ) : null}

                    {/* Safer Counter-Pick Lens */}
                    {result.counter_pick ? (
                      <View
                        style={[
                          styles.counterRow,
                          { backgroundColor: theme.safeSoft, borderColor: theme.glassBorder },
                        ]}
                      >
                        <View style={styles.counterLeft}>
                          <Text style={[styles.counterEyebrow, { color: tones.safeText }]}>
                            Safer Counter-Pick
                          </Text>
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.85}
                            style={[styles.counterName, tabularStyle, { color: theme.ink }]}
                          >
                            {counterSymbol} · {fmtUsd(result.counter_pick.price_usd)}
                          </Text>
                        </View>
                        <View style={styles.counterRight}>
                          {result.counter_pick.gt_score != null ? (
                            <Text style={[styles.counterMeta, tabularStyle, { color: tones.safeText }]}>
                              GT {Math.round(result.counter_pick.gt_score)}
                            </Text>
                          ) : null}
                          {counterChange != null ? (
                            <Text style={[styles.counterMeta, tabularStyle, { color: tones.safeText }]}>
                              {counterChange > 0 ? '+' : ''}
                              {counterChange.toFixed(2)}%
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    ) : null}

                    {/* Live MWA Execution Stepper */}
                    {tradeStep ? (
                      <View
                        style={[
                          styles.stepPill,
                          { backgroundColor: theme.glassWell, borderColor: theme.glassHairline },
                        ]}
                      >
                        <ActivityIndicator size="small" color={theme.ink} />
                        <Text style={[styles.stepText, { color: theme.ink }]}>{tradeStep}</Text>
                      </View>
                    ) : null}

                    {/* Glossy Capsule CTAs */}
                    <View style={styles.ctaStack}>
                      <GlassButton
                        title={`Follow Ray · Mint d${counterSymbol} (${tradeSizeSol} SOL)`}
                        onPress={onFollowRay}
                        variant="primary"
                        icon="shield-checkmark-outline"
                        loading={busy && Boolean(tradeStep)}
                        disabled={busy || !result.counter_pick}
                      />
                      <GlassButton
                        title={`Override & Mint d${tokenSymbol}`}
                        onPress={onOverrideRay}
                        variant="secondary"
                        disabled={busy}
                      />
                    </View>

                    <Text style={[styles.attribution, { color: tones.mutedText }]}>
                      Devnet Mirror Mode · Powered by CoinGecko
                    </Text>
                  </>
                ) : (
                  <View style={styles.loadingState}>
                    <Text style={[styles.loadingTitle, { color: theme.ink }]}>No token loaded</Text>
                    <GlassButton title="Close" onPress={onClose} variant="secondary" compact />
                  </View>
                )}
              </ScrollView>
            </BlurView>
          </View>
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  detachedWrap: {
    marginHorizontal: 10,
    maxHeight: '90%',
    borderRadius: 36,
    shadowOffset: { width: 0, height: 18 },
    shadowRadius: 34,
    elevation: 16,
  },
  sheetRim: {
    borderRadius: 36,
    padding: 1.2,
  },
  sheetShell: {
    borderRadius: 34.8,
    overflow: 'hidden',
  },
  sheetBlur: {
    position: 'relative',
  },
  topSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 60,
  },
  sheetHeader: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    paddingTop: 12,
    paddingBottom: 6,
    paddingHorizontal: 18,
  },
  grabber: {
    width: 40,
    height: 4.5,
    borderRadius: 3,
  },
  closeDropletWrap: {
    position: 'absolute',
    right: 12,
    top: 6,
  },
  closeDroplet: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 20,
    gap: 12,
  },
  loadingState: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 12,
  },
  loadingTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  skeletonContainer: {
    gap: 12,
    paddingBottom: 4,
  },
  skeletonStatusPill: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  skeletonStatusTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  skeletonStatusTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  skeletonStatusSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  skelPill: {
    width: 82,
    height: 24,
    borderRadius: 999,
    borderWidth: 1,
  },
  skelTitle: {
    width: '74%',
    height: 26,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 2,
  },
  skelSubtitle: {
    width: '48%',
    height: 15,
    borderRadius: 7.5,
    borderWidth: 1,
  },
  skelRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 4.5,
  },
  skelRingLabel: {
    width: 48,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1,
    marginTop: 3,
  },
  skelMetricLabel: {
    width: 46,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1,
    marginBottom: 4,
  },
  skelMetricValue: {
    width: 56,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  skelRoastIcon: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  skelRoastTitle: {
    width: 92,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
  },
  skelRoastLines: {
    gap: 8,
    marginTop: 4,
  },
  skelRoastLineFull: {
    width: '96%',
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1,
  },
  skelRoastLineMid: {
    width: '86%',
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1,
  },
  skelRoastLineShort: {
    width: '62%',
    height: 13,
    borderRadius: 6.5,
    borderWidth: 1,
  },
  skelMirrorBar: {
    height: 46,
    borderRadius: 18,
    borderWidth: 1,
  },
  skelCtaBar: {
    height: 50,
    borderRadius: 999,
    borderWidth: 1,
  },
  verdictRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  verdictLeft: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  verdictPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  verdictPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tokenHeading: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  tokenPrice: {
    fontSize: 14,
    fontWeight: '600',
  },
  ringWrap: {
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  ringBox: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringNumber: {
    fontSize: 16,
    fontWeight: '800',
  },
  ringLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 12,
  },
  metricCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  metricDivider: {
    width: 1,
    height: 28,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  roastHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  roastTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  roastBody: {
    fontSize: 14.5,
    lineHeight: 20,
  },
  flagsLine: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  mirrorPill: {
    minHeight: 48,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  mirrorCopyBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mirrorCopyBtnFull: {
    paddingRight: 14,
  },
  mirrorIcon: {
    flexShrink: 0,
  },
  mirrorText: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
    flexShrink: 1,
  },
  mirrorExplorerBtn: {
    width: 44,
    minHeight: 46,
    borderLeftWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  counterRow: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 15,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  counterLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  counterEyebrow: {
    fontSize: 12,
    fontWeight: '700',
  },
  counterName: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  counterRight: {
    alignItems: 'flex-end',
    gap: 2,
    flexShrink: 0,
  },
  counterMeta: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  stepPill: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  ctaStack: {
    gap: 9,
    marginTop: 2,
  },
  attribution: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 2,
  },
});
