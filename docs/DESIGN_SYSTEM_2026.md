# HAKI — 2026 Master Design System & UI/UX Specification

> **Status:** LOCKED CANONICAL REFERENCE (Passes 1–4 & Future UI Work)  
> **Scope:** Pure offline-first Android strength training logger (React Native New Architecture, Expo, Reanimated 4.8, React Native Skia, Gesture Handler 3, `TrueSheet`).  
> **Agent Enforcement Rule:** Never deviate from the tokens, layout budgets, border discipline, typography scale, or Android guardrails defined in this document. Never introduce raw hex values, inline unit formatting, or unapproved visual patterns outside `src/theme/` and `src/domain/formatters/`.

---

## 1. Product Identity & Design Constitution

- **Design Archetype:** **The Industrial Precision Instrument** — think Dieter Rams (Braun), Teenage Engineering, Leica, Linear, and Apple Watch Ultra craft. Every pixel must have a mechanical or ergonomic reason to exist.
- **Character:** Calm, exact, matte, tactile. Engineered for sweaty hands, one-handed thumb operation, and instant legibility under harsh gym overhead lighting.
- **Scope Boundary:** Serious strength training ONLY. **Zero** nutrition, calories, steps, social feeds, streak flames, XP, avatars, mascots, confetti, or gamification.
- **Unifying Visual Signatures:**
  1. **The Datum Rail:** A `2.5 dp` vertical Ember index bar connecting the active set, its previous performance (`PREV`), and progression delta directly inside the workout ledger.
  2. **The Vernier System:** Calibrated millimeter-scale tick geometry uniting notched per-set muscle gauges (`Today`), the scrubbable rest filament (`CustomKeypad`), 120 Hz inertial scrubbers (`Log Weigh-In` & `Finish`), and chart/poster registration ticks.
  3. **The Live Plate Strip:** A real-time, proportional end-on loaded barbell sleeve diagram inside the keypad context strip (and 4:5 poster footer) showing exact plates per side for barbell movements.

---

## 2. Color System & Iron Ledger (Option 02) Surface Architecture

Depth is engineered through **warm tonal surface steps**, **vertical forged lighting gradients** (`<ForgedSurface>`), and **top-edge specular light catches**—never through gray perimeter borders.

- **Dark Mode ("Warm Forged Graphite"):** `#100F0E` warm graphite canvas with milled `#1D1B18 → #161412` card gradients, `#272420 → #1D1B18` raised keycap gradients, `#F6F2EA` bone ink, and `#EF6C2F` forged copper-ember CTAs (`#F77C42 → #DC5A1E`).
- **Light Mode ("Warm Mineral Paper"):** `#F3EFE6` archival warm mineral paper engineered independently for daylight/gym contrast—**never** an inverted dark theme—with `#FDFBF7 → #F7F3EB` cards, `#181613` ink, and `#B84210` deep forged ember (`#CF4F18 → #A93B0B`).

### 2.1 Canonical Iron Ledger Tokens

| Token | Dark Value | Light Value | Min Contrast & Usage |
|---|---|---|---|
| `bg.canvas` | `#100F0E` | `#F3EFE6` | Base viewport plane, borderless ledgers |
| `bg.well` | `#090807` | `#E6E0D4` | Recessed keypad chassis, 7-day cadence bed, active input slot, chart plot bed |
| `bg.dock` | `#141311` | `#FAF7F0` | Flush `70 dp + safe inset` bottom dock |
| `bg.surface1` | `#1D1B18 → #161412` (`#191714`) | `#FDFBF7 → #F7F3EB` (`#FAF7F0`) | Hero module, 2×2 muscle tiles, Anatomy Atlas, `TrueSheet` body |
| `bg.surface2` | `#272420 → #1D1B18` (`#23201C`) | `#FFFFFF → #F5F0E6` (`#FFFFFF`) | Machined keycaps, raised controls, corner Front/Back flip, selected calendar reticle |
| `border.hairline` | `rgba(245, 240, 230, 0.09)` | `rgba(28, 24, 18, 0.11)` | `0.75 dp` decorative row/column dividers only (never card outlines) |
| `border.control` | `#5C564E` | `#8A8275` | Structural boundary where an edge is the sole affordance (unchecked rings, axes) |
| `specular.top` | `rgba(255, 247, 235, 0.08)` | `rgba(255, 255, 255, 0.95)` | `1 px` top specular light catch on forged surfaces & keycaps |
| `text.primary` | `#F6F2EA` | `#181613` | `>= 15:1` — Titles, logged numerals, primary labels |
| `text.secondary` | `#B5AEA2` | `#575148` | `>= 6.8:1` — Subheads, units, timestamps, axis values |
| `text.muted` | `#8A8377` | `#6E675D` | `>= 4.6:1` — Ghost `PREV` values, placeholders, metadata (never dimmer) |
| `accent.ember` | `#EF6C2F` | `#B84210` | `>= 4.8:1` — Active text, LED pip, `3 dp` Datum Rail, chart active dot |
| `accent.emberFill` | `#F77C42 → #DC5A1E` (`#EF6C2F`) | `#CF4F18 → #A93B0B` (`#B84210`) | Forged copper-ember primary action CTA ONLY |
| `accent.onEmber` | `#120B07` | `#FFFFFF` | `>= 5.5:1` — Ink/icon inside `accent.emberFill` |
| `accent.emberTint` | `rgba(239, 108, 47, 0.15)` | `rgba(184, 66, 16, 0.11)` | Active row wash, soft status pill, paused indicator |
| `semantic.danger` | `#EF4444` | `#B91C1C` | Destructive confirmation only (Discard, swipe-delete) |
| `heat.level0..4` | `#221F1C → #4D2C1C → #87431F → #C45922 → #EF6C2F` | `#E2DCD0 → #ECD1BE → #DF9F79 → #C96832 → #B84210` | 5-step warm copper anatomy ramp (body stroke `rgba(246,242,234,0.22)` / `rgba(24,22,19,0.26)`) |

