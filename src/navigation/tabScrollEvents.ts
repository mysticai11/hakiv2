type TabName = 'Train' | 'Programs' | 'History';

const listeners = new Map<TabName, Set<() => void>>();

/** Subscribes a root tab screen scroll container to re-tap scroll-to-top events (`N10`). */
export function subscribeTabScrollToTop(tab: TabName, handler: () => void): () => void {
  let set = listeners.get(tab);
  if (!set) {
    set = new Set();
    listeners.set(tab, set);
  }
  set.add(handler);
  return () => {
    listeners.get(tab)?.delete(handler);
  };
}

/** Fires scroll-to-top when user taps the already-focused tab icon. */
export function emitTabScrollToTop(tab: string): void {
  if (tab !== 'Train' && tab !== 'Programs' && tab !== 'History') return;
  const set = listeners.get(tab);
  if (!set) return;
  for (const fn of set) {
    fn();
  }
}
