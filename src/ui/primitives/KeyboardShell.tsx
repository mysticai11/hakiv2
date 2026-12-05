import React from 'react';
import type { ScrollViewProps, ViewProps } from 'react-native';
import {
  KeyboardAwareScrollView,
  KeyboardProvider,
  KeyboardStickyView,
} from 'react-native-keyboard-controller';

export function PlatformKeyboardProvider({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return <KeyboardProvider>{children}</KeyboardProvider>;
}

export function PlatformKeyboardStickyView({
  children,
  offset,
  style,
}: {
  readonly children: React.ReactNode;
  readonly offset?: { readonly closed?: number; readonly opened?: number };
  readonly style?: ViewProps['style'];
}): React.JSX.Element {
  return (
    <KeyboardStickyView offset={offset} style={style}>
      {children}
    </KeyboardStickyView>
  );
}

export function PlatformKeyboardAwareScrollView({
  children,
  bottomOffset = 24,
  ...rest
}: ScrollViewProps & {
  readonly bottomOffset?: number;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <KeyboardAwareScrollView bottomOffset={bottomOffset} {...rest}>
      {children}
    </KeyboardAwareScrollView>
  );
}
