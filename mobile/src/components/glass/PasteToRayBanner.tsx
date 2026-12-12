import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { ClipboardCandidate } from '../../services/address';
import { useGlassTheme } from '../../theme/glassTheme';

export interface PasteToRayBannerProps {
  candidate: ClipboardCandidate | null;
  onPasteToRay: (rawText: string) => void;
  onDismiss: () => void;
}

export function PasteToRayBanner({
  candidate,
  onPasteToRay,
  onDismiss,
}: PasteToRayBannerProps) {
  const { mode, theme } = useGlassTheme();
  const translateY = useRef(new Animated.Value(-24)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!candidate) {
      opacity.setValue(0);
      translateY.setValue(-24);
      return;
    }
    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        tension: 82,
        friction: 11,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [candidate, opacity, pulse, translateY]);

  if (!candidate) return null;

  const dotScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.35],
  });

  const subColor = mode === 'light' ? theme.inkMuted : theme.inkSecondary;

  return (
    <Animated.View
      style={[
        styles.wrap,
        {
          opacity,
          transform: [{ translateY }],
          shadowColor: theme.shadowColor,
          shadowOpacity: theme.shadowOpacity,
        },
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
            intensity={Math.min(92, theme.blurIntensity + 14)}
            tint={theme.blurTint}
            style={styles.blur}
          >
            <View style={styles.row}>
              <View style={styles.leftCopy}>
                <Animated.View
                  style={[
                    styles.dot,
                    { backgroundColor: theme.safe, transform: [{ scale: dotScale }] },
                  ]}
                />
                <View style={styles.textWrap}>
                  <Text numberOfLines={1} style={[styles.eyebrow, { color: subColor }]}>
                    Copied detected
                  </Text>
                  <Text numberOfLines={1} style={[styles.label, { color: theme.ink }]}>
                    {candidate.label}
                  </Text>
                </View>
              </View>

              <View style={styles.actions}>
                <Pressable
                  onPress={() => onPasteToRay(candidate.raw)}
                  accessibilityRole="button"
                  accessibilityLabel={`Paste ${candidate.label} to Ray`}
                  style={({ pressed }) => [
                    styles.ctaBtn,
                    {
                      backgroundColor: theme.ink,
                      opacity: pressed ? 0.84 : 1,
                      transform: [{ scale: pressed ? 0.96 : 1 }],
                    },
                  ]}
                >
                  <Ionicons name="scan-outline" size={14} color={theme.primaryOn} />
                  <Text style={[styles.ctaText, { color: theme.primaryOn }]}>Paste to Ray</Text>
                </Pressable>

                <Pressable
                  onPress={onDismiss}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss detected copy"
                  style={({ pressed }) => [
                    styles.dismissBtn,
                    {
                      backgroundColor: theme.glassWell,
                      borderColor: theme.glassHairline,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  <Ionicons name="close" size={16} color={theme.ink} />
                </Pressable>
              </View>
            </View>
          </BlurView>
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 10,
    left: 14,
    right: 14,
    zIndex: 40,
    borderRadius: 999,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 24,
    elevation: 12,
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
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  leftCopy: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingLeft: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  label: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  ctaBtn: {
    minHeight: 44,
    borderRadius: 999,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  ctaText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  dismissBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