### 2.2 The Ember Law (Strict Signal Discipline)
- Ember appears in **at most 3 places** on any viewport: (1) active focus/Datum Rail, (2) the single primary CTA (`LOG SET` / `Start` / `Save Session`), and (3) active-session/PR LED indicators.
- If a fourth element asks for Ember, demote it to `text.primary` or `bg.surface2`.
- **Ban full-width white CTA pills** on dark surfaces. Primary CTAs use machined `accent.emberFill`; secondary actions use `bg.surface2` or borderless text keys.

---

## 3. Containment Hierarchy, Geometry & Android Rendering Rules

### 3.1 The 4-Tier Containment Rule (Eliminate >= 75% of Borders)
Default state is **borderless**. Earn visual grouping strictly in this order:
1. **Tier 0 — Whitespace (`24–32 dp` vertical rhythm):** Separates major sections (`Today` telemetry → muscle gauges; distinct exercises in the logger). Zero cards, zero boxes.
2. **Tier 1 — Hairline Rules (`0.75 dp` `border.hairline`):** Separates dense peer rows inside a ledger (set rows inset `16 dp` start, 3-column telemetry vertical dividers, utility rows). Never wraps all 4 sides of an item.
3. **Tier 2 — Tonal Surface + Machined Elevation (Zero Perimeter Border):** Used sparingly (max 1–2 per screen: Hero Readiness Card, Bottom Dock, `TrueSheet`, keycaps). Affordance comes from stepping `bg.canvas` → `bg.surface1`/`bg.surface2` plus native `boxShadow`.
4. **Tier 3 — Recessed Well (`bg.well` + Inset Shadow):** Used for keypad beds, the single active input slot, segmented troughs, and chart plot beds.

### 3.2 Native `boxShadow` Tokens (React Native New Architecture, Android 10+)
Never use legacy Android `elevation` (causes muddy elevation rings). Use typed RN `BoxShadowValue[]` arrays:

```ts
// Dark — Tier 2 Raised Surface / Keycap
export const SHADOW_SURFACE_DARK = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,255,255,0.08)' },
  { offsetX: 0, offsetY: 1, blurRadius: 2, color: 'rgba(0,0,0,0.45)' },
  { offsetX: 0, offsetY: 8, blurRadius: 18, spreadDistance: -4, color: 'rgba(0,0,0,0.48)' },
];

// Light — Tier 2 Raised Surface / Keycap
export const SHADOW_SURFACE_LIGHT = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,255,255,0.88)' },
  { offsetX: 0, offsetY: 1, blurRadius: 2, color: 'rgba(21,21,23,0.10)' },
  { offsetX: 0, offsetY: 6, blurRadius: 16, spreadDistance: -4, color: 'rgba(21,21,23,0.07)' },
];

// Dark — Tier 3 Recessed Well
export const SHADOW_WELL_DARK = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 3, color: 'rgba(0,0,0,0.65)' },
  { offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,255,255,0.04)' },
];

// Light — Tier 3 Recessed Well
export const SHADOW_WELL_LIGHT = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 3, color: 'rgba(21,21,23,0.12)' },
  { offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,255,255,0.75)' },
];
```

### 3.3 Corner Geometry & Android Platform Guardrails
- **Grid:** `8 dp` primary layout grid, `4 dp` sub-grid. Logical horizontal properties ONLY (`marginStart`, `paddingEnd` — never `marginLeft`/`paddingRight`).
- **Concentric Radii:** `R_inner = Math.max(6, R_outer - padding)`.
  - `TrueSheet` top corners: `24 dp`
  - Hero / primary surface: `20 dp` (inner buttons/wells with `12–16 dp` padding: `8–10 dp`)
  - Keycaps & compact controls: `10–12 dp`
  - Ledger rows: `0 dp` (full-bleed or clean horizontal inset)
