import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Press } from '../src/motion';
import { DARK_PALETTE, LIGHT_PALETTE, useTheme } from '../src/theme';

export interface BlankSlateRootProps {
  readonly mode: 'dark' | 'light';
  readonly vaultStatus: 'loading' | 'ready' | 'error';
  readonly errorMessage: string | null;
  readonly onRetry?: () => void;
  readonly onEmergencyBackup?: () => void;
  readonly emergencyBackupStatus?: string | null;
}

/**
 * Architectural Boot Splash & Crash-Independent Vault Recovery Gate:
 * - Zero flash: paints exact Dark Carbon (`#0D0E10`) or Daylight Paper (`#F1EDE4`) canvas.
 * - Clean `Newsreader` HAKI wordmark + hairline divider while SQLite hydrates.
 * - Explicit >=48dp Try Again & Export Emergency Backup controls on failures.
 */
export function BlankSlateRoot({
  mode,
  vaultStatus,
  errorMessage,
  onRetry,
  onEmergencyBackup,
  emergencyBackupStatus,
}: BlankSlateRootProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const canvasColor = mode === 'dark' ? DARK_PALETTE.ground : LIGHT_PALETTE.ground;

  return (
    <View style={[styles.container, { backgroundColor: canvasColor, paddingHorizontal: spacing.xl }]}>
      <Text
        style={[
          styles.title,
          {
            color: palette.inkPrimary,
            fontFamily: fonts.displayMedium,
          },
        ]}
      >
        HAKI
      </Text>
      <View style={[styles.hairline, { backgroundColor: palette.hairlineStrong }]} />
      <Text
        style={[
          styles.subtitle,
          {
            color: vaultStatus === 'error' ? palette.danger : palette.inkSecondary,
            fontFamily: fonts.sansRegular,
            fontSize: typeScale.meta.fontSize,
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

      {vaultStatus === 'error' && onEmergencyBackup ? (
        <Press
          testID="vault-emergency-backup-btn"
          accessibilityRole="button"
          accessibilityLabel="Export emergency training log backup"
          onPress={onEmergencyBackup}
          style={[
            styles.retryBtn,
            {
              minHeight: targets.min,
              paddingHorizontal: spacing.lg,
              borderRadius: radii.pill,
              borderWidth: 1,
              borderColor: palette.hairlineStrong,
              marginTop: spacing.xs,
            },
          ]}
        >
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.sansMedium,
              fontSize: typeScale.meta.fontSize,
            }}
          >
            Export Emergency Backup
          </Text>
        </Press>
      ) : null}

      {emergencyBackupStatus ? (
        <Text
          style={[
            styles.subtitle,
            {
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
            },
          ]}
        >
          {emergencyBackupStatus}
        </Text>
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
    fontSize: 34,
    letterSpacing: 1.6,
  },
  hairline: {
    width: 36,
    height: 1.5,
    borderRadius: 99,
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 280,
  },
  retryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
