import React, { useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useGlassTheme } from '../../theme/glassTheme';

export type GlassButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface GlassButtonProps {
  title: string;
  onPress: () => void;
  variant?: GlassButtonVariant;
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

/**
 * Capsule Liquid Glass button: glossy crystal pill for primary actions,
 * frosted beveled glass capsule for secondary actions.
 */
export function GlassButton({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  style,
  compact = false,
}: GlassButtonProps) {
  const { theme } = useGlassTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const isDisabled = disabled || loading;

  const animateTo = (target: number) => {
    Animated.spring(scale, {
      toValue: target,
      useNativeDriver: true,
      speed: 30,
      bounciness: 5,
    }).start();
  };

  const minHeight = compact ? 44 : 52;
  const paddingHorizontal = compact ? 16 : 22;

  const contentColor =
    variant === 'primary'
      ? theme.primaryOn
      : variant === 'danger'
        ? theme.danger
        : theme.ink;

  const innerContent = (
    <View style={[styles.innerRow, { minHeight, paddingHorizontal }]}>
      {loading ? (
        <ActivityIndicator size="small" color={contentColor} />
      ) : icon ? (
        <Ionicons name={icon} size={compact ? 17 : 19} color={contentColor} />
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          { color: contentColor, fontSize: compact ? 13.5 : 15 },
        ]}
      >
        {title}
      </Text>
    </View>
  );

  return (
    <Animated.View
      style={[
        {
          transform: [{ scale }],
          opacity: isDisabled ? 0.48 : 1,
        },
        variant === 'primary' && {
          shadowColor: theme.shadowColor,
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: theme.mode === 'dark' ? 0.32 : 0.18,
          shadowRadius: 18,
          elevation: 6,
        },
        style,
      ]}
    >
      <Pressable
        onPress={onPress}
        onPressIn={() => !isDisabled && animateTo(0.965)}
        onPressOut={() => animateTo(1)}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        style={styles.pressable}
      >
        {variant === 'primary' ? (
          <LinearGradient
            colors={theme.primaryGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.primaryCapsule}
          >
            <View
              pointerEvents="none"
              style={[
                styles.primaryRim,
                {
                  borderColor:
                    theme.mode === 'dark'
                      ? 'rgba(255,255,255,0.6)'
                      : 'rgba(255,255,255,0.28)',
                },
              ]}
            />
            {innerContent}
          </LinearGradient>
        ) : variant === 'ghost' ? (
          <View style={styles.ghostCapsule}>{innerContent}</View>
        ) : (
          <LinearGradient
            colors={theme.rimGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.glassRim}
          >
            <View
              style={[
                styles.glassInner,
                {
                  backgroundColor:
                    variant === 'danger' ? theme.dangerSoft : theme.glassBg,
                },
              ]}
            >
              <BlurView intensity={theme.blurIntensity} tint={theme.blurTint}>
                {innerContent}
              </BlurView>
            </View>
          </LinearGradient>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressable: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  primaryCapsule: {
    borderRadius: 999,
    position: 'relative',
  },
  primaryRim: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 999,
    borderWidth: 1,
  },
  ghostCapsule: {
    borderRadius: 999,
  },
  glassRim: {
    borderRadius: 999,
    padding: 1.1,
  },
  glassInner: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontWeight: '700',
    letterSpacing: -0.1,
  },
});
