import type { ExpoConfig } from 'expo/config';

const APP_BG_DARK = '#07080B';
const APP_BG_LIGHT = '#F6F7F9';

const config: ExpoConfig = {
  name: 'HAKI',
  slug: 'hakiv2',
  version: '2.0.0',
  scheme: 'haki',
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  backgroundColor: APP_BG_DARK,
  experiments: {
    reactCompiler: true,
  },
  web: {
    bundler: 'metro',
  },
  android: {
    package: 'app.haki.strength',
    versionCode: 20000,
    adaptiveIcon: {
      backgroundColor: APP_BG_DARK,
    },
    predictiveBackGestureEnabled: true,
    softwareKeyboardLayoutMode: 'resize',
    permissions: [
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
      'android.permission.VIBRATE',
    ],
  },
  plugins: [
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 26,
        },
      },
    ],
    'expo-sqlite',
    [
      'expo-splash-screen',
      {
        backgroundColor: APP_BG_DARK,
        dark: {
          backgroundColor: APP_BG_DARK,
        },
        light: {
          backgroundColor: APP_BG_LIGHT,
        },
      },
    ],
    'expo-notifications',
    [
      'expo-font',
      {
        fonts: [
          './assets/fonts/HakiSans-Regular.ttf',
          './assets/fonts/HakiSans-Bold.ttf',
          './assets/fonts/JetBrainsMono-Regular.ttf',
          './assets/fonts/JetBrainsMono-Bold.ttf',
          './assets/fonts/DMSans-Light.ttf',
          './assets/fonts/DMSans-Regular.ttf',
          './assets/fonts/DMSans-Medium.ttf',
          './assets/fonts/IBMPlexMono-Light.ttf',
          './assets/fonts/IBMPlexMono-Regular.ttf',
          './assets/fonts/IBMPlexMono-Medium.ttf',
        ],
      },
    ],
    'expo-secure-store',
    './plugins/withHakiAndroidReleaseHardening',
  ],
  extra: {
    localFirst: true,
    targetAbiPageSizeKb: 16,
  },
};

export default config;
