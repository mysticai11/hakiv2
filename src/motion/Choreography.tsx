import React from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '../theme';
import { Press } from './Press';
import { press as pressTokens, spatial, spring, stagger } from './tokens';

/**
 * Shared critically-damped structural layout transition for dynamic lists,
 * expanding cards, and reflowing form sections (`zeta >= 0.90`).
 * Guarded to `undefined` on Web where Reanimated layout transitions can glitch inside ScrollViews.
 */
export const LIST_LAYOUT_SPRING =
  Platform.OS === 'web'
    ? undefined
    : LinearTransition.springify()
        .damping(spring.cardExpand.damping)
        .stiffness(spring.cardExpand.stiffness)
        .mass(spring.cardExpand.mass);

export type StagePersonality = 'lift' | 'depth' | 'forward' | 'backward' | 'sheet' | 'fade';

export interface MotionStageProps {
  /** Spatial entrance personality tailored to navigation hierarchy. */
  readonly personality?: StagePersonality;
  /** Optional delay in ms for secondary layers inside a screen. */
  readonly delay?: number;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
  readonly children: React.ReactNode;
}

/**
 * Screen & view-mode choreography container:
 * Runs compositor-only (`transform` + `opacity`) critically-damped spring entrance transitions
 * via explicit `useSharedValue` (identical 120Hz behavior on Web and Native),
 * and becomes instant under Reduce Motion.
 */
export function MotionStage({
  personality = 'lift',
  delay = 0,
  style,
  testID,
  children,
}: MotionStageProps): React.JSX.Element {
  const reducedMotion = Boolean(useReducedMotion());
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  React.useEffect(() => {
    if (reducedMotion) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    const springCfg = personality === 'sheet' ? spring.sheet : spring.screen;
    const anim = withSpring(1, springCfg);
    progress.value = delay > 0 ? withDelay(delay, anim) : anim;
  }, [personality, delay, reducedMotion, progress]);

  const animatedStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    const t = progress.value;
    switch (personality) {
      case 'depth':
        return {
          opacity: Math.min(1, t * 1.25),
          transform: [
            { scale: spatial.modalScale + (1 - spatial.modalScale) * t },
            { translateY: (1 - t) * spatial.liftY },
          ],
        };
      case 'forward':
        return {
          opacity: Math.min(1, t * 1.3),
          transform: [{ translateX: (1 - t) * spatial.screenSlideX }],
        };
      case 'backward':
        return {
          opacity: Math.min(1, t * 1.3),
          transform: [{ translateX: -(1 - t) * spatial.screenSlideX }],
        };
      case 'sheet':
        return {
          opacity: Math.min(1, t * 1.35),
          transform: [{ translateY: (1 - t) * (spatial.liftY * 1.6) }],
        };
      case 'fade':
        return {
          opacity: t,
        };
      case 'lift':
      default:
        return {
          opacity: Math.min(1, t * 1.25),
          transform: [
            { translateY: (1 - t) * spatial.liftY },
            { scale: 0.978 + t * 0.022 },
          ],
        };
    }
  }, [personality, reducedMotion]);

  return (
    <Animated.View testID={testID} style={[style, animatedStyle]}>
      {children}
    </Animated.View>
  );
}

export interface StaggerSectionProps {
  /** Zero-based visual sequence index (automatically capped at 5 to avoid slow waits). */
  readonly index: number;
  readonly direction?: 'up' | 'down' | 'left' | 'right' | 'fade';
  /** Enable spring structural reflow when sibling items expand, add, or remove. */
  readonly layoutSpring?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
  readonly children: React.ReactNode;
}

/**
 * Controlled staggered section reveal backed by explicit shared-value critically-damped
 * screen springs so entrance choreography is unmistakably smooth on both Web and Native.
 */
export function StaggerSection({
  index,
  direction = 'up',
  layoutSpring = false,
  style,
  testID,
  children,
}: StaggerSectionProps): React.JSX.Element {
  const reducedMotion = Boolean(useReducedMotion());
  const delayMs = stagger.delayFor(index, stagger.step);
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  React.useEffect(() => {
    if (reducedMotion) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    const anim = withSpring(1, spring.screen);
    progress.value = delayMs > 0 ? withDelay(delayMs, anim) : anim;
  }, [delayMs, reducedMotion, progress]);

  const animatedStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    const t = progress.value;
    const opacity = Math.min(1, t * 1.3);
    const scale = 0.972 + t * 0.028;
    switch (direction) {
      case 'down':
        return {
          opacity,
          transform: [{ translateY: -(1 - t) * spatial.liftY }, { scale }],
        };
      case 'right':
        return {
          opacity,
          transform: [{ translateX: (1 - t) * spatial.screenSlideX }, { scale }],
        };
      case 'left':
        return {
          opacity,
          transform: [{ translateX: -(1 - t) * spatial.screenSlideX }, { scale }],
        };
      case 'fade':
        return {
          opacity: t,
        };
      case 'up':
      default:
        return {
          opacity,
          transform: [{ translateY: (1 - t) * spatial.liftY }, { scale }],
        };
    }
  }, [direction, reducedMotion]);

  return (
    <Animated.View
      testID={testID}
      layout={!reducedMotion && layoutSpring ? LIST_LAYOUT_SPRING : undefined}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Animated.View>
  );
}

