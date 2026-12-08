import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  define: {
    __DEV__: false,
  },
  resolve: {
    alias: {
      '@domain': path.resolve(__dirname, 'src/domain'),
      '@data': path.resolve(__dirname, 'src/data'),
      '@theme': path.resolve(__dirname, 'src/theme'),
      'react-native': path.resolve(__dirname, 'tests/shims/reactNative.ts'),
      'expo-modules-core': path.resolve(__dirname, 'tests/shims/expoModulesCore.ts'),
      'expo-secure-store': path.resolve(__dirname, 'tests/shims/expoSecureStore.ts'),
      'expo-audio': path.resolve(__dirname, 'tests/shims/expoAudio.ts'),
      'expo-haptics': path.resolve(__dirname, 'tests/shims/expoHaptics.ts'),
      'react-native-turbo-haptics': path.resolve(__dirname, 'tests/shims/turboHaptics.ts'),
      'react-native-worklets': path.resolve(__dirname, 'tests/shims/reactNativeWorklets.ts'),
    },
  },
  test: {
    environment: 'node',
    maxWorkers: process.env.CI ? 1 : 2,
    fileParallelism: !process.env.CI,
    include: ['tests/**/*.test.ts'],
    exclude: ['legacy-reference/**', 'node_modules/**', 'android/**'],
    globals: false,
  },
});
