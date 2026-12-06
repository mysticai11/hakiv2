# HAKI — Pure OLED Obsidian Design System

**Status:** Canonical frontend reference
**Scope:** Offline-first strength-training logger. Keep the product focused on lifting, recovery, body measurements, and training history. Do not add nutrition, calories, step tracking, social feeds, streak rewards, or gamification.

## 1. Color and surface tokens

`src/theme/tokens.ts` is the only source of application colors. Use semantic tokens in UI code; do not introduce inline color literals.

| Token | Dark: Pure OLED Obsidian | Light: Editorial Paper |
|---|---|---|
| `bg.canvas` | `#000000` | `#F6F5F1` |
| `bg.surface1` | `#121215` | `#FFFFFF` |
| `bg.surface2` | `#1C1C21` | `#ECEAE3` |
| `bg.well` | `#09090B` | `#E7E4DC` |
| `bg.dock` | `#0C0C0E` | `#FAF9F6` |
| `bg.sheet` | `#0E0E11` | `#FFFFFF` |
| `border.hairline` | `rgba(255,255,255,0.085)` | `rgba(18,18,20,0.10)` |
| `border.control` | `#3F3F46` | `#A19E95` |
| `text.primary` | `#F8F8FA` | `#121214` |
| `text.secondary` | `#A1A1AA` | `#52525B` |
| `text.muted` | `#82828C` | `#63636B` |
| `accent.ember` | `#FF5A1F` | `#C2410C` |
| `accent.onEmber` | `#09090B` | `#FFFFFF` |
| `accent.emberTint` | `rgba(255,90,31,0.13)` | `rgba(194,65,12,0.10)` |
| `accent.emberBorder` | `rgba(255,90,31,0.24)` | `rgba(194,65,12,0.24)` |
| Primary CTA | `#F8F8FA` / `#09090B` | `#121214` / `#FFFFFF` |

Primary, secondary, and muted text must maintain at least 4.5:1 contrast on canvas and card surfaces. Use the stronger `border.strong`/`border.selected` tokens for interactive boundaries requiring 3:1 contrast; `border.control` remains the specified subtle control color. Ember is reserved for live telemetry, active/focused indicators, RIR, recovery/volume data, and chart focal points. It must not become a full-row wash or a default large CTA.

The five anatomy levels are:

| Level | Dark | Light |
|---|---|---|
| 0 | `#1B1B20` | `#E2DFD7` |
| 1 | `#451C12` | `#F0CCB8` |
| 2 | `#852E16` | `#E39A74` |
| 3 | `#C74218` | `#CF632D` |
| 4 | `#FF5A1F` | `#C2410C` |

Dark anatomy silhouette stroke is `rgba(255,255,255,0.24)`; light is `rgba(18,18,20,0.26)`.

## 2. Material, geometry, and motion

- Cards are flat `bg.surface1`, with a crisp 1 dp `border.hairline`. Controls and input wells use `bg.surface2` and `bg.well`. No material gradients, noise layers, bevels, or drop shadows.
- Nest corners concentrically: outer deck/hero 22 dp; nested coach/chart card 14 dp; set strip 12 dp; stepper/check controls 8–10 dp. Maintain 12–16 dp inner padding.
- Primary action buttons are high-contrast, flat pills. Limit strong primary actions to one or two per viewport. Secondary actions stay neutral.
- Pressable cards and CTAs compress to `scale: 0.97` over 90 ms. Compact steppers and RIR controls use `scale: 0.93`. Honor reduced-motion settings and use layout transitions for expanding/collapsing workout decks.
- Use logical `Start`/`End` layout properties. Keep icon-only controls at least 48×48 dp including hit slop.
- Bundled fonts only: `HakiSans-Regular`, `HakiSans-Bold`, `JetBrainsMono-Regular`, and `JetBrainsMono-Bold`. On Android use `fontWeight: 'normal'` with the matching static font family. All numeric telemetry uses tabular numerals.

Typography:

