import { jest } from '@jest/globals';

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => unknown, ...args: unknown[]) => fn(...args),
  scheduleOnUI: (fn: (...args: unknown[]) => unknown, ...args: unknown[]) => fn(...args),
  runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
  runOnUI: (fn: (...args: unknown[]) => unknown) => fn,
  runOnUISync: (fn: (...args: unknown[]) => unknown, ...args: unknown[]) => fn(...args),
  isWorkletFunction: () => false,
}));

jest.mock('react-native-reanimated', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const ReactMod = require('react');
  const { Image, Pressable, ScrollView, Text, View } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */

  const makeWrap = (Comp: unknown) =>
    ReactMod.forwardRef((props: Record<string, unknown>, ref: unknown) =>
      ReactMod.createElement(Comp, { ...(props as object), ref })
    );

  const AnimatedView = makeWrap(View);
  const AnimatedText = makeWrap(Text);
  const AnimatedScrollView = makeWrap(ScrollView);
  const AnimatedImage = makeWrap(Image);
  const AnimatedPressable = makeWrap(Pressable);

  const makeLayoutAnim = () => {
    const builder = {
      duration: () => builder,
      delay: () => builder,
      easing: () => builder,
      springify: () => builder,
      damping: () => builder,
      stiffness: () => builder,
      mass: () => builder,
    };
    return builder;
  };

  return {
    __esModule: true,
    default: {
      View: AnimatedView,
      Text: AnimatedText,
      ScrollView: AnimatedScrollView,
      Image: AnimatedImage,
      Pressable: AnimatedPressable,
      createAnimatedComponent: (Comp: unknown) => Comp,
    },
    View: AnimatedView,
    Text: AnimatedText,
    ScrollView: AnimatedScrollView,
    Image: AnimatedImage,
    Pressable: AnimatedPressable,
    createAnimatedComponent: (Comp: unknown) => Comp,
    useSharedValue: <T,>(initial: T) => {
      const box = {
        value: initial,
        get: () => box.value,
        set: (next: T) => {
          box.value = next;
        },
      };
      return box;
    },
    makeMutable: <T,>(initial: T) => {
      const box = {
        value: initial,
        get: () => box.value,
        set: (next: T) => {
          box.value = next;
        },
      };
      return box;
    },
    useAnimatedStyle: (updater: () => Record<string, unknown>) => updater(),
    useAnimatedProps: (updater: () => Record<string, unknown>) => updater(),
    useAnimatedReaction: () => undefined,
    useDerivedValue: <T,>(updater: () => T) => ({ value: updater(), get: updater }),
    useReducedMotion: () => false,
    withSpring: <T,>(toValue: T) => toValue,
    withTiming: <T,>(toValue: T) => toValue,
    withDecay: () => 0,
    withDelay: <T,>(_delay: number, anim: T) => anim,
    withRepeat: <T,>(anim: T) => anim,
    withSequence: <T,>(...anims: T[]) => anims[anims.length - 1],
    interpolate: (value: number, inputRange: readonly number[], outputRange: readonly number[]) => {
      if (inputRange.length < 2 || outputRange.length < 2) return outputRange[0] ?? 0;
      const t = Math.max(
        0,
        Math.min(1, (value - inputRange[0]!) / Math.max(1e-6, inputRange[inputRange.length - 1]! - inputRange[0]!))
      );
      return outputRange[0]! + (outputRange[outputRange.length - 1]! - outputRange[0]!) * t;
    },
    interpolateColor: (_value: number, _inputRange: readonly number[], outputRange: readonly string[]) =>
      outputRange[outputRange.length - 1] ?? 'transparent',
    LinearTransition: makeLayoutAnim(),
    FadeIn: makeLayoutAnim(),
    FadeOut: makeLayoutAnim(),
    FadeInDown: makeLayoutAnim(),
    FadeOutDown: makeLayoutAnim(),
    FadeInUp: makeLayoutAnim(),
    FadeOutUp: makeLayoutAnim(),
    FadeInRight: makeLayoutAnim(),
    FadeInLeft: makeLayoutAnim(),
    FadeOutLeft: makeLayoutAnim(),
    FadeOutRight: makeLayoutAnim(),
    SlideInRight: makeLayoutAnim(),
    SlideInLeft: makeLayoutAnim(),
    SlideOutLeft: makeLayoutAnim(),
    SlideOutRight: makeLayoutAnim(),
    cancelAnimation: () => undefined,
    ReduceMotion: {
      System: 'system',
      Always: 'always',
      Never: 'never',
    },
    Easing: {
      linear: (v: number) => v,
      ease: (v: number) => v,
      sin: (v: number) => v,
      quad: (v: number) => v * v,
      cubic: (v: number) => v * v * v,
      bezier: () => (v: number) => v,
      in: (fn: (v: number) => number) => fn,
      out: (fn: (v: number) => number) => fn,
      inOut: (fn: (v: number) => number) => fn,
    },
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  createAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
    seekTo: jest.fn(async () => undefined),
  })),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///mock-docs/',
  cacheDirectory: 'file:///mock-cache/',
  readAsStringAsync: jest.fn(async () => ''),
  writeAsStringAsync: jest.fn(async () => undefined),
  makeDirectoryAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async () => undefined),
  StorageAccessFramework: {
    requestDirectoryPermissionsAsync: jest.fn(async () => ({ granted: false })),
    readDirectoryAsync: jest.fn(async () => []),
    createFileAsync: jest.fn(async () => 'content://mock/file'),
    deleteAsync: jest.fn(async () => undefined),
  },
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => false),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  saveToLibraryAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({
    execAsync: jest.fn(async () => undefined),
    runAsync: jest.fn(async () => ({ changes: 0, lastInsertRowId: 0 })),
    getAllAsync: jest.fn(async () => []),
    getFirstAsync: jest.fn(async () => null),
    closeAsync: jest.fn(async () => undefined),
  })),
}));

