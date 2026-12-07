import React, { useCallback, useEffect, useRef } from 'react';
import { AppState, BackHandler, Platform, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BlankSlateRoot } from '../app/BlankSlateRoot';
import {
  getPlatformVaultRepository,
  resetPlatformVaultRepositoryCache,
} from './data/platformDatabase';
import { restTimerService } from './native/restTimerService';
import { resolveAndroidBackPress } from './navigation/backArbiter';
import { closeTopmostOpenSheet, hasAnyOpenSheet } from './navigation/sheetRegistry';
import { useActiveSessionStore } from './state/activeSessionStore';
import { usePreferencesStore } from './state/preferencesStore';

export default function App(): React.JSX.Element {
  const hydratedRef = useRef(false);
  const storeStatus = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const theme = usePreferencesStore((s) => s.theme);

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
          err instanceof Error ? err.message : 'Unable to open your local training vault.',
      });
    }
  }, []);

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    void initAndHydrate();
  }, [initAndHydrate]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        void useActiveSessionStore.getState().flushPendingSessionWrites();
      }
    });
    return () => sub.remove();
  }, []);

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

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const result = resolveAndroidBackPress({
        isSheetOpen: () => hasAnyOpenSheet(),
        closeTopSheet: () => {
          closeTopmostOpenSheet();
        },
        canPopStack: () => false,
        popStack: () => {},
        isNotOnTodayTab: () => false,
        navigateToTodayTab: () => {},
      });
      return result.handled;
    });
    return () => sub.remove();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
        <BlankSlateRoot mode={theme} vaultStatus={storeStatus} errorMessage={errorMessage} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
