import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EditorialSurface } from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useTheme } from '../../src/theme';

export interface DeferredFeatureScreenProps {
  readonly title: string;
  readonly backLabel: string;
  readonly summary: string;
  readonly onBack: () => void;
}

/**
 * Calm editorial placeholder route for Phase 3B pushed destinations before their
 * rich screen slice lands. Preserves uniform back ergonomics & Carbon/Paper clarity.
 */
export function DeferredFeatureScreen({
  title,
  backLabel,
  summary,
  onBack,
}: DeferredFeatureScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <EditorialSurface spotX={0.5} spotY={0.28}>
      <View
        style={[
          styles.root,
          {
            paddingTop: Math.max(insets.top, spacing.md),
            paddingHorizontal: spacing.xl,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Back to ${backLabel}`}
          hitSlop={8}
          onPress={() => {
            haptics.lightTick();
            onBack();
          }}
          style={[styles.backBtn, { minHeight: targets.min }]}
        >
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansMedium,
              fontSize: typeScale.body.fontSize,
            }}
          >
            {`‹ ${backLabel}`}
          </Text>
        </Pressable>

        <Text
          style={{
            color: palette.inkPrimary,
            fontFamily: fonts.displayMedium,
            fontSize: typeScale.heroTitle.fontSize,
            lineHeight: typeScale.heroTitle.lineHeight,
            marginTop: spacing.md,
          }}
        >
          {title}
        </Text>

        <View
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.specularRim,
              borderRadius: radii.lg,
              padding: spacing.lg,
              marginTop: spacing.xl,
            },
          ]}
        >
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.body.fontSize,
              lineHeight: typeScale.body.lineHeight,
            }}
          >
            {summary}
          </Text>
        </View>
      </View>
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backBtn: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
  },
});
