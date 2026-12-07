export const Platform = {
  OS: 'android' as const,
  select: <T>(map: { android?: T; default?: T }): T | undefined => map.android ?? map.default,
};

export const Vibration = {
  vibrate: (): void => {},
};

export const NativeModules: Record<string, unknown> = {};

export const TurboModuleRegistry = {
  get: <T>(_name: string): T | null => null,
};
