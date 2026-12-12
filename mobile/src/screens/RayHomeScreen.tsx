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
import { StockEntry, TreasuryStatus } from '../services/api';
import { tabularStyle, useGlassTheme } from '../theme/glassTheme';

export interface RayHomeScreenProps {
  wallet: string;
  treasury: TreasuryStatus | null;
  stocks: StockEntry[];
  input: string;
  onChangeInput: (v: string) => void;
  onScan: (text: string) => void;
  onPasteAndScan: () => void;
  onOpenCamera: () => void;
  onClaimFaucet: () => void;
  onConnectWallet: () => void;
  onOpenContracts: () => void;
  lastClaimSig: string;
  onOpenExplorer: (sig: string) => void;
  onCopyUrl: (url: string, label: string) => void;
  busy: boolean;
  onRefreshAll: () => void;
  onAddWidget?: () => void;
  floatingBubble?: boolean;
  onToggleFloatingBubble?: (enabled: boolean) => void;
}

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const QUICK_CHIPS = [
  {
    id: 'libra',
    label: 'LIBRA',
    address: 'Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU',
    icon: 'alert-circle' as const,
    tone: 'danger' as const,
  },
  {
    id: 'jup',
    label: 'Jupiter',
    address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    icon: 'checkmark-circle' as const,
    tone: 'safe' as const,
  },
  {
    id: 'nvdax',
    label: 'NVDAx',
    address: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    icon: 'layers' as const,
    tone: 'azure' as const,
  },
];

function fmtStockUsd(val?: number | null): string {
  if (val == null || !Number.isFinite(val)) return 'Live';
  if (val >= 100) return `$${val.toFixed(2)}`;
  if (val >= 1) return `$${val.toFixed(2)}`;
  return `$${val.toFixed(4)}`;
}

