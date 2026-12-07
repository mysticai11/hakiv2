import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  CommonActions,
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { DeferredFeatureScreen } from '../../app/common/DeferredFeatureScreen';
import { PrototypeGallery } from '../../app/dev/PrototypeGallery';
import { HistoryScreen } from '../../app/history/HistoryScreen';
import { OnboardingScreen } from '../../app/onboarding/OnboardingScreen';
import { ProgramsScreen } from '../../app/programs/ProgramsScreen';
import { TrainScreen } from '../../app/train/TrainScreen';
import { ActiveWorkoutScreen } from '../../app/workout/ActiveWorkoutScreen';
import { EditorialSurface } from '../kit';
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
 * Quiet 3-tab bottom rail (`Train | Programs | History`) with a non-colliding
 * cross-tab Resume Workout bar whenever `activeSession` is in progress.
 */
function QuietTabBar({ state, navigation }: BottomTabBarProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const [barWidth, setBarWidth] = useState(360);

  const tabIndexValue = useSharedValue(state.index);
  useEffect(() => {
    if (reducedMotion) {
      tabIndexValue.value = state.index;
      return;
    }
    tabIndexValue.value = withSpring(state.index, motion.springs.switch);
  }, [state.index, reducedMotion, tabIndexValue, motion.springs.switch]);

  const tabWidth = Math.max(80, barWidth / Math.max(1, state.routes.length));
  const indicatorWidth = 34;

  const indicatorStyle = useAnimatedStyle(() => ({
    width: indicatorWidth,
    transform: [
      {
        translateX: tabIndexValue.value * tabWidth + (tabWidth - indicatorWidth) * 0.5,
      },
    ],
  }));

  const currentExName = activeSession?.exercises[0]?.name ?? 'Active Session';

  return (
    <View style={{ backgroundColor: palette.ground }}>
      {activeSession ? (
        <View
          style={{
            paddingHorizontal: spacing.xl,
            paddingBottom: spacing.xs,
            paddingTop: spacing.xxs,
          }}
        >
          <Pressable
            testID="resume-workout-strip"
            accessibilityRole="button"
            accessibilityLabel={`Resume active workout ${activeSession.name}`}
            onPress={() => {
              haptics.keyTap();
              navigation.navigate('ActiveWorkoutModal');
            }}
            style={[
              styles.resumeBar,
              elevation.surface,
              {
                minHeight: targets.min,
                backgroundColor: palette.surface,
                borderColor: palette.hairlineStrong,
                borderRadius: radii.md,
                paddingHorizontal: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <View style={[styles.liveDot, { backgroundColor: palette.accent }]} />
            <Text
              numberOfLines={1}
              style={[
                styles.resumeTitle,
                {
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.meta.fontSize,
                },
              ]}
            >
              {`${activeSession.name}  /  ${currentExName}`}
            </Text>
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
        </View>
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
            paddingBottom: Math.max(insets.bottom, spacing.xs),
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tabIndicator,
            indicatorStyle,
            { backgroundColor: palette.accent },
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
                  <Circle cx="9" cy="9" r="2" fill={iconColor} />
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
    <MainTab.Navigator
      tabBar={(props) => <QuietTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <MainTab.Screen name="Train">
        {({ navigation }) => (
          <EditorialSurface spotX={0.5} spotY={0.4}>
            <TrainScreen
              onStartWorkout={() => navigation.getParent()?.navigate('ActiveWorkoutModal')}
              onOpenSettings={() => navigation.getParent()?.navigate('SettingsVault')}
              onOpenFreshGuide={() => navigation.getParent()?.navigate('SplitSimulator')}
            />
          </EditorialSurface>
        )}
      </MainTab.Screen>

      <MainTab.Screen name="Programs">
        {({ navigation }) => (
          <EditorialSurface spotX={0.5} spotY={0.25}>
            <ProgramsScreen
              onOpenSplitSimulator={() => navigation.getParent()?.navigate('SplitSimulator')}
              onOpenMesocyclePlanner={() => navigation.getParent()?.navigate('MesocyclePlanner')}
              onOpenExerciseLibrary={() => navigation.getParent()?.navigate('ExerciseLibrary')}
            />
          </EditorialSurface>
        )}
      </MainTab.Screen>

      <MainTab.Screen name="History">
        {({ navigation }) => (
          <EditorialSurface spotX={0.5} spotY={0.25}>
            <HistoryScreen
              onOpenWorkoutDetail={(workoutId) =>
                navigation.getParent()?.navigate('WorkoutDetail', { workoutId })
              }
              onOpenBodyTrend={() => navigation.getParent()?.navigate('BodyTrend')}
              onOpenIronPassport={() => navigation.getParent()?.navigate('IronPassport')}
              onOpenSettings={() => navigation.getParent()?.navigate('SettingsVault')}
            />
          </EditorialSurface>
        )}
      </MainTab.Screen>
    </MainTab.Navigator>
  );
}

/**
 * Clean-Slate Phase 3A Root Navigator:
 * - Boots straight into vast 3-step `Onboarding` until `onboardingCompleted === true`.
 * - Hosts the 3 quiet tabs (`Train`, `Programs`, `History`) + full-screen `ActiveWorkoutModal`
 *   + pushed analytical routes (`SplitSimulator`, `LiftDossier`, `BodyTrend`, `IronPassport`, etc.).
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
          animation: 'fade_from_bottom',
        }}
      >
        <RootStack.Screen name="Onboarding">
          {({ navigation }) => (
            <OnboardingScreen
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
          options={{ presentation: 'fullScreenModal' }}
        >
          {({ navigation }) => (
            <ActiveWorkoutScreen
              onMinimize={() => navigation.goBack()}
              onWorkoutFinished={() => navigation.navigate('MainTabs')}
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
              summary="Annotated 1-rep max curve, rep predictions, and strength comparisons arrive in Step 4."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="WorkoutDetail">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Workout Review"
              backLabel="History"
              summary="Session pacing, tags, and comparison against your previous run arrive in Step 4."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="BodyTrend">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Weight Trend"
              backLabel="History"
              summary="Smoothed bodyweight trend, expected goal window, and measurements arrive in Step 4."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="IronPassport">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Strength Record"
              backLabel="History"
              summary="Factual plate milestones, 1,000 lb / 500 kg club progress, and completed blocks arrive in Step 4."
              onBack={() => navigation.goBack()}
            />
          )}
        </RootStack.Screen>

        <RootStack.Screen name="SettingsVault">
          {({ navigation }) => (
            <DeferredFeatureScreen
              title="Preferences & Backup"
              backLabel="Back"
              summary="Units, bar/plates, CSV transfer, and encrypted .haki vault backups arrive in Step 4."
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
  resumeTitle: {
    flex: 1,
    minWidth: 0,
  },
  tabRail: {
    flexDirection: 'row',
    borderTopWidth: 1,
    position: 'relative',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIndicator: {
    position: 'absolute',
    top: 0,
    start: 0,
    height: 2.5,
  },
});
