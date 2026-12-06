import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { MuscleHeatmap } from '../../src/graphics/anatomy/MuscleHeatmap';
import { Button } from '../../src/ui/primitives/Button';
import { ChartLowData } from '../../src/ui/primitives/ChartLowData';
import { HardwareToggle } from '../../src/ui/primitives/HardwareToggle';
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';
import { StatStrip } from '../../src/ui/primitives/StatStrip';

/**
 * __DEV__-Guarded Component Gallery (M3.4)
 */
export function ComponentGalleryScreen({
  onBack,
}: {
  readonly onBack?: () => void;
}): React.JSX.Element {
  const tokens = useTheme();
  const theme = usePreferencesStore((s) => s.theme);
  const setTheme = usePreferencesStore((s) => s.setTheme);

  const [tab, setTab] = useState<'week' | 'month' | 'all'>('week');
  const [toggleVal, setToggleVal] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);

  if (!__DEV__) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}>
        <View style={styles.emptyDev}>
          <Text style={{ color: tokens.color.text.secondary }}>
            Component Gallery is available in development builds only.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Text style={[styles.h1, { color: tokens.color.text.primary }]}>
            Component Gallery
          </Text>
          {onBack && <Button label="Back" tier="tertiary" onPress={onBack} />}
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: tokens.color.text.muted }]}>
            Theme Parity
          </Text>
          <SegmentedControl
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
            value={theme}
            onChange={(next) => setTheme(next)}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: tokens.color.text.muted }]}>
            5-Tier Control Hierarchy
          </Text>
          <Button label="Tier 1 — Primary CTA" tier="primary" fullWidth onPress={() => {}} />
          <Button label="Tier 1b — Log set (Ember Exclusive)" tier="logSet" fullWidth onPress={() => {}} />
          <Button label="Tier 3 — Secondary Action" tier="secondary" fullWidth onPress={() => {}} />
          <Button label="Tier 4 — Tertiary Text Action" tier="tertiary" onPress={() => {}} />
          <Button label="Tier 5 — Destructive Action" tier="destructive" fullWidth onPress={() => {}} />
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: tokens.color.text.muted }]}>
            Segmented Control & Hardware Toggle
          </Text>
          <SegmentedControl
            options={[
              { value: 'week', label: '7D' },
              { value: 'month', label: '30D' },
              { value: 'all', label: 'All' },
            ]}
            value={tab}
            onChange={setTab}
          />
          <View
            style={[
              styles.rowCard,
              {
                backgroundColor: tokens.color.bg.card,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.card,
              },
            ]}
          >
            <Text style={{ color: tokens.color.text.primary, fontSize: tokens.typography.size.meta }}>
              Auto-start rest timer
            </Text>
            <HardwareToggle
              value={toggleVal}
              onValueChange={setToggleVal}
              accessibilityLabel="Toggle auto-start rest timer"
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: tokens.color.text.muted }]}>
            StatStrip & ChartLowData
          </Text>
          <StatStrip
            items={[
              { id: 'streak', label: 'Streak', value: '4 wk', subLabel: '3/3/wk' },
              { id: 'week', label: 'This week', value: '2/3', progressFraction: 2 / 3 },
              { id: 'load', label: '7d load', value: '8,420', subLabel: '+6%', accent: true },
            ]}
          />
          <ChartLowData title="Estimated 1RM" currentCount={2} minRequired={4} unitHint="kg">
            <View />
          </ChartLowData>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: tokens.color.text.muted }]}>
            Interactive Surfaces
          </Text>
          <Button
            label="Open SheetScaffold"
            tier="secondary"
            fullWidth
            onPress={() => setSheetOpen(true)}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: tokens.color.text.muted }]}>
            Sample Anatomy Map (Preview Data Only)
          </Text>
          <MuscleHeatmap
            title="Sample Weekly Volume Map"
            subtitle="Preview specimen for visual sign-off"
            muscleSets={{
              chest: 12,
              shoulders: 10,
              triceps: 8,
              back: 14,
              biceps: 6,
              quads: 12,
              hamstrings: 8,
              glutes: 8,
              calves: 6,
              core: 4,
            }}
            initialMode="volume"
          />
        </View>
      </ScrollView>

      <SheetScaffold
        visible={sheetOpen}
        title="Opaque SheetScaffold"
        subtitle="Zero bleed-through during translateY"
        onClose={() => setSheetOpen(false)}
        footer={
          <Button label="Done" tier="primary" fullWidth onPress={() => setSheetOpen(false)} />
        }
      >
        <Text style={{ color: tokens.color.text.secondary, fontSize: tokens.typography.size.meta }}>
          Drag down on the header handle with velocity or tap the scrim to dismiss smoothly.
        </Text>
      </SheetScaffold>
    </SafeAreaView>
  );
}

export default ComponentGalleryScreen;

const styles = StyleSheet.create({
  safe: { flex: 1 },
  emptyDev: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { padding: 16, gap: 20, paddingBottom: 40 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h1: { fontSize: 24, fontWeight: '700' },
  section: { gap: 10 },
  sectionTitle: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  rowCard: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