- **Android `borderCurve` Caveat:** React Native `borderCurve: 'continuous'` is iOS-only. Do **not** rely on it for Android aesthetics; rely on disciplined concentric `borderRadius` (or Skia paths for signature surfaces).
- **Android `TrueSheet` Touch Guardrail (CRITICAL P0):** `TrueSheet` mounts inside a separate native Android `BottomSheetDialog` window outside the root `<GestureHandlerRootView>`. Therefore:
  - Always wrap `TrueSheet` content/footer inside `<GestureHandlerRootView style={{ flexGrow: 1 }}>`.
  - Build `Button` on React Native `Pressable` (with `>= 48×48 dp` effective hit target via `hitSlop` + Reanimated scale/tone feedback), NOT RNGH `Touchable`, so taps inside native sheets never drop.
- **Safe Area & Font-Scale Guardrails:**
  - Use synchronous initial safe-area insets (`useSafeAreaInsets` + `initialWindowMetrics` fallback) on full-screen routes (especially `app/workout/[id].tsx`) so headers never flash over the Android status bar on mount.
  - Never animate to hardcoded pixel heights on text containers; allow `200%` OS font scaling on all ledgers, titles, and sheets. Cap ONLY fixed-height keypad keys and bottom tab labels with `maxFontSizeMultiplier={1.25}`.
- **Dev Artifacts:** Never show `"Open dev component gallery"` in normal views (gate strictly behind an explicit debug toggle in Settings). Delete any floating Settings gear FAB globally.

---

## 4. Typography & Iconography

### 4.1 Type Pairing
- **UI & Headings:** `Inter Variable` (bundled sans font, `wght` 400–650, `opsz`, crisp `550` emphasis via `fontVariationSettings` where supported).
- **All Numerals & Telemetry:** `JetBrains Mono` with `fontVariant: ['tabular-nums']` strictly for weights, reps, RIR, timers, tonnage, set counts, calendar numerals, and chart axes.
- **Android Alignment:** Apply `includeFontPadding: false` on Android text primitives for crisp optical centering.

### 4.2 Canonical Type Scale (`100%` System Font Scale)

| Role | Family | Size / Line-Height (sp) | Weight | Tracking | Rules |
|---|---|---|---|---|---|
| `num.display` | Mono | `42 / 46` | `600` | `-0.03em` | Hero weigh-in, Finish tonnage, Session Complete |
| `num.telemetry` | Mono | `28 / 32` | `600` | `-0.02em` | `Today` telemetry (`0 wk`, `0/3`, `0 kg`), chart scrub readout |
| `num.cell` | Mono | `18 / 22` | `600` | `-0.01em` | Set ledger `KG` / `REPS`, keypad digits (`22 / 26`) |
| `num.micro` | Mono | `13 / 16` | `500` | `0` | Header stats (`10/16 · 2,900 kg`), `PREV` ghost, `0/8` counters, axes (`11 sp`) |
| `title.screen` | Sans | `26 / 32` | `600` | `-0.02em` | Top screen headers (`Today`, `Train`, `History`) |
| `title.exercise` | Sans | `17 / 22` | `600` | `-0.01em` | **ZERO TRUNCATION:** always wraps cleanly up to 2 lines (`numberOfLines={2}`, no ellipsis cutoffs) |
| `body.ui` | Sans | `15 / 21` | `450` | `0` | Muscle names, sheet copy, utility rows |
| `label.micro` | Sans (CAPS) | `11 / 14` | `600` | `+0.08em` | `STREAK`, `7D LOAD`, `SET`, `PREV`, `KG`, `REPS`, `RIR` (`text.muted`) |

### 4.3 Monoline Iconography (`src/ui/icons/HakiIcons.tsx`)
- **Geometry:** `24×24 dp` grid, `1.75 px` stroke weight, crisp geometric joins (subtle `1.5 px` bevels, no bubbly cartoons). No fills except completed checkmarks and LED pips.
- **Touch Target:** Every icon-only button sits inside a minimum `48×48 dp` hit area (`hitSlop` + `pressRetentionOffset`).
- **Text-to-Icon Rule:** Replace bulky text chrome with icons for `Pause / Play`, `Settings`, `Scale (Body)`, `Skip Rest`, `Collapse Keypad`, `More (⋯)`, `Back`, and nav tabs. **Always keep explicit text** for high-consequence actions: `Finish`, `Save Session`, `Discard`.

---

## 5. Screen Blueprint 1 — Navigation Shell, `Today` & `Train`

### 5.1 Flush Hardware Bottom Dock (`app/(tabs)/_layout.tsx`)
- **Geometry:** Full-bleed `bg.surface1` strip at bottom, `60 dp + bottom safe-area inset`. Zero side/bottom borders; single `0.75 dp` `border.hairline` top edge.
- **3 Equal Slots (`Today | Train | History`):** Each `>= 48 dp` tall with `20 dp` monoline icon above `10.5 sp` label (`maxFontSizeMultiplier={1.25}`).
- **Active Tab:** Icon & label switch to `text.primary` + a crisp **`16×2 dp` `accent.ember` Hardware LED Bar** flush against the top inner edge of the active slot. **Zero gray pill boxes.**
- **Live Active-Session Morph (Center `Train` Slot):**
  - *Idle:* Barbell icon + `Train` label.
  - *Active / Paused:* Replaces content inside the **same fixed-width slot** (zero layout shift) with a Recessed Capsule (`bg.well`, radius `12`, height `40 dp`, paddingHorizontal `12 dp`): `6 dp` solid `accent.ember` LED pip (hollow `1.5 px` ring when paused; no tacky halo) + `14 sp` mono elapsed clock (`01:22`). Tapping jumps directly to the active workout logger.

