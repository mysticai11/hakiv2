import React, { useEffect, useRef, type ComponentProps, type ComponentRef, type RefObject } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { TrueSheet } from '@lodev09/react-native-true-sheet';
import { registerOpenSheet, unregisterOpenSheet } from '../navigation/sheetRegistry';
import { useTheme } from '../theme';

export type SheetScrollRef = RefObject<ComponentRef<typeof ScrollView> | null>;

export interface EditorialSheetProps {
  readonly sheetId: string;
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly detents?: readonly ('auto' | number)[];
  readonly scrollableRef?: SheetScrollRef | ComponentProps<typeof TrueSheet>['scrollableRef'];
  readonly scrollableOptions?: ComponentProps<typeof TrueSheet>['scrollableOptions'];
  readonly testID?: string;
  readonly contentStyle?: ViewStyle;
  readonly children: React.ReactNode;
}

/**
 * Reusable 3-plane Native `TrueSheet` primitive (`AGENTS.md` §5 & §6) wired cleanly
 * to `sheetRegistry` for 4-level Android Back Arbiter dismissal and matched to `.web.tsx`
 * for Expo Web bundling without `@radix-ui/react-dialog`.
 */
export function EditorialSheet({
  sheetId,
  visible,
  onDismiss,
  detents = ['auto', 0.72],
  scrollableRef,
  scrollableOptions,
  testID,
  contentStyle,
  children,
}: EditorialSheetProps): React.JSX.Element {
  const sheetRef = useRef<TrueSheet>(null);
  const isPresentedRef = useRef(false);
  const { palette, radii, spacing } = useTheme();

  useEffect(() => {
    if (visible) {
      isPresentedRef.current = true;
      registerOpenSheet(sheetId, () => {
        isPresentedRef.current = false;
        void sheetRef.current?.dismiss().catch(() => {});
      });
      void sheetRef.current?.present().catch(() => {
        isPresentedRef.current = false;
      });
    } else {
      unregisterOpenSheet(sheetId);
      if (isPresentedRef.current) {
        isPresentedRef.current = false;
        void sheetRef.current?.dismiss().catch(() => {});
      }
    }
    return () => {
      unregisterOpenSheet(sheetId);
    };
  }, [sheetId, visible]);

  return (
    <TrueSheet
      ref={sheetRef}
      name={sheetId}
      detents={[...detents]}
      cornerRadius={radii.sheet}
      backgroundColor={palette.surface}
      scrollableRef={scrollableRef as ComponentProps<typeof TrueSheet>['scrollableRef']}
      scrollableOptions={scrollableOptions}
      grabber
      dimmed
      onDidDismiss={() => {
        isPresentedRef.current = false;
        unregisterOpenSheet(sheetId);
        onDismiss();
      }}
    >
      <View
        testID={testID}
        style={[
          styles.inner,
          {
            borderTopColor: palette.bevelTop,
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: spacing.xl,
          },
          contentStyle,
        ]}
      >
        {children}
      </View>
    </TrueSheet>
  );
}

const styles = StyleSheet.create({
  inner: {
    borderTopWidth: 1,
  },
});
