import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Press } from '../motion';
import { haptics } from '../native/haptics';
import { useTheme } from '../theme';
import { ChevronIcon } from './Icons';

export interface ScreenHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly eyebrow?: string;
  readonly backLabel?: string;
  readonly onBack?: () => void;
  readonly backTestID?: string;
  readonly rightActions?: React.ReactNode;
  readonly rightAccessory?: React.ReactNode;
  readonly compact?: boolean;
  readonly padded?: boolean;
  readonly disableTopInset?: boolean;
  /** Optional animated style from `useScrollDepth().headerDividerStyle` for scroll-linked depth. */
  readonly scrollDividerStyle?: StyleProp<AnimatedStyle<ViewStyle>>;
  readonly style?: ViewStyle;
}

/**
 * Unified Safe-Area Screen Header (`B1`, `L8`, `L9`, `N9`, `R6`, `R8`):
 * - Applies consistent `insets.top` across root tabs and pushed screens.
 * - Places `rightActions` on the title row so full-width subtitles never wrap into tiny columns.
 * - Supports scroll-linked hairline elevation reveal (`scrollDividerStyle`).
 */
export function ScreenHeader({
  title,
  subtitle,
  eyebrow,
  backLabel,
  onBack,
  backTestID,
  rightActions,
  rightAccessory,
  compact = false,
  padded = false,
  disableTopInset = false,
  scrollDividerStyle,
  style,
}: ScreenHeaderProps): React.JSX.Element {
  const { palette, fonts, typeScale, spacing, targets } = useTheme();
  const insets = useSafeAreaInsets();

  const hasBackRow = Boolean(onBack) || Boolean(rightAccessory && !rightActions);

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: disableTopInset ? 0 : Math.max(insets.top, spacing.md),
          paddingHorizontal: padded ? spacing.xl : 0,
          gap: spacing.xs,
        },
        style,
      ]}
    >
      {hasBackRow ? (
        <View style={styles.navBar}>
          {onBack ? (
            <Press
              testID={backTestID}
              accessibilityRole="button"
              accessibilityLabel={backLabel ? `Return to ${backLabel}` : 'Go back'}
              hitSlop={6}
              haptics={false}
              onPress={() => {
                haptics.lightTick();
                onBack();
              }}
              style={[styles.backBtn, { minHeight: targets.stepper }]}
            >
              <ChevronIcon direction="left" size={16} color={palette.inkSecondary} />
              <Text
                numberOfLines={1}
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.body.fontSize,
                }}
              >
                {backLabel ?? 'Back'}
              </Text>
            </Press>
          ) : (
            <View />
          )}
          {rightAccessory ?? null}
        </View>
      ) : null}

      {eyebrow ? (
        <Text
          style={{
            color: palette.inkTertiary,
            fontFamily: fonts.monoMedium,
            fontSize: typeScale.monoMicro.fontSize,
            letterSpacing: 0.6,
          }}
        >
          {eyebrow}
        </Text>
      ) : null}

      <View style={[styles.titleRow, { gap: spacing.sm }]}>
        <Text
          numberOfLines={2}
          style={[
            styles.title,
            {
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: compact ? typeScale.sheetTitle.fontSize : typeScale.heroTitle.fontSize,
              lineHeight: compact ? typeScale.sheetTitle.lineHeight : typeScale.heroTitle.lineHeight,
              letterSpacing: typeScale.heroTitle.letterSpacing,
            },
          ]}
        >
          {title}
        </Text>
        {rightActions ? (
          <View style={[styles.actionsCluster, { gap: spacing.xs }]}>{rightActions}</View>
        ) : null}
      </View>

      {subtitle ? (
        <Text
          style={{
            color: palette.inkSecondary,
            fontFamily: fonts.sansRegular,
            fontSize: typeScale.body.fontSize,
            lineHeight: typeScale.body.lineHeight,
          }}
        >
          {subtitle}
        </Text>
      ) : null}

      {scrollDividerStyle ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.scrollDivider,
            { backgroundColor: palette.hairline, marginTop: spacing.xxs },
            scrollDividerStyle,
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingEnd: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    flex: 1,
    minWidth: 0,
  },
  actionsCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  scrollDivider: {
    width: '100%',
    height: 1,
  },
});
