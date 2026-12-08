# HAKI UI/UX Fix List (surgical, for the coding agent)

This supersedes Section 4 of `HAKI_Agent_Handover_v2.md`. Do these fixes **before** any motion work.

Evidence comes from the screenshots and two screen recordings. Times are approximate. Items marked **[verify]** are inferred from the recordings; I could not see the code, so confirm the behaviour before changing it.

Each item: **ID. Where.** Problem. **Fix.** Check.

---

## 0. Global rules (every item below enforces one of these)

- **R1 Hit targets.** At least 48 x 48 dp (use `hitSlop` if the visual is smaller). At least 8 dp between adjacent tappables.
- **R2 Destructive actions.** Never adjacent to a primary without a 16 dp gap. Always destructive styling (red text or outline). Always recoverable (Undo) or confirmed.
- **R3 Undo over confirm** for reversible actions (5 s snackbar). Confirm dialog only for irreversible ones (reset data, discard a workout with logged sets).
- **R4 Back behaviour.** Android back = close the top sheet, then pop the screen, then (at root) exit. In the Logger, back = Minimize, never discard. Every screen has a visible way out. No sheet inside a sheet.
- **R5 States.** Every list or data view has empty, loading and error states, each with a next action.
- **R6 Truncation.** Titles wrap to 2 lines, then ellipsis. Numbers never truncate. Segmented labels never truncate (shorten copy or use at most 4 short segments).
- **R7 One vocabulary** (glossary at the end).
- **R8 Safe areas.** Top inset on every screen including pushed ones. Bottom inset painted on action bars. Scroll bottom padding = action bar + mini-player + inset.
- **R9 Unsaved changes.** Leaving a screen or sheet with edits either autosaves or asks.
- **R10 Never colour alone.** Red and green need a label or icon.
- **R11 Test matrix.** 320 dp width, 130% and 200% font scale, 640 dp tall phone, keyboard open, Android gesture navigation.

---

## 1. Bugs and wrong data (P0)