| Role | Style |
|---|---|
| Screen title | HakiSans-Bold, 28 sp / 34 line height, tracking −0.7 |
| Deck/session title | HakiSans-Bold, 20–21 sp / 26 line height, tracking −0.4 |
| Section kicker/telemetry | JetBrainsMono-Regular, 10–10.5 sp, tracking +0.9, uppercase |
| Body, dates, subtitles, previous values, table headers | Regular sans or mono; reserve bold for clear hierarchy |
| Numeric values | Tabular numerals |

## 3. Workout logger

- Keep the logger useful with the keypad closed by default. Opening a weight or rep value, or the keypad control, presents the keypad; `Done` dismisses it.
- The header contains back, live session time, readiness, keypad, and a high-authority Finish action. The session header shows completed/total working sets, unit-aware volume, progress, and sequence controls.
- Each exercise is a flat, hairline-bordered deck with sequence/muscle metadata, confidence, a progression prescription, an editable sticky technique cue, and `Use these sets`. Applying a prescription fills only uncompleted working sets and does not mark them logged.
- Set rows are designed for a 360 dp viewport. Keep the previous value readable, give load and reps editable stepper pills, provide a compact RIR cycle and log control, and do not place a delete button inline. Swipe-left deletion retains undo.
- Previous values and entered loads must never ellipsize. Use a single-line fit-to-width treatment and verify long fractional values such as `121.25` and `1000.5` on a narrow device.
- Only the actively edited set gets an accent boundary. Do not flood focused rows with an accent background.
- While resting with the keypad closed, show the compact timer dock and its adjust/skip actions.
- Plate calculations must follow the selected unit and configured bar/inventory. Never display metric plates in pound mode.

## 4. Screen composition

### Today

Use a calm brand/date header, a readiness control, and one hero workout card with a single primary Start/Continue action. Follow it with compact two-column cards for weekly goal, live recovery, bodyweight, and readiness or seven-day tonnage. A 16-week workout consistency grid uses real local workout records and has an explicit first-session empty state. Do not repeat four volume-landmark cards on this screen; keep detailed landmarks in History/Stats.

### History and Stats

Use underlined Workouts, Calendar, and Stats tabs. Keep workout rows and calendar markers legible and border-light. Stats provides Overview, Muscles, and Lifts. Muscle summary text occupies its own full-width line above controls; show front and back anatomy together where space allows, with volume/recovery modes and readable progress rows. Lift details open the lift dossier.

### Body

Use the neutral canvas and flat cards. The weight projection uses actual weigh-ins, a smoothed trend, optional goal, and a realistic arrival window only when enough history exists. With insufficient data, use a compact chart low-data state. Keep the precision Vernier ruler in the weigh-in sheet.

### Remaining screens and share surfaces

Train, Split, Library, PRs, Settings, workout detail, finish, and share surfaces use the same palette, typography, and corner system. Preserve poster dimensions, accessibility, and explicit Skia resource disposal.

## 5. Scrolling, sheets, and platform hygiene

- Hide both scroll indicators on every `ScrollView`, `FlatList`, and `FlashList`. Hide browser scrollbars in Web preview without disabling scrolling.
- `SheetScaffold` uses `bg.sheet`, a 1 dp top hairline, and a centered 36×4 dp grabber (`rgba(255,255,255,0.20)` dark; `rgba(18,18,20,0.18)` light). Keep native sheet content inside `GestureHandlerRootView`; use React Native `Pressable` for reliable TrueSheet actions.
- Apply safe-area insets to top-level headers and bottom docks. The status bar follows the active theme.
- Keep all changes in JavaScript/TypeScript using installed dependencies. Do not add native packages or modify package manifests, Expo configuration, native modules, or generated Android projects for UI work.

## 6. Verification gate

Before calling a frontend pass complete:

1. `npm run verify` passes typecheck, lint, and the full Vitest suite.
2. Theme tests check exact palette values, WCAG AA text contrast, and interactive control contrast.
3. Focused layout tests cover narrow-width set values and kg/lb plate solutions.
4. Repository audits find no retired palette literals in application code, raw UI colors outside the theme module, or continuous border curves.
5. On-device visual assertions are reported only after they have actually been checked on a device. Source and unit tests do not substitute for Android runtime verification.
