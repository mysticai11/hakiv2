# HAKI Flagship Overhaul Plan (`docs/premium-plan.md`)

**Source of Truth:** [docs/MASTER_BRIEF.md](file:///C:/Users/singh/Downloads/python%20git/Haki/docs/MASTER_BRIEF.md)  
**Tag Baseline:** `pre-identity-reset` (`607ebb9`)  
**Branch:** `feat/mobile-overhaul`

---

## STATUS: OVERHAUL COMPLETE
- **Branch:** `feat/mobile-overhaul`
- **All Screens & Modals Rebuilt:** `src/ui/` tokens enforced globally via `node scripts/ui-consistency.mjs --strict-all` (0 errors, 0 legacy files).
- **Final Report:** [docs/overhaul-report-2.md](file:///C:/Users/singh/Downloads/python%20git/Haki/docs/overhaul-report-2.md) & [docs/feedback-matrix.md](file:///C:/Users/singh/Downloads/python%20git/Haki/docs/feedback-matrix.md).

---

## Phase Progress Checklist

### Phase 0: Safety Net (No Stop)
- [x] Save brief verbatim to `docs/MASTER_BRIEF.md` & tag `pre-identity-reset`
- [x] Read docs & audit `src/` tree
- [x] Create `fixtures/haki-demo.json` (8w Full Body 3-Day, weights, PRs, custom exercises)
- [x] Add build stamp in Settings (commit hash, build time, active skin), reliable SW update activation, opt-in sound default
- [x] Create & pass Playwright characterization suite (`tests/e2e/characterization.mjs`) on current build
- [x] Capture `docs/contact-sheet/before/` (48 screenshots: 12 screens/states × dark/light × `360x640`/`390x844`)
- [x] Commit Phase 0

### Phase 1: Identity as Live Code -> **STOP-1**
- [x] Build 3 complete Dark skins (`data-skin="instrument" | "editorial" | "material"`) with color roles + contrast, bundled OFL font pairings + `ASSETS.md`, radius family, elevation recipe, borders, motion durations/springs, icon stroke & signature elements
- [x] Build unified primitive library in `src/ui/` (all 20 primitives)
- [x] Build dev/perf-only A/B/C gallery with all primitives/states + 3 composed specimens (Today hero, active set + keypad, stats + chart) + phone LAN preview instructions
- [x] **STOP-1:** User picked **Skin A (`Instrument`) with Skin B's borderless restraint & Warm Paper Light**

### After Pick
- [x] Remove unpicked skins & prune unused font files (`Barlow Condensed`, `DM Sans`, `Outfit`, `Inter`)
- [x] Write `DESIGN.md` v2 & map Tailwind to locked tokens
- [x] Build Warm Paper Light theme (`#F6F6F4` / `#FFFFFF` / `#ECECE8`) to matching quality
- [x] Create `scripts/ui-consistency.mjs` & wire into `npm run ui:check` (exits `0`)
- [x] Update `.agents/rules/haki-ui-standards.md` & reconcile `anti-ai-slop.md` / `haki-design-system.md`

### Phase 2: Rebuild Every Screen (`src/ui` only, visual loop 3-5x each)
- [x] `WorkoutScreen` (`WorkoutScreen.jsx`, `ActiveThumbDeck.jsx`, `SwipeableSetRow.jsx`)
- [x] `TodayScreen`
- [x] `WorkoutSummaryModal` & `ShareCardModal`
- [x] `HistoryScreen`
- [x] `BodyScreen`
- [x] `SplitScreen`
- [x] `SettingsScreen`
- [x] Sheets & Modals (`SetOptionsSheet`, `PlateCalculatorSheet`, `LiftProgressionSheet`, `ExercisePickerModal`, `DateQuickPicker`, `ProfileModal`, `SessionQueueSheet`)
- [x] Onboarding (`WelcomeSetupModal`)

### Phase 3: System-Wide Native Feel
- [x] Bottom nav sliding indicator + haptic tick, keep-alive tabs, shared-axis push/pop, snap/velocity sheets
- [x] Gestures pass (swipe rows 24px guard + threshold haptic, long-press reorder lift, drag-dismiss)
- [x] `docs/feedback-matrix.md` + `src/lib/feedback.js` + reduced motion compliance
- [x] Frame monitor verification (`0` frames `>50ms` during nav & sheets)

### Phase 4: Graphics & Final Verification -> **STOP-2**
- [x] Icon audit & single-family inline `lucide-react` system (`1.6px` stroke)
- [x] Charts upgrade (monochrome stroke, direct labels, scrubbing + `RollingNumber`)
- [x] Anatomy SVG + 4-stop red ramp (`BodyHeatmapSvg.jsx`) + tappable muscle detail sheet
- [x] `2x` Hi-DPI Share Card export (`Instrument Sans` + `document.fonts.ready`)
- [x] `docs/overhaul-report-2.md` & strict `--strict-all` verification -> **STOP-2**
