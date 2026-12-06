import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { TrueSheet } from '@lodev09/react-native-true-sheet';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { registerOpenSheet, unregisterOpenSheet } from '../../navigation/sheetRegistry';
import { useTheme } from '../../theme/ThemeProvider';
import { XIcon } from '../icons/HakiIcons';

export interface SheetScaffoldProps {
  readonly visible: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly onClose: () => void;
  readonly footer?: React.ReactNode;
  readonly persistentBackdrop?: boolean;
  readonly compactHeader?: boolean;
  readonly children: React.ReactNode;
}

const HIT_SLOP_48 = { top: 8, bottom: 8, left: 8, right: 8 } as const;

/**
 * Native Bottom Sheet Scaffold (HAKI 2026 — `@lodev09/react-native-true-sheet`):
 * - Wraps content & sticky footer in `<GestureHandlerRootView style={{ flexGrow: 1 }}>`
 *   so interactive controls inside native Android `BottomSheetDialog` windows receive every touch.
 * - Uses the theme sheet surface, a crisp top rule, and a neutral `36x4 dp` grabber.
 * - Synchronizes native Android dismiss events with the 5-level Back Arbiter registry.
 */
export function SheetScaffold({
  visible,
  title,
  subtitle,
  onClose,
  footer,
  persistentBackdrop = false,
  compactHeader = false,
  children,
}: SheetScaffoldProps): React.JSX.Element {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const sheetId = useId();
  const sheetRef = useRef<TrueSheet>(null);
  const presentedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [footerHeight, setFooterHeight] = useState(0);

  useEffect(() => {
    const instance = sheetRef.current;
    if (!instance) return;

    if (visible && !presentedRef.current) {
      presentedRef.current = true;
      void instance.present().catch(() => {
        // Ignore if already presented
      });
    } else if (!visible && presentedRef.current) {
      presentedRef.current = false;
      void instance.dismiss().catch(() => {
        // Ignore if already dismissed
      });
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      unregisterOpenSheet(sheetId);
      return undefined;
    }
    registerOpenSheet(sheetId, () => {
      onCloseRef.current();
    });
    return () => unregisterOpenSheet(sheetId);
  }, [visible, sheetId]);

  const handleNativeDidDismiss = (): void => {
    presentedRef.current = false;
    unregisterOpenSheet(sheetId);
    onCloseRef.current();
  };

  const handleFooterLayout = (e: LayoutChangeEvent): void => {
    setFooterHeight(Math.ceil(e.nativeEvent.layout.height));
  };

  const bottomScrollPad = footerHeight + Math.max(insets.bottom, 12) + 16;

  return (
    <TrueSheet
      ref={sheetRef}
      detents={['auto', 0.92]}
      cornerRadius={tokens.radius.sheet}
      backgroundColor={tokens.color.bg.sheet}
      grabber={false}
      dimmed={!persistentBackdrop}
      dismissible={!persistentBackdrop}
      onDidDismiss={handleNativeDidDismiss}
      footer={
        footer ? (
          <GestureHandlerRootView style={styles.nativeGestureRoot}>
            <View
              onLayout={handleFooterLayout}
              style={[
                styles.footer,
                {
                  borderTopColor: tokens.color.border.hairline,
                  backgroundColor: tokens.color.bg.sheet,
                  paddingBottom: Math.max(insets.bottom, tokens.spacing.md),
                },
              ]}
            >
              {footer}
            </View>
          </GestureHandlerRootView>
        ) : undefined
      }
    >
      <GestureHandlerRootView style={styles.nativeGestureRoot}>
        <View
          style={[
            styles.handleZone,
            compactHeader && styles.handleZoneCompact,
            { borderTopColor: tokens.color.border.hairline },
          ]}
        >
          <View
            style={[
              styles.handleBar,
              compactHeader && styles.handleBarCompact,
              { backgroundColor: tokens.color.specular.top },
            ]}
          />
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <Text
                accessibilityRole="header"
                style={[
                  styles.title,
                  {
                    color: tokens.color.text.primary,
                    fontSize: tokens.typography.size.h3,
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                {title}
              </Text>
              {subtitle && (
                <Text
                  style={[
                    styles.subtitle,
                    {
                      color: tokens.color.text.secondary,
                      fontSize: tokens.typography.size.caption,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {subtitle}
                </Text>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss"
              onPress={onClose}
              hitSlop={HIT_SLOP_48}
              style={[
                styles.closeBtn,
                {
                  backgroundColor: tokens.color.bg.surface2,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <XIcon size={18} color={tokens.color.text.secondary} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          nestedScrollEnabled
          style={styles.bodyScroll}
          contentContainerStyle={[styles.bodyContent, { paddingBottom: bottomScrollPad }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </GestureHandlerRootView>
    </TrueSheet>
  );
}

const styles = StyleSheet.create({
  nativeGestureRoot: {
    flexGrow: 1,
  },
  handleZone: {
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderTopWidth: 1,
  },
  handleZoneCompact: {
    paddingTop: 6,
    paddingBottom: 8,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  handleBarCompact: {
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    includeFontPadding: false,
  },
  subtitle: {
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: 20,
    gap: 14,
  },
  footer: {
    borderTopWidth: 0.75,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 8,
  },
});
