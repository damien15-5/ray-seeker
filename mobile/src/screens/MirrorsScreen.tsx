import React, { useEffect, useRef, useState } from 'react';
import {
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
import { GlassButton, GlassCard } from '../components/glass';
import { extractSolanaAddress } from '../services/address';
import { MirrorEntry, ResolveMirrorResponse } from '../services/api';
import { tabularStyle, useGlassTheme } from '../theme/glassTheme';

export interface MirrorsScreenProps {
  mirrors: MirrorEntry[];
  loading: boolean;
  onRefresh: () => void;
  onResolveAndDeploy: (address: string) => Promise<ResolveMirrorResponse | null>;
  onScanAndMint: (mainnetAddress: string) => void;
  onCopyAddress: (addr: string, label: string) => void;
  onOpenExplorerUrl: (url: string) => void;
}

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
const COPIED_RESET_MS = 1600;

function shortAddr(addr: string): string {
  if (!addr || addr.length <= 12) return addr || '—';
  return `${addr.slice(0, 5)}…${addr.slice(-5)}`;
}

function fmtUsd(v?: number | null): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (v >= 1000) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  if (v >= 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(6)}`;
}

export function MirrorsScreen({
  mirrors,
  loading,
  onRefresh,
  onResolveAndDeploy,
  onScanAndMint,
  onCopyAddress,
  onOpenExplorerUrl,
}: MirrorsScreenProps) {
  const { theme } = useGlassTheme();
  const [addressInput, setAddressInput] = useState('');
  const [deploying, setDeploying] = useState(false);
  const [lastDeployed, setLastDeployed] = useState<ResolveMirrorResponse | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const triggerCopy = (key: string, addr: string, label: string) => {
    onCopyAddress(addr, label);
    setCopiedKey(key);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, COPIED_RESET_MS);
  };

  const safeTextColor = theme.mode === 'light' ? '#047857' : theme.safe;
  const passStripBg =
    theme.mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : 'rgba(255, 255, 255, 0.56)';
  const passStripBorder =
    theme.mode === 'dark' ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.88)';

  const handleDeploy = async () => {
    const extracted = extractSolanaAddress(addressInput);
    if (!extracted) {
      setErrorText('Paste a valid Solana Mainnet contract address.');
      return;
    }
    setErrorText(null);
    setDeploying(true);
    try {
      const res = await onResolveAndDeploy(extracted);
      if (res) setLastDeployed(res);
    } finally {
      setDeploying(false);
    }
  };

  const bannerCopyKey = lastDeployed ? `banner-${lastDeployed.devnet_mint}` : '';
  const bannerCopied = Boolean(lastDeployed && copiedKey === bannerCopyKey);

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={theme.ink} />
      }
    >
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={[styles.title, { color: theme.ink }]}>Mirror Conduit</Text>
          <Text style={[styles.subtitle, { color: theme.inkMuted }]}>
            Mainnet CoinGecko assets mapped 1:1 to Devnet SPL contracts.
          </Text>
        </View>
        <Pressable
          onPress={onRefresh}
          accessibilityRole="button"
          accessibilityLabel="Refresh mirror registry"
          style={[
            styles.refreshDroplet,
            { backgroundColor: theme.glassBgStrong, borderColor: theme.glassBorder },
          ]}
        >
          <Ionicons name="refresh-outline" size={19} color={theme.ink} />
        </Pressable>
      </View>

      {/* Auto-Deploy Conduit Lens */}
      <GlassCard strong radius={30} padding={18}>
        <View style={styles.conduitTop}>
          <Text style={[styles.cardTitle, { color: theme.ink }]}>Auto-Deploy Any Coin</Text>
          <View style={[styles.speedPill, { backgroundColor: theme.safeSoft }]}>
            <Text style={[styles.speedText, { color: safeTextColor }]}>~3s Devnet SPL</Text>
          </View>
        </View>

        <TextInput
          value={addressInput}
          onChangeText={(v) => {
            setAddressInput(v);
            if (errorText) setErrorText(null);
          }}
          placeholder="Paste Solana Mainnet mint address…"
          placeholderTextColor={theme.inkMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={[
            styles.inputWell,
            {
              color: theme.ink,
              backgroundColor: theme.glassWell,
              borderColor: theme.glassHairline,
            },
          ]}
        />

        {errorText ? (
          <Text style={[styles.errorLine, { color: theme.danger }]}>{errorText}</Text>
        ) : null}

        <GlassButton
          title="Deploy Devnet Mirror"
          onPress={handleDeploy}
          loading={deploying}
          icon="flash-outline"
          style={styles.deployBtn}
        />

        {lastDeployed ? (
          <View
            style={[
              styles.resultBanner,
              { backgroundColor: theme.safeSoft, borderColor: theme.glassBorder },
            ]}
          >
            <View style={styles.resultTop}>
              <Text style={[styles.resultSymbol, { color: safeTextColor }]}>
                {lastDeployed.symbol} ·{' '}
                {lastDeployed.status === 'deployed'
                  ? `Deployed in ${lastDeployed.deploy_ms}ms`
                  : 'Ready on Devnet'}
              </Text>
              <Pressable
                onPress={() => onOpenExplorerUrl(lastDeployed.explorer_url)}
                accessibilityRole="link"
                accessibilityLabel={`Open ${lastDeployed.symbol} on Solana Explorer`}
                style={styles.bannerIconBtn}
              >
                <Ionicons name="open-outline" size={17} color={safeTextColor} />
              </Pressable>
            </View>
            <Pressable
              onPress={() =>
                triggerCopy(
                  bannerCopyKey,
                  lastDeployed.devnet_mint,
                  `${lastDeployed.symbol} Mint`,
                )
              }
              accessibilityRole="button"
              accessibilityLabel={`Copy ${lastDeployed.symbol} Devnet Mint`}
              style={[
                styles.bannerCopyRow,
                { backgroundColor: passStripBg, borderColor: passStripBorder },
              ]}
            >
              <View style={styles.bannerCopyTextWrap}>
                <Text style={[styles.passMicroLabel, { color: theme.inkMuted }]}>DEVNET MINT</Text>
                <Text style={[styles.monoLine, { color: theme.ink }]}>
                  {shortAddr(lastDeployed.devnet_mint)}
                </Text>
              </View>
              {bannerCopied ? (
                <View
                  style={[
                    styles.copiedPill,
                    { backgroundColor: theme.safeSoft, borderColor: safeTextColor },
                  ]}
                >
                  <Ionicons name="checkmark" size={12} color={safeTextColor} />
                  <Text style={[styles.copiedPillText, { color: safeTextColor }]}>Copied</Text>
                </View>
              ) : (
                <View style={styles.copyHint}>
                  <Ionicons name="copy-outline" size={14} color={theme.inkSecondary} />
                  <Text style={[styles.copyHintText, { color: theme.inkSecondary }]}>Copy</Text>
                </View>
              )}
            </Pressable>
            <GlassButton
              title="Open X-Ray & Mint"
              onPress={() => onScanAndMint(lastDeployed.mainnet_address)}
              variant="secondary"
              compact
            />
          </View>
        ) : null}
      </GlassCard>

      {/* Deployed Registry List */}
      <GlassCard radius={30} padding={18}>
        <Text style={[styles.cardTitle, { color: theme.ink, marginBottom: 8 }]}>
          Deployed Mirrors ({mirrors.length})
        </Text>

        {mirrors.length === 0 ? (
          <Text style={[styles.emptyText, { color: theme.inkMuted }]}>
            No mirror contracts loaded yet. Pull to refresh or deploy one above.
          </Text>
        ) : (
          mirrors.map((m, idx) => {
            const caKey = `ca-${m.devnet_mint}`;
            const mintKey = `mint-${m.devnet_mint}`;
            const isCaCopied = copiedKey === caKey;
            const isMintCopied = copiedKey === mintKey;

            return (
              <View
                key={m.devnet_mint}
                style={[
                  styles.mirrorRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: theme.glassHairline },
                ]}
              >
                <View style={styles.mirrorHeader}>
                  <View style={styles.mirrorBadgeRow}>
                    <View style={[styles.symbolPill, { backgroundColor: theme.glassWell }]}>
                      <Text style={[styles.symbolPillText, { color: theme.ink }]}>{m.symbol}</Text>
                    </View>
                    <Text numberOfLines={1} style={[styles.mirrorName, { color: theme.ink }]}>
                      {m.name || m.symbol}
                    </Text>
                  </View>
                  <Text style={[styles.mirrorPrice, tabularStyle, { color: theme.ink }]}>
                    {fmtUsd(m.price_usd)}
                  </Text>
                </View>

                {/* Apple Wallet Pass-Style Frosted Conduit Strip */}
                <View
                  style={[
                    styles.walletPassStrip,
                    { backgroundColor: passStripBg, borderColor: passStripBorder },
                  ]}
                >
                  <Pressable
                    onPress={() => triggerCopy(caKey, m.mainnet_address, 'Mainnet CA')}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Copy ${m.symbol} Mainnet CA ${shortAddr(m.mainnet_address)}`}
                    style={({ pressed }) => [
                      styles.passCellLeft,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={styles.passLabelRow}>
                      <Text style={[styles.passMicroLabel, { color: theme.inkMuted }]}>
                        MAINNET CA
                      </Text>
                      {isCaCopied ? (
                        <View
                          style={[
                            styles.copiedPill,
                            { backgroundColor: theme.safeSoft, borderColor: safeTextColor },
                          ]}
                        >
                          <Ionicons name="checkmark" size={11} color={safeTextColor} />
                          <Text style={[styles.copiedPillText, { color: safeTextColor }]}>
                            Copied
                          </Text>
                        </View>
                      ) : (
                        <Ionicons name="copy-outline" size={11} color={theme.inkMuted} />
                      )}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.addrMono, { color: theme.inkSecondary }]}
                    >
                      {shortAddr(m.mainnet_address)}
                    </Text>
                  </Pressable>

                  <View style={styles.passDividerColumn}>
                    <View
                      style={[styles.passHairline, { backgroundColor: theme.glassHairline }]}
                    />
                    <View
                      style={[
                        styles.passBridgeBadge,
                        {
                          backgroundColor: theme.glassBgStrong,
                          borderColor: passStripBorder,
                        },
                      ]}
                    >
                      <Ionicons name="arrow-forward" size={12} color={theme.inkSecondary} />
                    </View>
                  </View>

                  <Pressable
                    onPress={() =>
                      triggerCopy(mintKey, m.devnet_mint, `${m.symbol} Devnet Mint`)
                    }
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Copy ${m.symbol} Devnet Mint ${shortAddr(m.devnet_mint)}`}
                    style={({ pressed }) => [
                      styles.passCellRight,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={styles.passLabelRowRight}>
                      {isMintCopied ? (
                        <View
                          style={[
                            styles.copiedPill,
                            { backgroundColor: theme.safeSoft, borderColor: safeTextColor },
                          ]}
                        >
                          <Ionicons name="checkmark" size={11} color={safeTextColor} />
                          <Text style={[styles.copiedPillText, { color: safeTextColor }]}>
                            Copied
                          </Text>
                        </View>
                      ) : (
                        <Ionicons name="copy-outline" size={11} color={theme.accentAzure} />
                      )}
                      <Text style={[styles.passMicroLabel, { color: theme.inkMuted }]}>
                        DEVNET MINT
                      </Text>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.addrMono, styles.addrMonoBold, { color: theme.accentAzure }]}
                    >
                      {shortAddr(m.devnet_mint)}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.rowActions}>
                  <Pressable
                    onPress={() => onScanAndMint(m.mainnet_address)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open X-Ray and Mint for ${m.symbol}`}
                    style={({ pressed }) => [
                      styles.actionChip,
                      { backgroundColor: theme.glassWell },
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <Ionicons name="scan-outline" size={15} color={theme.ink} />
                    <Text style={[styles.actionChipText, { color: theme.ink }]}>
                      X-Ray &amp; Mint
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => onOpenExplorerUrl(m.explorer_url)}
                    accessibilityRole="link"
                    accessibilityLabel={`View ${m.symbol} in Explorer`}
                    style={({ pressed }) => [
                      styles.actionChip,
                      { backgroundColor: theme.glassWell },
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    <Ionicons name="open-outline" size={15} color={theme.accentAzure} />
                    <Text style={[styles.actionChipText, { color: theme.accentAzure }]}>
                      Explorer
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </GlassCard>

      <Text style={[styles.attribution, { color: theme.inkMuted }]}>
        Devnet Mirror Mode · Powered by CoinGecko
      </Text>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerCopy: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 19,
  },
  refreshDroplet: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conduitTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  speedPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  speedText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  inputWell: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: MONO,
  },
  errorLine: {
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 8,
  },
  deployBtn: {
    marginTop: 12,
  },
  resultBanner: {
    marginTop: 14,
    borderRadius: 20,
    borderWidth: 1,
    padding: 13,
    gap: 10,
  },
  resultTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  resultSymbol: {
    fontSize: 13.5,
    fontWeight: '700',
    flex: 1,
  },
  bannerIconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
    marginVertical: -10,
  },
  bannerCopyRow: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  bannerCopyTextWrap: {
    gap: 2,
    flex: 1,
  },
  monoLine: {
    fontSize: 12.5,
    fontWeight: '600',
    fontFamily: MONO,
  },
  copyHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  copyHintText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  copiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  copiedPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  emptyText: {
    fontSize: 14,
    paddingVertical: 12,
  },
  mirrorRow: {
    paddingVertical: 14,
    gap: 10,
  },
  mirrorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mirrorBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  symbolPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  symbolPillText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  mirrorName: {
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  mirrorPrice: {
    fontSize: 15,
    fontWeight: '700',
  },
  walletPassStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  passCellLeft: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: 'center',
    gap: 3,
  },
  passCellRight: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 3,
  },
  passLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 22,
  },
  passLabelRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    minHeight: 22,
  },
  passMicroLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  passDividerColumn: {
    width: 26,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  passHairline: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    width: 1,
  },
  passBridgeBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addrMono: {
    fontSize: 12.5,
    fontFamily: MONO,
  },
  addrMonoBold: {
    fontWeight: '600',
  },
  rowActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  actionChip: {
    minHeight: 44,
    borderRadius: 999,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  attribution: {
    fontSize: 11.5,
    textAlign: 'center',
  },
});
