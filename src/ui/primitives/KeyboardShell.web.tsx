import React from 'react';
import { ScrollView, View, type ScrollViewProps, type ViewProps } from 'react-native';

/**
 * Web no-op KeyboardShell so `react-native-keyboard-controller` is never evaluated on Web.
 */
export function PlatformKeyboardProvider({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return <>{children}</>;
}

export function PlatformKeyboardStickyView({
  children,
  style,
}: {
  readonly children: React.ReactNode;
  readonly offset?: { readonly closed?: number; readonly opened?: number };
  readonly style?: ViewProps['style'];
}): React.JSX.Element {
  return <View style={style}>{children}</View>;
}

export function PlatformKeyboardAwareScrollView({
  children,
  bottomOffset: _bottomOffset,
  ...rest
}: ScrollViewProps & {
  readonly bottomOffset?: number;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return <ScrollView {...rest}>{children}</ScrollView>;
}
