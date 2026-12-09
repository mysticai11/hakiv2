import React, { useEffect, useRef, type ComponentProps, type ComponentRef, type RefObject } from 'react';
import { ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { TrueSheet } from '@lodev09/react-native-true-sheet';
import { Press, haptic, press } from '../motion';
import { registerOpenSheet, unregisterOpenSheet } from '../navigation/sheetRegistry';
import { useTheme } from '../theme';

export type SheetScrollRef = RefObject<ComponentRef<typeof ScrollView> | null>;

export interface EditorialSheetProps {
  readonly sheetId: string;
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly title?: string;
  readonly subtitle?: string;
  readonly headerAction?: React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly detents?: readonly ('auto' | number)[];
  readonly scrollableRef?: SheetScrollRef | ComponentProps<typeof TrueSheet>['scrollableRef'];
  readonly scrollableOptions?: ComponentProps<typeof TrueSheet>['scrollableOptions'];
  readonly testID?: string;
  readonly contentStyle?: ViewStyle;
  readonly children: React.ReactNode;
}

/**
 * Single unified Native `TrueSheet` primitive (`AGENTS.md` §5 & §6 + `<REF>/PhysicsSheet`):
 * - Uses L2 elevated surface (`#1C1E22` / `#FFFFFF`) with dedicated non-overlapping SheetHeader
 *   (`10dp` top pad -> `38×4dp` grabber -> `Newsreader` title left + `44×44` circular `×` close button right)
 *   whenever `title` is provided, plus optional sticky opaque footer.
 * - Synchronizes cleanly with `sheetRegistry` for Android Back Arbiter dismissal.
 */
export function EditorialSheet({
  sheetId,
  visible,
  onDismiss,
  title,
  subtitle,
  headerAction,
  footer,
  detents = ['auto', 0.78],
  scrollableRef,
  scrollableOptions,
  testID,
  contentStyle,
  children,
}: EditorialSheetProps): React.JSX.Element {
  const sheetRef = useRef<TrueSheet>(null);
  const isPresentedRef = useRef(false);
  const { palette, fonts, typeScale, radii, spacing } = useTheme();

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

  const handleClosePress = () => {
    haptic.tick();
    onDismiss();
  };

  return (
    <TrueSheet
      ref={sheetRef}
      name={sheetId}
      detents={[...detents]}
      cornerRadius={radii.sheet}
      backgroundColor={palette.surfaceElevated}
      scrollableRef={scrollableRef as ComponentProps<typeof TrueSheet>['scrollableRef']}
      scrollableOptions={scrollableOptions}
      grabber={!title}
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
            backgroundColor: palette.surfaceElevated,
            paddingHorizontal: title ? 0 : spacing.lg,
            paddingTop: title ? 0 : spacing.lg,
            paddingBottom: title ? 0 : spacing.lg,
          },
          contentStyle,
        ]}
      >
        {title ? (
          <View
            style={[
              styles.headerBlock,
              {
                borderBottomColor: palette.hairline,
                paddingHorizontal: spacing.lg,
              },
            ]}
          >
            <View style={styles.grabberRow}>
              <View
                style={[
                  styles.grabberBar,
                  { backgroundColor: palette.hairlineStrong },
                ]}
              />
            </View>
            <View style={styles.headerTitleRow}>
              <View style={styles.headerTextCol}>
                <Text
                  numberOfLines={2}
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.displayMedium,
                    fontSize: typeScale.sheetTitle.fontSize,
                    lineHeight: typeScale.sheetTitle.lineHeight,
                    letterSpacing: typeScale.sheetTitle.letterSpacing,
                  }}
                >
                  {title}
                </Text>
                {subtitle ? (
                  <Text
                    numberOfLines={2}
                    style={{
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoRegular,
                      fontSize: typeScale.monoMicro.fontSize,
                      marginTop: 2,
                    }}
                  >
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <View style={styles.headerActions}>
                {headerAction}
                <Press
                  accessibilityLabel="Close"
                  depth={press.button}
                  onPress={handleClosePress}
                  style={styles.closeHit}
                >
                  <View
                    style={[
                      styles.closeCircle,
                      {
                        backgroundColor: palette.well,
                        borderColor: palette.hairline,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: palette.inkSecondary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: 15,
                        lineHeight: 16,
                      }}
                    >
                      ×
                    </Text>
                  </View>
                </Press>
              </View>
            </View>
          </View>
        ) : null}

        <View
          style={
            title
              ? {
                  paddingHorizontal: spacing.lg,
                  paddingTop: spacing.md,
                  paddingBottom: footer ? spacing.sm : spacing.lg,
                }
              : undefined
          }
        >
          {children}
        </View>

        {footer ? (
          <View
            style={[
              styles.footerBlock,
              {
                borderTopColor: palette.hairline,
                backgroundColor: palette.surfaceElevated,
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.sm,
                paddingBottom: spacing.md,
              },
            ]}
          >
            {footer}
          </View>
        ) : null}
      </View>
    </TrueSheet>
  );
}

const styles = StyleSheet.create({
  inner: {
    borderTopWidth: 1,
  },
  headerBlock: {
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  grabberRow: {
    alignItems: 'center',
    marginBottom: 12,
  },
  grabberBar: {
    width: 38,
    height: 4,
    borderRadius: 999,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  closeHit: {
    width: 44,
    height: 44,
    marginEnd: -6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBlock: {
    borderTopWidth: 1,
  },
});
