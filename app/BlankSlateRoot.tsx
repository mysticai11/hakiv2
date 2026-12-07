import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BLANK_SLATE_SURFACE } from '../src/theme/blankSlatePalette';

export interface BlankSlateRootProps {
  readonly mode: 'dark' | 'light';
  readonly vaultStatus: 'loading' | 'ready' | 'error';
  readonly errorMessage: string | null;
}

/**
 * Intentionally barren structural blank slate after permanently removing all old UI
 * layouts, buttons, cards, tables, forms, and visual chrome (`AGENTS.md` §0).
 */
export function BlankSlateRoot({
  mode,
  vaultStatus,
  errorMessage,
}: BlankSlateRootProps): React.JSX.Element {
  const palette = mode === 'dark' ? BLANK_SLATE_SURFACE.dark : BLANK_SLATE_SURFACE.light;

  return (
    <View style={[styles.container, { backgroundColor: palette.ground }]}>
      <Text style={[styles.title, { color: palette.ink }]}>HAKI</Text>
      <Text style={[styles.subtitle, { color: palette.muted }]}>
        {vaultStatus === 'error'
          ? errorMessage ?? 'Local storage error'
          : 'Clean slate — old UI removed. Offline vault core ready.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
});
