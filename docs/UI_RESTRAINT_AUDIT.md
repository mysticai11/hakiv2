# HAKI UI Restraint Audit — Wave 1 (Full-App Anti-Slop & Restraint Analysis)

**Document Version:** 1.0.0  
**Branch:** `feat/ui-restraint-v5`  
**Base Commit:** `main`  
**Target Design Philosophy:** Braun x Leica x Teenage Engineering x Apple Watch Ultra — "Obsidian & Bone" Minimal Fitness Instrument.  
**Core Law:** Every single UI element must earn its place. Zero cards nested in cards, zero redundant descriptions, zero decorative gradients/glows, and strict typographic hierarchy.

---

## 1. Executive Summary & Top 10 Highest-Impact Clutter Items

An exhaustive manual and automated static audit was conducted across all 14 screens in `src/screens/` and 7 active modal sheets/cards in `src/components/`. 

The current interface suffers from "container proliferation" (generic AI-generated card syndrome), where nearly every chunk of information is wrapped in its own bordered, elevated, padded box, frequently nested 2 to 3 levels deep inside outer cards. Furthermore, industrial sci-fi labels (e.g., `CH.01 // ENERGY-BALANCE`), duplicate summary metrics, and redundant multi-line explanations under self-explanatory buttons waste screen space and increase visual cognitive fatigue.

### Top 10 Highest-Impact Clutter Targets for Wave 2 Flattening

1. **`TodayScreen.jsx` Macro & Pulse Container Nesting (Lines 422–559, 776–840):**  
   The primary `Energy & Fuel` card nests three distinct `well p-2.5` button boxes inside an outer card, followed by four separate floating micro-cards (`card p-3`) for Daily Burn, Weight, Steps, and Creatine.  
   *Flattening Plan:* Replace the 3 nested macro buttons and 4 floating cards with a single unified `StatStrip` and a clean `ListGroup` with hairline row dividers.

2. **`CoachScreen.jsx` Triple-Well Readiness Card (Lines 374–462):**  
   The `Coach Readiness & Plan 100/100` hero card nests three separate `well p-2 rounded-xl text-center` boxes (Workout Plan, Consistency, Results) directly underneath a large circular dial, accompanied by redundant text ("Why 100/100? See breakdown & improve →").  
   *Flattening Plan:* Flatten the nested wells into an integrated 3-column `StatStrip` with hairline separators, eliminating the second container border and redundant explanation link.

3. **`GymScreen.jsx` Workout Summary Sheet Nested Boxes (Lines 1699–1740, 1885–1930):**  
   The post-workout review modal renders a card with 3 nested `well` boxes for Time, Sets, and Volume, immediately followed by another nested card containing separate `well` blocks for each exercise and set.  
   *Flattening Plan:* Replace the summary boxes with a quiet, top `StatStrip` (Time | Sets | Volume) and convert the exercises into a dense, borderless `ListGroup` separated by 1px hairlines.

4. **`NutritionScreen.jsx` 5-Card Pre-Log Stack & Nested Meal Cards (Lines 255–420, 490–540):**  
   Before reaching logged foods, the user must scroll past an alert card, a 1-tap staples horizontal card rail, a calorie budget card with 3 nested `well` boxes, and social meal chip cards. Each meal section (Breakfast, Lunch, etc.) then renders an independent card with nested item wells.  
   *Flattening Plan:* Merge calorie metrics into a top typographic summary strip and transform meal slots into a single edge-to-edge `ListGroup` with subtle row dividers.

5. **`HistoryScreen.jsx` Nested Day Session Cards & Redundant Wells (Lines 672–1020, 1071–1340):**  
   Each date card in History nests multiple `well p-3 rounded-xl` boxes for session details, PR tags, food logs, and exercise rows.  
   *Flattening Plan:* Convert each date section into an unboxed chronological timeline with borderless `ListRow` items separated by `1px solid var(--line)`.

