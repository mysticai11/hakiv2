import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  CommonActions,
  createNavigationContainerRef,
  NavigationContainer,
  useIsFocused,
} from '@react-navigation/native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { PrototypeGallery } from '../../app/dev/PrototypeGallery';
import { BodyTrendScreen } from '../../app/history/BodyTrendScreen';
import { ExerciseLibraryScreen } from '../../app/history/ExerciseLibraryScreen';
import { HistoryScreen } from '../../app/history/HistoryScreen';
import { IronPassportScreen } from '../../app/history/IronPassportScreen';
import { LiftDossierScreen } from '../../app/history/LiftDossierScreen';
import { PosterStudioScreen } from '../../app/history/PosterStudioScreen';
import { WorkoutDetailScreen } from '../../app/history/WorkoutDetailScreen';
import { SmartTextImportScreen } from '../../app/import/SmartTextImportScreen';
import { OnboardingScreen } from '../../app/onboarding/OnboardingScreen';
import { MesocyclePlannerScreen } from '../../app/programs/MesocyclePlannerScreen';
import { ProgramsScreen } from '../../app/programs/ProgramsScreen';
import { SplitSimulatorScreen } from '../../app/programs/SplitSimulatorScreen';
import { SettingsVaultScreen } from '../../app/settings/SettingsVaultScreen';
import { TrainScreen } from '../../app/train/TrainScreen';
import { ActiveWorkoutScreen } from '../../app/workout/ActiveWorkoutScreen';
import { formatElapsedClock } from '../domain/formatters';
import { computeSessionElapsedSeconds } from '../domain/timers';
import {
  AmbientSurfaceProvider,
  EditorialSurface,
  HistoryIcon,
  ProgramsIcon,
  ToastProvider,
  TrainIcon,
  useAmbientSurface,
} from '../kit';
import { Press, press, useClockNow } from '../motion';
import { haptics } from '../native/haptics';
import { useActiveSessionStore } from '../state/activeSessionStore';
import { usePreferencesStore } from '../state/preferencesStore';
import { useTheme } from '../theme';
import type { BackArbiterHandlers } from './backArbiter';
import { closeTopmostOpenSheet, hasAnyOpenSheet } from './sheetRegistry';
import { emitTabScrollToTop } from './tabScrollEvents';
import type { MainTabParamList, RootStackParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const RootStack = createNativeStackNavigator<RootStackParamList>();
const MainTab = createBottomTabNavigator<MainTabParamList>();

/** Sleek depth dock geometry (matches the reference recessed rail + raised gliding thumb). */
const RAIL_PAD = 5;
const RAIL_RADIUS = 20;
const DOCK_GUTTER = 12;
const DOCK_FADE_HEIGHT = 18;

const TAB_LIGHT_ANCHORS: Readonly<Record<string, readonly [number, number]>> = {
  Train: [0.5, 0.36],
  Programs: [0.28, 0.28],
  History: [0.72, 0.3],
};

/**
 * Provides navigation handlers to the 4-level Android Back Arbiter (`App.tsx`).
 */
export function getAndroidBackArbiterHandlers(): BackArbiterHandlers {
  return {
    isSheetOpen: () => hasAnyOpenSheet(),
    closeTopSheet: () => {
      closeTopmostOpenSheet();
    },
    canPopStack: () => navigationRef.isReady() && navigationRef.canGoBack(),
    popStack: () => {
      if (navigationRef.isReady() && navigationRef.canGoBack()) {
        navigationRef.goBack();
      }
    },
    isNotOnTodayTab: () => {
      if (!navigationRef.isReady()) return false;
      const rootState = navigationRef.getRootState();
      if (!rootState) return false;
      const topRoute = rootState.routes[rootState.index];
      if (topRoute?.name !== 'MainTabs' || !topRoute.state) return false;
      const tabState = topRoute.state;
      const activeTabName = tabState.routes[tabState.index ?? 0]?.name;
      return activeTabName !== undefined && activeTabName !== 'Train';
    },
    navigateToTodayTab: () => {
      if (!navigationRef.isReady()) return;
      navigationRef.dispatch(
        CommonActions.navigate({
          name: 'MainTabs',
          params: { screen: 'Train' },
        })
      );
    },
  };
}

function TabIconLift({
  focused,
  reducedMotion,
  children,
}: {
  readonly focused: boolean;
  readonly reducedMotion: boolean;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const { motion } = useTheme();
  const focusProgress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      focusProgress.value = focused ? 1 : 0;
      return;
    }
    focusProgress.value = withSpring(focused ? 1 : 0, motion.springs.tab);
  }, [focused, focusProgress, motion.springs.tab, reducedMotion]);

  const animStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    return {
      transform: [
        { translateY: -focusProgress.value * 3 },
        { scale: 1 + focusProgress.value * 0.12 },
      ],
    };
  }, [reducedMotion]);

  return <Animated.View style={animStyle}>{children}</Animated.View>;
}

