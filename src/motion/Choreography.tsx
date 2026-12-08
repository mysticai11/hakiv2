import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeInLeft,
  FadeInRight,
  FadeInUp,
  FadeOut,
  FadeOutLeft,
  FadeOutRight,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '../theme';
import { Press } from './Press';
import { dur, ease, press as pressTokens, spatial, spring, stagger } from './tokens';

/**
 * Shared critically-damped structural layout transition for dynamic lists,
 * expanding cards, and reflowing form sections (`zeta >= 0.90`).
 */
export const LIST_LAYOUT_SPRING = LinearTransition.springify()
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
 * Runs compositor-only (`transform` + `opacity`) critically-damped spring entrance transitions,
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
          transform: [{ translateY: (1 - t) * (spatial.liftY * 1.5) }],
        };
      case 'fade':
        return {
          opacity: t,
        };
      case 'lift':
      default:
        return {
          opacity: Math.min(1, t * 1.25),
          transform: [{ translateY: (1 - t) * spatial.liftY }],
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
 * Controlled staggered section reveal backed by critically-damped screen springs.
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

  const entering = React.useMemo(() => {
    if (reducedMotion) return undefined;
    switch (direction) {
      case 'down':
        return FadeInUp.delay(delayMs)
          .springify()
          .damping(spring.screen.damping)
          .stiffness(spring.screen.stiffness)
          .mass(spring.screen.mass);
      case 'right':
        return FadeInRight.delay(delayMs)
          .springify()
          .damping(spring.screen.damping)
          .stiffness(spring.screen.stiffness)
          .mass(spring.screen.mass);
      case 'left':
        return FadeInLeft.delay(delayMs)
          .springify()
          .damping(spring.screen.damping)
          .stiffness(spring.screen.stiffness)
          .mass(spring.screen.mass);
      case 'fade':
        return FadeIn.delay(delayMs).duration(dur.component).easing(ease.out);
      case 'up':
      default:
        return FadeInDown.delay(delayMs)
          .springify()
          .damping(spring.screen.damping)
          .stiffness(spring.screen.stiffness)
          .mass(spring.screen.mass);
    }
  }, [delayMs, direction, reducedMotion]);

  return (
    <Animated.View
      testID={testID}
      entering={entering}
      layout={!reducedMotion && layoutSpring ? LIST_LAYOUT_SPRING : undefined}
      style={style}
    >
      {children}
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
 * Direction-aware spatial content swapper with critically-damped spring arrival
 * for sub-tabs, calendar months, onboarding steps, and exercise transitions.
 */
export function DirectionPanel({
  activeKey,
  direction,
  style,
  children,
}: DirectionPanelProps): React.JSX.Element {
  const reducedMotion = Boolean(useReducedMotion());

  const entering = reducedMotion
    ? undefined
    : direction >= 0
      ? FadeInRight.springify()
          .damping(spring.screen.damping)
          .stiffness(spring.screen.stiffness)
          .mass(spring.screen.mass)
      : FadeInLeft.springify()
          .damping(spring.screen.damping)
          .stiffness(spring.screen.stiffness)
          .mass(spring.screen.mass);

  const exiting = reducedMotion
    ? undefined
    : direction >= 0
      ? FadeOutLeft.duration(dur.exit).easing(ease.exit)
      : FadeOutRight.duration(dur.exit).easing(ease.exit);

  return (
    <Animated.View key={activeKey} entering={entering} exiting={exiting} style={style}>
      {children}
    </Animated.View>
  );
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
  if (!expanded) return null;
  return (
    <Animated.View
      entering={
        reducedMotion
          ? undefined
          : FadeInDown.springify()
              .damping(spring.cardExpand.damping)
              .stiffness(spring.cardExpand.stiffness)
              .mass(spring.cardExpand.mass)
      }
      exiting={reducedMotion ? undefined : FadeOut.duration(dur.exit).easing(ease.exit)}
      layout={reducedMotion ? undefined : LIST_LAYOUT_SPRING}
      style={style}
    >
      {children}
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
  tilt = true,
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
