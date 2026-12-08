# HAKI Logger, Telemetry & UI Invariants

> Learned invariants locked after visual/video QA against `HAKI_UIUX_Fix_List.md`, `HAKI_Remaining_Fixes_v2.md`, and `/grill-me` architecture decisions.

## 1. Logger State, Undo & Explicit Transitions (`A1–A5`, `T2`)
- **Single Source of Truth:** Set completion pills, primary `Log Set K` CTA label, and the next-set line must all derive strictly from `focusedExercise.sets[]`.
- **ToastSnackbar Anchoring (`A1`):** Root `ToastSnackbar` must accept explicit `anchorContext: 'tabs' | 'logger'` (plus `actionBarHeight`). Inside the Logger modal, anchor strictly at `bottom = insets.bottom + actionBarHeight + 8`—never inside scroll flow and never using tab-bar offsets (`132 dp`) that cover `"Reps left in tank"`.
- **No Auto-Jump Across Exercises (`A2`):** Within-exercise logging advances only to the next incomplete set of the *same* exercise. When the final set of an exercise completes, stay on that exercise and surface an inline `"Next exercise →"` action.
- **Exercise-Bound Undo (`A2`):** Bind Undo to `{ exerciseId, setId, setNumber, exerciseName }` (`"${exerciseName} · Set ${setNumber} logged"`). Clear/dismiss the Undo toast immediately whenever `focusedExercise.id` changes.
- **Zero Auto-Scroll & Stable Rest Pill (`A3`, `A5`):** Never `scrollTo` after logging a set. Keep active Rest Pill geometry locked (`height: 48`, `padding: 4`, `gap: 8`, `40 × 40` action buttons with `hitSlop: 6`).
- **600 ms Idempotent Guard (`T2`):** Deduplicate rapid taps by `setId` + `600 ms` timestamp guard.

## 2. Single-Source Volume Targets & Anatomy Legend Parity (`B5`, `B7`, `B8`)
- **Weekly Target Parity (`B8`):** `History Stats` and `Split Balance` must consume one shared `deriveEffectiveWeeklyTargets({ program, preset, excludedMuscles, customExercises })` helper backed by `VOLUME_LANDMARKS`. Unskipped muscles floor at `mev` (`>= 4`) so `0 / 0 target` never displays as on-target; skipped muscles label `"Skipped (by choice)"`.
- **Artwork-Matched Swatches (`B7`):** Anatomy heat-map legends must match `assets/anatomy/{front,back}_{dark,light}.png` fills (crimson Loaded + sage Fresh + explicit text labels, never color alone).
- **Safe Margins (`B5`):** Clamp anatomy elbow lines and callouts within `stageSize.width - spacing.xl` (`24 dp`), flipping left when centered in the right half.

## 3. Controls, Consistency & Destructive Hierarchy (`A6`, `A7`, `B1–B4`, `B6`, `B9`)
- **No Label Ghosting or Truncation (`A6`, `A7`):** Segmented controls must use single-label `<Rail>` `interpolateColor` (zero stacked text duplicates). Stack options full-width or use concise copy so labels never ellipsize.
- **Light-First Theme Labels (`B1`):** Always order theme toggles `'Daylight Paper' | 'Dark Carbon'` (light left, dark right) across Onboarding, Settings, and Poster Studio.
- **Radio Rings (`B2`), Vocabulary (`B3`), Chip Edge Fade (`B4`), Export Recovery (`B6`), Quiet Discard (`B9`):** Every selectable plan card displays an outline radio ring even when unselected; user copy always says `"exercise"` (never `"lift"`); horizontal chip rows include gradient edge fade + partial peek + snap; Poster export errors distinguish permission vs storage vs platform with `"Allow photo access"` + `"Share instead"`; Workout discard is a quiet `palette.danger` text link `>= 24 dp` below the primary CTA with set-count confirmation.
