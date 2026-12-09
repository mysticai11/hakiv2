import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Press } from '../motion';
import { useTheme } from '../theme';

export interface WidgetErrorBoundaryProps {
  readonly label: string;
  readonly fallbackHint?: string;
  readonly compact?: boolean;
  readonly children: React.ReactNode;
}

interface WidgetErrorBoundaryInnerProps extends WidgetErrorBoundaryProps {
  readonly palette: ReturnType<typeof useTheme>['palette'];
  readonly fonts: ReturnType<typeof useTheme>['fonts'];
  readonly typeScale: ReturnType<typeof useTheme>['typeScale'];
  readonly radii: ReturnType<typeof useTheme>['radii'];
  readonly spacing: ReturnType<typeof useTheme>['spacing'];
}

interface WidgetErrorBoundaryState {
  readonly hasError: boolean;
}

class WidgetErrorBoundaryInner extends React.Component<
  WidgetErrorBoundaryInnerProps,
  WidgetErrorBoundaryState
> {
  public override state: WidgetErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): WidgetErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(error: unknown): void {
    console.warn(`[HAKI WidgetErrorBoundary:${this.props.label}]`, error);
  }

  private readonly handleRetry = () => {
    this.setState({ hasError: false });
  };

  public override render(): React.ReactNode {
    if (this.state.hasError) {
      const { palette, fonts, typeScale, radii, spacing, compact, label, fallbackHint } = this.props;
      return (
        <View
          accessibilityRole="alert"
          style={[
            styles.card,
            {
              borderRadius: radii.md,
              borderColor: palette.hairline,
              backgroundColor: palette.surfaceSubtle,
              paddingHorizontal: compact ? spacing.sm : spacing.md,
              paddingVertical: compact ? spacing.sm : spacing.md,
              gap: compact ? spacing.xxs : spacing.xs,
            },
          ]}
        >
          <Text
            style={[
              styles.title,
              {
                color: palette.inkPrimary,
                fontFamily: fonts.sansMedium,
                fontSize: typeScale.meta.fontSize,
              },
            ]}
          >
            {label} paused temporarily.
          </Text>
          {fallbackHint ? (
            <Text
              style={[
                styles.hint,
                {
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansRegular,
                  fontSize: typeScale.monoMeta.fontSize,
                },
              ]}
            >
              {fallbackHint}
            </Text>
          ) : null}
          <Press
            accessibilityRole="button"
            accessibilityLabel={`Reload ${label}`}
            onPress={this.handleRetry}
            style={[
              styles.retryBtn,
              {
                borderColor: palette.hairlineStrong,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
                marginTop: spacing.xxs,
              },
            ]}
          >
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.sansSemiBold,
                fontSize: typeScale.monoMeta.fontSize,
              }}
            >
              Reload View
            </Text>
          </Press>
        </View>
      );
    }
    return this.props.children;
  }
}

/**
 * Granular Fault-Isolation Error Boundary for rich visual subsystems
 * (KineticEquipmentRig, SculptedAnatomyStage, PosterStudio, Stats Charts).
 * Ensures a visual glitch can never interrupt an active workout or lose logged sets.
 */
export function WidgetErrorBoundary(props: WidgetErrorBoundaryProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing } = useTheme();
  return (
    <WidgetErrorBoundaryInner
      {...props}
      palette={palette}
      fonts={fonts}
      typeScale={typeScale}
      radii={radii}
      spacing={spacing}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    textAlign: 'center',
  },
  hint: {
    textAlign: 'center',
  },
  retryBtn: {
    minHeight: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