function MiniBarElapsedClock({
  session,
}: {
  readonly session: NonNullable<ReturnType<typeof useActiveSessionStore.getState>['activeSession']>;
}): React.JSX.Element {
  const { palette, fonts, typeScale } = useTheme();
  const nowMs = useClockNow(!session.isPaused, 1000);
  const elapsedSec = computeSessionElapsedSeconds(session, nowMs);
  return (
    <Text
      numberOfLines={1}
      style={[
        styles.tabnum,
        {
          color: palette.inkTertiary,
          fontFamily: fonts.monoRegular,
          fontSize: typeScale.monoMicro.fontSize,
        },
      ]}
    >
      {`${session.name}   ${formatElapsedClock(elapsedSec)}${session.isPaused ? ' (Paused)' : ''}`}
    </Text>
  );
}

/**
 * Quiet 3-plane gliding bottom rail (`Train | Programs | History`) with:
 * - Velocity-stretching magnetic capsule thumb synced to ambient Skia lightfield coordinates.
 * - Critically-damped icon focus elevation and non-colliding live Resume Workout strip (Programs & History only).
 */
function QuietTabBar({
  state,
  navigation,
}: BottomTabBarProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const ambient = useAmbientSurface();
  const insets = useSafeAreaInsets();
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const focusedExerciseIndex = useActiveSessionStore((s) => s.focusedExerciseIndex);
  const [barWidth, setBarWidth] = useState(360);
  const isPaused = Boolean(activeSession?.isPaused);
  const activeRouteName = state.routes[state.index]?.name ?? 'Train';
  const showResumeStrip = Boolean(activeSession) && activeRouteName !== 'Train';

  const tabIndexValue = useSharedValue(state.index);
  const resumeProgress = useSharedValue(showResumeStrip ? 1 : 0);

  useEffect(() => {
    const routeName = state.routes[state.index]?.name ?? 'Train';
    const anchor = TAB_LIGHT_ANCHORS[routeName] ?? [0.5, 0.36];
    ambient.glideLightSpot(anchor[0], anchor[1]);
    if (reducedMotion) {
      tabIndexValue.value = state.index;
      return;
    }
    tabIndexValue.value = withSpring(state.index, motion.springs.tab);
  }, [state.index, state.routes, reducedMotion, tabIndexValue, motion.springs.tab, ambient]);

  useEffect(() => {
    if (!showResumeStrip) {
      resumeProgress.value = 0;
      return;
    }
    if (reducedMotion) {
      resumeProgress.value = 1;
      return;
    }
    resumeProgress.value = 0;
    resumeProgress.value = withSpring(1, motion.springs.tab);
  }, [showResumeStrip, motion.springs.tab, reducedMotion, resumeProgress]);

  const resumeBarAnimStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    return {
      opacity: Math.min(1, resumeProgress.value * 1.3),
      transform: [
        { translateY: (1 - resumeProgress.value) * 20 },
        { scale: 0.96 + resumeProgress.value * 0.04 },
      ],
    };
  }, [reducedMotion]);

  const railPad = RAIL_PAD;
  const innerWidth = Math.max(180, barWidth - railPad * 2);
  const tabWidth = innerWidth / Math.max(1, state.routes.length);
  const thumbWidth = tabWidth;

  const thumbStyle = useAnimatedStyle(() => {
    const dist = Math.abs(tabIndexValue.value - Math.round(tabIndexValue.value));
    const stretch = reducedMotion ? 0 : Math.min(0.14, dist * 0.3);
    return {
      width: thumbWidth,
      transform: [
        { translateX: railPad + tabIndexValue.value * tabWidth },
        { scaleX: 1 + stretch },
        { scaleY: 1 - stretch * 0.3 },
      ],
    };
  }, [railPad, reducedMotion, tabWidth, thumbWidth]);

  const focusedEx =
    activeSession?.exercises[focusedExerciseIndex] ?? activeSession?.exercises[0];
  const currentExName =
    activeSession && activeSession.exercises.length === 0
      ? 'Empty Workout — Tap to add exercise'
      : focusedEx?.name ?? 'Active Session';

  return (
    <View style={{ backgroundColor: palette.ground }}>
      {showResumeStrip && activeSession ? (
        <Animated.View
          style={[
            {
              paddingHorizontal: spacing.xl,
              paddingBottom: spacing.xs,
              paddingTop: spacing.xxs,
            },
            resumeBarAnimStyle,
          ]}
        >
          <Press
            testID="resume-workout-strip"
            depth={press.card}
            scaleOnTap="card"
            tilt={0}
            haptics={false}
            accessibilityRole="button"
            accessibilityLabel={`Resume active workout ${activeSession.name}, ${currentExName}`}
            onPress={() => {
              haptics.keyTap();
              navigation.navigate('ActiveWorkoutModal');
            }}
            style={[
              styles.resumeBar,
              elevation.raised,
              {
                minHeight: targets.stepper,
                backgroundColor: palette.surface,
                borderColor: palette.hairlineStrong,
                borderTopColor: palette.bevelTop,
                borderRadius: radii.md,
                paddingHorizontal: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <View
              style={[
                styles.liveDot,
                { backgroundColor: palette.accent, opacity: isPaused ? 0.45 : 1 },
              ]}
            />
            <View style={styles.resumeTitleWrap}>
              <Text
                numberOfLines={1}
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansSemiBold,
                  fontSize: typeScale.meta.fontSize,
                }}
              >
                {currentExName}
              </Text>
              <MiniBarElapsedClock session={activeSession} />
            </View>
            <Text
              style={{
                color: palette.accent,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              Resume ›
            </Text>
          </Press>
        </Animated.View>
      ) : null}

      <View
        style={[
          styles.dock,
          {
            backgroundColor: palette.ground,
            paddingHorizontal: DOCK_GUTTER,
            paddingTop: spacing.xxs,
            paddingBottom: Math.max(insets.bottom, spacing.sm),
          },
        ]}
      >
        {/* Soft fade so scrolling content dissolves into the dock instead of hard-cutting. */}
        <Svg pointerEvents="none" width="100%" height={DOCK_FADE_HEIGHT} style={styles.dockFade}>
          <Defs>
            <SvgLinearGradient id="dockFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={palette.ground} stopOpacity={0} />
              <Stop offset="1" stopColor={palette.ground} stopOpacity={1} />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height={DOCK_FADE_HEIGHT} fill="url(#dockFade)" />
        </Svg>
        <View
          testID="main-tab-rail"
          onLayout={(e) => {
            if (e.nativeEvent.layout.width > 0) setBarWidth(e.nativeEvent.layout.width);
          }}
          style={[
            styles.tabRail,
            {
              backgroundColor: palette.well,
              borderColor: palette.wellBorder,
              borderRadius: RAIL_RADIUS,
              padding: RAIL_PAD,
            },
          ]}
        >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tabCapsuleThumb,
            elevation.surface,
            thumbStyle,
            {
              backgroundColor: palette.surfaceElevated,
              borderColor: palette.hairlineStrong,
              borderTopColor: palette.bevelTop,
              borderRadius: RAIL_RADIUS - RAIL_PAD,
            },
          ]}
        />
        {state.routes.map((route, idx) => {
          const focused = state.index === idx;
          const iconColor = focused ? palette.inkPrimary : palette.inkTertiary;
          return (
            <Press
              key={route.key}
              testID={`main-tab-${route.name.toLowerCase()}`}
              depth={press.card}
              haptics={false}
              accessibilityRole="tab"
              accessibilityLabel={route.name}
              accessibilityState={{ selected: focused }}
              onPress={() => {
                haptics.lightTick();
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (focused) {
                  emitTabScrollToTop(route.name);
                  return;
                }
                if (!event.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              }}
              style={[styles.tabBtn, { minHeight: targets.primary }]}
            >
              <TabIconLift focused={focused} reducedMotion={reducedMotion}>
                {route.name === 'Train' ? (
                  <TrainIcon size={18} color={iconColor} focused={focused} accentColor={palette.accent} />
                ) : route.name === 'Programs' ? (
                  <ProgramsIcon size={18} color={iconColor} />
                ) : (
                  <HistoryIcon size={18} color={iconColor} />
                )}
              </TabIconLift>
              <Text
                style={{
                  color: focused ? palette.inkPrimary : palette.inkSecondary,
                  fontFamily: focused ? fonts.sansSemiBold : fonts.sansMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                  marginTop: 4,
                }}
              >
                {route.name}
              </Text>
            </Press>
          );
        })}
        </View>
      </View>
    </View>
  );
}

function TabSceneShell({
  tabIndex,
  lastTabRef,
  children,
}: {
  readonly tabIndex: number;
  readonly lastTabRef: React.MutableRefObject<number>;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const { motion } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  // Focus comes straight from navigation state (same commit as the tab change) so the outgoing
  // scene is hidden in the SAME frame the incoming scene shows: zero bleed, zero blank flash.
  const isFocused = useIsFocused();
  const progress = useSharedValue(isFocused ? 1 : 0);
  const dir = useSharedValue(0);

  useEffect(() => {
    if (!isFocused) {
      progress.value = 0;
      return;
    }
    const delta = tabIndex - lastTabRef.current;
    lastTabRef.current = tabIndex;
    if (reducedMotion || delta === 0) {
      progress.value = 1;
      dir.value = 0;
      return;
    }
    dir.value = delta > 0 ? 1 : -1;
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: motion.durationMs.fast,
      easing: Easing.out(Easing.cubic),
    });
  }, [dir, isFocused, lastTabRef, motion.durationMs.fast, progress, reducedMotion, tabIndex]);

  const sceneStyle = useAnimatedStyle(() => {
    if (!isFocused) return { flex: 1, opacity: 0 };
    if (reducedMotion) return { flex: 1, opacity: 1 };
    // Incoming scene is always fully opaque; only a few dp of lateral travel settles in.
    return {
      flex: 1,
      opacity: 1,
      transform: [{ translateX: (1 - progress.value) * 8 * dir.value }],
    };
  }, [isFocused, reducedMotion]);

  return (
    <Animated.View
      pointerEvents={isFocused ? 'auto' : 'none'}
      style={[sceneStyle, styles.sceneClip]}
    >
      {children}
    </Animated.View>
  );
}