### 5.2 `Today` (`app/(tabs)/today.tsx`) — Max 2 Focal Points
Horizontal margin `20 dp`, vertical section rhythm `28 dp`.
1. **Clean Top Header (`52 dp`):** Left = uppercase mono date (`SAT · DEC 5`, `11 sp` `text.muted`) over `Today` (`26 sp`). Right = two `48×48 dp` icon buttons (`Scale` → Body/Weigh-in, `Settings` → Settings).
2. **Focal Point 1 — Hero Readiness Module (`bg.surface1`, radius `20`, padding `18 dp`, Tier 2 `boxShadow`, zero border):**
   - Meta line: `● IN PROGRESS · 01:22` (Ember) or `NEXT UP · FULL BODY` (`text.muted`) left; `10 / 16 SETS` (`12 sp` mono) right.
   - Workout title (`22 sp` 600, wraps cleanly) + compact summary (`7 lifts · 16 sets`).
   - `3 dp` segmented `bg.well` / `accent.ember` progress hairline when a session is active.
   - Single full-width machined button (`50 dp`, radius `10`): `Resume Full Body A` (`accent.emberFill`) when active, or `Start Full Body A` when idle.
3. **Borderless Telemetry Strip (flat on `bg.canvas`, zero card box):**
   - 3 equal columns (`STREAK`, `THIS WEEK`, `7D LOAD`) separated by `0.75 dp` vertical `border.hairline` dividers (`44 dp` tall).
   - `28 sp` mono values (`text.primary`) + inline `13 sp` muted units (`wk`, `kg`) + `11 sp` uppercase labels.
   - `THIS WEEK` displays a 3-notch weekly tick row beneath `0/3` (filled notches Ember). Zero flame icons.
4. **Focal Point 2 — Tactile Weekly Muscle Targets (flat on `bg.canvas`, zero card box):**
   - Header: `WEEKLY MUSCLE TARGETS` (`11 sp` uppercase) left; `Stats ›` (`13 sp`, `48 dp` hitSlop) right.
   - Rows (`44 dp`, tappable → Muscle stats):
     - Start (`104 dp`, wraps above gauge at `200%` scale): Muscle name (`14 sp` `text.primary`).
     - Center (`flex: 1`): **Notched Vernier Set Gauge** (`10 dp` tall) — 1 discrete machined notch per weekly target set (`2 dp` gap, `2 dp` radius). Unfilled = `bg.well`; completed = `text.primary`; over-target = `accent.ember`. *(Honesty rule: if weekly targets are unconfigured, render raw logged set count cleanly with a `Set targets` link — never invent fake targets.)*
     - End (`44 dp` right-aligned): `0/8` mono (`text.secondary`, `accent.ember` when complete).
5. **Body Weight Row:** Collapse empty/latest weight into a single quiet borderless hairline row (`Body weight` · `72.4 kg` or `Not logged` · `Log ›`).

### 5.3 `Train` (`app/(tabs)/train.tsx`)
- **Zero Duplicate CTAs:** When a session is active, show a single `Resume <Workout>` CTA in the top Hero module. On the matching template row below, remove the duplicate `Continue` button and show only a quiet `ACTIVE` hairline badge.
- **Zero Truncated Utility Pills:** Delete the cramped `Weekly s... | Exercises | PRs` bordered trio. Replace with a borderless hairline-separated list (`52 dp` full-width rows: `Weekly Split`, `Exercise Library`, `Personal Records`, each with a left monoline icon, right-aligned live count, and chevron).

---

## 6. Screen Blueprint 2 — Active Workout Logger & Machined `CustomKeypad`

This is HAKI's highest-priority surface. Every vertical dp is budgeted so **4–5+ set rows remain visible** above the open keypad on a `360–412 dp` Android phone.

### 6.1 Uncluttered Active-Session Header (`60 dp` + `2 dp` Progress Hairline)
- **Start (`48×48 dp`):** Back chevron `<`.
- **Center (`flex: 1`):**
  - Line 1: `Full Body A` (`16 sp` 600 `text.primary`).
  - Line 2 (`marginTop: 2`): `● 01:22 · 10/16 · 2,900 kg` (`>= 13 sp` JetBrains Mono — Ember pip, `text.primary` clock, `text.secondary` stats; wraps cleanly at `200%` font scale instead of shrinking).
