import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import type { NavigationProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../../src/native/haptics';
import type { MainTabParamList, RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import { HistoryIcon, TodayIcon, TrainIcon } from '../../src/ui/icons/HakiIcons';
import { HistoryScreen } from './history';
import { TodayScreen } from './today';
import { TrainScreen } from './train';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_LABELS: Record<keyof MainTabParamList, string> = {
  Today: 'Today',
  Train: 'Train',
  History: 'History',
};

/**
 * Flush Hardware Bottom Dock (HAKI 2026 — `DESIGN_SYSTEM_2026.md` §5.1):
 * - Full-bleed `bg.surface1` strip (`60 dp + bottom safe-area inset`).
 * - Single `0.75 dp` `border.hairline` top edge, zero side/bottom borders.
 * - 3 equal slots (`Today | Train | History`), `>= 48 dp` tall, `20 dp` monoline icons,
 *   `10.5 sp` labels (`maxFontSizeMultiplier={1.25}`).
 * - Active tab switches ink to `text.primary` + `16×2 dp` `accent.ember` Hardware LED Bar
 *   flush against the top inner edge of the active slot (zero gray pill boxes).
 * - Center `Train` slot morphs in-place (`0 px` shift) into a Recessed Capsule (`bg.well`,
 *   radius `12`, height `40 dp`, `6 dp` Ember pip / hollow paused ring + `14 sp` mono elapsed clock)
 *   when a workout is active; tapping jumps straight to `WorkoutLogger`.
 */
function HardwareBottomDock({
  state,
  navigation,
}: BottomTabBarProps): React.JSX.Element {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const bottomInset = Math.max(insets.bottom, 6);

  const rootNav = useMemo(
    () => navigation.getParent<NavigationProp<RootStackParamList>>(),
    [navigation]
  );

  return (
    <View
      style={[
        styles.dock,
        {
          backgroundColor: tokens.color.bg.dock,
          borderTopColor: tokens.color.border.hairline,
          paddingBottom: bottomInset,
          height: 70 + bottomInset,
        },
      ]}
    >
      {state.routes.map((route, idx) => {
        const routeName = route.name as keyof MainTabParamList;
        const isFocused = state.index === idx;
        const isCenterLiveSlot = routeName === 'Train' && Boolean(activeSession);

        const inkColor = isFocused
          ? tokens.color.text.primary
          : tokens.color.text.muted;

        const onPress = (): void => {
          haptics.lightTick();
          if (isCenterLiveSlot && activeSession) {
            rootNav?.navigate('WorkoutLogger', { id: activeSession.id });
            return;
          }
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
            return <TodayIcon size={21} color={inkColor} />;
          }
          if (routeName === 'Train') {
            return <TrainIcon size={21} color={inkColor} />;
          }
          return <HistoryIcon size={21} color={inkColor} />;
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isFocused }}
            accessibilityLabel={
              isCenterLiveSlot && activeSession
                ? `Resume ${activeSession.name}`
                : TAB_LABELS[routeName]
            }
            onPress={onPress}
            style={styles.tabSlot}
          >
            {/* Flush top 20×2.5 dp Ember Hardware LED Bar for active tab */}
            {isFocused && (
              <View
                style={[
                  styles.activeLedBar,
                  { backgroundColor: tokens.color.accent.ember },
                ]}
              />
            )}

            {isCenterLiveSlot ? (
              <View
                style={[
                  styles.liveCapsule,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderRadius: tokens.radius.pill,
                    borderColor: tokens.color.border.hairline,
                  },
                ]}
              >
                <LiveSessionClock variant="capsule" />
              </View>
            ) : (
              <View style={styles.tabInner}>
                {renderIcon()}
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.25}
                  style={[
                    styles.tabLabel,
                    {
                      color: inkColor,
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
            )}
          </Pressable>
        );
      })}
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
  dock: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: 1,
    width: '100%',
  },
  tabSlot: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  activeLedBar: {
    position: 'absolute',
    top: 0,
    width: 20,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabLabel: {
    letterSpacing: 0.15,
    includeFontPadding: false,
  },
  liveCapsule: {
    height: 42,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
