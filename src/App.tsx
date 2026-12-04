import React, { useEffect, useRef } from 'react';
import { BackHandler, Platform, StyleSheet } from 'react-native';
import {
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MainTabsLayout } from '../app/(tabs)/_layout';
import { ComponentGalleryScreen } from '../app/dev/gallery';
import { WorkoutLoggerScreen } from '../app/workout/[id]';
import { getPlatformVaultRepository } from './data/platformDatabase';
import { restTimerService } from './native/restTimerService';
import { resolveAndroidBackPress } from './navigation/backArbiter';
import type { RootStackParamList } from './navigation/types';
import { useActiveSessionStore } from './state/activeSessionStore';
import { useKeypadStore } from './state/keypadStore';
import { usePreferencesStore } from './state/preferencesStore';
import { ThemeProvider, useTheme } from './theme/ThemeProvider';

const RootStack = createNativeStackNavigator<RootStackParamList>();

function HakiAppShell(): React.JSX.Element {
  const tokens = useTheme();
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const hydratedRef = useRef(false);

  // Hydrate VaultRepository (SQLite WAL on Android/iOS, clean in-memory DB on Web)
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;

    let cancelled = false;
    void (async () => {
      try {
        const repo = await getPlatformVaultRepository();
        if (cancelled) return;
        useActiveSessionStore.getState().bindRepository(repo);
        await useActiveSessionStore.getState().hydrate();
      } catch {
        // Store sets error state on hydrate failure
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Wire native Android foreground rest timer notification buttons (-15s / +15s / Skip)
  useEffect(() => {
    return restTimerService.subscribeToNotificationActions((event) => {
      const store = useActiveSessionStore.getState();
      if (event.action === 'adjust_minus_15') {
        void store.adjustRest(-15);
      } else if (event.action === 'adjust_plus_15') {
        void store.adjustRest(15);
      } else if (event.action === 'skip') {
        void store.dismissRest();
      }
    });
  }, []);

  // Wire Android 5-level Back Arbiter (keypad -> sheet -> stack -> tab -> exit)
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const result = resolveAndroidBackPress({
        isKeypadOpen: () => useKeypadStore.getState().draft !== null,
        closeKeypad: () => useKeypadStore.getState().close(),
        isSheetOpen: () => false, // RN Modal onRequestClose handles topmost active sheet first
        closeTopSheet: () => undefined,
        canPopStack: () => navigationRef.isReady() && navigationRef.canGoBack(),
        popStack: () => {
          if (navigationRef.isReady()) navigationRef.goBack();
        },
        isNotOnTodayTab: () => {
          const current = navigationRef.isReady()
            ? navigationRef.getCurrentRoute()?.name
            : undefined;
          return Boolean(current && current !== 'Today');
        },
        navigateToTodayTab: () => {
          if (navigationRef.isReady()) {
            navigationRef.navigate('MainTabs', { screen: 'Today' });
          }
        },
      });
      return result.handled;
    });

    return () => sub.remove();
  }, [navigationRef]);

  return (
    <NavigationContainer ref={navigationRef}>
      <StatusBar style={tokens.mode === 'dark' ? 'light' : 'dark'} />
      <RootStack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: tokens.color.bg.canvas },
        }}
      >
        <RootStack.Screen name="MainTabs" component={MainTabsLayout} />
        <RootStack.Screen name="WorkoutLogger" component={WorkoutLoggerScreen} />
        {__DEV__ && (
          <RootStack.Screen name="ComponentGallery" component={ComponentGalleryScreen} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}

export default function App(): React.JSX.Element {
  const theme = usePreferencesStore((s) => s.theme);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <ThemeProvider mode={theme}>
            <HakiAppShell />
          </ThemeProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
