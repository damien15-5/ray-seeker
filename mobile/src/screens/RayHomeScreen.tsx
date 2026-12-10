import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GlassCard } from '../components/glass';
import { TreasuryStatus, UniverseResponse, UniverseToken } from '../services/api';
import { tabularStyle, useGlassTheme } from '../theme/glassTheme';

export interface RayHomeScreenProps {
  wallet: string;
  treasury: TreasuryStatus | null;
  universe: UniverseResponse | null;
  input: string;
  onChangeInput: (v: string) => void;
  onScan: (text: string) => void;
  onPasteAndScan: () => void;
  onClaimFaucet: () => void;
  onConnectWallet: () => void;
  onOpenMirrors: () => void;
  lastClaimSig: string;
  onOpenExplorer: (sig: string) => void;
  busy: boolean;
  onRefreshAll: () => void;
  onAddWidget?: () => void;
}

const QUICK_CHIPS = [
  {
    id: 'rugme',
    label: 'LIBRA · Trap',
    address: 'Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU',
    icon: 'alert-circle' as const,
    tone: 'danger' as const,
  },
  {
    id: 'jup',
    label: 'JUP · DeFi',
    address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    icon: 'checkmark-circle' as const,
    tone: 'safe' as const,
  },
  {
    id: 'nvdax',
    label: 'NVDAx · Stock',
    address: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    icon: 'layers' as const,
    tone: 'azure' as const,
  },
];

