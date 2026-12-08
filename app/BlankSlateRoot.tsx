import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Press } from '../src/motion';
import { BLANK_SLATE_SURFACE } from '../src/theme/blankSlatePalette';
import { useTheme } from '../src/theme';

export interface BlankSlateRootProps {
  readonly mode: 'dark' | 'light';
  readonly vaultStatus: 'loading' | 'ready' | 'error';
  readonly errorMessage: string | null;
  readonly onRetry?: () => void;
}

/**
 * Calm vault bootstrap & error recovery gate (`AGENTS.md` §6).
 * Displays clean loading status while SQLite hydrates and an explicit `>= 48 dp`
 * Retry control on storage failures.
 */
export function BlankSlateRoot({
  mode,
  vaultStatus,
  errorMessage,
  onRetry,
}: BlankSlateRootProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const base = mode === 'dark' ? BLANK_SLATE_SURFACE.dark : BLANK_SLATE_SURFACE.light;

  return (
    <View style={[styles.container, { backgroundColor: base.ground, paddingHorizontal: spacing.xl }]}>
      <Text
        style={[
          styles.title,
          {
            color: palette.inkPrimary,
            fontFamily: fonts.sansSemiBold,
          },
        ]}
      >
        HAKI
      </Text>
      <Text
        style={[
          styles.subtitle,
          {
            color: vaultStatus === 'error' ? palette.danger : palette.inkSecondary,
            fontFamily: fonts.sansRegular,
            fontSize: typeScale.body.fontSize,
          },
        ]}
      >
        {vaultStatus === 'error'
          ? errorMessage ?? 'Unable to open your local training log.'
          : 'Opening your offline training log…'}
      </Text>

      {vaultStatus === 'error' && onRetry ? (
        <Press
          testID="vault-retry-btn"
          accessibilityRole="button"
          accessibilityLabel="Retry loading your training log"
          onPress={onRetry}
          style={[
            styles.retryBtn,
            {
              minHeight: targets.stepper,
              paddingHorizontal: spacing.xl,
              borderRadius: radii.pill,
              backgroundColor: palette.ctaFill,
              marginTop: spacing.md,
            },
          ]}
        >
          <Text
            style={{
              color: palette.ctaInk,
              fontFamily: fonts.sansSemiBold,
              fontSize: typeScale.ctaLabel.fontSize,
            }}
          >
            Try Again
          </Text>
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  title: {
    fontSize: 22,
    letterSpacing: 2.2,
  },
  subtitle: {
    textAlign: 'center',
  },
  retryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