export interface DirectionPanelProps {
  /** Unique key representing the active panel or step. */
  readonly activeKey: string;
  /** +1 for advancing forward/right, -1 for returning backward/left. */
  readonly direction: 1 | -1;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}

/**
 * Direction-aware spatial content swapper using ONE persistent `Animated.View` driven by
 * `useSharedValue` (`spring.screen`) — eliminates dual-mount stacking/ghosting on Web and Native
 * while delivering unmistakable directional slide + subtle depth scale on every tab/step switch.
 */
export function DirectionPanel({
  activeKey,
  direction,
  style,
  children,
}: DirectionPanelProps): React.JSX.Element {
  const reducedMotion = Boolean(useReducedMotion());
  const progress = useSharedValue(1);
  const dirShared = useSharedValue<number>(direction);
  const prevKeyRef = React.useRef(activeKey);

  React.useEffect(() => {
    if (prevKeyRef.current === activeKey) return;
    prevKeyRef.current = activeKey;
    if (reducedMotion) {
      progress.value = 1;
      return;
    }
    dirShared.value = direction >= 0 ? 1 : -1;
    progress.value = 0;
    progress.value = withSpring(1, spring.screen);
  }, [activeKey, direction, dirShared, progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    const t = progress.value;
    return {
      opacity: 0.2 + t * 0.8,
      transform: [
        { translateX: (1 - t) * spatial.screenSlideX * dirShared.value },
        { scale: 0.976 + t * 0.024 },
      ],
    };
  }, [reducedMotion]);

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

export interface ExpandableSectionProps {
  readonly expanded: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}

/**
 * Fluid spring reveal for expandable card disclosures, inline editors, and confirmation trays.
 */
export function ExpandableSection({
  expanded,
  style,
  children,
}: ExpandableSectionProps): React.JSX.Element | null {
  const reducedMotion = Boolean(useReducedMotion());
  const progress = useSharedValue(expanded ? 1 : 0);

  React.useEffect(() => {
    if (!expanded) {
      progress.value = 0;
      return;
    }
    if (reducedMotion) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withSpring(1, spring.cardExpand);
  }, [expanded, progress, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    const t = progress.value;
    return {
      opacity: Math.min(1, t * 1.3),
      transform: [
        { translateY: (1 - t) * 18 },
        { scale: 0.97 + t * 0.03 },
      ],
    };
  }, [reducedMotion]);

  if (!expanded) return null;
  return (
    <Animated.View layout={reducedMotion ? undefined : LIST_LAYOUT_SPRING}>
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Animated.View>
  );
}

export interface MotionCardProps {
  readonly onPress?: () => void;
  readonly selected?: boolean;
  readonly elevated?: boolean;
  readonly tilt?: boolean;
  readonly layoutSpring?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly children: React.ReactNode;
}

/**
 * Canonical 3-plane beveled surface card with optional 3D perspective tilt,
 * spring layout reflow, and consistent top specular highlight across both themes.
 */
export function MotionCard({
  onPress,
  selected = false,
  elevated = false,
  tilt = false,
  layoutSpring = false,
  style,
  testID,
  accessibilityLabel,
  accessibilityHint,
  children,
}: MotionCardProps): React.JSX.Element {
  const { palette, radii, spacing, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());

  const cardSurfaceStyle: ViewStyle = {
    backgroundColor: elevated ? palette.surfaceElevated : palette.surface,
    borderColor: selected ? palette.accentBorder : palette.hairline,
    borderTopColor: selected ? palette.accent : palette.bevelTop,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
  };

  if (onPress) {
    return (
      <Animated.View layout={!reducedMotion && layoutSpring ? LIST_LAYOUT_SPRING : undefined}>
        <Press
          testID={testID}
          onPress={onPress}
          depth={pressTokens.card}
          scaleOnTap="card"
          tilt={tilt ? pressTokens.tiltCard : 0}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ selected }}
          style={[elevated ? elevation.raised : elevation.surface, cardSurfaceStyle, style]}
        >
          {children}
        </Press>
      </Animated.View>
    );
  }

  return (
    <Animated.View
      testID={testID}
      layout={!reducedMotion && layoutSpring ? LIST_LAYOUT_SPRING : undefined}
      style={[elevated ? elevation.raised : elevation.surface, cardSurfaceStyle, style]}
    >
      {children}
    </Animated.View>
  );
}