- **End (`gap: 8 dp`):**
  - `Pause / Play`: Icon-only (`44×40 dp`, `48 dp` hitSlop, `bg.surface1`, radius `10`; turns `accent.emberTint` + Ember icon when paused).
  - `Finish`: Explicit readable text (`height: 40 dp`, `paddingHorizontal: 14`, `48 dp` hitSlop, `bg.surface2`, `text.primary`, radius `10` — **never Ember**, keeping `✓ LOG` as the sole Ember action).
- **Bottom Edge:** Full-width `2 dp` `accent.ember` session progress hairline (`completedSets / totalSets`).

### 6.2 Borderless Ledger Set Table + The Datum Rail
Delete all per-exercise bordered cards and all per-cell bordered rectangles. Exercises sit directly on `bg.canvas` separated by `24 dp` vertical gaps + a top `0.75 dp` `border.hairline`.

- **Exercise Header:** Unwrapped exercise name (`17 sp` 600, max 2 lines, zero ellipsis) + right-aligned plain mono target (`8–12`, no pill box) + `48×48 dp` `⋯` button. Completed (`Done`) exercises initialize **collapsed** on reopen.
- **Fixed Column Grid (`paddingHorizontal: 16 dp`):** `SET (32 dp) | PREV (78 dp) | KG (flex) | REPS (flex) | RIR (38 dp) | DONE (48 dp)`.
- **Row States (`52 dp` min height, `0.75 dp` `border.hairline` inset `16 dp` start):**
  - **Future / Unlogged:** Ghost prefill values in `text.muted` (60% opacity); `PREV` displays `50 × 9` mono `text.muted` (tapping copies into `KG`/`REPS`); if progression is due, show a subtle `↑` micro-glyph beside `PREV`. Unchecked `DONE` ring uses `2 px` `border.control` (`26 dp` visual inside `48 dp` tap zone).
  - **Focused Row (The Datum Rail):** Full-bleed `bg.surface1` tint + a **`2.5 dp` vertical `accent.ember` Datum Rail** anchored on the far start edge. Only the single active cell (`KG` or `REPS`) drops into a recessed `bg.well` slot (radius `8`, height `38 dp`) with a **`2 dp` `accent.ember` bottom laser rule** (zero 4-sided box).
  - **Completed Row:** Ink snaps to `text.primary` 600; row tint clears (or ultra-subtle `3%` wash); `DONE` displays a clean filled Ember check (`24 dp`).
  - **Auto-Advance Discipline:** Logging any unlogged set deterministically advances focus to the next unlogged set in that exercise. Logging the final working set collapses the completed card (`Done`) and advances to the next unlogged exercise's first set (or dismisses `CustomKeypad` if all sets are complete).
  - **Validation (`0 px` shift):** Invalid entry (`0 kg`) shows a dashed underline + message inside a fixed reserved slot—never bounces the ledger or blocks keypad keys.
  - **Swipe-to-Delete:** Gesture Handler 3 horizontal swipe (`72 dp` threshold) reveals matte `semantic.danger` trash well.
  - **Footer:** Full-width borderless `+ Add set` row (`48 dp` height).

### 6.3 Compact Machined `CustomKeypad` (`282 dp` Exact Height Budget)
Docked flush to the bottom inside a recessed `bg.well` chassis (`paddingBottom: safeBottomInset`).

*Viewport Proof (`360 × 780 dp` phone):* `780 − 36 (status) − 62 (header) − 70 (exercise + col headers) − 282 (keypad) − 16 (gesture inset) = 314 dp` → **5+ full `52 dp` rows visible at all times**.

| Band | Height (dp) | Contents & Behaviour |
|---|---|---|
| **0. Rest Filament** | `2` | Full-bleed Skia/Reanimated `accent.ember` bar draining left-to-right with `15s` tick notches. Horizontal thumb scrub across the strip adjusts rest in `±15s` mechanical detents. |
| **1. Dual Context Strip** | `36` | Default: live Rest countdown (`● 01:30` mono + `-15` / `+15` + `SkipForward` icon) + `ChevronDown` dismiss (`48 dp` hitSlop). **Barbell Plate Strip Mode:** When `KG` is focused on a barbell lift, displays the `24 dp` **Live Plate Strip** (proportional end-on sleeve showing `20 + 10 + 2.5 / side` computed from bar weight + plate inventory; changed plates from `PREV` flash Ember for `400 ms`; tap badge to toggle with Rest timer; hidden on machines/dumbbells). |
| **2. Direct RIR Bar** | `38` | `RIR` micro-label + 5 flush segments (`—`, `0`, `1`, `2`, `3+`) inside a recessed trough (`30 dp` visual, `48 dp` hitSlop). Active segment elevates to `bg.surface2` with `accent.ember` numeral. Auto-collapses into Band 1 only on tiny screens (`< 720 dp` height). |
| **3. Machined Key Grid** | `206` | `paddingHorizontal: 8`, `paddingVertical: 6`, `4 rows × 45 dp + 3 × 4 dp gaps`. Keys use `bg.surface2` + Tier 2 `boxShadow` specular top + `10 dp` radius (**zero key borders**). |