6. **`SettingsScreen.jsx` Verbose Paragraph Clutter & Nested Wells (Lines 997–1850):**  
   Every settings section wraps toggle controls in bulky cards and features 2–3 line descriptive paragraphs beneath self-explanatory labels (e.g., explaining what "Pro Mode" or "Sound Effects" do).  
   *Flattening Plan:* Convert settings categories into Apple-spec `ListGroup` menus with clean rows, right-aligned values/toggles, and zero redundant descriptive copy.

7. **`ProgressScreen.jsx` Redundant Metric Cards Below Charts (Lines 1648–1845):**  
   Displays floating mini-cards for "Current E1RM", "All-Time Best", and "Volume Load" directly below charts that already display these exact numbers, followed by nested `well` items for movement records.  
   *Flattening Plan:* Integrate metrics directly into a single `StatStrip` docked to the chart header, eliminating floating cards.

8. **`CustomProgramBuilderScreen.jsx` Multi-Tier Box-in-Box Layout (Lines 518–815):**  
   Split frequency, muscle volume targets, exercise cards, and per-set inputs are encapsulated in 5 separate stacked cards, each containing internal `well` keycaps and buttons.  
   *Flattening Plan:* Streamline into a single clean configuration list with inline stepper rows.

9. **`WeightScreen.jsx` Heavy Keycap Boxes & Recessed Wells (Lines 140–210):**  
   The weigh-in dial is trapped inside a `.hw-recessed-well` with four large floating `.hw-keycap` buttons (`w-14 h-14 bg-[var(--surface-2)]`), followed by individual `well` cards for each weigh-in log.  
   *Flattening Plan:* Unbox the weight keypad into a minimal typographic entry strip with a clean borderless history `ListGroup`.

10. **`AthleteDiagnosticsScreen.jsx` & `BodyMeasurementsScreen.jsx` Redundant Cards (Lines 34–80, 402–470):**  
    Small screens with only 2–3 data points wrap each item in full `.card.card-hero.card-dot-etch` monoliths with nested `well` metric rows.  
    *Flattening Plan:* Replace heavy hero cards with quiet typographic tables using `StatStrip` and `ListGroup`.

---

## 2. Cross-App Restraint Inventory & Metric Summary

| Screen / Component | Total Lines | Card Containers | Nested Wells / Boxes | Uppercase Strings | Banned Legacy Tokens | Priority Severity |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `TodayScreen.jsx` | 1,205 | 11 | 7 | 7 | 0 | **Critical** |
| `GymScreen.jsx` | 2,298 | 6 | 28 | 36 | 2 hardcoded (`#FF4D2D`) | **Critical** |
| `NutritionScreen.jsx` | 640 | 4 | 7 | 8 | 0 | **Critical** |
| `HistoryScreen.jsx` | 1,613 | 4 | 38 | 2 | 0 | **Critical** |
| `SettingsScreen.jsx` | 2,311 | 11 | 42 | 7 | 0 | **Critical** |
| `CoachScreen.jsx` | 780 | 8 | 14 | 11 | 0 | **High** |
| `ProgressScreen.jsx` | 2,422 | 21 | 18 | 61 | 1 hardcoded (`#FF4D2D`) | **High** |
| `CustomProgramBuilderScreen.jsx` | 844 | 7 | 18 | 11 | 0 | **High** |
| `CalendarScreen.jsx` | 850 | 4 | 5 | 17 | 1 hardcoded (`#FF4D2D`) | **High** |
| `WeightScreen.jsx` | 273 | 1 | 9 | 7 | Legacy classes (`hw-recessed-well`, `hw-keycap`) | **High** |
| `BodyMeasurementsScreen.jsx` | 504 | 3 | 7 | 5 | 1 hardcoded (`#FF4D2D`) | **Medium** |
| `SplitEditorScreen.jsx` | 487 | 2 | 0 | 4 | 0 | **Medium** |
| `AthleteDiagnosticsScreen.jsx` | 85 | 2 | 2 | 0 | 0 | **Medium** |
| `ExerciseDetailScreen.jsx` | 174 | 1 | 5 | 0 | 0 | **Medium** |
| `PastSessionDetailSheet.jsx` | 377 | 0 | 4 | 5 | 1 hardcoded (`#FF5A36`) | **Medium** |
| `AddExerciseSheet.jsx` | 229 | 0 | 8 | 0 | 0 | **Medium** |
| `FoodSearchSheet.jsx` | 597 | 0 | 1 | 13 | 1 hardcoded (`#FF4D2D`) | **Medium** |
| `OnboardingFlow.jsx` | 1,170 | 7 | 5 | 36 | 0 | **Medium** |
| `CardioMovementSheet.jsx` | 405 | 0 | 1 | 7 | 0 | **Low** |
| `CycleTelemetryCard.jsx` | 204 | 0 | 2 | 8 | 0 | **Low** |
| `CalorieRebalancerCard.jsx` | 109 | 0 | 2 | 4 | 0 | **Low** |

