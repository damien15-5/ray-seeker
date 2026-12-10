import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  GlassButton,
  GlassCard,
  GlassSegmentedControl,
  GlassSegmentedOption,
  GlassSlider,
} from '../components/glass';
import { Rules } from '../hooks/useGuardrailRules';
import { tabularStyle, useGlassTheme } from '../theme/glassTheme';

export interface RulesScreenProps {
  rules: Rules;
  onUpdate: (patch: Partial<Rules>) => void;
  onReset: () => void;
}

type BadgeTone = 'safe' | 'caution' | 'danger';

interface SliderIndicator {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: BadgeTone;
}

const TRADE_SIZE_OPTIONS: readonly GlassSegmentedOption<number>[] = [
  { label: '0.02 SOL', value: 0.02 },
  { label: '0.05 SOL', value: 0.05 },
  { label: '0.10 SOL', value: 0.1 },
];

function getGtScoreIndicator(score: number): SliderIndicator {
  if (score >= 70) return { label: 'Strict', icon: 'shield-checkmark-outline', tone: 'safe' };
  if (score >= 40) return { label: 'Balanced', icon: 'shield-half-outline', tone: 'caution' };
  return { label: 'Permissive', icon: 'warning-outline', tone: 'danger' };
}

function getTop10Indicator(pct: number): SliderIndicator {
  if (pct <= 30) return { label: 'Tight', icon: 'pie-chart-outline', tone: 'safe' };
  if (pct <= 55) return { label: 'Moderate', icon: 'pie-chart-outline', tone: 'caution' };
  return { label: 'Loose', icon: 'alert-circle-outline', tone: 'danger' };
}

function getLiquidityIndicator(usd: number): SliderIndicator {
  if (usd >= 100000) return { label: 'Deep Pool', icon: 'water-outline', tone: 'safe' };
  if (usd >= 30000) return { label: 'Standard', icon: 'water-outline', tone: 'caution' };
  return { label: 'Thin Pool', icon: 'alert-circle-outline', tone: 'danger' };
}

interface TactileRuleSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  minLabel: string;
  maxLabel: string;
  indicator: SliderIndicator;
  formatValue: (v: number) => string;
  onChange: (v: number) => void;
}

function TactileRuleSlider({
  label,
  value,
  min,
  max,
  step,
  minLabel,
  maxLabel,
  indicator,
  formatValue,
  onChange,
}: TactileRuleSliderProps) {
  const { theme } = useGlassTheme();

  const toneColors = {
    safe: {
      bg: theme.safeSoft,
      fg: theme.mode === 'light' ? '#047857' : theme.safe,
    },
    caution: {
      bg: theme.cautionSoft,
      fg: theme.mode === 'light' ? '#92400E' : theme.caution,
    },
    danger: {
      bg: theme.dangerSoft,
      fg: theme.mode === 'light' ? '#B91C1C' : theme.danger,
    },
  }[indicator.tone];

  const canDecrement = value > min;
  const canIncrement = value < max;

  const stepValue = (delta: number) => {
    const next = Math.max(min, Math.min(max, Number((value + delta).toFixed(4))));
    onChange(next);
  };

  return (
    <View style={styles.sliderModule}>
      <View style={styles.badgeBar}>
        <View
          style={[
            styles.indicatorBadge,
            { backgroundColor: toneColors.bg, borderColor: toneColors.fg },
          ]}
        >
          <View style={[styles.indicatorDot, { backgroundColor: toneColors.fg }]} />
          <Ionicons name={indicator.icon} size={13} color={toneColors.fg} />
          <Text style={[styles.indicatorText, { color: toneColors.fg }]}>{indicator.label}</Text>
        </View>
        <Text style={[styles.boundsText, tabularStyle, { color: theme.inkMuted }]}>
          {minLabel} – {maxLabel}
        </Text>
      </View>

      <View style={styles.sliderControlRow}>
        <Pressable
          onPress={() => stepValue(-step)}
          disabled={!canDecrement}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          accessibilityState={{ disabled: !canDecrement }}
          style={({ pressed }) => [
            styles.stepDetentBtn,
            {
              backgroundColor: theme.glassBgStrong,
              borderColor: theme.glassBorder,
              opacity: !canDecrement ? 0.38 : pressed ? 0.72 : 1,
            },
          ]}
        >
          <Ionicons name="remove" size={18} color={theme.ink} />
        </Pressable>

        <GlassSlider
          label={label}
          value={value}
          min={min}
          max={max}
          step={step}
          formatValue={formatValue}
          onChange={onChange}
          style={styles.sliderFlex}
        />

        <Pressable
          onPress={() => stepValue(step)}
          disabled={!canIncrement}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          accessibilityState={{ disabled: !canIncrement }}
          style={({ pressed }) => [
            styles.stepDetentBtn,
            {
              backgroundColor: theme.glassBgStrong,
              borderColor: theme.glassBorder,
              opacity: !canIncrement ? 0.38 : pressed ? 0.72 : 1,
            },
          ]}
        >
          <Ionicons name="add" size={18} color={theme.ink} />
        </Pressable>
      </View>
    </View>
  );
}

