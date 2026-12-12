import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import {
  GlassButton,
  GlassCard,
  GlassSegmentedControl,
  GlassSegmentedOption,
} from '../components/glass';
import { MirrorEntry, ResolveMirrorResponse, ScoreboardBucket, ScoreboardResult } from '../services/api';
import { tabularStyle, useGlassTheme } from '../theme/glassTheme';
import { MirrorsScreen } from './MirrorsScreen';

export interface ScoreboardTrade {
  signature: string;
  token_address: string;
  side: string;
  sol_amount: number;
  wallet: string;
}

export type YouVsRaySegment = 'board' | 'contracts';

export interface ScoreboardScreenProps {
  wallet: string;
  board: ScoreboardResult | null;
  trades: ScoreboardTrade[];
  loading: boolean;
  segment: YouVsRaySegment;
  onChangeSegment: (seg: YouVsRaySegment) => void;
  mirrors: MirrorEntry[];
  mirrorsLoading: boolean;
  onRefreshMirrors: () => void;
  onResolveAndDeploy: (address: string) => Promise<ResolveMirrorResponse | null>;
  onScanAndMint: (mainnetAddress: string) => void;
  onCopyAddress: (addr: string, label: string) => void;
  onOpenExplorerUrl: (url: string) => void;
  onRefresh: () => void;
  onConnectWallet: () => void;
  onOpenExplorerTx: (sig: string) => void;
  onOpenExplorerAddr: (addr: string) => void;
  onAddWidget?: () => void;
}

const SEGMENT_OPTIONS: readonly GlassSegmentedOption<YouVsRaySegment>[] = [
  { label: 'Scoreboard', value: 'board' },
  { label: 'Devnet Contracts', value: 'contracts' },
];

type MetricMode = 'roi' | 'pnl';
type FocusedSeries = 'both' | 'ray' | 'you';

const CHART_HEIGHT = 116;

function fmtRoi(bucket?: ScoreboardBucket | null): string {
  const v = bucket?.roi_pct;
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}

function fmtPnl(v?: number | null): string {
  if (v == null || !Number.isFinite(v)) return 'Pending';
  return `${v >= 0 ? '+' : '-'}$${Math.abs(v).toFixed(2)}`;
}

function fmtSpread(delta: number, mode: MetricMode): string {
  const sign = delta > 0 ? '+' : delta < 0 ? '-' : '';
  if (mode === 'roi') return `${sign}${Math.abs(delta).toFixed(1)}%`;
  return `${sign}$${Math.abs(delta).toFixed(2)}`;
}

