import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  GlassCard,
  GlassSegmentedControl,
  GlassSegmentedOption,
} from '../components/glass';
import { Rules } from '../hooks/useGuardrailRules';
import { tabularStyle, useGlassTheme } from '../theme/glassTheme';

export interface RulesScreenProps {
  rules: Rules;
  wallet: string;
  quickScanBar: boolean;
  onToggleQuickScanBar: (enabled: boolean) => void;
  floatingBubble?: boolean;
  onToggleFloatingBubble?: (enabled: boolean) => void;
  onUpdate: (patch: Partial<Rules>) => void;
  onConnectWallet: () => void;
  onAddWidget?: () => void;
}

const CUTOFF_OPTIONS: readonly GlassSegmentedOption<number>[] = [
  { label: '60 · Balanced', value: 60 },
  { label: '75 · Strict', value: 75 },
];

export function RulesScreen({
  rules,
  wallet,
  quickScanBar,
  onToggleQuickScanBar,
  floatingBubble = false,
  onToggleFloatingBubble,
  onUpdate,
  onConnectWallet,
  onAddWidget,
}: RulesScreenProps) {
  const { mode, theme, toggleTheme } = useGlassTheme();
  const uncheckedTrack =
    mode === 'dark' ? 'rgba(255, 255, 255, 0.22)' : 'rgba(15, 23, 42, 0.20)';
  const activeCutoff = rules.min_safety_score <= 65 ? 60 : 75;
  const walletShort = wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-6)}` : 'Not connected';

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <View style={styles.headerBlock}>
        <Text style={[styles.title, { color: theme.ink }]}>Settings</Text>
        <Text style={[styles.subtitle, { color: theme.inkMuted }]}>
          Smart-chain protection level, wallet &amp; glass theme.
        </Text>
      </View>

      {/* Safety Cutoff */}
      <GlassCard strong radius={28} padding={18}>
        <Text style={[styles.sectionTitle, { color: theme.ink }]}>Risk Cutoff Score</Text>
        <Text style={[styles.sectionSub, { color: theme.inkMuted }]}>
          Tokens below this on-chain safety score trigger Ray&apos;s warning and counter-pick.
        </Text>
        <GlassSegmentedControl
          options={CUTOFF_OPTIONS}
          value={activeCutoff}
          onChange={(min_safety_score) => onUpdate({ min_safety_score })}
        />
      </GlassCard>

      {/* Essential Toggles */}
      <GlassCard radius={28} padding={18}>
        <Pressable
          onPress={() => onUpdate({ prefer_tokenized_stocks: !rules.prefer_tokenized_stocks })}
          accessibilityRole="switch"
          accessibilityLabel="Prefer tokenized stocks"
          accessibilityState={{ checked: rules.prefer_tokenized_stocks }}
          style={styles.row}
        >
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.ink }]}>
              Prefer Tokenized Stocks
            </Text>
            <Text style={[styles.rowSub, { color: theme.inkMuted }]}>
              Prioritize NVDAx and TSLAx when Ray suggests a safer play.
            </Text>
          </View>
          <Switch
            value={rules.prefer_tokenized_stocks}
            onValueChange={(prefer_tokenized_stocks) => onUpdate({ prefer_tokenized_stocks })}
            trackColor={{ false: uncheckedTrack, true: theme.safe }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Prefer tokenized stocks"
          />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: theme.glassHairline }]} />

        <Pressable
          onPress={toggleTheme}
          accessibilityRole="switch"
          accessibilityLabel="Dark Liquid Glass"
          accessibilityState={{ checked: mode === 'dark' }}
          style={styles.row}
        >
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.ink }]}>Dark Liquid Glass</Text>
            <Text style={[styles.rowSub, { color: theme.inkMuted }]}>
              Switch between Daylight Silk and Midnight Obsidian glass.
            </Text>
          </View>
          <Switch
            value={mode === 'dark'}
            onValueChange={toggleTheme}
            trackColor={{ false: uncheckedTrack, true: theme.accentAzure }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Dark Liquid Glass"
          />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: theme.glassHairline }]} />

        <Pressable
          onPress={() => onToggleQuickScanBar(!quickScanBar)}
          accessibilityRole="switch"
          accessibilityLabel="Status Bar Paste-to-Ray"
          accessibilityState={{ checked: quickScanBar }}
          style={styles.row}
        >
          <View style={styles.rowCopy}>
            <Text style={[styles.rowTitle, { color: theme.ink }]}>Status Bar Paste-to-Ray</Text>
            <Text style={[styles.rowSub, { color: theme.inkMuted }]}>
              Keep a 1-tap shortcut in your notification shade when copying coins in X or Telegram.
            </Text>
          </View>
          <Switch
            value={quickScanBar}
            onValueChange={onToggleQuickScanBar}
            trackColor={{ false: uncheckedTrack, true: theme.safe }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Status Bar Paste-to-Ray"
          />
        </Pressable>

        {onToggleFloatingBubble ? (
          <>
            <View style={[styles.divider, { backgroundColor: theme.glassHairline }]} />
            <Pressable
              onPress={() => onToggleFloatingBubble(!floatingBubble)}
              accessibilityRole="switch"
              accessibilityLabel="Floating Ray Bubble over X and other apps"
              accessibilityState={{ checked: floatingBubble }}
              style={styles.row}
            >
              <View style={styles.rowCopy}>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Floating Bubble Over X &amp; Apps
                </Text>
                <Text style={[styles.rowSub, { color: theme.inkMuted }]}>
                  Show a draggable Ray button over X, Telegram &amp; Chrome to scan your clipboard in one tap.
                </Text>
              </View>
              <Switch
                value={floatingBubble}
                onValueChange={onToggleFloatingBubble}
                trackColor={{ false: uncheckedTrack, true: theme.accentAzure }}
                thumbColor="#FFFFFF"
                accessibilityLabel="Floating Ray Bubble over X and other apps"
              />
            </Pressable>
          </>
        ) : null}
      </GlassCard>

      {/* Wallet & Home-Screen Widget */}
      <GlassCard radius={28} padding={18}>
        <Pressable
          onPress={onConnectWallet}
          accessibilityRole="button"
          accessibilityLabel="Manage connected Solana wallet"
          style={({ pressed }) => [styles.actionRow, pressed && { opacity: 0.72 }]}
        >
          <View style={styles.actionLeft}>
            <View style={[styles.iconOrb, { backgroundColor: theme.safeSoft }]}>
              <Ionicons name="wallet-outline" size={18} color={theme.safe} />
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>Solana Wallet (MWA)</Text>
              <Text style={[styles.rowSub, tabularStyle, { color: theme.inkMuted }]}>
                {walletShort}
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.inkMuted} />
        </Pressable>

        {onAddWidget ? (
          <>
            <View style={[styles.divider, { backgroundColor: theme.glassHairline }]} />
            <Pressable
              onPress={onAddWidget}
              accessibilityRole="button"
              accessibilityLabel="Pin Ray widget to home screen"
              style={({ pressed }) => [styles.actionRow, pressed && { opacity: 0.72 }]}
            >
              <View style={styles.actionLeft}>
                <View style={[styles.iconOrb, { backgroundColor: theme.glassWell }]}>
                  <Ionicons name="albums-outline" size={18} color={theme.accentAzure} />
                </View>
                <View style={styles.rowCopy}>
                  <Text style={[styles.rowTitle, { color: theme.ink }]}>
                    Pin Home-Screen Widget
                  </Text>
                  <Text style={[styles.rowSub, { color: theme.inkMuted }]}>
                    Translucent glass tracker with You vs Ray mood.
                  </Text>
                </View>
              </View>
              <Ionicons name="add-circle-outline" size={20} color={theme.accentAzure} />
            </Pressable>
          </>
        ) : null}
      </GlassCard>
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
  headerBlock: {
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  sectionSub: {
    fontSize: 12.5,
    lineHeight: 18,
    marginBottom: 12,
  },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  rowSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  divider: {
    height: 1,
    marginVertical: 10,
  },
  actionRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  actionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconOrb: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});

export default RulesScreen;