---

## 3. Screen-by-Screen & Component-by-Component Restraint Audit

### 3.1 `TodayScreen.jsx`
- **Severity:** **Critical**
- **Violation 1 (Lines 422–559):** Multi-level nested container. Inside the outer `FlagshipCard` (`variant="hero"`), three macro boxes are rendered as `.well.p-2.5` buttons (Lines 486, 503, 520).  
  *Remediation (Wave 2):* Remove outer card padding and replace the 3 nested `well` buttons with a native 3-column `StatStrip` using `--line` vertical hairlines.
- **Violation 2 (Lines 776–840, 885–970):** Four consecutive floating mini-cards for Daily Burn, Weight, Steps, and Creatine. They create a fragmented "bento box" look with excessive borders.  
  *Remediation (Wave 2):* Group these 4 metrics into an integrated `ListGroup` with hairline separators or a compact 4-cell `StatStrip`.
- **Violation 3 (Lines 424, 630):** Industrial faux-channel text (`CH.01 // ENERGY-BALANCE`, `CH.02 // TRAINING PROTOCOL`).  
  *Remediation (Wave 2):* Replace with clean, quiet semantic labels using `.section-heading` ("Energy Balance", "Today's Training").

### 3.2 `GymScreen.jsx`
- **Severity:** **Critical**
- **Violation 1 (Lines 1699–1735):** Workout Summary modal nests three `well p-2 rounded-xl` boxes inside a `card p-3 grid grid-cols-3` (Time, Sets, Volume).  
  *Remediation (Wave 2):* Replace the container-in-container structure with `StatStrip` and three `StatItem` components.
- **Violation 2 (Lines 1740–1930):** The logged movements section wraps the list in an outer card (`card p-3`) and then wraps every single movement in a `.well.p-3.rounded-2xl` box (Line 1885).  
  *Remediation (Wave 2):* Flatten to an edge-to-edge `ListGroup`. Each exercise becomes a borderless `ListRow` with set metadata right-aligned.
- **Violation 3 (Lines 1173, 1259):** Hardcoded color values `border-[#FF4D2D] ring-1 ring-[#FF4D2D]`.  
  *Remediation (Wave 2):* Replace with `var(--ember)` and `var(--ember-border)` design tokens.

### 3.3 `NutritionScreen.jsx`
- **Severity:** **Critical**
- **Violation 1 (Lines 255–360):** Pre-log visual noise. An alert banner card, a horizontal scrolling staples card, and an adaptive calorie card stacked vertically before any food is logged.  
  *Remediation (Wave 2):* Consolidate into a compact top summary strip; collapse 1-tap staples into a quiet inline chip bar.
- **Violation 2 (Lines 363–420):** Calorie card contains 3 separate `well p-2.5` blocks for Protein, Carbs, Fat.  
  *Remediation (Wave 2):* Convert into a single unified `StatStrip` with hairline dividers.