function shortAddr(addr: string): string {
  if (!addr || addr.length <= 10) return addr || '—';
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

function buildCurve(endY: number, width: number, midY: number): string {
  const x1 = width * 0.35;
  const x2 = width * 0.7;
  const y1 = midY + (endY - midY) * 0.25;
  const y2 = midY + (endY - midY) * 0.75;
  return `M 8 ${midY} C ${x1} ${y1}, ${x2} ${y2}, ${width - 8} ${endY}`;
}

export function ScoreboardScreen({
  wallet,
  board,
  trades,
  loading,
  segment,
  onChangeSegment,
  mirrors,
  mirrorsLoading,
  onRefreshMirrors,
  onResolveAndDeploy,
  onScanAndMint,
  onCopyAddress,
  onOpenExplorerUrl,
  onRefresh,
  onConnectWallet,
  onOpenExplorerTx,
  onOpenExplorerAddr,
  onAddWidget,
}: ScoreboardScreenProps) {
  const { theme } = useGlassTheme();
  const [chartWidth, setChartWidth] = useState(290);
  const [metricMode, setMetricMode] = useState<MetricMode>('roi');
  const [focusedSeries, setFocusedSeries] = useState<FocusedSeries>('both');

  const youRoi = board?.you?.roi_pct ?? null;
  const rayRoi = board?.ray?.roi_pct ?? null;
  const youPnl = board?.you?.pnl_usd ?? null;
  const rayPnl = board?.ray?.pnl_usd ?? null;

  const activeYouVal = metricMode === 'roi' ? youRoi : youPnl;
  const activeRayVal = metricMode === 'roi' ? rayRoi : rayPnl;

  const { rayPath, rayArea, youPath, youArea, rayEndY, youEndY, midY } = useMemo(() => {
    const h = CHART_HEIGHT;
    const mid = h / 2;
    const maxScale =
      metricMode === 'roi'
        ? Math.max(50, Math.abs(rayRoi ?? 0), Math.abs(youRoi ?? 0))
        : Math.max(25, Math.abs(rayPnl ?? 0), Math.abs(youPnl ?? 0));

    const clampY = (val: number | null) => {
      if (val == null || !Number.isFinite(val)) return mid;
      const normalized = Math.max(-1, Math.min(1, val / maxScale));
      return Math.max(14, Math.min(h - 14, mid - normalized * (mid - 16)));
    };

    const rY = clampY(activeRayVal);
    const yY = clampY(activeYouVal);
    const rCurve = buildCurve(rY, chartWidth, mid);
    const yCurve = buildCurve(yY, chartWidth, mid);
    return {
      rayPath: rCurve,
      rayArea: `${rCurve} L ${chartWidth - 8} ${h} L 8 ${h} Z`,
      youPath: yCurve,
      youArea: `${yCurve} L ${chartWidth - 8} ${h} L 8 ${h} Z`,
      rayEndY: rY,
      youEndY: yY,
      midY: mid,
    };
  }, [activeRayVal, activeYouVal, chartWidth, metricMode, rayPnl, rayRoi, youPnl, youRoi]);

  const safeColor = theme.mode === 'light' ? '#047857' : theme.safe;
  const dangerColor = theme.mode === 'light' ? '#B91C1C' : theme.danger;

  const youColor =
    activeYouVal == null ? theme.ink : activeYouVal >= 0 ? safeColor : dangerColor;
  const rayColor =
    activeRayVal == null ? safeColor : activeRayVal >= 0 ? safeColor : dangerColor;

  const cycleFocus = () => {
    setFocusedSeries((prev) => (prev === 'both' ? 'ray' : prev === 'ray' ? 'you' : 'both'));
  };

  const toggleSeries = (target: 'ray' | 'you') => {
    setFocusedSeries((prev) => (prev === target ? 'both' : target));
  };

  const rayOpacity = focusedSeries === 'you' ? 0.26 : 1;
  const youOpacity = focusedSeries === 'ray' ? 0.26 : 1;
  const dotStroke = theme.mode === 'dark' ? '#091124' : '#FFFFFF';
  const areaStopTopOpacity = theme.mode === 'dark' ? 0.34 : 0.22;

  const calloutInfo = useMemo(() => {
    if (focusedSeries === 'ray') {
      return {
        label: 'Ray Recommendations',
        value: `${fmtRoi(board?.ray)} · ${fmtPnl(board?.ray?.pnl_usd)}`,
        accent: safeColor,
        soft: theme.safeSoft,
      };
    }
    if (focusedSeries === 'you') {
      return {
        label: 'Your Overrides',
        value: `${fmtRoi(board?.you)} · ${fmtPnl(board?.you?.pnl_usd)}`,
        accent: dangerColor,
        soft: theme.dangerSoft,
      };
    }
    if (activeRayVal != null && activeYouVal != null) {
      const spread = activeRayVal - activeYouVal;
      const leader =
        spread > 0 ? 'Ray leads by' : spread < 0 ? 'Overrides lead by' : 'Even at';
      return {
        label: 'Spread',
        value: spread === 0 ? leader : `${leader} ${fmtSpread(Math.abs(spread), metricMode)}`,
        accent: spread >= 0 ? safeColor : dangerColor,
        soft: theme.glassWell,
      };
    }
    return {
      label: 'Lens Focus',
      value: 'Tap chart or legend to highlight',
      accent: theme.inkSecondary,
      soft: theme.glassWell,
    };
  }, [
    activeRayVal,
    activeYouVal,
    board?.ray,
    board?.you,
    dangerColor,
    focusedSeries,
    metricMode,
    safeColor,
    theme.dangerSoft,
    theme.glassWell,
    theme.inkSecondary,
    theme.safeSoft,
    trades.length,
  ]);

  return (
    <View style={styles.screenRoot}>
      <View style={styles.segmentWrap}>
        <GlassSegmentedControl
          options={SEGMENT_OPTIONS}
          value={segment}
          onChange={onChangeSegment}
        />
      </View>

      {segment === 'contracts' ? (
        <MirrorsScreen
          mirrors={mirrors}
          loading={mirrorsLoading}
          onRefresh={onRefreshMirrors}
          onResolveAndDeploy={onResolveAndDeploy}
          onScanAndMint={onScanAndMint}
          onCopyAddress={onCopyAddress}
          onOpenExplorerUrl={onOpenExplorerUrl}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={theme.ink} />
          }
        >
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={[styles.title, { color: theme.ink }]}>You vs. Ray</Text>
          <Text style={[styles.subtitle, { color: theme.inkMuted }]}>
            On-chain Devnet holdings priced live by CoinGecko.
          </Text>
        </View>
        <Pressable
          onPress={onRefresh}
          accessibilityRole="button"
          accessibilityLabel="Refresh scoreboard"
          style={[
            styles.refreshDroplet,
            { backgroundColor: theme.glassBgStrong, borderColor: theme.glassBorder },
          ]}
        >
          <Ionicons name="refresh-outline" size={19} color={theme.ink} />
        </Pressable>
      </View>

      {!wallet ? (
        <GlassCard strong radius={30} padding={18}>
          <Text style={[styles.cardTitle, { color: theme.ink }]}>No wallet linked yet</Text>
          <Text style={[styles.emptyCopy, { color: theme.inkMuted }]}>
            Sign your first Reality Check trade or link your Solana wallet to track live ROI.
          </Text>
          <GlassButton
            title="Link Solana Wallet"
            onPress={onConnectWallet}
            icon="wallet-outline"
            style={styles.connectBtn}
          />
        </GlassCard>
      ) : null}

      {/* Unified Apple Stocks-Style Comparison Glass Lens */}
      <GlassCard strong radius={30} padding={18}>
        <View style={styles.lensHeaderRow}>
          <View style={styles.lensTitleBlock}>
            <Text style={[styles.lensEyebrow, { color: theme.inkMuted }]}>COMPARISON LENS</Text>
            <Text style={[styles.lensSubtitle, { color: theme.inkSecondary }]}>
              {metricMode === 'roi' ? 'Return on Cost (%)' : 'Net Unrealized PnL ($)'}
            </Text>
          </View>

          <View
            style={[
              styles.metricToggleTrack,
              { backgroundColor: theme.glassWell, borderColor: theme.glassHairline },
            ]}
          >
            {(
              [
                { id: 'roi', label: 'ROI %' },
                { id: 'pnl', label: 'Net PnL $' },
              ] as const
            ).map((opt) => {
              const selected = metricMode === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => setMetricMode(opt.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Switch comparison lens to ${opt.label}`}
                  style={[
                    styles.metricTogglePill,
                    {
                      borderColor: selected ? theme.dockActiveBorder : 'transparent',
                    },
                    selected && {
                      backgroundColor: theme.dockActiveBg,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.metricToggleText,
                      {
                        color: selected ? theme.ink : theme.inkMuted,
                        fontWeight: selected ? '700' : '600',
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.kpiRow}>
          <Pressable
            onPress={() => toggleSeries('you')}
            accessibilityRole="button"
            accessibilityState={{ selected: focusedSeries === 'you' }}
            accessibilityLabel="Highlight Your Overrides curve"
            style={[
              styles.kpiCol,
              {
                borderColor: focusedSeries === 'you' ? dangerColor : 'transparent',
              },
              focusedSeries === 'you' && {
                backgroundColor: theme.dangerSoft,
              },
            ]}
          >
            <Text style={[styles.kpiLabel, { color: theme.inkMuted }]}>Your Overrides</Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.kpiBig, tabularStyle, { color: youColor }]}
            >
              {metricMode === 'roi' ? fmtRoi(board?.you) : fmtPnl(board?.you?.pnl_usd)}
            </Text>
            <Text style={[styles.kpiSub, tabularStyle, { color: theme.inkMuted }]}>
              {board?.you?.trade_count ?? 0} trades ·{' '}
              {metricMode === 'roi' ? fmtPnl(board?.you?.pnl_usd) : `${fmtRoi(board?.you)} ROI`}
            </Text>
          </Pressable>

          <View style={[styles.kpiDivider, { backgroundColor: theme.glassHairline }]} />

          <Pressable
            onPress={() => toggleSeries('ray')}
            accessibilityRole="button"
            accessibilityState={{ selected: focusedSeries === 'ray' }}
            accessibilityLabel="Highlight Ray Recommendations curve"
            style={[
              styles.kpiCol,
              {
                borderColor: focusedSeries === 'ray' ? safeColor : 'transparent',
              },
              focusedSeries === 'ray' && {
                backgroundColor: theme.safeSoft,
              },
            ]}
          >
            <Text style={[styles.kpiLabel, { color: theme.inkMuted }]}>Ray Recommendations</Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.kpiBig, tabularStyle, { color: rayColor }]}
            >
              {metricMode === 'roi' ? fmtRoi(board?.ray) : fmtPnl(board?.ray?.pnl_usd)}
            </Text>
            <Text style={[styles.kpiSub, tabularStyle, { color: theme.inkMuted }]}>
              {board?.ray?.trade_count ?? 0} trades ·{' '}
              {metricMode === 'roi' ? fmtPnl(board?.ray?.pnl_usd) : `${fmtRoi(board?.ray)} ROI`}
            </Text>
          </Pressable>
        </View>

        {/* Tap-to-Highlight Callout Pill */}
        <Pressable
          onPress={cycleFocus}
          accessibilityRole="button"
          accessibilityLabel="Cycle comparison curve highlight"
          style={[
            styles.calloutPill,
            { backgroundColor: calloutInfo.soft, borderColor: theme.glassHairline },
          ]}
        >
          <View style={[styles.calloutDot, { backgroundColor: calloutInfo.accent }]} />
          <Text style={[styles.calloutLabel, { color: theme.inkSecondary }]}>
            {calloutInfo.label}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.calloutValue, tabularStyle, { color: calloutInfo.accent }]}
          >
            {calloutInfo.value}
          </Text>
          <Ionicons name="analytics-outline" size={14} color={calloutInfo.accent} />
        </Pressable>

        <Pressable
          onPress={cycleFocus}
          accessibilityRole="button"
          accessibilityLabel="Interactive comparison curve. Tap to highlight Ray Recommendations or Your Overrides."
          style={styles.chartBox}
          onLayout={(e) => {
            const w = Math.round(e.nativeEvent.layout.width);
            if (w > 40 && w !== chartWidth) setChartWidth(w);
          }}
        >
          <Svg
            width={chartWidth}
            height={CHART_HEIGHT}
            viewBox={`0 0 ${chartWidth} ${CHART_HEIGHT}`}
          >
            <Defs>
              <LinearGradient id="rayAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={theme.safe} stopOpacity={areaStopTopOpacity} />
                <Stop offset="100%" stopColor={theme.safe} stopOpacity={0} />
              </LinearGradient>
              <LinearGradient id="youAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={theme.danger} stopOpacity={areaStopTopOpacity} />
                <Stop offset="100%" stopColor={theme.danger} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Line
              x1={0}
              y1={midY}
              x2={chartWidth}
              y2={midY}
              stroke={theme.glassHairline}
              strokeDasharray="4 4"
              strokeWidth={1}
            />
            {focusedSeries !== 'you' ? (
              <Path d={rayArea} fill="url(#rayAreaGrad)" fillOpacity={rayOpacity} />
            ) : null}
            {focusedSeries === 'you' ? (
              <Path d={youArea} fill="url(#youAreaGrad)" />
            ) : null}
            <Path
              d={rayPath}
              fill="none"
              stroke={theme.safe}
              strokeOpacity={rayOpacity}
              strokeWidth={focusedSeries === 'ray' ? 3.5 : 3}
              strokeLinecap="round"
            />
            <Path
              d={youPath}
              fill="none"
              stroke={theme.danger}
              strokeOpacity={youOpacity}
              strokeWidth={focusedSeries === 'you' ? 3.5 : 2.5}
              strokeLinecap="round"
            />
            {focusedSeries === 'ray' ? (
              <Circle cx={chartWidth - 8} cy={rayEndY} r={9} fill={theme.safe} fillOpacity={0.22} />
            ) : null}
            {focusedSeries === 'you' ? (
              <Circle
                cx={chartWidth - 8}
                cy={youEndY}
                r={9}
                fill={theme.danger}
                fillOpacity={0.22}
              />
            ) : null}
            <Circle
              cx={chartWidth - 8}
              cy={rayEndY}
              r={focusedSeries === 'ray' ? 5.5 : 4.5}
              fill={theme.safe}
              fillOpacity={rayOpacity}
              stroke={dotStroke}
              strokeOpacity={rayOpacity}
              strokeWidth={1.75}
            />
            <Circle
              cx={chartWidth - 8}
              cy={youEndY}
              r={focusedSeries === 'you' ? 5.5 : 4.5}
              fill={theme.danger}
              fillOpacity={youOpacity}
              stroke={dotStroke}
              strokeOpacity={youOpacity}
              strokeWidth={1.75}
            />
          </Svg>
        </Pressable>

        <View style={styles.legendRow}>
          <Pressable
            onPress={() => toggleSeries('ray')}
            accessibilityRole="button"
            accessibilityState={{ selected: focusedSeries === 'ray' }}
            style={[
              styles.legendChip,
              {
                backgroundColor:
                  focusedSeries === 'ray' ? theme.safeSoft : theme.glassWell,
                borderColor: focusedSeries === 'ray' ? safeColor : 'transparent',
              },
            ]}
          >
            <View style={[styles.legendDot, { backgroundColor: theme.safe }]} />
            <Text style={[styles.legendText, { color: theme.inkSecondary }]}>
              Ray Recommendations
            </Text>
          </Pressable>
          <Pressable
            onPress={() => toggleSeries('you')}
            accessibilityRole="button"
            accessibilityState={{ selected: focusedSeries === 'you' }}
            style={[
              styles.legendChip,
              {
                backgroundColor:
                  focusedSeries === 'you' ? theme.dangerSoft : theme.glassWell,
                borderColor: focusedSeries === 'you' ? dangerColor : 'transparent',
              },
            ]}
          >
            <View style={[styles.legendDot, { backgroundColor: theme.danger }]} />
            <Text style={[styles.legendText, { color: theme.inkSecondary }]}>
              Your Overrides
            </Text>
          </Pressable>
        </View>
      </GlassCard>

      {/* Holdings Sheet */}
      <GlassCard radius={30} padding={18}>
        <Text style={[styles.cardTitle, { color: theme.ink, marginBottom: 8 }]}>
          Devnet Mirror Holdings
        </Text>
        {!board?.holdings?.length ? (
          <Text style={[styles.emptyCopy, { color: theme.inkMuted }]}>
            No confirmed Devnet mirror tokens yet. Scan a token to execute your first MWA trade.
          </Text>
        ) : (
          board.holdings.map((h, i) => {
            const followed = h.decisions.every((d) => d === 'follow');
            return (
              <Pressable
                key={h.mint}
                onPress={() => onOpenExplorerAddr(h.mint)}
                accessibilityRole="link"
                accessibilityLabel={`Open ${shortAddr(h.address)} holding in Explorer`}
                style={[
                  styles.holdingRow,
                  i > 0 && { borderTopWidth: 1, borderTopColor: theme.glassHairline },
                ]}
              >
                <View style={styles.holdingLeft}>
                  <View style={styles.holdingTop}>
                    <Text style={[styles.holdingAmt, tabularStyle, { color: theme.ink }]}>
                      {h.on_chain_amount.toFixed(2)} · {shortAddr(h.address)}
                    </Text>
                    <View
                      style={[
                        styles.sidePill,
                        { backgroundColor: followed ? theme.safeSoft : theme.dangerSoft },
                      ]}
                    >
                      <Text
                        style={[
                          styles.sidePillText,
                          { color: followed ? safeColor : dangerColor },
                        ]}
                      >
                        {followed ? 'Ray' : 'Override'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.holdingSubRow}>
                    <Text style={[styles.holdingSub, tabularStyle, { color: theme.inkMuted }]}>
                      Cost ${h.cost_usd.toFixed(2)} · Explorer
                    </Text>
                    <Ionicons name="open-outline" size={12} color={theme.inkMuted} />
                  </View>
                </View>

                <Text
                  style={[
                    styles.holdingPnl,
                    tabularStyle,
                    {
                      color:
                        h.pnl_usd == null
                          ? theme.inkMuted
                          : h.pnl_usd >= 0
                            ? safeColor
                            : dangerColor,
                    },
                  ]}
                >
                  {fmtPnl(h.pnl_usd)}
                </Text>
              </Pressable>
            );
          })
        )}
      </GlassCard>

      {/* Ray Recommendations (Tracked Counter-Picks on Override Trades) */}
      {board?.recommendations && board.recommendations.length > 0 ? (
        <GlassCard radius={28} padding={18}>
          <Text style={[styles.cardTitle, { color: theme.ink, marginBottom: 4 }]}>
            Ray Recommendations
          </Text>
          <Text style={[styles.emptyCopy, { color: theme.inkMuted, marginBottom: 8 }]}>
            What Ray recommended instead when you overrode a risk warning (priced live on Mainnet).
          </Text>
          {board.recommendations.map((rec, i) => {
            const cur =
              rec.current_price_usd != null
                ? rec.current_price_usd >= 1
                  ? `$${rec.current_price_usd.toFixed(2)}`
                  : `$${rec.current_price_usd.toFixed(5)}`
                : '—';
            const ent =
              rec.entry_price_usd >= 1
                ? `$${rec.entry_price_usd.toFixed(2)}`
                : `$${rec.entry_price_usd.toFixed(5)}`;
            return (
              <Pressable
                key={`${rec.signature}-${rec.rec_address}`}
                onPress={() => onScanAndMint(rec.rec_address)}
                accessibilityRole="button"
                accessibilityLabel={`Inspect Ray Recommendation ${rec.rec_symbol}`}
                style={[
                  styles.holdingRow,
                  i > 0 && { borderTopWidth: 1, borderTopColor: theme.glassHairline },
                ]}
              >
                <View style={styles.holdingLeft}>
                  <View style={styles.holdingTop}>
                    <Text style={[styles.holdingAmt, tabularStyle, { color: theme.ink }]}>
                      {rec.rec_symbol} · ${rec.cost_usd.toFixed(2)}
                    </Text>
                    <View style={[styles.sidePill, { backgroundColor: theme.safeSoft }]}>
                      <Text style={[styles.sidePillText, { color: safeColor }]}>
                        Ray Recommendation
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.holdingSub, tabularStyle, { color: theme.inkMuted }]}>
                    Entry {ent} → Live {cur}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.holdingPnl,
                    tabularStyle,
                    {
                      color:
                        rec.pnl_usd == null
                          ? theme.inkMuted
                          : rec.pnl_usd >= 0
                            ? safeColor
                            : dangerColor,
                    },
                  ]}
                >
                  {fmtPnl(rec.pnl_usd)}
                </Text>
              </Pressable>
            );
          })}
        </GlassCard>
      ) : null}

      {/* Recent Signed Activity */}
      {trades.length > 0 ? (
        <GlassCard radius={28} padding={18}>
          <Text style={[styles.cardTitle, { color: theme.ink, marginBottom: 8 }]}>
            Signed Activity
          </Text>
          {trades.slice(0, 6).map((t, i) => (
            <Pressable
              key={t.signature}
              onPress={() => onOpenExplorerTx(t.signature)}
              accessibilityRole="link"
              accessibilityLabel={`View transaction ${shortAddr(t.signature)} in Explorer`}
              style={[
                styles.holdingRow,
                i > 0 && { borderTopWidth: 1, borderTopColor: theme.glassHairline },
              ]}
            >
              <View style={styles.holdingLeft}>
                <Text style={[styles.holdingAmt, tabularStyle, { color: theme.ink }]}>
                  {t.side} · {t.sol_amount} SOL
                </Text>
                <Text selectable numberOfLines={1} style={[styles.holdingSub, { color: theme.accentAzure }]}>
                  {`https://explorer.solana.com/tx/${t.signature}?cluster=devnet`}
                </Text>
              </View>
              <Ionicons name="open-outline" size={16} color={theme.accentAzure} />
            </Pressable>
          ))}
        </GlassCard>
      ) : null}

      {onAddWidget ? (
        <GlassButton
          title="Pin You vs. Ray Widget to Home Screen"
          onPress={onAddWidget}
          variant="secondary"
          icon="albums-outline"
          compact
        />
      ) : null}

      <Text style={[styles.attribution, { color: theme.inkMuted }]}>Powered by CoinGecko</Text>
    </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
  },
  segmentWrap: {
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 12 : 6,
    paddingBottom: 6,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 8,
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
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  emptyCopy: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  connectBtn: {
    marginTop: 14,
  },
  lensHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  lensTitleBlock: {
    flex: 1,
    gap: 1,
  },
  lensEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  lensSubtitle: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  metricToggleTrack: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  metricTogglePill: {
    minHeight: 44,
    minWidth: 68,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricToggleText: {
    fontSize: 12,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  kpiCol: {
    flex: 1,
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  kpiDivider: {
    width: 1,
    marginVertical: 8,
    marginHorizontal: 6,
  },
  kpiLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  kpiBig: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  kpiSub: {
    fontSize: 12,
  },
  calloutPill: {
    marginTop: 12,
    minHeight: 44,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  calloutDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  calloutLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  calloutValue: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'right',
  },
  chartBox: {
    marginTop: 10,
    alignItems: 'stretch',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  legendChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
  },
  holdingRow: {
    minHeight: 54,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  holdingLeft: {
    flex: 1,
    gap: 3,
  },
  holdingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  holdingAmt: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  sidePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  sidePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  holdingSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  holdingSub: {
    fontSize: 12,
  },
  holdingPnl: {
    fontSize: 15,
    fontWeight: '700',
  },
  attribution: {
    fontSize: 11.5,
    textAlign: 'center',
  },
});