export function RulesScreen({ rules, onUpdate, onReset }: RulesScreenProps) {
  const { theme } = useGlassTheme();
  const uncheckedTrack =
    theme.mode === 'dark' ? 'rgba(255, 255, 255, 0.22)' : 'rgba(15, 23, 42, 0.20)';

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <View style={styles.headerBlock}>
        <Text style={[styles.title, { color: theme.ink }]}>Guardrails</Text>
        <Text style={[styles.subtitle, { color: theme.inkMuted }]}>
          Deterministic CoinGecko thresholds applied before every trade.
        </Text>
      </View>

      {/* Control Center Liquid-Fill Sliders */}
      <GlassCard strong radius={30} padding={20}>
        <View style={styles.slidersStack}>
          <TactileRuleSlider
            label="Minimum GT Safety Score"
            value={rules.min_gt_score}
            min={0}
            max={95}
            step={5}
            minLabel="0"
            maxLabel="95"
            indicator={getGtScoreIndicator(rules.min_gt_score)}
            formatValue={(v) => `${v} / 100`}
            onChange={(min_gt_score) => onUpdate({ min_gt_score })}
          />
          <View style={[styles.sliderDivider, { backgroundColor: theme.glassHairline }]} />
          <TactileRuleSlider
            label="Max Top-10 Holder Share"
            value={rules.max_top10_pct}
            min={10}
            max={95}
            step={5}
            minLabel="10%"
            maxLabel="95%"
            indicator={getTop10Indicator(rules.max_top10_pct)}
            formatValue={(v) => `${v}%`}
            onChange={(max_top10_pct) => onUpdate({ max_top10_pct })}
          />
          <View style={[styles.sliderDivider, { backgroundColor: theme.glassHairline }]} />
          <TactileRuleSlider
            label="Minimum Pool Liquidity"
            value={rules.min_liquidity_usd}
            min={10000}
            max={500000}
            step={10000}
            minLabel="$10k"
            maxLabel="$500k"
            indicator={getLiquidityIndicator(rules.min_liquidity_usd)}
            formatValue={(v) => `$${Math.round(v / 1000)}k`}
            onChange={(min_liquidity_usd) => onUpdate({ min_liquidity_usd })}
          />
        </View>
      </GlassCard>

      {/* Hairline-Divided Switches */}
      <GlassCard radius={30} padding={18}>
        <Pressable
          onPress={() => onUpdate({ block_mint_auth: !rules.block_mint_auth })}
          accessibilityRole="switch"
          accessibilityLabel="Block active mint authority"
          accessibilityState={{ checked: rules.block_mint_auth }}
          style={styles.switchRow}
        >
          <View style={styles.switchCopy}>
            <Text style={[styles.switchTitle, { color: theme.ink }]}>
              Block Active Mint Authority
            </Text>
            <Text style={[styles.switchSub, { color: theme.inkMuted }]}>
              Flag tokens whose supply can still be inflated.
            </Text>
          </View>
          <Switch
            value={rules.block_mint_auth}
            onValueChange={(block_mint_auth) => onUpdate({ block_mint_auth })}
            trackColor={{ false: uncheckedTrack, true: theme.safe }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Block active mint authority"
          />
        </Pressable>

        <View style={[styles.divider, { backgroundColor: theme.glassHairline }]} />

        <Pressable
          onPress={() => onUpdate({ prefer_tokenized_stocks: !rules.prefer_tokenized_stocks })}
          accessibilityRole="switch"
          accessibilityLabel="Prefer tokenized stocks"
          accessibilityState={{ checked: rules.prefer_tokenized_stocks }}
          style={styles.switchRow}
        >
          <View style={styles.switchCopy}>
            <Text style={[styles.switchTitle, { color: theme.ink }]}>
              Prefer Tokenized Stocks
            </Text>
            <Text style={[styles.switchSub, { color: theme.inkMuted }]}>
              Prioritize NVDAx and TSLAx as counter-picks.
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
      </GlassCard>

      {/* Segmented Trade Size */}
      <GlassCard radius={28} padding={18}>
        <Text style={[styles.segmentTitle, { color: theme.ink }]}>
          Default Devnet Trade Size
        </Text>
        <GlassSegmentedControl
          options={TRADE_SIZE_OPTIONS}
          value={rules.trade_size_sol}
          onChange={(trade_size_sol) => onUpdate({ trade_size_sol })}
        />
      </GlassCard>

      <GlassButton
        title="Reset Recommended Defaults"
        onPress={onReset}
        variant="ghost"
        icon="refresh-outline"
      />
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
  slidersStack: {
    gap: 14,
  },
  sliderModule: {
    gap: 8,
  },
  badgeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  indicatorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  indicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  indicatorText: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  boundsText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  sliderControlRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  stepDetentBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderFlex: {
    flex: 1,
  },
  sliderDivider: {
    height: 1,
    marginVertical: 2,
  },
  switchRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6,
  },
  switchCopy: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  switchSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  divider: {
    height: 1,
    marginVertical: 10,
  },
  segmentTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
  },
});

export default RulesScreen;
