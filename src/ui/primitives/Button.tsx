import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import { webVerticalGradient, type HakiBoxShadow } from '../../theme/tokens';

export type ButtonTier =
  | 'primary'
  | 'logSet'
  | 'secondary'
  | 'tertiary'
  | 'destructive';

export interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly tier?: ButtonTier;
  readonly disabled?: boolean;
  readonly fullWidth?: boolean;
  readonly compact?: boolean;
  readonly accessibilityHint?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

const PRESS_RETENTION = { top: 12, bottom: 12, left: 12, right: 12 } as const;
const COMPACT_HIT_SLOP = { top: 6, bottom: 6, left: 6, right: 6 } as const;

/**
 * HAKI Iron Ledger Button Primitive:
 * - Built strictly on React Native `Pressable` so taps inside native `TrueSheet` never drop.
 * - Generous primary CTA geometry: `54 dp` tall, `16 dp` radius, `16 sp` Bold.
 * - Forged copper-ember gradient (`#F77C42 -> #DC5A1E` Dark / `#CF4F18 -> #A93B0B` Light) +
 *   top specular `boxShadow` for `primary`/`logSet` tiers (zero Skia Canvas mounted).
 * - Guaranteed `>= 48x48 dp` effective touch target (`hitSlop` on compact).
 */
export function Button({
  label,
  onPress,
  tier = 'primary',
  disabled = false,
  fullWidth = false,
  compact = false,
  accessibilityHint,
  testID,
  style,
}: ButtonProps): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const pressOpacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: pressOpacity.get(),
  }));

  let bgColor: string = tokens.color.control.primaryBg;
  let inkColor: string = tokens.color.control.primaryInk;
  let shadowValue: HakiBoxShadow | undefined = tokens.shadow.cta;
  let webGradient: string | undefined = webVerticalGradient(tokens.color.gradient.emberFill);

  if (tier === 'logSet') {
    bgColor = tokens.color.control.logSetBg;
    inkColor = tokens.color.control.logSetInk;
    shadowValue = tokens.shadow.cta;
    webGradient = webVerticalGradient(tokens.color.gradient.emberFill);
  } else if (tier === 'secondary') {
    bgColor = tokens.color.control.secondaryBg;
    inkColor = tokens.color.control.secondaryInk;
    shadowValue = tokens.shadow.surface;
    webGradient = webVerticalGradient(tokens.color.gradient.surface2);
  } else if (tier === 'tertiary') {
    bgColor = 'transparent';
    inkColor = tokens.color.text.secondary;
    shadowValue = undefined;
    webGradient = undefined;
  } else if (tier === 'destructive') {
    bgColor = tokens.color.bg.well;
    inkColor = tokens.color.semantic.danger;
    shadowValue = tokens.shadow.well;
    webGradient = undefined;
  }

  if (disabled) {
    bgColor = tier === 'tertiary' ? 'transparent' : tokens.color.control.disabledBg;
    inkColor = tokens.color.control.disabledInk;
    shadowValue = undefined;
    webGradient = undefined;
  }

  const handlePressIn = (): void => {
    if (disabled) return;
    if (reducedMotion) {
      pressOpacity.set(0.8);
      return;
    }
    scale.set(
      withTiming(0.97, { duration: tokens.motion.durationMs.pressDown })
    );
    pressOpacity.set(
      withTiming(0.92, { duration: tokens.motion.durationMs.pressDown })
    );
  };

  const handlePressOut = (): void => {
    if (reducedMotion) {
      pressOpacity.set(1);
      return;
    }
    scale.set(
      withSpring(1, {
        stiffness: tokens.motion.spring.keyRelease.stiffness,
        damping: tokens.motion.spring.keyRelease.damping,
        mass: tokens.motion.spring.keyRelease.mass,
        overshootClamping: tokens.motion.spring.keyRelease.overshootClamping,
      })
    );
    pressOpacity.set(
      withTiming(1, { duration: tokens.motion.durationMs.fast })
    );
  };

  const handlePress = (): void => {
    if (disabled) return;
    if (tier === 'logSet') {
      haptics.confirm();
    } else if (tier === 'destructive') {
      haptics.destructiveConfirm();
    } else {
      haptics.lightTick();
    }
    onPress();
  };

  const isPrimaryTier = tier === 'primary' || tier === 'logSet';

  return (
    <Animated.View
      style={[
        fullWidth && styles.fullWidth,
        animatedStyle,
        style,
      ]}
    >
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={compact ? COMPACT_HIT_SLOP : undefined}
        pressRetentionOffset={PRESS_RETENTION}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        style={[
          styles.base,
          compact ? styles.compact : styles.regular,
          fullWidth && styles.fullWidth,
          {
            backgroundColor: bgColor,
            borderRadius: compact ? tokens.radius.md : tokens.radius.cta,
            boxShadow: shadowValue as ViewStyle['boxShadow'],
          },
          Platform.OS === 'web' && webGradient
            ? ({ backgroundImage: webGradient } as unknown as ViewStyle)
            : undefined,
        ]}
      >
        <Text
          numberOfLines={2}
          style={[
            styles.label,
            {
              color: inkColor,
              fontSize: compact
                ? tokens.typography.size.caption
                : isPrimaryTier
                  ? tokens.typography.size.cta
                  : tokens.typography.size.body,
              fontFamily:
                tier === 'tertiary'
                  ? tokens.typography.family.body
                  : tokens.typography.family.heading,
              fontWeight:
                tier === 'tertiary'
                  ? tokens.typography.weight.medium
                  : tokens.typography.weight.bold,
            },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  regular: {
    minHeight: 54,
    paddingVertical: 14,
  },
  compact: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  fullWidth: {
    width: '100%',
  },
  label: {
    textAlign: 'center',
    letterSpacing: -0.1,
    includeFontPadding: false,
  },
});
