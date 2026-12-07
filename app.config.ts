import type { ExpoConfig } from 'expo/config';

const APP_BG_DARK = '#0B0B0B';
const APP_BG_LIGHT = '#EBE5D7';

const config: ExpoConfig = {
  name: 'HAKI',
  slug: 'hakiv2',
  version: '2.0.0',
  scheme: 'haki',
  icon: './assets/icon.png',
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
      foregroundImage: './assets/adaptive-icon.png',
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
        image: './assets/splash-icon.png',
        imageWidth: 168,
        backgroundColor: APP_BG_DARK,
        dark: {
          image: './assets/splash-icon.png',
          backgroundColor: APP_BG_DARK,
        },
        light: {
          image: './assets/splash-icon-light.png',
          backgroundColor: APP_BG_LIGHT,
        },
      },
    ],
    'expo-notifications',
    [
      'expo-font',
      {
        fonts: [
          './assets/fonts/Newsreader-Regular.ttf',
          './assets/fonts/Newsreader-Medium.ttf',
          './assets/fonts/Newsreader-SemiBold.ttf',
          './assets/fonts/PlusJakartaSans-Regular.ttf',
          './assets/fonts/PlusJakartaSans-Medium.ttf',
          './assets/fonts/PlusJakartaSans-SemiBold.ttf',
          './assets/fonts/PlusJakartaSans-Bold.ttf',
          './assets/fonts/JetBrainsMono-Regular.ttf',
          './assets/fonts/JetBrainsMono-Medium.ttf',
          './assets/fonts/JetBrainsMono-Bold.ttf',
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
