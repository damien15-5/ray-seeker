import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useGlassTheme } from '../../theme/glassTheme';

export interface AmbientBackgroundProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Living iridescent silk mesh rendered via radial SVG gradients and gentle native drift
 * so translucent Liquid Glass lenses visibly refract color depth underneath.
 */
export function AmbientBackground({ children, style }: AmbientBackgroundProps) {
  const { theme } = useGlassTheme();
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 9000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 9000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [drift]);

  const translateX = drift.interpolate({ inputRange: [0, 1], outputRange: [-14, 16] });
  const translateY = drift.interpolate({ inputRange: [0, 1], outputRange: [-10, 14] });
  const scale = drift.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1.1] });

  const [sky, violet, mint, peach] = theme.meshStops;

  return (
    <View style={[styles.container, { backgroundColor: theme.canvas }, style]}>
      <LinearGradient
        colors={theme.canvasGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.meshLayer,
          {
            transform: [{ translateX }, { translateY }, { scale }],
          },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 400 840" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id="plumeSky" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor={sky.color} stopOpacity={sky.opacity} />
              <Stop offset="55%" stopColor={sky.color} stopOpacity={sky.opacity * 0.35} />
              <Stop offset="100%" stopColor={sky.color} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="plumeViolet" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor={violet.color} stopOpacity={violet.opacity} />
              <Stop offset="55%" stopColor={violet.color} stopOpacity={violet.opacity * 0.35} />
              <Stop offset="100%" stopColor={violet.color} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="plumeMint" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor={mint.color} stopOpacity={mint.opacity} />
              <Stop offset="55%" stopColor={mint.color} stopOpacity={mint.opacity * 0.35} />
              <Stop offset="100%" stopColor={mint.color} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="plumePeach" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor={peach.color} stopOpacity={peach.opacity} />
              <Stop offset="55%" stopColor={peach.color} stopOpacity={peach.opacity * 0.3} />
              <Stop offset="100%" stopColor={peach.color} stopOpacity={0} />
            </RadialGradient>
          </Defs>

          <Ellipse cx="78" cy="120" rx="220" ry="210" fill="url(#plumeSky)" />
          <Ellipse cx="345" cy="270" rx="210" ry="225" fill="url(#plumeViolet)" />
          <Ellipse cx="95" cy="540" rx="220" ry="210" fill="url(#plumeMint)" />
          <Ellipse cx="315" cy="720" rx="220" ry="210" fill="url(#plumePeach)" />
        </Svg>
      </Animated.View>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  meshLayer: {
    ...StyleSheet.absoluteFillObject,
  },
});