function MainTabsNavigator(): React.JSX.Element {
  const lastTabRef = React.useRef(0);

  return (
    <AmbientSurfaceProvider initialSpotX={0.5} initialSpotY={0.36}>
      <EditorialSurface spotX={0.5} spotY={0.36}>
        <MainTab.Navigator
          tabBar={(props) => <QuietTabBar {...props} />}
          screenOptions={{
            headerShown: false,
            animation: 'none',
            freezeOnBlur: true,
            sceneStyle: { backgroundColor: 'transparent' },
          }}
        >
          <MainTab.Screen name="Train">
            {({ navigation }) => (
              <TabSceneShell tabIndex={0} lastTabRef={lastTabRef}>
                <TrainScreen
                  onStartWorkout={() => navigation.getParent()?.navigate('ActiveWorkoutModal')}
                  onOpenSettings={() => navigation.getParent()?.navigate('SettingsVault')}
                  onOpenFreshGuide={() => navigation.getParent()?.navigate('SplitSimulator')}
                  onOpenLiftDossier={(exerciseId) =>
                    navigation.getParent()?.navigate('LiftDossier', { exerciseId })
                  }
                  onOpenHistory={() => navigation.navigate('History')}
                  onOpenBodyTrend={() => navigation.getParent()?.navigate('BodyTrend')}
                />
              </TabSceneShell>
            )}
          </MainTab.Screen>

          <MainTab.Screen name="Programs">
            {({ navigation }) => (
              <TabSceneShell tabIndex={1} lastTabRef={lastTabRef}>
                <ProgramsScreen
                  onOpenSplitSimulator={() => navigation.getParent()?.navigate('SplitSimulator')}
                  onOpenMesocyclePlanner={() => navigation.getParent()?.navigate('MesocyclePlanner')}
                  onOpenExerciseLibrary={() => navigation.getParent()?.navigate('ExerciseLibrary')}
                  onOpenSmartImport={() => navigation.getParent()?.navigate('SmartImport')}
                  onStartWorkout={() => navigation.getParent()?.navigate('ActiveWorkoutModal')}
                />
              </TabSceneShell>
            )}
          </MainTab.Screen>

          <MainTab.Screen name="History">
            {({ navigation }) => (
              <TabSceneShell tabIndex={2} lastTabRef={lastTabRef}>
                <HistoryScreen
                  onOpenWorkoutDetail={(workoutId) =>
                    navigation.getParent()?.navigate('WorkoutDetail', { workoutId })
                  }
                  onOpenBodyTrend={() => navigation.getParent()?.navigate('BodyTrend')}
                  onOpenIronPassport={() => navigation.getParent()?.navigate('IronPassport')}
                  onOpenSettings={() => navigation.getParent()?.navigate('SettingsVault')}
                  onOpenSmartImport={() => navigation.getParent()?.navigate('SmartImport')}
                  onOpenPosterStudio={(params) =>
                    navigation.getParent()?.navigate('PosterStudio', params)
                  }
                  onOpenLiftDossier={(exerciseId) =>
                    navigation.getParent()?.navigate('LiftDossier', { exerciseId })
                  }
                  onOpenTrain={() => navigation.navigate('Train')}
                />
              </TabSceneShell>
            )}
          </MainTab.Screen>
        </MainTab.Navigator>
      </EditorialSurface>
    </AmbientSurfaceProvider>
  );
}