jest.mock('@shopify/flash-list', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const ReactMod = require('react');
  const { ScrollView, View } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  return {
    FlashList: ReactMod.forwardRef(
      (
        props: {
          data?: readonly unknown[];
          renderItem?: (info: { item: unknown; index: number }) => React.ReactNode;
          keyExtractor?: (item: unknown, index: number) => string;
          ListHeaderComponent?: React.ReactNode;
          ListFooterComponent?: React.ReactNode;
        },
        _ref: unknown
      ) =>
        ReactMod.createElement(
          ScrollView,
          null,
          props.ListHeaderComponent ?? null,
          ...(props.data ?? []).map((item, index) =>
            ReactMod.createElement(
              View,
              { key: props.keyExtractor ? props.keyExtractor(item, index) : String(index) },
              props.renderItem ? props.renderItem({ item, index }) : null
            )
          ),
          props.ListFooterComponent ?? null
        )
    ),
  };
});

jest.mock('@lodev09/react-native-true-sheet', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const ReactMod = require('react');
  const { View } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  return {
    TrueSheet: ReactMod.forwardRef(
      (
        props: {
          children?: React.ReactNode;
          footer?: React.ReactNode;
          onDidDismiss?: () => void;
        },
        ref: unknown
      ) => {
        const [isPresented, setIsPresented] = ReactMod.useState(false);
        ReactMod.useImperativeHandle(ref, () => ({
          present: async () => {
            setIsPresented(true);
          },
          dismiss: async () => {
            setIsPresented(false);
            props.onDidDismiss?.();
          },
        }));
        if (!isPresented) return null;
        return ReactMod.createElement(View, null, props.children, props.footer ?? null);
      }
    ),
  };
});

