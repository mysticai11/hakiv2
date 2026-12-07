/**
 * Android 4-Level Back Arbiter
 *
 * Strict Priority Order:
 * 1. Sheet / Modal (if open -> dismiss topmost sheet)
 * 2. Navigation Stack (if canGoBack -> pop stack screen)
 * 3. Non-Today Tab (if activeTab !== 'today' -> jump to 'today')
 * 4. Exit (return false so Android OS performs predictive back / exit)
 */

export type BackArbiterLevel = 'sheet' | 'stack' | 'tab' | 'exit';

export interface BackArbiterHandlers {
  readonly isSheetOpen: () => boolean;
  readonly closeTopSheet: () => void;
  readonly canPopStack: () => boolean;
  readonly popStack: () => void;
  readonly isNotOnTodayTab: () => boolean;
  readonly navigateToTodayTab: () => void;
}

export interface BackArbiterResult {
  readonly handled: boolean;
  readonly level: BackArbiterLevel;
}

export function resolveAndroidBackPress(handlers: BackArbiterHandlers): BackArbiterResult {
  if (handlers.isSheetOpen()) {
    handlers.closeTopSheet();
    return { handled: true, level: 'sheet' };
  }
  if (handlers.canPopStack()) {
    handlers.popStack();
    return { handled: true, level: 'stack' };
  }
  if (handlers.isNotOnTodayTab()) {
    handlers.navigateToTodayTab();
    return { handled: true, level: 'tab' };
  }
  return { handled: false, level: 'exit' };
}
