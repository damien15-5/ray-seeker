import React, { useCallback, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  PanResponder,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { tabularStyle, useGlassTheme } from '../../theme/glassTheme';

export interface GlassSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  formatValue?: (v: number) => string;
  onChange: (v: number) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * iOS 26 Control Center liquid-fill capsule slider.
 */
export function GlassSlider({
  label,
  value,
  min,
  max,
  step,
  formatValue,
  onChange,
  style,
}: GlassSliderProps) {
  const { theme } = useGlassTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const trackWidthRef = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const clampAndQuantize = useCallback(
    (ratio: number) => {
      const clampedRatio = Math.max(0, Math.min(1, ratio));
      const raw = min + clampedRatio * (max - min);
      const stepped = Math.round((raw - min) / step) * step + min;
      const clamped = Math.max(min, Math.min(max, Number(stepped.toFixed(4))));
      return clamped;
    },
    [min, max, step],
  );

  const handleTouchAt = useCallback(
    (locationX: number) => {
      const width = trackWidthRef.current;
      if (width <= 0) return;
      onChangeRef.current(clampAndQuantize(locationX / width));
    },
    [clampAndQuantize],
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => handleTouchAt(evt.nativeEvent.locationX),
      onPanResponderMove: (evt) => handleTouchAt(evt.nativeEvent.locationX),
    }),
  ).current;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    trackWidthRef.current = w;
    setTrackWidth(w);
  };

  const ratio = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;
  const display = formatValue ? formatValue(value) : String(value);

  const fillGradient =
    theme.mode === 'dark'
      ? (['rgba(255, 255, 255, 0.32)', 'rgba(16, 185, 129, 0.34)'] as const)
      : (['rgba(255, 255, 255, 0.92)', 'rgba(191, 219, 254, 0.88)'] as const);

  return (
    <View style={[styles.container, style]}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: theme.ink }]}>{label}</Text>
        <Text style={[styles.readout, tabularStyle, { color: theme.inkSecondary }]}>
          {display}
        </Text>
      </View>

      <View
        onLayout={onLayout}
        {...panResponder.panHandlers}
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: display }}
        style={[
          styles.capsuleTrack,
          {
            backgroundColor: theme.glassWell,
            borderColor: theme.glassBorder,
          },
        ]}
      >
        <View
          style={[
            styles.fillWrap,
            {
              width: trackWidth > 0 ? Math.max(24, ratio * trackWidth) : `${ratio * 100}%`,
            },
          ]}
        >
          <LinearGradient
            colors={fillGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.fillGradient}
          />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.knobDot,
            {
              left: trackWidth > 0 ? Math.max(8, Math.min(trackWidth - 20, ratio * trackWidth - 14)) : undefined,
              backgroundColor: theme.mode === 'dark' ? '#FFFFFF' : '#0F172A',
              opacity: 0.72,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  label: {
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  readout: {
    fontSize: 14,
    fontWeight: '700',
  },
  capsuleTrack: {
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fillWrap: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 19,
    overflow: 'hidden',
  },
  fillGradient: {
    flex: 1,
  },
  knobDot: {
    position: 'absolute',
    width: 6,
    height: 18,
    borderRadius: 3,
  },
});
