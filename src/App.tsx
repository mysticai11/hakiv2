import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BlankSlateRoot } from '../app/BlankSlateRoot';
import {
  getPlatformVaultRepository,
  resetPlatformVaultRepositoryCache,
} from './data/platformDatabase';
import { ThemeWipeOverlay, ToastProvider } from './kit';
import { restTimerService } from './native/restTimerService';
import { AppNavigator, getAndroidBackArbiterHandlers } from './navigation/AppNavigator';
import { resolveAndroidBackPress } from './navigation/backArbiter';
import { useActiveSessionStore } from './state/activeSessionStore';
import { usePreferencesStore } from './state/preferencesStore';
import { ThemeProvider, useTheme } from './theme';

interface RenderBoundaryProps {
  readonly onCaptureError: (message: string) => void;
  readonly children: React.ReactNode;
}

interface RenderBoundaryState {
  readonly hasError: boolean;
}

class HakiRenderErrorBoundary extends React.Component<
  RenderBoundaryProps,
  RenderBoundaryState
> {
  override state: RenderBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RenderBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    this.props.onCaptureError(
      error?.message ? `Screen error: ${error.message}` : 'Unexpected interface error.'
    );
  }

  override render(): React.ReactNode {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export default function App(): React.JSX.Element {
  const hydratedRef = useRef(false);
  const storeStatus = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const theme = usePreferencesStore((s) => s.theme);
  const setThemeMode = useActiveSessionStore((s) => s.setThemeMode);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [boundaryKey, setBoundaryKey] = useState(0);
  const [emergencyBackupStatus, setEmergencyBackupStatus] = useState<string | null>(null);

  const handleEmergencyBackup = useCallback(async () => {
    setEmergencyBackupStatus('Preparing emergency backup…');
    try {
      const repo = await getPlatformVaultRepository();
      const bundle = await repo.exportVaultBundle(new Date().toISOString());
      const payload = JSON.stringify(bundle, null, 2);
      if (Platform.OS === 'web') {
        setEmergencyBackupStatus(`Emergency snapshot ready (${bundle.profiles.length} profile).`);
        return;
      }
      const FileSystem = await import('expo-file-system/legacy');
      const Sharing = await import('expo-sharing');
      const targetUri = `${FileSystem.cacheDirectory ?? ''}haki_emergency_backup.json`;
      await FileSystem.writeAsStringAsync(targetUri, payload, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(targetUri, {
          mimeType: 'application/json',
          dialogTitle: 'Export HAKI Emergency Backup',
        });
      }
      setEmergencyBackupStatus('Emergency backup exported.');
    } catch {
      setEmergencyBackupStatus('Could not read local storage for emergency export.');
    }
  }, []);

  const initAndHydrate = useCallback(async () => {
    setRenderError(null);
    setEmergencyBackupStatus(null);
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
      const result = resolveAndroidBackPress(getAndroidBackArbiterHandlers());
      return result.handled;
    });
    return () => sub.remove();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <ThemeProvider mode={theme} onModeChange={(next) => void setThemeMode(next)}>
            <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
            <WebStageFrame>
              <ToastProvider>
                <View style={styles.navLayer}>
                  {storeStatus === 'error' || storeStatus === 'loading' || renderError ? (
                    <BlankSlateRoot
                      mode={theme}
                      vaultStatus={renderError ? 'error' : storeStatus}
                      errorMessage={renderError ?? errorMessage}
                      onEmergencyBackup={() => void handleEmergencyBackup()}
                      emergencyBackupStatus={emergencyBackupStatus}
                      onRetry={() => {
                        setRenderError(null);
                        setBoundaryKey((k) => k + 1);
                        void initAndHydrate();
                      }}
                    />
                  ) : (
                    <HakiRenderErrorBoundary
                      key={boundaryKey}
                      onCaptureError={(msg) => setRenderError(msg)}
                    >
                      <AppNavigator />
                    </HakiRenderErrorBoundary>
                  )}
                </View>
                <ThemeWipeOverlay />
              </ToastProvider>
            </WebStageFrame>
          </ThemeProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

function WebStageFrame({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
  const { palette, elevation } = useTheme();
  const { width } = useWindowDimensions();

  if (Platform.OS !== 'web' || width <= 520) {
    return <View style={styles.root}>{children}</View>;
  }

  return (
    <View style={[styles.webBackdrop, { backgroundColor: palette.well }]}>
      <View
        style={[
          styles.webColumn,
          elevation.floating,
          {
            backgroundColor: palette.ground,
            borderColor: palette.hairline,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  navLayer: {
    flex: 1,
    zIndex: 10,
    elevation: 0,
  },
  webBackdrop: {
    flex: 1,
    alignItems: 'center',
  },
  webColumn: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    borderStartWidth: 1,
    borderEndWidth: 1,
    overflow: 'hidden',
  },
});
