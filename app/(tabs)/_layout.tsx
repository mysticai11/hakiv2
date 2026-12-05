import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../../src/native/haptics';
import type { MainTabParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import { HistoryScreen } from './history';
import { TodayScreen } from './today';
import { TrainScreen } from './train';

const Tab = createBottomTabNavigator<MainTabParamList>();

/**
 * Hardware-Instrument Bottom Tab Bar:
 * - Uniform active charcoal pill (`#27272A` + `1px` `#52525B` border + `#FAFAFA` ink) across all 3 tabs.
 * - Zero solid white-pill collision.
 * - `Train` tab morphs cleanly into the isolated `<LiveSessionClock compact />` leaf when an active workout exists.
 * - `animation: 'none'` obeys the Frequency-Tier Gate (zero slide animations on tab switch).
 */
function HakiTabBar({ state, navigation }: BottomTabBarProps): React.JSX.Element {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const hasActiveSession = useActiveSessionStore((s) => s.activeSession !== null);

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: tokens.color.bg.deck,
          borderTopColor: tokens.color.border.hairline,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {state.routes.map((route, idx) => {
        const isFocused = state.index === idx;
        const isTrainActive = route.name === 'Train' && hasActiveSession;

        const onPress = (): void => {
          haptics.lightTick();
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name as keyof MainTabParamList);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isFocused }}
            accessibilityLabel={route.name}
            onPress={onPress}
            style={[
              styles.tabItem,
              {
                backgroundColor: isFocused
                  ? tokens.color.control.selectedBg
                  : 'transparent',
                borderColor: isFocused
                  ? tokens.color.control.selectedBorder
                  : 'transparent',
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            {isTrainActive ? (
              <View style={styles.liveTabStack}>
                <LiveSessionClock compact />
              </View>
            ) : (
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: isFocused
                      ? tokens.color.control.selectedInk
                      : tokens.color.text.muted,
                  },
                ]}
              >
                {route.name}
              </Text>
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
      tabBar={(props) => <HakiTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'none',
      }}
    >
      <Tab.Screen name="Today" component={TodayScreen} />
      <Tab.Screen name="Train" component={TrainScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingHorizontal: 12,
    gap: 8,
  },
  tabItem: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tabLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  liveTabStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