const FALLBACK_TOKENS: UniverseToken[] = [
  { address: 'So11111111111111111111111111111111111111112', symbol: 'SOL', name: 'Solana', mirror_symbol: 'dSOL', price_usd: null, price_change_24h_pct: null },
  { address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', symbol: 'JUP', name: 'Jupiter', mirror_symbol: 'dJUP', price_usd: null, price_change_24h_pct: null },
  { address: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', symbol: 'NVDAX', name: 'NVIDIA xStock', mirror_symbol: 'dNVDAX', price_usd: null, price_change_24h_pct: null },
  { address: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', symbol: 'TSLAX', name: 'Tesla xStock', mirror_symbol: 'dTSLAX', price_usd: null, price_change_24h_pct: null },
  { address: 'Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU', symbol: 'LIBRA', name: 'LIBRA', mirror_symbol: 'dRUGME', price_usd: null, price_change_24h_pct: null },
];

function fmtUsd(v?: number | null): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (v >= 1000) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v >= 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(6)}`;
}

function fmtPct(v?: number | null): string | null {
  if (v == null || !Number.isFinite(v)) return null;
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;
}

export function RayHomeScreen({
  wallet,
  treasury,
  universe,
  input,
  onChangeInput,
  onScan,
  onPasteAndScan,
  onClaimFaucet,
  onConnectWallet,
  onOpenMirrors,
  lastClaimSig,
  onOpenExplorer,
  busy,
  onRefreshAll,
  onAddWidget,
}: RayHomeScreenProps) {
  const { mode, theme, toggleTheme } = useGlassTheme();
  const [refreshing, setRefreshing] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const livePulse = useRef(new Animated.Value(0)).current;
  const shimmerPulse = useRef(new Animated.Value(0)).current;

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
    if (reduceMotion) {
      livePulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(livePulse, {
          toValue: 1,
          duration: 1150,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(livePulse, {
          toValue: 0,
          duration: 1150,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [livePulse, reduceMotion]);

  const isUniverseLoading = universe === null;

  useEffect(() => {
    if (!isUniverseLoading || reduceMotion) {
      shimmerPulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerPulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerPulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isUniverseLoading, reduceMotion, shimmerPulse]);

  const liveOpacity = livePulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.42],
  });
  const liveScale = livePulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.32],
  });
  const shimmerOpacity = shimmerPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.42, 0.92],
  });

  // High-contrast accessible foregrounds tuned independently for light and dark glass
  const tones = useMemo(
    () => ({
      mutedText: mode === 'light' ? theme.inkMuted : theme.inkSecondary,
      safeText: mode === 'light' ? '#065F46' : '#6EE7B7',
      dangerText: mode === 'light' ? '#991B1B' : '#FCA5A5',
      azureText: mode === 'light' ? '#075985' : '#7DD3FC',
      shimmerFill: mode === 'light' ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.14)',
      shimmerBorder: mode === 'light' ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.16)',
    }),
    [mode, theme.inkMuted, theme.inkSecondary],
  );

  const tokens = useMemo(
    () => (universe?.tokens?.length ? universe.tokens : FALLBACK_TOKENS),
    [universe],
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.resolve(onRefreshAll());
    } finally {
      setRefreshing(false);
    }
  };

  const walletLabel = wallet ? `${wallet.slice(0, 4)}…${wallet.slice(-4)}` : 'Connect Wallet';
  const reserveLabel = treasury ? `${Number(treasury.balance_sol).toFixed(2)} SOL` : 'Devnet';

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.ink} />
      }
    >
      {/* Floating Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandGroup}>
          <Text style={[styles.brandWordmark, { color: theme.ink }]}>Ray</Text>
          <Animated.View
            accessibilityLabel="Live status indicator"
            style={[
              styles.liveDot,
              {
                backgroundColor: theme.safe,
                opacity: liveOpacity,
                transform: [{ scale: liveScale }],
              },
            ]}
          />
        </View>

        <View style={styles.dropletRow}>
          <Pressable
            onPress={toggleTheme}
            accessibilityRole="button"
            accessibilityLabel={`Switch to ${mode === 'light' ? 'dark' : 'light'} glass theme`}
            style={({ pressed }) => [
              styles.iconDroplet,
              {
                backgroundColor: theme.glassBgStrong,
                borderColor: theme.glassBorder,
                opacity: pressed ? 0.78 : 1,
                transform: [{ scale: pressed ? 0.95 : 1 }],
              },
            ]}
          >
            <Ionicons
              name={mode === 'light' ? 'moon-outline' : 'sunny-outline'}
              size={19}
              color={theme.ink}
            />
          </Pressable>

          <Pressable
            onPress={onConnectWallet}
            accessibilityRole="button"
            accessibilityLabel={wallet ? `Wallet connected ${walletLabel}` : 'Connect Solana wallet'}
            style={({ pressed }) => [
              styles.walletDroplet,
              {
                backgroundColor: theme.glassBgStrong,
                borderColor: theme.glassBorder,
                opacity: pressed ? 0.78 : 1,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
            ]}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: wallet ? theme.safe : theme.accentAzure },
              ]}
            />
            <Text style={[styles.walletText, tabularStyle, { color: theme.ink }]}>
              {walletLabel}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Sculptural Hero Headline */}
      <View style={styles.heroBlock}>
        <Text style={[styles.heroTitle, { color: theme.ink }]}>Clarity before you sign.</Text>
        <Text style={[styles.heroSub, { color: tones.mutedText }]}>
          CoinGecko on-chain X-ray and Devnet mirror execution.
        </Text>
      </View>

      {/* Liquid Glass Search Capsule */}
      <GlassCard strong radius={30} padding={14}>
        <View style={styles.searchRow}>
          <TextInput
            value={input}
            onChangeText={onChangeInput}
            placeholder="Paste Solana contract or post…"
            placeholderTextColor={tones.mutedText}
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            style={[styles.searchInput, { color: theme.ink }]}
            accessibilityLabel="Solana contract address input"
          />
          <View style={styles.searchActions}>
            <Pressable
              onPress={onPasteAndScan}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Paste from clipboard and scan"
              accessibilityState={{ disabled: busy }}
              style={({ pressed }) => [
                styles.circleBtn,
                {
                  backgroundColor: theme.glassWell,
                  borderColor: theme.glassHairline,
                  opacity: busy ? 0.5 : pressed ? 0.75 : 1,
                  transform: [{ scale: pressed && !busy ? 0.94 : 1 }],
                },
              ]}
            >
              <Ionicons name="clipboard-outline" size={18} color={theme.ink} />
            </Pressable>

            <Pressable
              onPress={() => onScan(input)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Scan contract with Ray"
              accessibilityState={{ disabled: busy, busy }}
              style={({ pressed }) => [
                styles.scanCircleBtn,
                {
                  backgroundColor: theme.ink,
                  opacity: busy ? 0.55 : pressed ? 0.85 : 1,
                  transform: [{ scale: pressed && !busy ? 0.94 : 1 }],
                },
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={theme.primaryOn} />
              ) : (
                <Ionicons name="arrow-up" size={20} color={theme.primaryOn} />
              )}
            </Pressable>
          </View>
        </View>
      </GlassCard>

      {/* 3 Floating Quick-Scan Capsules */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {QUICK_CHIPS.map((chip) => {
          const tintColor =
            chip.tone === 'danger'
              ? theme.danger
              : chip.tone === 'safe'
                ? theme.safe
                : theme.accentAzure;
          return (
            <Pressable
              key={chip.id}
              onPress={() => onScan(chip.address)}
              accessibilityRole="button"
              accessibilityLabel={`Quick scan ${chip.label}`}
              style={({ pressed }) => [
                styles.quickChip,
                {
                  backgroundColor: theme.glassBgStrong,
                  borderColor: theme.glassBorder,
                  opacity: pressed ? 0.82 : 1,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                },
              ]}
            >
              <Ionicons name={chip.icon} size={16} color={tintColor} />
              <Text style={[styles.quickChipText, { color: theme.ink }]}>{chip.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Unified Live Universe Glass Lens */}
      <GlassCard radius={30} padding={18}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={[styles.sectionTitle, { color: theme.ink }]}>Live Universe</Text>
            <Text style={[styles.sectionHint, { color: tones.mutedText }]}>
              30s CoinGecko sync · Tap to X-ray
            </Text>
          </View>
          <Pressable
            onPress={onOpenMirrors}
            accessibilityRole="button"
            accessibilityLabel="Open Mirror Conduit"
            style={({ pressed }) => [
              styles.conduitPill,
              {
                backgroundColor: theme.glassWell,
                borderColor: theme.glassHairline,
                opacity: pressed ? 0.75 : 1,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Ionicons name="git-compare-outline" size={15} color={theme.ink} />
            <Text style={[styles.conduitPillText, { color: theme.ink }]}>Mirrors</Text>
          </Pressable>
        </View>

        <View style={styles.universeList}>
          {tokens.map((t, index) => {
            const sym = (t.symbol || t.core_id || t.address.slice(0, 5)).toUpperCase();
            const pct = fmtPct(t.price_change_24h_pct);
            const isUp = (t.price_change_24h_pct ?? 0) >= 0;
            return (
              <Pressable
                key={t.address}
                onPress={() => onScan(t.address)}
                accessibilityRole="button"
                accessibilityLabel={`Inspect ${sym}`}
                style={({ pressed }) => [
                  styles.universeRow,
                  index > 0 && { borderTopWidth: 1, borderTopColor: theme.glassHairline },
                  pressed && { opacity: 0.72 },
                ]}
              >
                <View style={styles.rowLeft}>
                  <View
                    style={[
                      styles.tokenOrb,
                      { backgroundColor: theme.glassWell, borderColor: theme.glassHairline },
                    ]}
                  >
                    <Text style={[styles.tokenOrbText, { color: theme.ink }]}>
                      {sym.slice(0, 2)}
                    </Text>
                  </View>
                  <View style={styles.rowTextWrap}>
                    <View style={styles.rowTitleLine}>
                      <Text style={[styles.rowSymbol, { color: theme.ink }]}>{sym}</Text>
                      {t.mirror_symbol ? (
                        <Text style={[styles.mirrorTag, { color: tones.azureText }]}>
                          {t.mirror_symbol}
                        </Text>
                      ) : null}
                    </View>
                    <Text numberOfLines={1} style={[styles.rowName, { color: tones.mutedText }]}>
                      {t.name || 'Solana Asset'}
                    </Text>
                  </View>
                </View>

                {isUniverseLoading ? (
                  <View style={styles.shimmerRight} accessibilityLabel={`Loading ${sym} live price`}>
                    <Animated.View
                      style={[
                        styles.shimmerBarPrice,
                        {
                          backgroundColor: tones.shimmerFill,
                          borderColor: tones.shimmerBorder,
                          opacity: reduceMotion ? 0.68 : shimmerOpacity,
                        },
                      ]}
                    />
                    <Animated.View
                      style={[
                        styles.shimmerBarBadge,
                        {
                          backgroundColor: tones.shimmerFill,
                          borderColor: tones.shimmerBorder,
                          opacity: reduceMotion ? 0.54 : shimmerOpacity,
                        },
                      ]}
                    />
                  </View>
                ) : (
                  <View style={styles.rowRight}>
                    <Text style={[styles.rowPrice, tabularStyle, { color: theme.ink }]}>
                      {fmtUsd(t.price_usd)}
                    </Text>
                    {pct ? (
                      <View
                        style={[
                          styles.pctBadge,
                          {
                            backgroundColor: isUp ? theme.safeSoft : theme.dangerSoft,
                            borderColor: theme.glassHairline,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pctBadgeText,
                            tabularStyle,
                            { color: isUp ? tones.safeText : tones.dangerText },
                          ]}
                        >
                          {pct}
                        </Text>
                      </View>
                    ) : (
                      <Text style={[styles.rowSyncing, { color: tones.mutedText }]}>Live</Text>
                    )}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </GlassCard>

      {/* Compact Gasless Devnet Faucet Glass Strip */}
      <GlassCard radius={26} padding={16}>
        <View style={styles.faucetRow}>
          <View style={styles.faucetLeft}>
            <View style={[styles.faucetIconWrap, { backgroundColor: theme.safeSoft }]}>
              <Ionicons name="water-outline" size={18} color={theme.safe} />
            </View>
            <View style={styles.faucetCopy}>
              <Text style={[styles.faucetTitle, { color: theme.ink }]}>
                0.20 SOL Gasless Faucet
              </Text>
              <Text style={[styles.faucetSub, tabularStyle, { color: tones.mutedText }]}>
                Treasury reserve: {reserveLabel}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onClaimFaucet}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Claim 0.20 Devnet SOL"
            accessibilityState={{ disabled: busy, busy }}
            style={({ pressed }) => [
              styles.dripPill,
              {
                backgroundColor: theme.ink,
                opacity: busy ? 0.55 : pressed ? 0.85 : 1,
                transform: [{ scale: pressed && !busy ? 0.96 : 1 }],
              },
            ]}
          >
            <Text style={[styles.dripPillText, { color: theme.primaryOn }]}>Drip 0.2</Text>
          </Pressable>
        </View>

        {lastClaimSig ? (
          <Pressable
            onPress={() => onOpenExplorer(lastClaimSig)}
            accessibilityRole="link"
            accessibilityLabel="View faucet transaction on Solana Explorer"
            style={({ pressed }) => [
              styles.explorerRow,
              { borderTopColor: theme.glassHairline, opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <Ionicons name="open-outline" size={15} color={tones.azureText} />
            <Text style={[styles.explorerText, { color: tones.azureText }]}>
              View faucet transaction on Solana Explorer
            </Text>
          </Pressable>
        ) : null}
      </GlassCard>

      {/* Pin Ray Widget to Android Home Screen */}
      {onAddWidget ? (
        <GlassCard radius={26} padding={16}>
          <View style={styles.faucetRow}>
            <View style={styles.faucetLeft}>
              <View style={[styles.faucetIconWrap, { backgroundColor: theme.glassWell }]}>
                <Ionicons name="albums-outline" size={18} color={tones.azureText} />
              </View>
              <View style={styles.faucetCopy}>
                <Text style={[styles.faucetTitle, { color: theme.ink }]}>
                  Home-Screen Glass Widget
                </Text>
                <Text style={[styles.faucetSub, { color: theme.inkMuted }]}>
                  Pin live You vs. Ray ROI and 30s CoinGecko prices to your wallpaper.
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onAddWidget}
              accessibilityRole="button"
              accessibilityLabel="Pin Ray widget to home screen"
              style={({ pressed }) => [
                styles.dripPill,
                {
                  backgroundColor: theme.glassWell,
                  borderColor: theme.glassBorder,
                  borderWidth: 1,
                  opacity: pressed ? 0.78 : 1,
                  transform: [{ scale: pressed ? 0.96 : 1 }],
                },
              ]}
            >
              <Text style={[styles.dripPillText, { color: theme.ink }]}>Pin Widget</Text>
            </Pressable>
          </View>
        </GlassCard>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 12 : 6,
    paddingBottom: 24,
    gap: 16,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandWordmark: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 2,
  },
  dropletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconDroplet: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletDroplet: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  walletText: {
    fontSize: 13,
    fontWeight: '700',
  },
  heroBlock: {
    paddingHorizontal: 2,
    gap: 4,
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -1.1,
    lineHeight: 36,
  },
  heroSub: {
    fontSize: 14.5,
    lineHeight: 20,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    maxHeight: 88,
    fontSize: 15,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  searchActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  quickChip: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  quickChipText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  sectionTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  sectionHint: {
    fontSize: 12.5,
    marginTop: 1,
  },
  conduitPill: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexShrink: 0,
  },
  conduitPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  universeList: {
    gap: 0,
  },
  universeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
    minHeight: 58,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
    minWidth: 0,
  },
  tokenOrb: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tokenOrbText: {
    fontSize: 12,
    fontWeight: '800',
  },
  rowTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowSymbol: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  mirrorTag: {
    fontSize: 12,
    fontWeight: '700',
  },
  rowName: {
    fontSize: 12.5,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  shimmerRight: {
    alignItems: 'flex-end',
    gap: 6,
    flexShrink: 0,
  },
  shimmerBarPrice: {
    width: 68,
    height: 15,
    borderRadius: 7.5,
    borderWidth: 1,
  },
  shimmerBarBadge: {
    width: 52,
    height: 20,
    borderRadius: 999,
    borderWidth: 1,
  },
  rowPrice: {
    fontSize: 15,
    fontWeight: '700',
  },
  pctBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  pctBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  rowSyncing: {
    fontSize: 12,
    fontWeight: '600',
  },
  faucetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  faucetLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
    minWidth: 0,
  },
  faucetIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  faucetCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  faucetTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  faucetSub: {
    fontSize: 12.5,
  },
  dripPill: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 999,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dripPillText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  explorerRow: {
    marginTop: 10,
    paddingTop: 10,
    paddingBottom: 4,
    minHeight: 44,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  explorerText: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
});
