import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  CommonActions,
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { DeferredFeatureScreen } from '../../app/common/DeferredFeatureScreen';
import { PrototypeGallery } from '../../app/dev/PrototypeGallery';
import { HistoryScreen } from '../../app/history/HistoryScreen';
import { PosterStudioScreen } from '../../app/history/PosterStudioScreen';
import { WorkoutDetailScreen } from '../../app/history/WorkoutDetailScreen';
import { OnboardingScreen } from '../../app/onboarding/OnboardingScreen';
import { ProgramsScreen } from '../../app/programs/ProgramsScreen';
import { TrainScreen } from '../../app/train/TrainScreen';
import { ActiveWorkoutScreen } from '../../app/workout/ActiveWorkoutScreen';
import { formatElapsedClock } from '../domain/formatters';
import { computeSessionElapsedSeconds } from '../domain/timers';
import { AmbientSurfaceProvider, EditorialSurface } from '../kit';
import { haptics } from '../native/haptics';
import { useActiveSessionStore } from '../state/activeSessionStore';
import { usePreferencesStore } from '../state/preferencesStore';
import { useTheme } from '../theme';
import type { BackArbiterHandlers } from './backArbiter';
import { closeTopmostOpenSheet, hasAnyOpenSheet } from './sheetRegistry';
import type { MainTabParamList, RootStackParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

const RootStack = createNativeStackNavigator<RootStackParamList>();
const MainTab = createBottomTabNavigator<MainTabParamList>();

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

/**
 * Quiet 3-plane gliding bottom rail (`Train | Programs | History`) with a non-colliding
 * cross-tab live Resume Workout strip showing the focused lift and ticking elapsed duration.
 */
function QuietTabBar({ state, navigation }: BottomTabBarProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const focusedExerciseIndex = useActiveSessionStore((s) => s.focusedExerciseIndex);
  const [barWidth, setBarWidth] = useState(360);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!activeSession) return undefined;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeSession]);

  const tabIndexValue = useSharedValue(state.index);
  useEffect(() => {
    if (reducedMotion) {
      tabIndexValue.value = state.index;
      return;
    }
    tabIndexValue.value = withSpring(state.index, motion.springs.glide);
  }, [state.index, reducedMotion, tabIndexValue, motion.springs.glide]);

  const horizontalPadding = 12;
  const tabWidth = Math.max(80, (barWidth - horizontalPadding * 2) / Math.max(1, state.routes.length));
  const pillInset = 4;
  const thumbWidth = Math.max(64, tabWidth - pillInset * 2);

  const thumbStyle = useAnimatedStyle(() => ({
    width: thumbWidth,
    transform: [
      {
        translateX: horizontalPadding + tabIndexValue.value * tabWidth + pillInset,
      },
    ],
  }));

  const focusedEx =
    activeSession?.exercises[focusedExerciseIndex] ?? activeSession?.exercises[0];
  const currentExName = focusedEx?.name ?? 'Active Session';
  const elapsedSec = activeSession ? computeSessionElapsedSeconds(activeSession, nowMs) : 0;

  return (
    <View style={{ backgroundColor: palette.ground }}>
      {activeSession ? (
        <Animated.View
          entering={
            reducedMotion
              ? undefined
              : FadeInDown.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
          }
          exiting={
            reducedMotion
              ? undefined
              : FadeOutDown.duration(motion.durationMs.fast).easing(Easing.out(Easing.cubic))
          }
          style={{
            paddingHorizontal: spacing.xl,
            paddingBottom: spacing.xs,
            paddingTop: spacing.xxs,
          }}
        >
          <Pressable
            testID="resume-workout-strip"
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
            <View style={[styles.liveDot, { backgroundColor: palette.accent }]} />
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
                {`${activeSession.name}  /  ${formatElapsedClock(elapsedSec)}`}
              </Text>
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
          </Pressable>
        </Animated.View>
      ) : null}

      <View
        onLayout={(e) => {
          if (e.nativeEvent.layout.width > 0) setBarWidth(e.nativeEvent.layout.width);
        }}
        style={[
          styles.tabRail,
          {
            backgroundColor: palette.tabBarBg,
            borderTopColor: palette.hairline,
            paddingHorizontal: horizontalPadding,
            paddingTop: 6,
            paddingBottom: Math.max(insets.bottom, spacing.xs),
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
              borderRadius: radii.md,
            },
          ]}
        />
        {state.routes.map((route, idx) => {
          const focused = state.index === idx;
          const iconColor = focused ? palette.inkPrimary : palette.inkTertiary;
          return (
            <Pressable
              key={route.key}
              testID={`main-tab-${route.name.toLowerCase()}`}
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
                if (!focused && !event.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              }}
              style={[styles.tabBtn, { minHeight: targets.primary }]}
            >
              {route.name === 'Train' ? (
                <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                  <Path
                    d="M9 2.2L15 5.6V12.4L9 15.8L3 12.4V5.6L9 2.2Z"
                    stroke={iconColor}
                    strokeWidth="1.55"
                  />
                  <Circle cx="9" cy="9" r="2" fill={focused ? palette.accent : iconColor} />
                </Svg>
              ) : route.name === 'Programs' ? (
                <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                  <Rect
                    x="3.2"
                    y="3.8"
                    width="11.6"
                    height="10.4"
                    rx="2.2"
                    stroke={iconColor}
                    strokeWidth="1.5"
                  />
                  <Path
                    d="M6 8.5H12M6 11.5H9"
                    stroke={iconColor}
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </Svg>
              ) : (
                <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                  <Path
                    d="M3.2 12.8L7.2 8.8L10.3 11.4L14.8 5.6"
                    stroke={iconColor}
                    strokeWidth="1.55"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              )}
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
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function MainTabsNavigator(): React.JSX.Element {
  return (
    <AmbientSurfaceProvider initialSpotX={0.5} initialSpotY={0.36}>
      <EditorialSurface spotX={0.5} spotY={0.36}>
        <MainTab.Navigator
          tabBar={(props) => <QuietTabBar {...props} />}
          screenOptions={{
            headerShown: false,
            sceneStyle: { backgroundColor: 'transparent' },
          }}
        >
          <MainTab.Screen name="Train">
            {({ navigation }) => (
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
            )}
          </MainTab.Screen>

          <MainTab.Screen name="Programs">
            {({ navigation }) => (
              <ProgramsScreen
                onOpenSplitSimulator={() => navigation.getParent()?.navigate('SplitSimulator')}
                onOpenMesocyclePlanner={() => navigation.getParent()?.navigate('MesocyclePlanner')}
                onOpenExerciseLibrary={() => navigation.getParent()?.navigate('ExerciseLibrary')}
              />
            )}
          </MainTab.Screen>

          <MainTab.Screen name="History">
            {({ navigation }) => (
              <HistoryScreen
                onOpenWorkoutDetail={(workoutId) =>
                  navigation.getParent()?.navigate('WorkoutDetail', { workoutId })
                }
                onOpenBodyTrend={() => navigation.getParent()?.navigate('BodyTrend')}
                onOpenIronPassport={() => navigation.getParent()?.navigate('IronPassport')}
                onOpenSettings={() => navigation.getParent()?.navigate('SettingsVault')}
                onOpenPosterStudio={(params) =>
                  navigation.getParent()?.navigate('PosterStudio', params)
                }
                onOpenLiftDossier={(exerciseId) =>
                  navigation.getParent()?.navigate('LiftDossier', { exerciseId })
                }
              />
            )}
          </MainTab.Screen>
        </MainTab.Navigator>
      </EditorialSurface>
    </AmbientSurfaceProvider>
  );
}

/**
 * Clean-Slate Phase 3A/3B Root Navigator:
 * - Hosts ONE shared Vulkan lightfield canvas across the 3 quiet tabs (`Train`, `Programs`, `History`).
 * - Role-based native transitions: `slide_from_bottom` full-screen modal for `ActiveWorkoutModal`,
 *   `slide_from_right` for pushed analytical screens.
 */
export function AppNavigator(): React.JSX.Element {
  const onboardingCompleted = usePreferencesStore((s) => s.onboardingCompleted);
  const unit = usePreferencesStore((s) => s.unit);

  return (
    <NavigationContainer ref={navigationRef}>
      <RootStack.Navigator
        initialRouteName={onboardingCompleted ? 'MainTabs' : 'Onboarding'}
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <RootStack.Screen name="Onboarding">
          {({ navigation }) => (
            <OnboardingScreen
              onOpenImport={() => navigation.navigate('SettingsVault')}
              onComplete={() => {
                navigation.reset({
                  index: 0,
                  routes: [{ name: 'MainTabs' }],
                });
              }}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="MainTabs" component={MainTabsNavigator} />

        <RootStack.Screen
          name="ActiveWorkoutModal"
          options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
        >
          {({ navigation }) => (
            <ActiveWorkoutScreen
              onMinimize={() => navigation.goBack()}
              onWorkoutFinished={() => navigation.navigate('MainTabs')}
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
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Split Balance"
              backLabel="Programs"
              summary="12-muscle weekly balance radar & sets simulator arrives in the next build step."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="MesocyclePlanner">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Training Blocks"
              backLabel="Programs"
              summary="Multi-week training blocks & deload scheduling arrive in the next build step."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="ExerciseLibrary">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Exercises & Progress"
              backLabel="Programs"
              summary="Searchable 82-lift catalog with individual strength curves arrives in the next build step."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="LiftDossier">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Exercise Progress"
              backLabel="Exercises"
              summary="Annotated 1-rep max curve, rep predictions, and strength comparisons arrive in Brick 3."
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
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="BodyTrend">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Weight Trend"
              backLabel="History"
              summary="Smoothed bodyweight trend, expected goal window, and measurements arrive in Brick 3."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="IronPassport">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Strength Record"
              backLabel="History"
              summary="Factual plate milestones, 1,000 lb / 500 kg club progress, and completed blocks arrive in Brick 3."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="PosterStudio">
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

        <RootStack.Screen name="SettingsVault">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Preferences & Backup"
              backLabel="Back"
              summary="Units, bar/plates, CSV transfer, and encrypted .haki vault backups arrive in Brick 3."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="DevGallery">
          {() => <PrototypeGallery unit={unit} />}
        </RootStack.Screen>
      </RootStack.Navigator>
    </NavigationContainer>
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
    borderTopWidth: 1,
    position: 'relative',
  },
  tabCapsuleThumb: {
    position: 'absolute',
    top: 6,
    bottom: 8,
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