jest.mock('react-native-gesture-handler', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const ReactMod = require('react');
  const { View } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const makeChain = (): Record<string, unknown> => {
    const handlers: {
      enabled: boolean;
      onBegin?: (e: Record<string, number>) => void;
      onEnd?: (e: Record<string, number>, success: boolean) => void;
      onFinalize?: (e: Record<string, number>, success: boolean) => void;
    } = { enabled: true };
    const chain: Record<string, unknown> = { __handlers: handlers };
    chain.enabled = (flag: boolean) => {
      handlers.enabled = Boolean(flag);
      return chain;
    };
    chain.onBegin = (fn: (e: Record<string, number>) => void) => {
      handlers.onBegin = fn;
      return chain;
    };
    chain.onEnd = (fn: (e: Record<string, number>, success: boolean) => void) => {
      handlers.onEnd = fn;
      return chain;
    };
    chain.onFinalize = (fn: (e: Record<string, number>, success: boolean) => void) => {
      handlers.onFinalize = fn;
      return chain;
    };
    for (const method of [
      'activeOffsetX',
      'activeOffsetY',
      'failOffsetX',
      'failOffsetY',
      'minDuration',
      'maxDuration',
      'maxDistance',
      'runOnJS',
      'onStart',
      'onUpdate',
    ]) {
      chain[method] = () => chain;
    }
    return chain;
  };
  return {
    GestureHandlerRootView: ({ children, ...rest }: Record<string, unknown>) =>
      ReactMod.createElement(View, rest, children),
    GestureDetector: ({
      gesture,
      children,
    }: {
      gesture?: { __handlers?: { enabled: boolean; onBegin?: (e: Record<string, number>) => void; onEnd?: (e: Record<string, number>, success: boolean) => void; onFinalize?: (e: Record<string, number>, success: boolean) => void } };
      children?: React.ReactNode;
    }) => {
      if (!ReactMod.isValidElement(children)) return children ?? null;
      const elem = children as React.ReactElement<Record<string, unknown>>;
      const h = gesture?.__handlers;
      if (!h) return elem;
      const childProps = elem.props ?? {};
      const evt = { x: 12, y: 12, absoluteX: 12, absoluteY: 12 };
      const extraProps: Record<string, unknown> = {};
      if (typeof childProps.onPress !== 'function') {
        extraProps.onPress = () => {
          if (!h.enabled) return;
          h.onBegin?.(evt);
          h.onEnd?.(evt, true);
          h.onFinalize?.(evt, true);
        };
      }
      if (typeof childProps.onPressIn !== 'function' && h.onBegin) {
        extraProps.onPressIn = () => {
          if (!h.enabled) return;
          h.onBegin?.(evt);
        };
      }
      if (typeof childProps.onPressOut !== 'function' && h.onFinalize) {
        extraProps.onPressOut = () => {
          if (!h.enabled) return;
          h.onFinalize?.(evt, false);
        };
      }
      return ReactMod.cloneElement(elem, extraProps);
    },
    Gesture: {
      Pan: makeChain,
      Tap: makeChain,
      LongPress: makeChain,
      Race: (...gestures: Array<Record<string, unknown>>) => gestures[gestures.length - 1] ?? makeChain(),
      Simultaneous: (...gestures: Array<Record<string, unknown>>) => gestures[0] ?? makeChain(),
    },
  };
});

jest.mock('react-native-keyboard-controller', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const ReactMod = require('react');
  const { ScrollView, View } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  return {
    KeyboardProvider: ({ children }: { children?: React.ReactNode }) => children ?? null,
    KeyboardAwareScrollView: ({ children, ...rest }: Record<string, unknown>) =>
      ReactMod.createElement(ScrollView, rest, children),
    KeyboardStickyView: ({ children, ...rest }: Record<string, unknown>) =>
      ReactMod.createElement(View, rest, children),
  };
});

jest.mock('react-native-turbo-haptics', () => ({
  HapticTypes: {
    impactHeavy: 'impactHeavy',
    impactLight: 'impactLight',
    impactMedium: 'impactMedium',
    notificationError: 'notificationError',
    notificationSuccess: 'notificationSuccess',
    notificationWarning: 'notificationWarning',
    rigid: 'rigid',
    selection: 'selection',
    soft: 'soft',
  },
  triggerHaptics: jest.fn(),
}));

jest.mock('expo-font', () => ({
  useFonts: () => [true, null],
  isLoaded: () => true,
}));

jest.mock('react-native-safe-area-context', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const ReactMod = require('react');
  const { View } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  const SafeAreaInsetsContext = ReactMod.createContext(insets);
  const SafeAreaFrameContext = ReactMod.createContext(frame);
  return {
    SafeAreaProvider: ({ children }: { children?: React.ReactNode }) =>
      ReactMod.createElement(View, null, children),
    SafeAreaInsetsContext,
    SafeAreaFrameContext,
    SafeAreaView: ({ children, ...rest }: Record<string, unknown>) =>
      ReactMod.createElement(View, rest, children),
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
    initialWindowMetrics: { insets, frame },
  };
});

jest.mock('react-native-svg', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const ReactMod = require('react');
  const { Text: RNText, View } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const stub = (name: string) =>
    ({ children, ...rest }: Record<string, unknown>) =>
      ReactMod.createElement(View, { ...rest, 'data-svg': name }, children);
  const Svg = stub('Svg');
  return {
    __esModule: true,
    default: Svg,
    Svg,
    Path: stub('Path'),
    Circle: stub('Circle'),
    Rect: stub('Rect'),
    Ellipse: stub('Ellipse'),
    Line: stub('Line'),
    Polygon: stub('Polygon'),
    G: stub('G'),
    Text: ({ children, ...rest }: Record<string, unknown>) =>
      ReactMod.createElement(RNText, { ...rest, 'data-svg': 'SvgText' }, children),
    Defs: stub('Defs'),
    LinearGradient: stub('LinearGradient'),
    Stop: stub('Stop'),
  };
});
