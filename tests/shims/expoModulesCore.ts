export function requireOptionalNativeModule<T = unknown>(_name: string): T | null {
  return null;
}

export class EventEmitter {
  addListener(): { remove: () => void } {
    return { remove: () => undefined };
  }
}