**4-Column Key Layout (`maxFontSizeMultiplier={1.15}` on split keys):**
- **Cols 1–3 (`flex: 1` each):** `1 2 3` / `4 5 6` / `7 8 9` / `. 0 ⌫`
- **Col 4 (`116 dp` Right-Hand Thumb Rail):**
  - Row 1 (`45 dp`): Split pair `−2.5 | +2.5` (switches to `−1 | +1` when `REPS` is focused)
  - Row 2 (`45 dp`): Split pair `−.25 | +.25` for micro-loading (switches to full-width `Copy Prev` when `REPS` is focused)
  - Rows 3–4 (`94 dp` double-height `accent.emberFill` anchor): `✓ LOG` (`15 sp` 600) stacked over `SET 2` (`10 sp` mono)

---

## 7. Screen Blueprint 3 — `History`, `Calendar`, Skia Charts & Anatomical Heatmap

### 7.1 `History` Ledger & `Calendar` (`app/(tabs)/history.tsx`)
- **Workouts:** Full-width borderless search input (`bg.well`), header Recap icon, accurate monthly headers ABOVE `Latest` (including `Latest` via `getMonthlyTotals()`), clean hairline-separated rows (`10 sets · 35 min`, zero orphan middots), `FlashList v2`.
- **Calendar:** 7-column grid, `44–48 dp` cells, `14 sp` mono numerals, zero gridlines.
  - **Fixed `8 dp` Marker Row (below numeral, zero jump):**
    - `Workout`: `4.5 dp` solid `accent.ember` circle
    - `PR`: `5.5 dp` rotated square diamond `◆` (`text.primary` Dark / `#B83E0A` Light)
    - `Weigh-in`: `7 × 1.5 dp` horizontal bar (`text.secondary`)
  - **Today:** `14 dp` `border.control` underline beneath numeral.
  - **Selected Day (Zero Solid White Pills):** `bg.surface2` rounded square (`38×38 dp`, radius `10`) with `1.5 px` `accent.ember` reticle stroke—markers remain legible inside.

### 7.2 Studio-Grade Anatomical Muscle Heatmap (`src/graphics/anatomy/`)
**Delete all boxy rectangle / stick-figure placeholders.** Render real orthographic medical-atlas vector paths via React Native Skia (`Skia.Path.MakeFromSVGString`), guarded by `Skia.gpu.isAvailable` with crisp SVG fallback.
- **14 Interactive Anatomical Muscle Regions:**
  - *Front:* Chest (`pectoralis`), Front Delts, Biceps, Forearms, Abs/Obliques, Quads.
  - *Back:* Traps, Rear Delts, Lats/Upper Back, Triceps, Lower Back, Glutes, Hamstrings, Calves.
- **Viewport Layout:** `Front | Back` `48 dp` segmented toggle on `< 420 dp` phones (guarantees thumb-friendly tap targets with `12 dp` hit tolerance); auto side-by-side on `>= 420 dp` / foldables.
- **Line Craft:** `1.25 dp` outer body silhouette (`rgba(255,255,255,0.18)` Dark / `rgba(21,21,23,0.24)` Light), `0.75 dp` internal muscle boundaries, optional `0.5 dp` subtle atlas hatching (`14%` opacity). Simplified head/hands/feet (no face/fingers). **Zero neon glow, zero 3D shading.**
- **5-Step Perceptually Uniform OKLCH Ember Ramp (Matte Solid Fills):**

| Level | Target Ratio | Dark Hex | Light Hex |
|---|---|---|---|
| `0` (Inactive) | `0%` | `#1B1B21` (`bg.surface2`) | `#DFDCD4` (`bg.well`) |
| `1` (Low) | `1–25%` | `#3D2418` | `#EBD0BE` |
| `2` (Mid-Low) | `26–50%` | `#743817` | `#DFA079` |
| `3` (Mid-High) | `51–75%` | `#B54F12` | `#CE682D` |
| `4` (Target Met+) | `76–100%+` | `#F97316` | `#B83E0A` |

- **Tap Focus (`0 px` Layout Shift):** Fixed `48 dp` telemetry strip above the diagram (`ALL MUSCLES · 24 SETS · 30D` idle; tapping Chest locks a `1.5 dp` `text.primary`/`accent.ember` stroke around Chest, dims other muscles to `50%`, and updates the strip in place: `CHEST · 6 / 8 SETS · LAST 2D AGO`).

### 7.3 Precision Skia Charts (`src/graphics/charts/`)
- **Aesthetic:** Bare `bg.canvas` or recessed `bg.well` plot (no extra card wrapper). Strictly 3–4 horizontal `0.75 dp` hairlines (`border.hairline` at `60%` opacity), right-aligned `11 sp` mono Y-axis ticks (`>= text.muted`), crisp `2 dp` bare data line (`text.primary` or `accent.ember`) with a single `6 dp` Ember LED dot on the latest point. **Zero gradient area fill, zero glow.**
- **Gesture-Locked Scrubbing (`0 px` Layout Shift):**
  - Permanent `48 dp` top readout strip (Date caption left + `24 sp` mono value right; idle shows latest value; scrub replaces in place).
  - Engage via Gesture Handler 3 `Gesture.Pan().activateAfterLongPress(180)` with vertical fail offset so page scrolling and sheet dismissal are never hijacked. Crosshair = `1 px` `text.secondary` vertical line + `8 dp` knockout ring + `CLOCK_TICK` haptic on point snap.
