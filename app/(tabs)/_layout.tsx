import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import type { NavigationProp } from '@react-navigation/native';
import Animated, {
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../../src/native/haptics';
import type { MainTabParamList, RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import { ChevronRightIcon, HistoryIcon, TodayIcon, TrainIcon } from '../../src/ui/icons/HakiIcons';
import { HistoryScreen } from './history';
import { TodayScreen } from './today';
import { TrainScreen } from './train';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_LABELS: Record<keyof MainTabParamList, string> = {
  Today: 'Today',
  Train: 'Train',
  History: 'History',
};

const DOCK_INNER_PAD = 5;

/**
 * Floating 2026 Precision Capsule Dock + Active-Session Live Pill:
 * - Tonal floating capsule with a Reanimated spring-sliding active pill indicator.
 * - Sleek floating Live Workout Pill above the dock whenever a session is active.
 */
function HardwareBottomDock({
  state,
  navigation,
}: BottomTabBarProps): React.JSX.Element {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const bottomInset = Math.max(insets.bottom, 8);
  const [capsuleWidth, setCapsuleWidth] = useState(0);

  const rootNav = useMemo(
    () => navigation.getParent<NavigationProp<RootStackParamList>>(),
    [navigation]
  );

  const routeCount = Math.max(1, state.routes.length);
  const innerWidth = Math.max(0, capsuleWidth - DOCK_INNER_PAD * 2);
  const slotWidth = innerWidth / routeCount;
  const indicatorX = useSharedValue(0);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = state.index * slotWidth;
    if (reducedMotion) {
      indicatorX.value = targetX;
    } else {
      indicatorX.value = withSpring(targetX, tokens.motion.spring.snappy);
    }
  }, [state.index, slotWidth, reducedMotion, indicatorX, tokens.motion.spring.snappy]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
  }));

  const activeRouteName = state.routes[state.index]?.name;
  const showResumeBar = Boolean(activeSession) && activeRouteName !== 'Today';

  return (
    <View
      style={[
        styles.dockOuter,
        {
          backgroundColor: tokens.color.bg.canvas,
          paddingBottom: bottomInset,
        },
      ]}
    >
      {showResumeBar && activeSession && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeInDown.springify()}
          exiting={reducedMotion ? undefined : FadeOutDown.springify()}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Resume ${activeSession.name}`}
            onPress={() => {
              haptics.lightTick();
              rootNav?.navigate('WorkoutLogger', { id: activeSession.id });
            }}
            style={({ pressed }) => [
              styles.resumeBar,
              {
                backgroundColor: pressed ? tokens.color.bg.surface2 : tokens.color.bg.surface1,
                borderRadius: tokens.radius.pill,
                boxShadow: tokens.shadow.surface,
              },
            ]}
          >
            <View style={styles.resumeLeft}>
              <LiveSessionClock compact fontSize={13} />
              <Text
                numberOfLines={1}
                style={[
                  styles.resumeTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {activeSession.name}
              </Text>
            </View>
            <View style={styles.resumeRight}>
              <Text
                style={[
                  styles.resumeAction,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                Resume
              </Text>
              <ChevronRightIcon size={16} color={tokens.color.accent.ember} />
            </View>
          </Pressable>
        </Animated.View>
      )}

      <View
        onLayout={(event) => {
          const w = event.nativeEvent.layout.width;
          if (Math.abs(w - capsuleWidth) > 1) {
            setCapsuleWidth(w);
          }
        }}
        style={[
          styles.dockCapsule,
          {
            backgroundColor: tokens.color.bg.dock,
            borderRadius: tokens.radius.pill,
            boxShadow: tokens.shadow.sheet,
          },
        ]}
      >
        {slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeCapsulePill,
              indicatorStyle,
              {
                width: slotWidth,
                backgroundColor: tokens.color.bg.surface2,
                borderRadius: tokens.radius.pill,
              },
            ]}
          />
        )}

        {state.routes.map((route, idx) => {
          const routeName = route.name as keyof MainTabParamList;
          const isFocused = state.index === idx;
          const iconColor = isFocused ? tokens.color.accent.ember : tokens.color.text.muted;
          const labelColor = isFocused ? tokens.color.text.primary : tokens.color.text.muted;

          const onPress = (): void => {
            haptics.lightTick();
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          const renderIcon = (): React.JSX.Element => {
            if (routeName === 'Today') {
              return <TodayIcon size={20} color={iconColor} />;
            }
            if (routeName === 'Train') {
              return <TrainIcon size={20} color={iconColor} />;
            }
            return <HistoryIcon size={20} color={iconColor} />;
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: isFocused }}
              accessibilityLabel={TAB_LABELS[routeName]}
              onPress={onPress}
              style={({ pressed }) => [
                styles.tabSlot,
                pressed && styles.tabSlotPressed,
              ]}
            >
              <View style={styles.tabInner}>
                {renderIcon()}
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.25}
                  style={[
                    styles.tabLabel,
                    {
                      color: labelColor,
                      fontSize: tokens.typography.size.tab,
                      fontFamily: isFocused
                        ? tokens.typography.family.heading
                        : tokens.typography.family.body,
                      fontWeight: isFocused
                        ? tokens.typography.weight.bold
                        : tokens.typography.weight.medium,
                    },
                  ]}
                >
                  {TAB_LABELS[routeName]}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function MainTabsLayout(): React.JSX.Element {
  return (
    <Tab.Navigator
      initialRouteName="Today"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <HardwareBottomDock {...props} />}
    >
      <Tab.Screen name="Today" component={TodayScreen} />
      <Tab.Screen name="Train" component={TrainScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  dockOuter: {
    paddingHorizontal: 16,
    paddingTop: 6,
    gap: 8,
  },
  resumeBar: {
    minHeight: 48,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  resumeLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resumeTitle: {
    flex: 1,
    fontSize: 14,
    includeFontPadding: false,
  },
  resumeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  resumeAction: {
    fontSize: 13,
    includeFontPadding: false,
  },
  dockCapsule: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    padding: DOCK_INNER_PAD,
    height: 62,
    width: '100%',
  },
  activeCapsulePill: {
    position: 'absolute',
    top: DOCK_INNER_PAD,
    bottom: DOCK_INNER_PAD,
    left: DOCK_INNER_PAD,
  },
  tabSlot: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  tabSlotPressed: {
    transform: [{ scale: 0.96 }],
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
});
