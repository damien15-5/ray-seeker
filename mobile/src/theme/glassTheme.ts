import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'light' | 'dark';

export interface MeshStop {
  color: string;
  opacity: number;
}

export interface GlassPalette {
  mode: ThemeMode;
  blurTint: 'light' | 'dark';
  blurIntensity: number;
  canvas: string;
  canvasGradient: readonly [string, string, string];
  meshStops: readonly [MeshStop, MeshStop, MeshStop, MeshStop];
  orbEmerald: string;
  orbCyan: string;
  orbIndigo: string;
  glassBg: string;
  glassBgStrong: string;
  glassWell: string;
  glassBorder: string;
  glassHairline: string;
  rimGradient: readonly [string, string, string];
  sheenGradient: readonly [string, string];
  primaryGradient: readonly [string, string];
  dockActiveBg: string;
  dockActiveBorder: string;
  shadowColor: string;
  shadowOpacity: number;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  primary: string;
  primaryBright: string;
  primaryOn: string;
  accentAzure: string;
  danger: string;
  dangerSoft: string;
  caution: string;
  cautionSoft: string;
  safe: string;
  safeSoft: string;
  scrim: string;
}

export const LIGHT_GLASS: GlassPalette = {
  mode: 'light',
  blurTint: 'light',
  blurIntensity: 75,
  canvas: '#E8F0FE',
  canvasGradient: ['#EDF3FF', '#E3ECFD', '#EBF7F4'] as const,
  meshStops: [
    { color: '#60A5FA', opacity: 0.55 },
    { color: '#A78BFA', opacity: 0.45 },
    { color: '#34D399', opacity: 0.42 },
    { color: '#FDBA74', opacity: 0.40 },
  ] as const,
  orbEmerald: 'rgba(52, 211, 153, 0.42)',
  orbCyan: 'rgba(96, 165, 250, 0.55)',
  orbIndigo: 'rgba(167, 139, 250, 0.45)',
  glassBg: 'rgba(255, 255, 255, 0.34)',
  glassBgStrong: 'rgba(255, 255, 255, 0.52)',
  glassWell: 'rgba(15, 23, 42, 0.055)',
  glassBorder: 'rgba(255, 255, 255, 0.85)',
  glassHairline: 'rgba(15, 23, 42, 0.08)',
  rimGradient: ['rgba(255, 255, 255, 0.95)', 'rgba(255, 255, 255, 0.28)', 'rgba(255, 255, 255, 0.72)'] as const,
  sheenGradient: ['rgba(255, 255, 255, 0.44)', 'rgba(255, 255, 255, 0.0)'] as const,
  primaryGradient: ['#1E293B', '#090D16'] as const,
  dockActiveBg: 'rgba(255, 255, 255, 0.72)',
  dockActiveBorder: 'rgba(255, 255, 255, 0.95)',
  shadowColor: '#0F172A',
  shadowOpacity: 0.11,
  ink: '#0B1220',
  inkSecondary: '#334155',
  inkMuted: '#475569',
  primary: '#0F172A',
  primaryBright: '#059669',
  primaryOn: '#FFFFFF',
  accentAzure: '#0284C7',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.12)',
  caution: '#B45309',
  cautionSoft: 'rgba(245, 158, 11, 0.14)',
  safe: '#059669',
  safeSoft: 'rgba(16, 185, 129, 0.14)',
  scrim: 'rgba(11, 18, 32, 0.34)',
};

export const DARK_GLASS: GlassPalette = {
  mode: 'dark',
  blurTint: 'dark',
  blurIntensity: 65,
  canvas: '#050814',
  canvasGradient: ['#050814', '#091124', '#06131A'] as const,
  meshStops: [
    { color: '#2563EB', opacity: 0.48 },
    { color: '#7C3AED', opacity: 0.42 },
    { color: '#06B6D4', opacity: 0.38 },
    { color: '#10B981', opacity: 0.34 },
  ] as const,
  orbEmerald: 'rgba(16, 185, 129, 0.34)',
  orbCyan: 'rgba(6, 182, 212, 0.38)',
  orbIndigo: 'rgba(124, 58, 237, 0.42)',
  glassBg: 'rgba(15, 23, 42, 0.38)',
  glassBgStrong: 'rgba(15, 23, 42, 0.58)',
  glassWell: 'rgba(255, 255, 255, 0.08)',
  glassBorder: 'rgba(255, 255, 255, 0.24)',
  glassHairline: 'rgba(255, 255, 255, 0.10)',
  rimGradient: ['rgba(255, 255, 255, 0.44)', 'rgba(255, 255, 255, 0.06)', 'rgba(255, 255, 255, 0.22)'] as const,
  sheenGradient: ['rgba(255, 255, 255, 0.15)', 'rgba(255, 255, 255, 0.0)'] as const,
  primaryGradient: ['#FFFFFF', '#E2E8F0'] as const,
  dockActiveBg: 'rgba(255, 255, 255, 0.16)',
  dockActiveBorder: 'rgba(255, 255, 255, 0.34)',
  shadowColor: '#000000',
  shadowOpacity: 0.42,
  ink: '#F8FAFC',
  inkSecondary: '#CBD5E1',
  inkMuted: '#94A3B8',
  primary: '#F8FAFC',
  primaryBright: '#10B981',
  primaryOn: '#060A12',
  accentAzure: '#38BDF8',
  danger: '#FF453A',
  dangerSoft: 'rgba(255, 69, 58, 0.18)',
  caution: '#FBBF24',
  cautionSoft: 'rgba(245, 158, 11, 0.18)',
  safe: '#10B981',
  safeSoft: 'rgba(16, 185, 129, 0.18)',
  scrim: 'rgba(2, 6, 23, 0.58)',
};

const THEME_STORAGE_KEY = 'ray.theme';

export interface GlassThemeContextValue {
  mode: ThemeMode;
  theme: GlassPalette;
  toggleTheme: () => void;
  setMode: (mode: ThemeMode) => void;
}

const GlassThemeContext = createContext<GlassThemeContextValue>({
  mode: 'light',
  theme: LIGHT_GLASS,
  toggleTheme: () => {},
  setMode: () => {},
});

/**
 * Provides the active Apple iOS 26 Liquid Glass theme palette and persists preference.
 */
export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<ThemeMode>('light');
  const userTouchedRef = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!active || userTouchedRef.current) return;
        if (stored === 'light' || stored === 'dark') {
          setModeState(stored);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback((nextMode: ThemeMode) => {
    userTouchedRef.current = true;
    setModeState(nextMode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    userTouchedRef.current = true;
    setModeState((current) => {
      const next: ThemeMode = current === 'light' ? 'dark' : 'light';
      AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<GlassThemeContextValue>(
    () => ({
      mode,
      theme: mode === 'dark' ? DARK_GLASS : LIGHT_GLASS,
      toggleTheme,
      setMode,
    }),
    [mode, toggleTheme, setMode],
  );

  return React.createElement(GlassThemeContext.Provider, { value }, children);
};

export function useGlassTheme(): GlassThemeContextValue {
  return useContext(GlassThemeContext);
}

export const tabularStyle = { fontVariant: ['tabular-nums'] as ('tabular-nums')[] };
