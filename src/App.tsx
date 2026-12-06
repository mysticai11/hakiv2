import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Appearance, BackHandler, Platform, StyleSheet, Text, View } from 'react-native';
import {
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MainTabsLayout } from '../app/(tabs)/_layout';
import { BodyScreen } from '../app/body';
import { ComponentGalleryScreen } from '../app/dev/gallery';
import { ExerciseLibraryScreen } from '../app/library';
import { OnboardingWizardScreen } from '../app/onboarding';
import { ProfileScreen } from '../app/profile';
import { SplitManagerScreen } from '../app/program/split';
import { PRsListScreen } from '../app/prs';
import { SettingsScreen } from '../app/settings';
import { WorkoutLoggerScreen } from '../app/workout/[id]';
import { WorkoutDetailScreen } from '../app/workout/detail';
import {
  getPlatformVaultRepository,
  resetPlatformVaultRepositoryCache,
} from './data/platformDatabase';
import { restTimerService } from './native/restTimerService';
import { resolveAndroidBackPress } from './navigation/backArbiter';
import {
  closeTopmostOpenSheet,
  hasAnyOpenSheet,
} from './navigation/sheetRegistry';
import type { RootStackParamList } from './navigation/types';
import { useActiveSessionStore } from './state/activeSessionStore';
import { usePreferencesStore } from './state/preferencesStore';
import { ThemeProvider, useTheme } from './theme/ThemeProvider';
import { Button } from './ui/primitives/Button';
import { PlatformKeyboardProvider } from './ui/primitives/KeyboardShell';

const RootStack = createNativeStackNavigator<RootStackParamList>();

function HakiAppShell(): React.JSX.Element {
  const tokens = useTheme();
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const hydratedRef = useRef(false);
  const autoLaunchedOnboardingRef = useRef(false);
  const [navReady, setNavReady] = useState(false);

  const storeStatus = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const onboardingCompleted = usePreferencesStore((s) => s.onboardingCompleted);

  const initAndHydrate = useCallback(async () => {
    useActiveSessionStore.setState({ status: 'loading', errorMessage: null });
    try {
      const repo = await getPlatformVaultRepository();
      useActiveSessionStore.getState().bindRepository(repo);
      await useActiveSessionStore.getState().hydrate();
    } catch (err) {
      resetPlatformVaultRepositoryCache();
      useActiveSessionStore.setState({
        status: 'error',
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Unable to open your local training vault.',
      });
    }
  }, []);

  // Hydrate VaultRepository once on mount
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    void initAndHydrate();
  }, [initAndHydrate]);

  // Force-flush coalesced active-session writes when backgrounding (`1.3b`)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        void useActiveSessionStore.getState().flushPendingSessionWrites();
      }
    });
    return () => sub.remove();
  }, []);

  // Auto-launch Setup Wizard once after hydration if onboarding has not been completed
  useEffect(() => {
    if (!navReady || storeStatus !== 'ready') return;
    if (onboardingCompleted || autoLaunchedOnboardingRef.current) return;
    if (!navigationRef.isReady()) return;
    autoLaunchedOnboardingRef.current = true;
    navigationRef.reset({
      index: 0,
      routes: [{ name: 'Onboarding' }],
    });
  }, [navReady, storeStatus, onboardingCompleted, navigationRef]);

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

  // Wire Android Back Arbiter (sheet -> stack -> tab -> exit)
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const result = resolveAndroidBackPress({
        isSheetOpen: () => hasAnyOpenSheet(),
        closeTopSheet: () => {
          closeTopmostOpenSheet();
        },
        canPopStack: () => navigationRef.isReady() && navigationRef.canGoBack(),
        popStack: () => {
          if (navigationRef.isReady()) navigationRef.goBack();
        },
        isNotOnTodayTab: () => {
          const current = navigationRef.isReady()
            ? navigationRef.getCurrentRoute()?.name
            : undefined;
          return Boolean(current && current !== 'Today' && current !== 'Onboarding');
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

  if (storeStatus === 'error') {
    return (
      <View
        style={[
          styles.errorScreen,
          { backgroundColor: tokens.color.bg.canvas, paddingHorizontal: tokens.spacing.lg },
        ]}
      >
        <StatusBar style={tokens.mode === 'dark' ? 'light' : 'dark'} />
        <Text
          style={[
            styles.errorTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          Unable to open training vault
        </Text>
        <Text
          style={[
            styles.errorBody,
            {
              color: tokens.color.text.secondary,
              fontFamily: tokens.typography.family.body,
            },
          ]}
        >
          {errorMessage ?? 'Database initialization failed. Tap Retry to try again.'}
        </Text>
        <Button
          label="Retry"
          tier="primary"
          fullWidth
          onPress={() => {
            resetPlatformVaultRepositoryCache();
            void initAndHydrate();
          }}
        />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} onReady={() => setNavReady(true)}>
      <StatusBar style={tokens.mode === 'dark' ? 'light' : 'dark'} />
      <RootStack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: tokens.color.bg.canvas },
        }}
      >
        <RootStack.Screen name="MainTabs" component={MainTabsLayout} />
        <RootStack.Screen name="Onboarding" component={OnboardingWizardScreen} />
        <RootStack.Screen name="Profile" component={ProfileScreen} />
        <RootStack.Screen name="WorkoutLogger" component={WorkoutLoggerScreen} />
        <RootStack.Screen name="WorkoutDetail" component={WorkoutDetailScreen} />
        <RootStack.Screen name="Body" component={BodyScreen} />
        <RootStack.Screen name="Settings" component={SettingsScreen} />
        <RootStack.Screen name="SplitManager" component={SplitManagerScreen} />
        <RootStack.Screen name="ExerciseLibrary" component={ExerciseLibraryScreen} />
        <RootStack.Screen name="PRsList" component={PRsListScreen} />
        {__DEV__ && (
          <RootStack.Screen name="ComponentGallery" component={ComponentGalleryScreen} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}

export default function App(): React.JSX.Element {
  const theme = usePreferencesStore((s) => s.theme);

  /* eslint-disable @typescript-eslint/no-require-imports */
  useFonts({
    'HakiSans-Regular': require('../assets/fonts/HakiSans-Regular.ttf') as number,
    'HakiSans-Bold': require('../assets/fonts/HakiSans-Bold.ttf') as number,
    'JetBrainsMono-Regular': require('../assets/fonts/JetBrainsMono-Regular.ttf') as number,
    'JetBrainsMono-Bold': require('../assets/fonts/JetBrainsMono-Bold.ttf') as number,
  });
  /* eslint-enable @typescript-eslint/no-require-imports */

  useEffect(() => {
    if (Platform.OS === 'web') return;
    try {
      Appearance.setColorScheme(theme);
    } catch {
      // Ignore platforms without runtime colorScheme locking
    }
  }, [theme]);

  const content = (
    <ThemeProvider mode={theme}>
      <HakiAppShell />
    </ThemeProvider>
  );

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <PlatformKeyboardProvider>{content}</PlatformKeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  errorScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
  },
  errorTitle: {
    fontSize: 20,
    textAlign: 'center',
  },
  errorBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
