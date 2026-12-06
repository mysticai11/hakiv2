import React, { createContext, useContext } from 'react';
import { getThemeTokens, type HakiThemeTokens } from './tokens';
import type { ThemeMode } from '../domain/types';

interface ThemeContextValue {
  readonly tokens: HakiThemeTokens;
  readonly mode: ThemeMode;
}

const ThemeContext = createContext<ThemeContextValue>({
  tokens: getThemeTokens('light'),
  mode: 'light',
});

export function ThemeProvider({
  mode,
  children,
}: {
  readonly mode: ThemeMode;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const tokens = getThemeTokens(mode);
  return <ThemeContext.Provider value={{ tokens, mode }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): HakiThemeTokens {
  return useContext(ThemeContext).tokens;
}