- **Violation 3 (Lines 490–540):** Each meal slot (Breakfast, Lunch, Dinner, Snack) is an isolated bordered card with nested item wells.  
  *Remediation (Wave 2):* Unify meals into a single `ListGroup` where meal headers are clean typographic section breaks (`.section-heading`).

### 3.4 `HistoryScreen.jsx`
- **Severity:** **Critical**
- **Violation 1 (Lines 672–1006):** Hero overview card contains 16 nested `well p-2.5` boxes for volume rollups, adherence stats, and breakdown tiles.  
  *Remediation (Wave 2):* Eliminate the 16 nested wells; replace with an integrated 4-column `StatStrip` and a clean `ListGroup`.
- **Violation 2 (Lines 1040–1474):** Each daily history card nests individual `well p-3` boxes for session summaries, set logs, and nutritional intake (Lines 1071, 1190, 1214, 1268, 1293).  
  *Remediation (Wave 2):* Remove individual day cards. Render a clean chronological timeline list with hairline dividers between dates.

### 3.5 `SettingsScreen.jsx`
- **Severity:** **Critical**
- **Violation 1 (Lines 997–1850):** 7 separate massive cards containing 42 nested `well` blocks and buttons.  
  *Remediation (Wave 2):* Replace the bulky cards with standard iOS/Braun `ListGroup` sections.
- **Violation 2 (Lines 1115, 1250, 1370, 1530):** Redundant explanatory copy beneath self-explanatory controls (e.g. "Switch between dark obsidian theme and light leica theme").  
  *Remediation (Wave 2):* Delete redundant helper sentences. Rely on clear label typography (`.list-row-title`).

### 3.6 `CoachScreen.jsx`
- **Severity:** **High**
- **Violation 1 (Lines 374–462):** Coach Readiness & Plan card nests three `well p-2` boxes inside an outer hero card (Lines 437, 445, 453).  
  *Remediation (Wave 2):* Replace the 3 nested wells with an integrated `StatStrip`.
- **Violation 2 (Line 420):** Redundant explanation link: `"Why 100/100? See breakdown & improve →"`.  
  *Remediation (Wave 2):* Remove redundant prompt text; the score is self-evident.
- **Violation 3 (Lines 484–542):** Plan review card nests `.well.p-3` boxes for each workout day.  
  *Remediation (Wave 2):* Convert into a clean borderless `ListGroup`.

### 3.7 `ProgressScreen.jsx`
- **Severity:** **High**
- **Violation 1 (Lines 837–1031, 1200–1260):** 21 separate cards on a single scroll stage.  
  *Remediation (Wave 2):* Combine related chart views and eliminate redundant metric boxes floating below graphs.
- **Violation 2 (Lines 1648–1670):** Three mini-cards (`card p-3`) repeating values already visible on the E1RM trajectory chart.  
  *Remediation (Wave 2):* Merge into an integrated chart header `StatStrip`.
- **Violation 3 (Line 50):** Hardcoded hex `#FF4D2D` in chart styling.  
  *Remediation (Wave 2):* Tokenize to `var(--ember)`.

### 3.8 `CustomProgramBuilderScreen.jsx`
- **Severity:** **High**
- **Violation 1 (Lines 518–702):** 4 stacked cards with 18 nested `well` blocks for day selectors and exercise items.  
  *Remediation (Wave 2):* Flatten to an unboxed configuration flow with segmented tabs and `ListGroup`.

### 3.9 `CalendarScreen.jsx`
- **Severity:** **High**
- **Violation 1 (Lines 597–644):** 2 floating action cards above the calendar grid and 1 card below it (`data-testid="cycle-day-action-bar"`).  
  *Remediation (Wave 2):* Integrate calendar actions directly into the top bar and bottom sheet, removing the floating card containers.
