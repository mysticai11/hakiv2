/**
 * Android 5-Level Back Arbiter
 *
 * Strict Priority Order:
 * 1. Keypad (if open -> dismiss keypad)
 * 2. Sheet / Modal (if open -> dismiss topmost sheet)
 * 3. Navigation Stack (if canGoBack -> pop stack screen)
 * 4. Non-Today Tab (if activeTab !== 'today' -> jump to 'today')
 * 5. Exit (return false so Android OS performs predictive back / exit)
 */

export type BackArbiterLevel = 'keypad' | 'sheet' | 'stack' | 'tab' | 'exit';

export interface BackArbiterHandlers {
  readonly isKeypadOpen: () => boolean;
  readonly closeKeypad: () => void;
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
  if (handlers.isKeypadOpen()) {
    handlers.closeKeypad();
    return { handled: true, level: 'keypad' };
  }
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
