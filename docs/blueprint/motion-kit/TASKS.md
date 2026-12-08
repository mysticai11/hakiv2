# HAKI motion tasks (one at a time, proof required)

## Task 0: setup (no visible change expected)
1. Install: `react-native-reanimated` (3.5 or newer), `react-native-gesture-handler` (2.x), `expo-haptics`. Add `'react-native-reanimated/plugin'` as the LAST Babel plugin. Wrap the app root in `GestureHandlerRootView style={{ flex: 1 }}`. Rebuild the native app.
2. Copy `src/motion/*` and `scripts/verify-motion.sh` into the repo.
3. Run `npx tsc --noEmit`. It must pass.
Proof: tsc output and a screenshot of the app launching.

## Task 1: Press everywhere
Replace every `Pressable`, `TouchableOpacity`, `TouchableHighlight`, `TouchableWithoutFeedback` with `<Press>`.
- Buttons and pills: `depth={press.button}` (default).
- Cards (theme cards, plan cards, Programs cards, History header cards): `depth={press.card} tilt={press.tiltCard}`.
- Keep each element's existing style and onPress. Add `accessibilityLabel` where there is only an icon.
Proof: verify script lines "<Press> used" and "no leftover Pressable/Touchable" are PASS. Recording: tap Continue, a theme card, Log Set, a Programs card.

## Task 2: Rail for every segmented control
Replace these with `<Rail>` (equal segments, one line labels):
- Onboarding: Kilograms / Pounds
- History: Timeline / Calendar / Stats / PRs, and 7D / 30D / 90D
- Logger: Reps left in tank (0 to 4), set type (Working / Warm-up / Drop / Failure)
- Exercise menu: tabs (Actions / Plates / History / Queue) and progression style (labels must fit: rename "Top+Back" to "Top set")
- Poster Studio: Day / Week / Month, 4:5 Card / 9:16 Story, Dark Carbon / Daylight Paper, Framed / Full Bleed
- Settings: unit, appearance (Daylight Paper first, Dark Carbon second), barbell weight
- Quick Fresh sheet: equipment and session length
Pass the app's existing colours into `trackColor`, `thumbColor`, `textColor`, `thumbTextColor`.
Proof: verify "<Rail> used" PASS (adjust MIN_RAIL to the real count). Recording: scrub across Timeline/Calendar/Stats/PRs, flick fast, and drag past the end (rubber band).

## Task 3: Steppers
Weight and Reps cards: use `RollingNumber` for the value and `useHoldRepeat` with `Press onPressIn/onPressOut` for the minus and plus keys. Copy the wiring in `examples/WeightStepper.tsx`.
- Weight steps use `stepLoad` and the user's increment from Settings.
- Replace every inline lb/kg conversion with `units.ts`.
- Unknown load shows "—" and Log Set stays disabled. Never show BW on a non-bodyweight exercise.
Proof: verify "<RollingNumber>", "useHoldRepeat", "stepLoad" PASS. Recording: tap plus 3 times, hold plus for 2 seconds, switch to lb and step +5 from 220 lb (must read 225).

## Task 4: Rest timer
Replace the rest timer logic with `useRestTimer`. +30s calls `add(30)`. Starting a set starts `start()`. Show `formatClock(remaining)`.
Proof: verify "useRestTimer" PASS and "no setInterval countdown" PASS. Recording: start rest, background the app for 20 seconds, return: time must be correct.

## Task 5: Haptics
Add haptic calls: `tick` on rail detent, stepper step, tab change. `light` on Log Set commit (Press already does this). `medium` on sheet snap and theme change. `success` on new PR, finish workout, plan built. Add a Settings toggle bound to `setHaptics`.
Proof: verify "haptic.* calls" PASS. State "wired, needs hands-on check".

## Task 6: Log Set polish (fix the regressions first)
- The "Set N logged / Undo" snackbar must sit directly above the action bar, never over the RIR rail. It is tied to the exercise it came from and clears when the exercise changes.
- Do not auto-scroll the page after logging.
- Log Set ignores a second tap for 600 ms and logs each set id once.
Proof: recording of logging the last set of an exercise.

## Task 7: remaining fixes
Work through `HAKI_Remaining_Fixes_v2.md` in the order given, one group at a time, with before and after screenshots.

## Phase 2 (ONLY after the owner approves Phase 1 on a device)
PhysicsSheet, theme reveal, ambient paper background, ink FX, figure rotation. See `HAKI_Agent_Handover_v2.md` section 6 (and apply its audit corrections).
