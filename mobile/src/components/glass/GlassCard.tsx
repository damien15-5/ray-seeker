import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useGlassTheme } from '../../theme/glassTheme';

export interface GlassCardProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  strong?: boolean;
  radius?: number;
  padding?: number;
}

/**
 * 3-layer Apple iOS 26 Liquid Glass lens:
 * 1) Diagonal specular bevel rim
 * 2) Low-opacity BlurView lens refracting the iridescent mesh underneath
 * 3) Top caustic specular reflection sheen
 */
export function GlassCard({
  children,
  style,
  contentStyle,
  strong = false,
  radius = 30,
  padding = 20,
}: GlassCardProps) {
  const { theme } = useGlassTheme();
  const intensity = strong
    ? Math.min(90, theme.blurIntensity + 10)
    : theme.blurIntensity;
  const innerRadius = Math.max(8, radius - 1.2);

  return (
    <View
      style={[
        styles.shadowOuter,
        {
          borderRadius: radius,
          shadowColor: theme.shadowColor,
          shadowOpacity: theme.shadowOpacity,
          elevation: strong ? 10 : 6,
        },
        style,
      ]}
    >
      <LinearGradient
        colors={theme.rimGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.rimBevel, { borderRadius: radius }]}
      >
        <View
          style={[
            styles.lensShell,
            {
              borderRadius: innerRadius,
              backgroundColor: strong ? theme.glassBgStrong : theme.glassBg,
            },
          ]}
        >
          <BlurView
            intensity={intensity}
            tint={theme.blurTint}
            style={[styles.blur, { padding }, contentStyle]}
          >
            <LinearGradient
              pointerEvents="none"
              colors={theme.sheenGradient}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={[
                styles.topSheen,
                {
                  borderTopLeftRadius: innerRadius,
                  borderTopRightRadius: innerRadius,
                },
              ]}
            />
            {children}
          </BlurView>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  shadowOuter: {
    shadowOffset: { width: 0, height: 14 },
    shadowRadius: 28,
  },
  rimBevel: {
    padding: 1.2,
  },
  lensShell: {
    overflow: 'hidden',
  },
  blur: {
    width: '100%',
    position: 'relative',
  },
  topSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 54,
  },
});
