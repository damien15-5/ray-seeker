import React, { useRef } from 'react';
import { Animated, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useGlassTheme } from '../../theme/glassTheme';

export type GlassDockTab = 'home' | 'mirrors' | 'score' | 'rules';

export interface FloatingGlassDockProps {
  activeTab: GlassDockTab;
  onSelect: (tab: GlassDockTab) => void;
  style?: StyleProp<ViewStyle>;
}

interface DockItemConfig {
  key: GlassDockTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

const DOCK_ITEMS: readonly DockItemConfig[] = [
  { key: 'home', label: 'Scan', icon: 'scan-outline', activeIcon: 'scan' },
  { key: 'mirrors', label: 'Mirrors', icon: 'git-compare-outline', activeIcon: 'git-compare' },
  { key: 'score', label: 'Score', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
  { key: 'rules', label: 'Rules', icon: 'options-outline', activeIcon: 'options' },
];

function DockTabButton({
  item,
  isActive,
  onSelect,
}: {
  item: DockItemConfig;
  isActive: boolean;
  onSelect: (tab: GlassDockTab) => void;
}) {
  const { theme } = useGlassTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (target: number) => {
    Animated.spring(scale, {
      toValue: target,
      useNativeDriver: true,
      speed: 28,
      bounciness: 6,
    }).start();
  };

  const fg = isActive ? theme.ink : theme.inkMuted;

  return (
    <Animated.View style={[styles.itemSlot, { transform: [{ scale }] }]}>
      <Pressable
        onPress={() => onSelect(item.key)}
        onPressIn={() => animateTo(0.94)}
        onPressOut={() => animateTo(1)}
        accessibilityRole="tab"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: isActive }}
        style={[
          styles.tabButton,
          isActive && {
            backgroundColor: theme.dockActiveBg,
            borderColor: theme.dockActiveBorder,
            borderWidth: 1,
          },
        ]}
      >
        <Ionicons name={isActive ? item.activeIcon : item.icon} size={20} color={fg} />
        <Text
          numberOfLines={1}
          style={[
            styles.tabLabel,
            {
              color: fg,
              fontWeight: isActive ? '700' : '600',
            },
          ]}
        >
          {item.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Detached Apple iOS 26 floating Liquid Glass capsule dock with translucent active lens.
 */
export function FloatingGlassDock({ activeTab, onSelect, style }: FloatingGlassDockProps) {
  const { theme } = useGlassTheme();

  return (
    <View
      style={[
        styles.outerWrap,
        {
          shadowColor: theme.shadowColor,
          shadowOpacity: theme.shadowOpacity,
        },
        style,
      ]}
    >
      <LinearGradient
        colors={theme.rimGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.rim}
      >
        <View style={[styles.shell, { backgroundColor: theme.glassBgStrong }]}>
          <BlurView
            intensity={Math.min(90, theme.blurIntensity + 12)}
            tint={theme.blurTint}
            style={styles.blur}
          >
            <View accessibilityRole="tablist" style={styles.row}>
              {DOCK_ITEMS.map((item) => (
                <DockTabButton
                  key={item.key}
                  item={item}
                  isActive={activeTab === item.key}
                  onSelect={onSelect}
                />
              ))}
            </View>
          </BlurView>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    alignSelf: 'center',
    width: '88%',
    maxWidth: 344,
    marginBottom: 12,
    borderRadius: 999,
    shadowOffset: { width: 0, height: 14 },
    shadowRadius: 26,
    elevation: 10,
  },
  rim: {
    borderRadius: 999,
    padding: 1.2,
  },
  shell: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  blur: {
    padding: 5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemSlot: {
    flex: 1,
  },
  tabButton: {
    minHeight: 50,
    minWidth: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabLabel: {
    fontSize: 10.5,
    letterSpacing: 0.1,
  },
});
