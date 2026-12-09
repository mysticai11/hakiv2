import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveSessionStore } from '../state/activeSessionStore';
import { useTheme } from '../theme';

export interface BottomOverlayOptions {
  /** Whether the screen sits inside the root 3-tab shell (`QuietTabBar`). */
  readonly hasTabBar?: boolean;
  /** True on `Train` tab where the floating mini-bar is hidden and merged into the hero Resume CTA. */
  readonly hideResumeStrip?: boolean;
  /** Extra height of any pinned screen-level bottom action bar (in dp). */
  readonly pinnedActionBarHeight?: number;
}

/**
 * Computes consistent bottom scroll padding so mini-players, action bars, and system
 * gesture insets never cover bottom rows or chart headers (`B4`, `R8`).
 */
export function useBottomOverlayHeight(options: BottomOverlayOptions = {}): number {
  const { hasTabBar = false, hideResumeStrip = false, pinnedActionBarHeight = 0 } = options;
  const insets = useSafeAreaInsets();
  const { spacing } = useTheme();
  const hasActiveSession = useActiveSessionStore((s) => Boolean(s.activeSession));

  const safeBottom = Math.max(insets.bottom, spacing.md);
  if (hasTabBar) {
    // Accounts for QuietTabBar (~64dp) + optional Resume Workout strip (~62dp) on Programs & History
    const miniStrip = hasActiveSession && !hideResumeStrip ? 72 : 0;
    return safeBottom + spacing.xxl + miniStrip + pinnedActionBarHeight;
  }

  return safeBottom + spacing.xxl + pinnedActionBarHeight;
}
