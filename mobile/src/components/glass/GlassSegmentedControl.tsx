import React, { useRef } from 'react';
import { Animated, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { tabularStyle, useGlassTheme } from '../../theme/glassTheme';

export interface GlassSegmentedOption<T> {
  label: string;
  value: T;
}

export interface GlassSegmentedControlProps<T> {
  options: readonly GlassSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}

function SegmentItem<T>({
  option,
  selected,
  onPress,
}: {
  option: GlassSegmentedOption<T>;
  selected: boolean;
  onPress: () => void;
}) {
  const { theme } = useGlassTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const animate = (to: number) => {
    Animated.spring(scale, {
      toValue: to,
      useNativeDriver: true,
      speed: 30,
      bounciness: 5,
    }).start();
  };

  return (
    <Animated.View style={[styles.slot, { transform: [{ scale }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => animate(0.96)}
        onPressOut={() => animate(1)}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={option.label}
        style={[
          styles.segment,
          selected && {
            backgroundColor: theme.dockActiveBg,
            borderColor: theme.dockActiveBorder,
            borderWidth: 1,
            shadowColor: theme.shadowColor,
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.1,
            shadowRadius: 8,
            elevation: 2,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.segmentText,
            tabularStyle,
            {
              color: selected ? theme.ink : theme.inkMuted,
              fontWeight: selected ? '700' : '600',
            },
          ]}
        >
          {option.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function GlassSegmentedControl<T>({
  options,
  value,
  onChange,
  style,
}: GlassSegmentedControlProps<T>) {
  const { theme } = useGlassTheme();

  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: theme.glassWell,
          borderColor: theme.glassHairline,
        },
        style,
      ]}
    >
      {options.map((opt) => (
        <SegmentItem
          key={opt.label}
          option={opt}
          selected={opt.value === value}
          onPress={() => onChange(opt.value)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  slot: {
    flex: 1,
  },
  segment: {
    minHeight: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  segmentText: {
    fontSize: 13.5,
  },
});