export function RayHomeScreen({
  wallet,
  treasury,
  stocks,
  input,
  onChangeInput,
  onScan,
  onPasteAndScan,
  onOpenCamera,
  onClaimFaucet,
  onConnectWallet,
  onOpenContracts,
  lastClaimSig,
  onOpenExplorer,
  onCopyUrl,
  busy,
  onRefreshAll,
  onAddWidget,
  floatingBubble = false,
  onToggleFloatingBubble,
}: RayHomeScreenProps) {
  const { mode, theme, toggleTheme } = useGlassTheme();
  const [refreshing, setRefreshing] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const livePulse = useRef(new Animated.Value(0)).current;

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

  const liveOpacity = livePulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.42],
  });
  const liveScale = livePulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.32],
  });

  const tones = useMemo(
    () => ({
      mutedText: mode === 'light' ? theme.inkMuted : theme.inkSecondary,
      safeText: mode === 'light' ? '#065F46' : '#6EE7B7',
      dangerText: mode === 'light' ? '#991B1B' : '#FCA5A5',
      azureText: mode === 'light' ? '#075985' : '#7DD3FC',
    }),
    [mode, theme.inkMuted, theme.inkSecondary],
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
  const dripReserve = treasury ? `${Number(treasury.balance_sol).toFixed(1)} SOL` : 'Devnet';

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.ink} />
      }
    >
      {/* Top Bar */}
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

      {/* Top Quick Utility Strip: Drip SOL, Add Widget, Contracts */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.topUtilityRow}
      >
        <Pressable
          onPress={onClaimFaucet}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Drip 0.20 Devnet SOL"
          style={({ pressed }) => [
            styles.utilityPill,
            {
              backgroundColor: theme.glassBgStrong,
              borderColor: theme.glassBorder,
              opacity: busy ? 0.55 : pressed ? 0.8 : 1,
              transform: [{ scale: pressed && !busy ? 0.96 : 1 }],
            },
          ]}
        >
          <Ionicons name="water" size={16} color={theme.safe} />
          <View>
            <Text style={[styles.utilityTitle, { color: theme.ink }]}>Drip 0.2 SOL</Text>
            <Text style={[styles.utilitySub, tabularStyle, { color: tones.safeText }]}>
              Pool {dripReserve}
            </Text>
          </View>
        </Pressable>

        <Pressable
          onPress={onOpenCamera}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Open camera scanner for QR and contract text"
          style={({ pressed }) => [
            styles.utilityPill,
            {
              backgroundColor: theme.glassBgStrong,
              borderColor: theme.glassBorder,
              opacity: busy ? 0.55 : pressed ? 0.8 : 1,
              transform: [{ scale: pressed && !busy ? 0.96 : 1 }],
            },
          ]}
        >
          <Ionicons name="camera" size={16} color={theme.accentAzure} />
          <View>
            <Text style={[styles.utilityTitle, { color: theme.ink }]}>Camera Scan</Text>
            <Text style={[styles.utilitySub, { color: tones.azureText }]}>QR + Text</Text>
          </View>
        </Pressable>

        {onAddWidget ? (
          <Pressable
            onPress={onAddWidget}
            accessibilityRole="button"
            accessibilityLabel="Add Ray home-screen widget"
            style={({ pressed }) => [
              styles.utilityPill,
              {
                backgroundColor: theme.glassBgStrong,
                borderColor: theme.glassBorder,
                opacity: pressed ? 0.8 : 1,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            <Ionicons name="albums" size={16} color={theme.accentAzure} />
            <View>
              <Text style={[styles.utilityTitle, { color: theme.ink }]}>Add Widget</Text>
              <Text style={[styles.utilitySub, { color: tones.azureText }]}>Home Screen</Text>
            </View>
          </Pressable>
        ) : null}

        <Pressable
          onPress={onOpenContracts}
          accessibilityRole="button"
          accessibilityLabel="Open Devnet smart contracts"
          style={({ pressed }) => [
            styles.utilityPill,
            {
              backgroundColor: theme.glassBgStrong,
              borderColor: theme.glassBorder,
              opacity: pressed ? 0.8 : 1,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            },
          ]}
        >
          <Ionicons name="git-compare" size={16} color={theme.ink} />
          <View>
            <Text style={[styles.utilityTitle, { color: theme.ink }]}>Contracts</Text>
            <Text style={[styles.utilitySub, { color: tones.mutedText }]}>Devnet SPL</Text>
          </View>
        </Pressable>
      </ScrollView>

      {lastClaimSig ? (
        <GlassCard radius={24} padding={14}>
          <View style={styles.receiptHeader}>
            <Ionicons name="checkmark-circle" size={17} color={theme.safe} />
            <Text style={[styles.receiptTitle, { color: tones.safeText }]}>
              0.20 Devnet SOL Confirmed On-Chain
            </Text>
          </View>
          <Text
            selectable
            numberOfLines={2}
            style={[
              styles.receiptUrl,
              {
                color: theme.inkSecondary,
                backgroundColor: theme.glassWell,
                borderColor: theme.glassHairline,
              },
            ]}
          >
            {`https://explorer.solana.com/tx/${lastClaimSig}?cluster=devnet`}
          </Text>
          <View style={styles.receiptActions}>
            <Pressable
              onPress={() => onOpenExplorer(lastClaimSig)}
              accessibilityRole="link"
              accessibilityLabel="Open faucet transaction on Solana Explorer"
              style={({ pressed }) => [
                styles.receiptBtn,
                {
                  backgroundColor: theme.safeSoft,
                  borderColor: theme.glassBorder,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Ionicons name="open-outline" size={14} color={tones.safeText} />
              <Text style={[styles.receiptBtnText, { color: tones.safeText }]}>Open Explorer</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                onCopyUrl(
                  `https://explorer.solana.com/tx/${lastClaimSig}?cluster=devnet`,
                  'Transaction URL',
                )
              }
              accessibilityRole="button"
              accessibilityLabel="Copy faucet transaction URL"
              style={({ pressed }) => [
                styles.receiptBtn,
                {
                  backgroundColor: theme.glassWell,
                  borderColor: theme.glassHairline,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Ionicons name="copy-outline" size={14} color={theme.ink} />
              <Text style={[styles.receiptBtnText, { color: theme.ink }]}>Copy URL</Text>
            </Pressable>
          </View>
        </GlassCard>
      ) : null}

      {/* Hero Heading */}
      <View style={styles.heroBlock}>
        <Text style={[styles.heroTitle, { color: theme.ink }]}>Paste a coin. Know the truth.</Text>
        <Text style={[styles.heroSub, { color: tones.mutedText }]}>
          Drop any Solana contract, coin name, or post link.
        </Text>
      </View>

      {/* Paste-to-Ray Glass Search Box */}
      <GlassCard strong radius={30} padding={16}>
        <TextInput
          value={input}
          onChangeText={onChangeInput}
          placeholder="Contract address, token name (Jupiter), or link…"
          placeholderTextColor={tones.mutedText}
          autoCapitalize="none"
          autoCorrect={false}
          multiline
          style={[styles.searchInput, { color: theme.ink, backgroundColor: theme.glassWell, borderColor: theme.glassHairline }]}
          accessibilityLabel="Solana token or post link input"
        />

        <View style={styles.searchFooter}>
          <Pressable
            onPress={onPasteAndScan}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Paste clipboard to Ray"
            style={({ pressed }) => [
              styles.pasteToRayBtn,
              {
                backgroundColor: theme.glassWell,
                borderColor: theme.glassBorder,
                opacity: busy ? 0.55 : pressed ? 0.78 : 1,
                transform: [{ scale: pressed && !busy ? 0.97 : 1 }],
              },
            ]}
          >
            <Ionicons name="clipboard-outline" size={16} color={theme.ink} />
            <Text style={[styles.pasteToRayText, { color: theme.ink }]}>Paste to Ray</Text>
          </Pressable>

          <Pressable
            onPress={onOpenCamera}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Scan QR code or contract text with camera"
            style={({ pressed }) => [
              styles.cameraCircleBtn,
              {
                backgroundColor: theme.glassWell,
                borderColor: theme.glassBorder,
                opacity: busy ? 0.55 : pressed ? 0.78 : 1,
                transform: [{ scale: pressed && !busy ? 0.94 : 1 }],
              },
            ]}
          >
            <Ionicons name="camera-outline" size={19} color={theme.ink} />
          </Pressable>

          <Pressable
            onPress={() => onScan(input)}
            disabled={busy || !input.trim()}
            accessibilityRole="button"
            accessibilityLabel="Scan contract with Ray"
            style={({ pressed }) => [
              styles.scanBtn,
              {
                backgroundColor: theme.ink,
                opacity: busy || !input.trim() ? 0.45 : pressed ? 0.85 : 1,
                transform: [{ scale: pressed && !busy ? 0.96 : 1 }],
              },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={theme.primaryOn} />
            ) : (
              <>
                <Text style={[styles.scanBtnText, { color: theme.primaryOn }]}>Scan</Text>
                <Ionicons name="arrow-forward" size={16} color={theme.primaryOn} />
              </>
            )}
          </Pressable>
        </View>
      </GlassCard>

      {/* Instant 1-Tap Quick Checks */}
      <View style={styles.quickSection}>
        <Text style={[styles.quickHeading, { color: tones.mutedText }]}>INSTANT CHECKS</Text>
        <View style={styles.quickRow}>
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
                    opacity: pressed ? 0.8 : 1,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  },
                ]}
              >
                <Ionicons name={chip.icon} size={16} color={tintColor} />
                <Text style={[styles.quickChipText, { color: theme.ink }]}>{chip.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Scrollable Tokenized Stocks Shelf */}
      {stocks.length > 0 ? (
        <View style={styles.quickSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.quickHeading, { color: tones.mutedText }]}>
              TRADE STOCKS ON SOLANA
            </Text>
            <Text style={[styles.sectionCount, tabularStyle, { color: tones.azureText }]}>
              {stocks.length} live
            </Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stocksRow}
          >
            {stocks.map((s) => {
              const chg = s.price_change_24h_pct;
              const isPos = chg != null && chg >= 0;
              return (
                <Pressable
                  key={s.address}
                  onPress={() => onScan(s.address)}
                  accessibilityRole="button"
                  accessibilityLabel={`Inspect and trade ${s.symbol} (${s.name})`}
                  style={({ pressed }) => [
                    styles.stockCard,
                    {
                      backgroundColor: theme.glassBgStrong,
                      borderColor: theme.glassBorder,
                      opacity: pressed ? 0.8 : 1,
                      transform: [{ scale: pressed ? 0.97 : 1 }],
                    },
                  ]}
                >
                  <View style={styles.stockTopRow}>
                    <Text style={[styles.stockSymbol, { color: theme.ink }]}>{s.symbol}</Text>
                    <View
                      style={[
                        styles.stockBadge,
                        {
                          backgroundColor:
                            chg == null
                              ? theme.glassWell
                              : isPos
                                ? theme.safeSoft
                                : theme.dangerSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.stockBadgeText,
                          tabularStyle,
                          {
                            color:
                              chg == null
                                ? tones.azureText
                                : isPos
                                  ? tones.safeText
                                  : tones.dangerText,
                          },
                        ]}
                      >
                        {chg == null ? 'xStock' : `${chg > 0 ? '+' : ''}${chg.toFixed(1)}%`}
                      </Text>
                    </View>
                  </View>
                  <Text numberOfLines={1} style={[styles.stockName, { color: tones.mutedText }]}>
                    {s.name}
                  </Text>
                  <View style={styles.stockBottomRow}>
                    <Text style={[styles.stockPrice, tabularStyle, { color: theme.ink }]}>
                      {fmtStockUsd(s.price_usd)}
                    </Text>
                    <Ionicons name="arrow-forward-circle-outline" size={16} color={tones.azureText} />
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Paste-to-Ray Over X, Telegram & Browsers */}
      <GlassCard radius={26} padding={16}>
        <View style={styles.guideRow}>
          <View style={[styles.guideIconWrap, { backgroundColor: theme.glassWell }]}>
            <Ionicons name="flash-outline" size={18} color={tones.azureText} />
          </View>
          <View style={styles.guideCopy}>
            <Text style={[styles.guideTitle, { color: theme.ink }]}>
              Paste to Ray on X &amp; Every App
            </Text>
            <Text style={[styles.guideBody, { color: tones.mutedText }]}>
              Copy any contract or post link on X, then tap the Floating Ray Bubble or the Status Bar shortcut — or hit Share Post → Paste to Ray.
            </Text>
            {onToggleFloatingBubble ? (
              <Pressable
                onPress={() => onToggleFloatingBubble(!floatingBubble)}
                accessibilityRole="button"
                accessibilityLabel={floatingBubble ? 'Disable floating Ray bubble' : 'Enable floating Ray bubble'}
                style={({ pressed }) => [
                  styles.guideActionPill,
                  {
                    backgroundColor: floatingBubble ? theme.safeSoft : theme.glassWell,
                    borderColor: floatingBubble ? theme.safe : theme.glassBorder,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={floatingBubble ? 'radio-button-on' : 'layers-outline'}
                  size={14}
                  color={floatingBubble ? tones.safeText : tones.azureText}
                />
                <Text
                  style={[
                    styles.guideActionText,
                    { color: floatingBubble ? tones.safeText : tones.azureText },
                  ]}
                >
                  {floatingBubble ? 'Floating Bubble Active Over Apps' : 'Enable Floating Bubble Over X'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 12 : 6,
    paddingBottom: 26,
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
  topUtilityRow: {
    gap: 10,
    paddingVertical: 2,
  },
  utilityPill: {
    minHeight: 52,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  utilityTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  utilitySub: {
    fontSize: 11,
    fontWeight: '600',
  },
  receiptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 8,
  },
  receiptTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  receiptUrl: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 11.5,
    fontFamily: MONO,
    lineHeight: 16,
  },
  receiptActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 9,
  },
  receiptBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  receiptBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  cameraCircleBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBlock: {
    paddingHorizontal: 2,
    gap: 4,
    marginTop: 2,
  },
  heroTitle: {
    fontSize: 31,
    fontWeight: '800',
    letterSpacing: -1.0,
    lineHeight: 35,
  },
  heroSub: {
    fontSize: 14.5,
    lineHeight: 20,
  },
  searchInput: {
    minHeight: 68,
    maxHeight: 110,
    borderRadius: 20,
    borderWidth: 1,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: 'top',
  },
  searchFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 12,
  },
  pasteToRayBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  pasteToRayText: {
    fontSize: 14,
    fontWeight: '700',
  },
  scanBtn: {
    minHeight: 46,
    minWidth: 106,
    borderRadius: 999,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  scanBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  quickSection: {
    gap: 8,
  },
  quickHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    paddingHorizontal: 4,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  quickChipText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 4,
  },
  sectionCount: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  stocksRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  stockCard: {
    width: 146,
    minHeight: 96,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    justifyContent: 'space-between',
    gap: 4,
  },
  stockTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  stockSymbol: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  stockBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  stockBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  stockName: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  stockBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  stockPrice: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  guideRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  guideIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  guideCopy: {
    flex: 1,
    gap: 3,
  },
  guideTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  guideBody: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  guideActionPill: {
    alignSelf: 'flex-start',
    marginTop: 8,
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  guideActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