/**
 * Root Navigator with role-based spatial transitions & perceptive timing:
 * - Hosts ONE shared Vulkan lightfield canvas across the 3 quiet tabs (`Train`, `Programs`, `History`).
 * - Distinct transitions by destination role:
 *   - `ActiveWorkoutModal`: full-screen vertical elevation (`slide_from_bottom`, `complex` 420ms)
 *   - `PosterStudio`: studio presentation rise (`slide_from_bottom`, `screen` 340ms)
 *   - `SettingsVault`: calm vertical depth reveal (`fade_from_bottom`, `screen` 340ms)
 *   - Analytical & detail pushes: directional lateral slide (`slide_from_right`, `screen` 340ms)
 */
export function AppNavigator(): React.JSX.Element {
  const { palette, motion } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const onboardingCompleted = usePreferencesStore((s) => s.onboardingCompleted);
  const unit = usePreferencesStore((s) => s.unit);

  const lateralAnimation = reducedMotion ? 'none' : 'slide_from_right';
  const riseAnimation = reducedMotion ? 'none' : 'slide_from_bottom';
  const vaultAnimation = reducedMotion ? 'none' : 'fade_from_bottom';
  const fadeAnimation = reducedMotion ? 'none' : 'fade';

  return (
    <ToastProvider>
      <NavigationContainer ref={navigationRef}>
        <RootStack.Navigator
          initialRouteName={onboardingCompleted ? 'MainTabs' : 'Onboarding'}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: palette.ground },
            animation: lateralAnimation,
            animationDuration: motion.durationMs.sheet,
            fullScreenGestureEnabled: true,
          }}
        >
          <RootStack.Screen
            name="Onboarding"
            options={{ animation: fadeAnimation, animationDuration: motion.durationMs.screen }}
          >
            {({ navigation }) => (
              <OnboardingScreen
                onOpenImport={() => navigation.navigate('SmartImport', { initialTab: 'history' })}
                onComplete={() => {
                  navigation.reset({
                    index: 0,
                    routes: [{ name: 'MainTabs' }],
                  });
                }}
              />
            )}
          </RootStack.Screen>

          <RootStack.Screen
            name="MainTabs"
            component={MainTabsNavigator}
            options={{ animation: fadeAnimation, animationDuration: motion.durationMs.screen }}
          />

          <RootStack.Screen
            name="ActiveWorkoutModal"
            options={{
              presentation: 'fullScreenModal',
              animation: riseAnimation,
              animationDuration: motion.durationMs.complex,
            }}
          >
            {({ navigation }) => (
              <ActiveWorkoutScreen
                onMinimize={() => navigation.goBack()}
                onWorkoutFinished={() =>
                  navigation.reset({
                    index: 0,
                    routes: [{ name: 'MainTabs' }],
                  })
                }
                onOpenLiftDossier={(exerciseId) => {
                  navigation.goBack();
                  navigation.navigate('LiftDossier', { exerciseId });
                }}
                onShareDayPoster={(workoutId) => {
                  navigation.goBack();
                  navigation.navigate('PosterStudio', { scope: 'day', workoutId });
                }}
              />
            )}
          </RootStack.Screen>

          <RootStack.Screen name="SplitSimulator">
            {({ navigation }) => <SplitSimulatorScreen onBack={() => navigation.goBack()} />}
          </RootStack.Screen>

          <RootStack.Screen name="MesocyclePlanner">
            {({ navigation }) => <MesocyclePlannerScreen onBack={() => navigation.goBack()} />}
          </RootStack.Screen>

          <RootStack.Screen name="ExerciseLibrary">
            {({ navigation }) => (
              <ExerciseLibraryScreen
                onBack={() => navigation.goBack()}
                onOpenLiftDossier={(exerciseId) => navigation.navigate('LiftDossier', { exerciseId })}
              />
            )}
          </RootStack.Screen>

          <RootStack.Screen name="LiftDossier">
            {({ navigation, route }) => (
              <LiftDossierScreen
                exerciseId={route.params.exerciseId}
                onBack={() => navigation.goBack()}
              />
            )}
          </RootStack.Screen>

          <RootStack.Screen name="WorkoutDetail">
            {({ navigation, route }) => (
              <WorkoutDetailScreen
                workoutId={route.params.workoutId}
                onBack={() => navigation.goBack()}
                onShareDayPoster={(workoutId) =>
                  navigation.navigate('PosterStudio', { scope: 'day', workoutId })
                }
                onOpenLiftDossier={(exerciseId) =>
                  navigation.navigate('LiftDossier', { exerciseId })
                }
                onRepeatWorkout={() => navigation.navigate('ActiveWorkoutModal')}
              />
            )}
          </RootStack.Screen>

          <RootStack.Screen name="BodyTrend">
            {({ navigation }) => <BodyTrendScreen onBack={() => navigation.goBack()} />}
          </RootStack.Screen>

          <RootStack.Screen name="IronPassport">
            {({ navigation }) => <IronPassportScreen onBack={() => navigation.goBack()} />}
          </RootStack.Screen>

          <RootStack.Screen
            name="PosterStudio"
            options={{
              animation: riseAnimation,
              animationDuration: motion.durationMs.screen,
            }}
          >
            {({ navigation, route }) => (
              <PosterStudioScreen
                initialScope={route.params.scope}
                workoutId={route.params.workoutId}
                anchorDateKey={route.params.anchorDateKey}
                monthKey={route.params.monthKey}
                onBack={() => navigation.goBack()}
              />
            )}
          </RootStack.Screen>

          <RootStack.Screen name="SmartImport">
            {({ navigation, route }) => (
              <SmartTextImportScreen
                initialTab={route.params?.initialTab}
                onBack={() => navigation.goBack()}
              />
            )}
          </RootStack.Screen>

          <RootStack.Screen
            name="SettingsVault"
            options={{
              animation: vaultAnimation,
              animationDuration: motion.durationMs.screen,
            }}
          >
            {({ navigation }) => (
              <SettingsVaultScreen
                onBack={() => navigation.goBack()}
                onOpenDevGallery={() => navigation.navigate('DevGallery')}
                onOpenSmartImport={() => navigation.navigate('SmartImport')}
              />
            )}
          </RootStack.Screen>

          {__DEV__ ? (
            <RootStack.Screen name="DevGallery">
              {() => <PrototypeGallery unit={unit} />}
            </RootStack.Screen>
          ) : null}
        </RootStack.Navigator>
      </NavigationContainer>
    </ToastProvider>
  );
}

const styles = StyleSheet.create({
  resumeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 99,
  },
  resumeTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
  tabRail: {
    flexDirection: 'row',
    borderWidth: 1,
    position: 'relative',
  },
  dock: {
    position: 'relative',
  },
  dockFade: {
    position: 'absolute',
    top: -18,
    start: 0,
    end: 0,
  },
  sceneClip: {
    overflow: 'hidden',
  },
  tabCapsuleThumb: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    start: 0,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
});
