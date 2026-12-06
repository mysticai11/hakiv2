import React from 'react';
import {
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

export type ForgedSurfaceVariant = 'surface1' | 'surface2' | 'ember';

export interface ForgedSurfaceProps {
  readonly variant?: ForgedSurfaceVariant;
  readonly showcase?: boolean;
  readonly radius?: number;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}

export function ForgedSurface({
  variant = 'surface1',
  radius,
  style,
  children,
}: ForgedSurfaceProps): React.JSX.Element {
  const tokens = useTheme();
  const backgroundColor =
    variant === 'ember'
      ? tokens.color.accent.emberFill
      : variant === 'surface2'
        ? tokens.color.bg.surface2
        : tokens.color.bg.surface1;

  return (
    <View
      style={[
        styles.surface,
        {
          backgroundColor,
          borderColor:
            variant === 'ember'
              ? tokens.color.accent.emberBorder
              : tokens.color.border.hairline,
          borderRadius: radius ?? tokens.radius.card,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    position: 'relative',
    borderWidth: 1,
  },
});