- **Low-Data Guardrail (`< ChartLowData />`):** Subtle dashed axis frame + concise caption inside the plot bed (no giant bordered empty-state box).

---

## 8. Screen Blueprint 4 — Native Sheets (`TrueSheet`) & `1080 px` Share Posters

### 8.1 Continuous `Finish → Session Saved → Share` Sheet
One single mounted `TrueSheet` instance (`bg.surface1`, `24 dp` top corners, `36×4 dp` recessed drag handle). Swaps internal stages via `180 ms` cross-fade + smooth height transition so **0 frames of `Today` ever flash between steps**.
- **Stage 1 — Review & Lock:**
  - Header: `Finish Session` + `Full Body A · Sat, Dec 5` (`12 sp` mono) + `X` (`48 dp`).
  - Borderless 3-column summary (`10 SETS | 2,900 KG | 57 MIN`) separated by vertical hairlines, pre-filled from the **real session clock** (never default to `1 min`).
  - **Tactile Duration Calibrator:** Horizontal `48 dp` **Skia Vernier Scrubber** (`1 min` minor ticks, `5 min` major ticks, stationary Ember center needle) + flanking `-5m / +5m` steppers. Tapping the numeric readout opens `CustomKeypad`—**never summon Gboard for duration**.
  - Short-session note (`< 10 min` only): Quiet `accent.emberTint` wash with `2 dp` left Ember bar, non-blocking caption (no scary full-orange alert box).
  - Collapsed one-line `+ Add session note` row (expands inline with `KeyboardStickyView`).
  - Bottom action bar (`52 dp`, `gap: 10 dp`): Left `30%` = recessed `Discard` (`bg.well`, `semantic.danger`, 2-tap confirm); Right `70%` = machined `Save Session` (`accent.emberFill`).
- **Stage 2 — Session Saved & Share (In-Place Morph):**
  - Confirmation header: `✓ Session Saved` (Ember) + compact PR rows (Ember LED dot + delta).
  - Live `220 dp` preview of the offscreen Skia poster + `4:5 Summary | 9:16 Selfie` hairline switcher directly below.
  - Bottom actions: `Share` (`accent.emberFill`, `flex: 1`) + `Save` icon key (`52×52 dp`, `bg.surface2`) + `Done` text key.

### 8.2 `Log Weigh-In` Sheet
- Centered `42 sp` mono hero value (`72.4` `text.primary` + `kg` `18 sp` `text.muted`), defaulting to last logged bodyweight.
- **120 Hz Skia Vernier Ruler (`64 dp` tall, full-bleed):** Inertial horizontal scrub at `0.1 kg` ticks (`1.0 kg` major / `0.5 kg` mid / `0.1 kg` minor) beneath a stationary `2 px` Ember needle with `CLOCK_TICK` haptics per tick. Tapping the hero numeral opens `CustomKeypad` (`0.1` step, no RIR strip)—zero Gboard.
- Fixed-height `16 dp` validation slot (`0 px` bounce on invalid input).
- Flush recessed `bg.well` 3-segment date selector (`Today | Yesterday | Pick`, active plate `bg.surface2`).
- Single bottom CTA: `Log 72.4 kg` (`accent.emberFill`, `52 dp`). Disabled state uses `bg.surface2` + `text.muted` (never a dimmed white pill).

### 8.3 Offscreen `1080 px` Skia Share Posters (`src/graphics/posters/`)
Load bundled `.ttf` assets explicitly into Skia Typeface/Paragraph and **always `.dispose()` native Skia surfaces/images inside `finally`** after encoding to prevent OOM on 4 GB devices.
- **`4:5` Swiss Technical Spec Sheet (`1080 × 1350 px`):**
  - Supports Dark Obsidian (`#09090B`) and Light Ceramic Stone (`#ECEAE4`) toggle. Subtle `16 px` vernier registration crosshairs at four `48 px` inset corners.
  - Header: `HAKI` tracked mono + date left; duration stamp right; workout title (`64 px` Inter 600).
  - Middle Split (`1.5 px` hairline): Left (`48%`) = Front+Back session anatomical heatmap in matte Ember ramp; Right (`52%`) = 3 monumental stacked tabular stats (`WORKING SETS`, `TONNAGE`, `NEW PRs` / `DURATION`).
  - Lower Manifest: 2-column hairline ledger of up to 6 lifts (`>= 28 px` font floor, unwrapped, `+N more` overflow badge).
  - Footer: Hairline + **Plate Strip** of the session's heaviest barbell lift + `HAKI // STRENGTH LOG`. Zero cheesy motivational taglines.
