import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

export interface StatStripItem {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly subLabel?: string;
  readonly progressFraction?: number; // 0..1 optional segmented bar
  readonly accent?: boolean;
}

export function StatStrip({ items }: { readonly items: readonly StatStripItem[] }): React.JSX.Element {
  const tokens = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: tokens.color.bg.card,
          borderColor: tokens.color.border.hairline,
          borderRadius: tokens.radius.card,
        },
      ]}
    >
      {items.map((item, idx) => (
        <View
          key={item.id}
          style={[
            styles.cell,
            idx > 0 && {
              borderLeftWidth: 1,
              borderLeftColor: tokens.color.border.hairline,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              { color: tokens.color.text.muted, fontSize: tokens.typography.size.caption },
            ]}
          >
            {item.label}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={[
              styles.value,
              {
                color: item.accent ? tokens.color.accent.ember : tokens.color.text.primary,
                fontSize: tokens.typography.size.h3,
                fontFamily: tokens.typography.family.mono,
              },
            ]}
          >
            {item.value}
          </Text>
          {item.progressFraction !== undefined ? (
            <View
              style={[
                styles.barTrack,
                { backgroundColor: tokens.color.bg.well, borderRadius: tokens.radius.full },
              ]}
            >
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${Math.max(0, Math.min(100, Math.round(item.progressFraction * 100)))}%`,
                    backgroundColor: tokens.color.accent.ember,
                    borderRadius: tokens.radius.full,
                  },
                ]}
              />
            </View>
          ) : item.subLabel ? (
            <Text
              numberOfLines={1}
              style={[
                styles.sub,
                {
                  color: tokens.color.text.secondary,
                  fontSize: tokens.typography.size.caption,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {item.subLabel}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderWidth: 1,
    overflow: 'hidden',
  },
  cell: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 4,
  },
  label: {
    fontWeight: '500',
  },
  value: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sub: {
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 4,
    marginTop: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: 4,
  },
});