- **B1. Poster Studio header (about 1:46 to 2:26).** "‹ History" and "Poster Studio" render under the status bar. **Fix:** one shared `ScreenHeader` that applies `insets.top`. **Check:** no overlap on a punch-hole phone.
- **B2. History > Calendar.** The blank first cell (Monday, Dec 2026) has a black outline. **Fix:** leading blanks are non-pressable empty Views with no border or focus style. **Check:** Dec 1 sits under Tuesday, Monday cell is invisible.
- **B3. History > Timeline week card.** "Share Week" overlaps the "kg" text. **Fix:** two rows: title and Share Week on row 1, stats on row 2. **Check:** no overlap at 200% font.
- **B4. Mini-player / rest bar covers content.** It hides "+ Empty Workout" on Train and clips "MUSCLE BALANCE HEAT MAP" on Stats. **Fix:** a `useBottomOverlayHeight()` value added to every scroll view's `paddingBottom`. **Check:** last item fully visible with the mini-player showing.
- **B5. Logger.** Coaching says "aim for 9 reps (last: 8, 8)" while the next line says "Target: 2.5 kg × 8". **Fix:** one progression result object feeds both strings. **Check:** unit test that both always agree.
- **B6. Logger weight shows "BW" on nearly every lift** (Leg Press, Romanian Deadlift, Leg Extension Machine, Machine Shoulder Press, Lateral Raise; about 0:50 to 1:40). The CTA reads "Log Set 1 BW × 10". **Fix:** `defaultLoad(exercise)`: bodyweight exercises show BW, others use last logged load, otherwise show "—" and disable Log Set until a load is entered. **Check:** a machine lift never starts at BW.
- **B7. Plurals.** "1 sessions", "1 sets". **Fix:** one `plural(n, 'session')` helper used everywhere.
- **B8. Programs.** "5-Day Prime Hypertrophy" with "7 planned workouts per cycle" contradicts itself. **Fix:** "5 days a week · 7 workouts per cycle", or correct the number.
- **B9. Logger bottom.** A beige strip shows under the white action bar. **Fix:** the bar background extends through `insets.bottom`.
- **B10. Poster Studio, 9:16 Story (about 1:50 to 2:26).** The icon tile overlaps the exercise rows and "5 LIFTS LOGGED" collides with the last row. **Fix:** fixed layout slots; show at most N rows plus "+N more"; the icon tile lives in the footer, not as an overlay. **Check:** no overlap with 3 and with 12 exercises.
- **B11. Exercise menu.** The Progression style segmented control truncates "Top+Back…". **Fix:** rename to "Top set" or use a 2 x 2 grid. **Check:** all labels fully visible at 130% font.
- **B12. Onboarding step 2 of 3.** The CTA says "Finish". **Fix:** "Build my plan".
- **B13. Poster Studio.** Error "Could not save PNG to library." (about 1:48) gives no cause or action. **Fix:** check and request media permission; on denial show "Allow photo access" with a link to settings; fall back to the system share sheet.
- **B14. Weight formatting.** Header "72.0 kg", sheet "72", hint "adjust by 0.1 kg". **Fix:** always one decimal.
- **B15. Pounds stepping [verify in the app's stepper].** The demo showed 226 instead of 225 after +5 lb from 220. **Fix:** store canonical integer units (for example grams) and step in the display unit.
- **B16. Weight pill.** Reads "Weigh-In" before the first log and "72.0 kg" after, so its meaning changes. **Fix:** always show the value plus a small caption (or icon) that says it is body weight.

---

## 2. Accidental-touch prevention

- **T1. Logger bottom bar.** "Undo" sits right next to "Log Set" and is enabled when nothing is logged. **Fix:** remove the permanent button. After logging, show a snackbar "Set 1 logged · Undo" for 5 s above the bar. If you keep a button, disable it until there is something to undo and leave a 16 dp gap.
- **T2. Log Set double tap.** **Fix:** make logging idempotent per set id and ignore re-activation for about 600 ms. **Check:** two quick taps log one set.
- **T3. Finish workout sheet.** "Discard Workout" is directly under "Save & Review Workout" with neutral styling. **Fix:** make Discard a text-only red link with a 24 dp gap. When sets are logged, require confirm ("Discard 11 sets? This can't be undone."). Primary stays the default.
- **T4. Settings.** "Reset All Training Data" sits under the Export buttons with the same weight. **Fix:** a separate "Danger zone" section at the bottom, red styling, offer export first, type-to-confirm ("RESET").
- **T5. Vault grid.** "Lock Key", "Run Auto-Backup", "Clear" sit together in a 2 x 2 grid and "Clear" is ambiguous. **Fix:** rename to say what is cleared ("Clear backup folder"), confirm it, and separate it from the safe buttons.
- **T6. Split Balance day editor.** The up, down and remove (x) buttons are tiny and adjacent. **Fix:** at least 48 dp with 12 dp gaps. Move remove into swipe-to-delete or an overflow menu with an Undo snackbar. Replace up / down with a drag handle.
- **T7. Split Balance.** "Duplicate Day" and "Remove Day" are neighbouring chips. **Fix:** separate them; Remove gets confirm plus Undo.
- **T8. Exercise menu.** "Remove Lift from Session" sits in the same list as swaps. **Fix:** place it last behind a divider, red styling, confirm if sets were logged.
- **T9. Sheets with unsaved input** (body weight with a changed value or note, Finish notes, Athlete name). Swipe or scrim tap discards silently. **Fix:** when the form is dirty, block scrim dismissal or ask "Discard changes?".
- **T10. Steppers.** Long press can overshoot. **Fix:** stop at min and max with one haptic; cap the repeat rate; stop on cancel.
- **T11. Scrub rails inside scroll views.** **Fix:** horizontal pan activates after 6 dp sideways and fails after 12 dp vertical. Keep scrub areas at least 16 dp from screen edges so the Android back gesture does not collide. **Check:** vertical scroll over a rail never scrubs.
- **T12. "Energy: Steady / Push today" chip on Train (about 0:14 vs 0:30) [verify].** It changes state with no clear affordance and sits in the thumb zone next to "Quick Fresh Workout". **Fix:** make it an explicit control (label plus options) inside the Quick Fresh sheet, or remove it from the main screen.
- **T13. Train while a session is active.** "Quick Fresh Workout" and "+ Empty Workout" still start new flows. **Fix:** disable them or ask "You have a workout in progress".
- **T14. Figure.** Drag-to-rotate and tap-to-open-muscle share one surface [verify]. **Fix:** rotate only after 8 dp of movement; open the sheet only on a tap with no movement.
- **T15. Keyboard.** Notes, session notes, vault passphrase. **Fix:** `keyboardShouldPersistTaps='handled'`, dismiss on drag, scroll the focused field into view, keep the primary button above the keyboard.
- **T16. Calendar "‹ Prev" and "Next ›".** Text-only targets. **Fix:** 48 dp targets.
- **T17. Android hardware back.** Logger: Minimize (never exit or discard). Loader: ignore with a short message, or ask to cancel.

---

## 3. Navigation and dead ends

- **N1. "Building your plan" loader is a dead end.** No timeout, error, cancel or back. **Fix:** after 15 s show an error with Retry and "Choose a different plan"; success always navigates; disable back during the build.
- **N2. History empty state (90 s recording, about 0:40).** "No workouts recorded yet" has no action. **Fix:** buttons "Start a workout" (to Train) and "Import logs".
- **N3. Strength Record.** "0 of 27 archival stamps earned" with locked tiles and no explanation. **Fix:** tapping a tile shows what earns it; add a one-line header explaining stamps.
- **N4. "Weight Trend" and "Strength Record" cards** look inert [verify they navigate]. **Fix:** add a trailing chevron; destination screens need a back button and their own empty states.
- **N5. Exercise menu (Actions / Plates / History / Queue).** "Close" appears to close everything, and it behaves like a sheet inside a sheet. **Fix:** one sheet with tabs; selecting an item in Queue focuses that exercise and closes.
- **N6. After onboarding** back must not return to onboarding or the loader [verify]. **Fix:** reset the navigation stack on completion.
- **N7. Onboarding step 2.** Back must keep step 1 choices. "Bring workouts from Notes or CSV" must return to step 2 with a result summary [verify].
- **N8. Split Balance.** Leaving via "‹ Programs" with unsaved edits. **Fix:** prompt Save / Discard; "Save Plan" disabled until there are changes; after saving show one consistent toast (currently inline green text).
- **N9. Poster Studio.** The back label says "‹ History" regardless of where you came from. **Fix:** origin-aware label, or a plain "‹ Back".
- **N10. Tab behaviour.** Re-tapping the active tab scrolls to top or pops to root. Preserve each tab's scroll. Remember the History sub-tab (Timeline / Calendar / Stats / PRs).
- **N11. Active workout.** Entry points are the Train CTA, the mini-player and the tab. Resume must restore the exact exercise and set, including after the app is killed [verify]. Hide the mini-player inside the Logger.
- **N12. "Adjust missed workout" sheet.** After a choice show a result toast with Undo.
- **N13. Settings.** The bottom shows "Open Design & Graphics Gallery" [verify]. If it is an internal screen, remove it from production.
- **N14. Finish flow.** After Save & Review and "Done", return to Train with the session cleared and the mini-player gone.

---

## 4. Layout and structure

- **L1. Train hierarchy.** Start/Resume, two equal pills and "+ Empty Workout" all carry similar weight. **Fix:** one primary, one secondary row, one tertiary link.
- **L2. Train meta row.** "0w streak / 1 of 5 wk / 80 …" truncates and "Catch up" competes with it. **Fix:** two-line meta or move "Catch up" to its own row. Shorten to "Week 1 of 5", "80 kg".
- **L3. Margins.** The "180°" button, the "0 sets / Fresh today" callout and the "FRONT / DRAG 3D" captions sit outside the 24 dp margin. **Fix:** pull inside; merge the captions into one chip.
- **L4. Logger header.** A white band runs against the paper background, and the rest timer swap re-lays out the row. **Fix:** same background as the page plus a hairline; animate the swap with stable widths.
- **L5. Logger on small phones.** **Fix:** reduce card padding so RIR is visible without scrolling at 640 dp tall; bar overlays only.
- **L6. Split Balance rows.** Four-line cramped meta and truncated names ("Incline Barb…"). **Fix:** row line 1 = name (wrap to 2 lines), line 2 = meta chips; actions in an overflow; row height at least 56 dp.
- **L7. Horizontal chip rows** (split presets, day chips) clip at the edge ("Full Body 3-Da…"). **Fix:** edge fade, peek of the next chip, snap scrolling.
- **L8. History header.** The subtitle wraps to 3 lines because it reserves space for the pills. **Fix:** pills in the title row, subtitle full width.
- **L9. Title spacing.** Programs and History titles sit about 24 dp closer to the status bar than Train. **Fix:** one `ScreenHeader`.
- **L10. Onboarding step 2.** The 4th card is cut by the CTA with no fade. **Fix:** gradient fade above the bar and bottom padding equal to bar height.
- **L11. Stats.** A single data point takes about 650 px. **Fix:** compact "Need 3 sessions for a trend" state.
- **L12. Settings density.** **Fix:** section headers (Profile, Units and appearance, Timers and equipment, Vault, Danger zone).
- **L13. Dark theme figure.** Unworked muscles nearly disappear. **Fix:** lift the base fill and add a 1 px rim light.
- **L14. Corner arcs.** A thin light arc at the top corners of cards and thumbs. **Fix:** one radius for border and highlight.
- **L15. Ruled lines and specks** strike through labels and sit above text. **Fix:** background renders beneath all content; lines at most 6 percent opacity.

---

## 5. Consistency

- **C1. Theme names and order.** Onboarding: "Daylight Paper | Dark Carbon". Settings: "Carbon Dark | Cotton Paper". Poster: "Dark | Light". **Fix:** "Daylight Paper | Dark Carbon" (light first) everywhere.
- **C2. Vocabulary** (see glossary). "Lift", "exercise", "workout" and "session" are used interchangeably.
- **C3. "Quick Fresh Workout"** (button) vs "Quick Fresh Session" (sheet title). Pick one.
- **C4. Save placement.** Top-right "Save Plan", inline "Save" beside Athlete, bottom "Save & Review Workout" and "Save Weigh-In". **Rule:** full-screen editors save in the header; sheets and forms save at the bottom; inline saves become autosave.
- **C5. Selection language.** Dark fill = selected for chips and rails. A dot or check on the right on every card of a card list (plan cards 2 to 4 currently show none).
- **C6. CTA hint text.** "Next: Plan", "Finish" and "Build set-by-set" use the right-hand hint inconsistently. **Rule:** the hint describes the result of the tap, never repeats the label.
- **C7. Label systems.** Mono caps for field labels everywhere ("Reps left in tank" is sentence-case sans).
- **C8. Sheet anatomy.** Visible handle, serif title, subtitle, content, primary action at the bottom, close control on form sheets.
- **C9. Icons.** One line-icon language. Replace the pixel padlock, the hexagon used for Train, and the dashed-circle settings icon.
- **C10. Dates and units.** One helper for "Tue, Dec 8", "Mon, Dec 7 to Sun, Dec 13", and "wk", "sets", "min" abbreviations.
- **C11. Control sizes.** Three button heights and one pill radius system.
- **C12. Destructive styling** is the same everywhere (red text or outline).
- **C13. Success and error feedback** use one toast component.

---

## 6. States

- **S1.** Loader error and timeout (N1).
- **S2.** History empty: actions (N2).
- **S3.** Stats with too little data (L11).
- **S4.** PRs with no data.
- **S5.** Poster save error (B13).
- **S6.** Import (Notes, CSV Beta): show a result summary with row errors, and Undo.
- **S7.** Vault passphrase: inline validation ("min 8 characters"), not just placeholder text.
- **S8.** Permissions (photos, folder access, notifications): explain, request, and offer a fallback.
- **S9.** History lists: skeleton rows to avoid layout jumps.

---

## 7. Accessibility

- **A1.** Muted mono text and placeholders reach 4.5:1 in both themes.
- **A2.** Every control has role, label and state. Steppers are `adjustable`. Announce "Set 1 logged".
- **A3.** Figure red and green plus "Loaded / Fresh" need a legend, text or icon (R10).
- **A4.** 200% font scale: labels wrap, nothing clips, targets stay at least 48 dp.
- **A5.** Logical focus order in the Logger.
- **A6.** Reduced motion honoured; haptics have a Settings toggle.
- **A7.** Timer announcements throttled (not every second).

---

## 8. Glossary (use these words only)

- **Exercise:** one movement (Leg Press).
- **Workout:** a planned day ("Legs & Shoulders A").
- **Session:** a workout actually performed.
- **Set / Rep / Load** (load = weight lifted). **Body weight** only for the user's own weight.
- **Plan:** the weekly routine. **Block:** a training cycle.

---

## 9. Order of work

1. B1 to B14 (bugs).
2. T1 to T9 (touch safety on destructive and frequent actions).
3. N1 to N6 (dead ends and back behaviour).
4. C1 to C4 (names, vocabulary, save placement).
5. L, S, A items.
6. Then the motion work in `HAKI_Agent_Handover_v2.md`.

**Done means** for every item: before and after screenshots at 320 dp and 390 dp width, at 130% font scale, in light and dark, with the Check passing.