- **`9:16` Leica Frame Selfie Story Overlay (`1080 × 1920 px`):**
  - Top `65%` photo stays 100% untouched (respect Instagram/WhatsApp `250 px` top & `340 px` bottom safe zones).
  - Bottom `34%`: clean linear gradient scrim (`rgba(9,9,11,0)` → `rgba(9,9,11,0.84)`) — **zero frosted glass blur**.
  - Top-left micro-stamp (`X: 56, Y: 96`): `2 px` Ember vertical bar + `HAKI · 05 DEC` white mono with subtle optical drop shadow.
  - Bottom Editorial Block: Left (`72%`) = workout title + `SETS · TONNAGE · DURATION` + top 3 lifts (`>= 24 px`); Right (`28%`, bottom-aligned) = crisp transparent-background white-stroke + matte-Ember muscle silhouette.

---

## 9. Motion, Spring Physics & Android Haptic Choreography

**Hard Rules:** Critically damped springs (`overshootClamping: true` on hard edges). Budget `<= 260 ms`. Zero blocking animations. **No animated number count-ups.** Respect OS `reduceMotion` (swap springs for `80 ms` opacity fades). Use Reanimated 4.8 CSS Transitions for simple state swaps and UI-thread worklets for gestures.

| Interaction | Motion / Spring Spec | Android Haptic (`HapticFeedbackConstants`) |
|---|---|---|
| **1. Log a Set (`✓ LOG`)** | Keycap `scale: 0.96` (`60 ms`); row ink `0.55 → 1.0` (`120 ms`); Datum Rail sweeps to next row (`140 ms` `SPRING_SNAP`); check scales in (`120 ms`, `stiffness: 380, damping: 28`). | `CONFIRM` (fallback: medium `35 ms`) |
| **2. PR Moment** | Zero confetti/popups. `DONE` check flashes Ember + crisp `PR` tag slides (`translateX: -8 → 0`, `200 ms`) + single `1 px` Ember hairline traverse (`280 ms`). | Two-pulse waveform (`[0, 18, 45, 32]`) |
| **3. Keypad Detent & `±0.25`** | Press-down `60 ms` (`scale: 0.97`, specular dims `1.0 → 0.2`), release spring (`stiffness: 520, damping: 38, mass: 0.45`). Value ticks `4 dp` vertically on step. | `KEYBOARD_TAP` (digits) / `CLOCK_TICK` (steps & Vernier ticks) |
| **4. Rest Timer Complete** | Top `2 dp` filament pulses twice (`400 ms` cycle); readout snaps to `READY` in Ember for `1.5 s`. Never blocks input or opens a modal. | Distinct 3-pulse pocket buzz (`[0, 35, 65, 35, 65, 35]`) |
| **5. Sheet Step Morph** | Single `TrueSheet` height interpolates (`240 ms` critically damped); outgoing stage fades `90 ms`, incoming enters `160 ms` (`translateY: 10 → 0`). | `GESTURE_END` on snap / `CONFIRM` on save |

---

## 10. Ruthless Banned List (Never Ship Any of These)

1. **Outlined Box Soup:** Gray `1 px` boxes around every card, set cell (`KG`/`REPS`), keypad button, or nav tab.
2. **Giant Stacked White Pills & Floating Gear FABs:** Full-width white buttons on dark surfaces or floating circular buttons colliding with headers.
3. **Stick-Figure / Neon Sci-Fi Anatomy:** Crude geometric rectangles OR glowing holographic Iron-Man silhouettes.
4. **Frosted Glass Blur Soup & Area Chart Glows:** `BackdropFilter` blur over dense numbers or glowing gradient fills under line charts.
5. **Gamification & Fake Polish:** Flame icons, confetti, XP rings, `"PRECISION IN EVERY SET."` taglines, decorative axis-less sparklines, or ellipsis-truncated exercise/button names (`Weekly s...`).
6. **Legacy Recording Bugs:** Dead buttons inside `TrueSheet`, status-bar top flash on logger mount, `1 min` default finish duration with orange warning box, Gboard popping over `Finish` or `Log Weigh-In`, duplicate `Resume`/`Continue` buttons on `Train`, or `"Open dev component gallery"` leaking onto `Today`.

---

## 11. Implementation Verification Gate (Per Pass)

Before marking any UI/UX pass complete, verify:
- [ ] `npm run verify` passes (`tsc --noEmit`, `eslint` with a11y + React Compiler + token/formatter guardrails, full `vitest run`).
- [ ] Contrast test script confirms Dark Obsidian and Light Anodized Stone both clear `>= 4.5:1` text and `>= 3:1` controls/borders.
- [ ] Zero new native dependencies added during JS/TS UI passes (instant Metro live reload preserved).
- [ ] Physical Android check: `>= 48×48 dp` tap targets, `4+` set rows visible above `CustomKeypad`, `0 px` layout shift on chart scrub and validation errors, `TrueSheet` buttons fire reliably, and `200%` font scaling clips zero exercise names.
