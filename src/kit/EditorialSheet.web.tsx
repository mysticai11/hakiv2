import React, { useEffect, type ComponentRef, type RefObject } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { registerOpenSheet, unregisterOpenSheet } from '../navigation/sheetRegistry';
import { useTheme } from '../theme';

export interface EditorialSheetProps {
  readonly sheetId: string;
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly detents?: readonly ('auto' | number)[];
  readonly scrollableRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  readonly scrollableOptions?: { readonly scrollingExpandsSheet?: boolean };
  readonly testID?: string;
  readonly contentStyle?: ViewStyle;
  readonly children: React.ReactNode;
}

/**
 * Web-safe `EditorialSheet` fallback rendering inside `react-native` `Modal` with
 * 3-plane surface bevels and zero `@radix-ui/react-dialog` dependency.
 */
export function EditorialSheet({
  sheetId,
  visible,
  onDismiss,
  testID,
  contentStyle,
  children,
}: EditorialSheetProps): React.JSX.Element {
  const { palette, radii, spacing, elevation } = useTheme();

  useEffect(() => {
    if (visible) {
      registerOpenSheet(sheetId, onDismiss);
    } else {
      unregisterOpenSheet(sheetId);
    }
    return () => {
      unregisterOpenSheet(sheetId);
    };
  }, [sheetId, visible, onDismiss]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <View style={[styles.backdrop, { backgroundColor: palette.scrim }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close sheet"
          style={StyleSheet.absoluteFill}
          onPress={onDismiss}
        />
        <View
          testID={testID}
          style={[
            styles.sheet,
            elevation.floating,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.bevelTop,
              borderTopLeftRadius: radii.sheet,
              borderTopRightRadius: radii.sheet,
              paddingHorizontal: spacing.xl,
              paddingTop: spacing.sm,
              paddingBottom: spacing.xl,
            },
            contentStyle,
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: palette.hairlineStrong, marginBottom: spacing.sm }]} />
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderWidth: 1,
    maxHeight: '82%',
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: 99,
    alignSelf: 'center',
  },
});