- **Violation 2 (Line 708):** Hardcoded color `ring-[#FF4D2D]`.  
  *Remediation (Wave 2):* Replace with `ring-[var(--ember)]`.

### 3.10 `WeightScreen.jsx`
- **Severity:** **High**
- **Violation 1 (Lines 140–210):** Uses legacy classes `.hw-recessed-well` and `.hw-keycap` with bulky `w-14 h-14` buttons.  
  *Remediation (Wave 2):* Remove legacy classes. Rebuild the weight dial using a minimal inline keypad and replace entry wells with a clean `ListGroup`.

### 3.11 `BodyMeasurementsScreen.jsx`
- **Severity:** **Medium**
- **Violation 1 (Lines 300–470):** 3 cards with nested `.well.p-3` chart containers and hardcoded `#FF4D2D` chart dot fill.  
  *Remediation (Wave 2):* Tokenize chart fill to `var(--ember)` and convert measurements list into `ListGroup`.

### 3.12 `SplitEditorScreen.jsx`
- **Severity:** **Medium**
- **Violation 1 (Lines 419–451):** Nested split option cards.  
  *Remediation (Wave 2):* Convert split selection into a clean `ListGroup` where the active split has a quiet radio indicator or hairline focus.

### 3.13 `AthleteDiagnosticsScreen.jsx` & `ExerciseDetailScreen.jsx`
- **Severity:** **Medium**
- **Violation 1:** Single-metric monolith cards with nested `well` rows.  
  *Remediation (Wave 2):* Replace with quiet typographic definition lists (`ListRow` with `leading` / `trailing`).

### 3.14 Active Modal Sheets (`PastSessionDetailSheet`, `FoodSearchSheet`, `AddExerciseSheet`, `CardioMovementSheet`, `OnboardingFlow`)
- **Severity:** **Medium / Low**
- **Violation 1 (`PastSessionDetailSheet.jsx`, Line 178, 237–247):** Three `well p-2.5 text-center` boxes inside a sheet well, plus hardcoded `#FF5A36`.  
  *Remediation (Wave 3):* Replace with `StatStrip` and tokenize accent color.
- **Violation 2 (`FoodSearchSheet.jsx` & `AddExerciseSheet.jsx`):** Search result items wrapped in `well` boxes rather than clean `ListRow` items.  
  *Remediation (Wave 3):* Use `ListGroup` with `ListRow` for $O(1)$ visual parsing and consistent 48px tap targets.
- **Violation 3 (`OnboardingFlow.jsx`, Lines 1039–1060):** 4 nested `well p-2` boxes inside completion card.  
  *Remediation (Wave 3):* Flatten to `StatStrip`.

---

## 4. Execution Roadmap (Waves 2 & 3)

```
Wave 1 (Current): Restraint Audit & Global Design Primitives
├── docs/UI_RESTRAINT_AUDIT.md authored (complete, file-cited inventory)
├── src/index.css updated: --space-screen, --space-section, .list-group, .list-row, .stat-strip
└── src/components/ui/FlagshipPrimitives.jsx: Export ListGroup, ListRow, StatStrip, StatItem

Wave 2: Core Screens Flattening (Eliminating Container Proliferation)
├── Phase 2A: TodayScreen & GymScreen (flatten nested macro wells & summary sheet boxes)
├── Phase 2B: NutritionScreen & HistoryScreen (flatten 5-card pre-log & daily history wells)
├── Phase 2C: SettingsScreen & CoachScreen (convert to ListGroup & remove redundant copy)
└── Phase 2D: ProgressScreen, CalendarScreen, WeightScreen & SplitEditorScreen

Wave 3: Sheets, Micro-Interactions & Polish
├── Phase 3A: Modal sheets (PastSessionDetailSheet, FoodSearchSheet, AddExerciseSheet)
├── Phase 3B: Hardcoded color cleanup & typography token alignment
└── Phase 3C: Cross-mode validation (Pro Dark, Pro Light, Normal Dark, Normal Light)
```
