import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import { useFonts } from 'expo-font';
import jetBrainsMonoBold from '../../assets/fonts/JetBrainsMono-Bold.ttf';
import jetBrainsMonoMedium from '../../assets/fonts/JetBrainsMono-Medium.ttf';
import jetBrainsMonoRegular from '../../assets/fonts/JetBrainsMono-Regular.ttf';
import newsreaderMedium from '../../assets/fonts/Newsreader-Medium.ttf';
import newsreaderRegular from '../../assets/fonts/Newsreader-Regular.ttf';
import newsreaderSemiBold from '../../assets/fonts/Newsreader-SemiBold.ttf';
import plusJakartaSansBold from '../../assets/fonts/PlusJakartaSans-Bold.ttf';
import plusJakartaSansMedium from '../../assets/fonts/PlusJakartaSans-Medium.ttf';
import plusJakartaSansRegular from '../../assets/fonts/PlusJakartaSans-Regular.ttf';
import plusJakartaSansSemiBold from '../../assets/fonts/PlusJakartaSans-SemiBold.ttf';
import { usePreferencesStore } from '../state/preferencesStore';
import {
  FONT_FAMILIES,
  getThemeTokens,
  type EditorialPalette,
  type MOTION,
  type RADII,
  type SPACING,
  type ThemeMode,
  type ThemeTokens,
  type TOUCH_TARGETS,
  type TYPE_SCALE,
} from './tokens';

export interface ThemeWipeState {
  readonly active: boolean;
  readonly targetMode: ThemeMode;
  readonly originX: number;
  readonly originY: number;
}

export interface ThemeContextValue {
  readonly mode: ThemeMode;
  readonly palette: EditorialPalette;
  readonly fonts: typeof FONT_FAMILIES;
  readonly typeScale: typeof TYPE_SCALE;
  readonly spacing: typeof SPACING;
  readonly radii: typeof RADII;
  readonly targets: typeof TOUCH_TARGETS;
  readonly motion: typeof MOTION;
  readonly elevation: ThemeTokens['elevation'];
  readonly fontsLoaded: boolean;
  readonly setMode: (next: ThemeMode) => void;
  readonly toggleThemeWithWipe: (originX?: number, originY?: number) => void;
  readonly wipeState: ThemeWipeState | null;
  readonly clearWipe: () => void;
}

const defaultTokens = getThemeTokens('dark');

const ThemeContext = createContext<ThemeContextValue>({
  ...defaultTokens,
  fontsLoaded: false,
  setMode: () => {},
  toggleThemeWithWipe: () => {},
  wipeState: null,
  clearWipe: () => {},
});

export interface ThemeProviderProps {
  readonly mode?: ThemeMode;
  readonly onModeChange?: (next: ThemeMode) => void;
  readonly children: React.ReactNode;
}

export function ThemeProvider({
  mode: controlledMode,
  onModeChange,
  children,
}: ThemeProviderProps): React.JSX.Element {
  const [internalMode, setInternalMode] = useState<ThemeMode>(controlledMode ?? 'dark');
  const [wipeState, setWipeState] = useState<ThemeWipeState | null>(null);
  const systemScheme = useColorScheme();
  const syncSystemTheme = usePreferencesStore((s) => s.syncSystemTheme);

  useEffect(() => {
    syncSystemTheme(systemScheme === 'light' ? 'light' : 'dark');
  }, [syncSystemTheme, systemScheme]);

  const [fontsLoaded, fontError] = useFonts({
    [FONT_FAMILIES.displayRegular]: newsreaderRegular,
    [FONT_FAMILIES.displayMedium]: newsreaderMedium,
    [FONT_FAMILIES.displaySemiBold]: newsreaderSemiBold,
    [FONT_FAMILIES.sansRegular]: plusJakartaSansRegular,
    [FONT_FAMILIES.sansMedium]: plusJakartaSansMedium,
    [FONT_FAMILIES.sansSemiBold]: plusJakartaSansSemiBold,
    [FONT_FAMILIES.sansBold]: plusJakartaSansBold,
    [FONT_FAMILIES.monoRegular]: jetBrainsMonoRegular,
    [FONT_FAMILIES.monoMedium]: jetBrainsMonoMedium,
    [FONT_FAMILIES.monoBold]: jetBrainsMonoBold,
  });

  const activeMode = controlledMode ?? internalMode;

  const setMode = useCallback(
    (next: ThemeMode) => {
      if (controlledMode === undefined) {
        setInternalMode(next);
      }
      onModeChange?.(next);
    },
    [controlledMode, onModeChange]
  );

  const toggleThemeWithWipe = useCallback(
    (originX = 200, originY = 64) => {
      const next: ThemeMode = activeMode === 'dark' ? 'light' : 'dark';
      setWipeState({ active: true, targetMode: next, originX, originY });
      setMode(next);
    },
    [activeMode, setMode]
  );

  const clearWipe = useCallback(() => {
    setWipeState(null);
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const tokens = getThemeTokens(activeMode);
    return {
      ...tokens,
      fontsLoaded,
      setMode,
      toggleThemeWithWipe,
      wipeState,
      clearWipe,
    };
  }, [activeMode, fontsLoaded, setMode, toggleThemeWithWipe, wipeState, clearWipe]);

  // Zero-FOUT gate: hold the whole tree on a ground-coloured plate until the bundled fonts are
  // ready (or failed, so a font error can never brick the app).
  if (!fontsLoaded && !fontError) {
    return (
      <ThemeContext.Provider value={value}>
        <View testID="theme-font-gate" style={{ flex: 1, backgroundColor: value.palette.ground }} />
      </ThemeContext.Provider>
    );
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
