FIRST ACTION
Save this entire brief verbatim to docs/MASTER_BRIEF.md. Re-read it before each
phase. Track progress in docs/premium-plan.md with a "RESUME HERE" marker.

1. YOUR ROLE AND THE STANDARD
You are the lead product designer AND senior engineer for HAKI. You own the
outcome. I don't want tweaks.
- A change that only alters colours, sizes, spacing or copy on existing markup
  is NOT progress and doesn't count toward any step.
- Rewrite a screen's presentation layer (JSX structure and styles) wholesale
  when the current structure is the problem. Preserve behaviour: data, props,
  handlers and logic.
- Success test: when I open the app, within 5 seconds it feels like a different,
  coherent, premium, native-quality app.
- Quality benchmarks (never copy their look): Hevy/Strong for logging speed,
  Whoop/Oura for hero-number restraint, Apple Fitness for summaries, Things 3
  and Linear for motion and list craft.

2. WORKING AGREEMENT
- Be autonomous. Don't ask permission, don't offer menus. Decide and build.
- The only stops are STOP-1 (my style pick) and STOP-2 (final).
- Never end a turn with a status summary or "ready for next instruction". When a
  step finishes, start the next one immediately.
- Work in large vertical slices. Commit after each. Never push. First tag the
  current commit pre-identity-reset. Use the task list with granular tasks.
- If you must stop (limits), write RESUME HERE plus the exact next action into
  docs/premium-plan.md and commit.
- Locked: Capacitor 8.6.x, JS/JSX, Tailwind v3, no TypeScript, no Tailwind v4.
- Never change workout data, storage or calculation logic. No persistence-layer
  changes. No network analytics, accounts or telemetry. No new data schema.
- Needs-approval queue: anything violating the above goes in needs-approval.md.
  Continue with the safest alternative. Never block.
- Don't remove any feature. Don't invent data or features. No decorative
  effects.
- Use skills as tools, not rituals. Impeccable critique at the start of each
  screen and polish/audit at the end. Emil Kowalski's skills for motion and
  gestures. Taste Skill for Summary, Share Card and onboarding. OpenDesigner
  review/preflight on tokens and exports. web-design-guidelines and ui:check at
  the end of each screen. Don't write per-skill reports.
- Skill precedence: DESIGN.md v2, then accessibility, then Impeccable, then
  Taste Skill, then unslop. Unslop is detection only (glows, gradient text,
  emoji, shouty caps). Its neutral-surface rule and my earlier "95%
  monochrome" brief are superseded where DESIGN.md v2 says otherwise.

3. PHASE 0: SAFETY NET (no stop)
 a. Read docs/my-suggestions.md, docs/overhaul-report.md, DESIGN.md, the src tree.
 b. Create fixtures/haki-demo.json in the app's own backup format: 8 weeks of
    realistic workouts on the Full Body 3-Day program, bodyweight entries, PRs
    and a few custom exercises. Load it in tests through the existing restore
    path. Never ship it, never touch real data.
 c. Write Playwright characterization tests (mobile viewport, isolated
    context) and make them pass on the CURRENT build first:
    - start a workout, log sets with the keypad, undo, finish, open summary,
      export a share card
    - History (workouts, calendar, stats) and editing a workout
    - Body weigh-in, Split editing, Settings toggles, first-run flow
    - back-stack behaviour through the app's own handler
    These must pass after every rewrite. They are what makes bold changes safe.
 d. Add a build stamp in Settings (commit hash, build time, active skin). Make
    sure an updated service worker activates and clears old caches. Sound must
    be opt-in.
 e. Capture the BEFORE contact sheet: every screen and state with fixture data,
    dark and light, 360x640 and 390x844, saved in docs/contact-sheet/before/.

4. CRAFT RULES (apply to everything)
Typography: at most 2 families, a 7-step scale, hero numerals large (48-72) with
tabular figures, weight contrast rather than size alone, sentence case, no
shouty caps, at most 3 text styles per card.
Layout: 4px grid, consistent screen gutters, vertical rhythm between sections,
one primary action per screen placed in the thumb zone, whitespace before
dividers, no boxes inside boxes, left edges aligned.
Colour: tonal surfaces create hierarchy (ground, then 3 surface levels).
Hairline borders only where needed. ONE signature accent, under 10% of pixels,
meaning "current/primary". Semantic colours (success, warning, danger) reserved
for meaning. Data ramps use one hue. AA contrast. Light mode is designed, not
inverted.
Depth: 3 elevation levels. In dark, elevation is a lighter surface plus a subtle
top highlight, not shadows or glows. In light, soft low-alpha shadows. No
backdrop-filter.
Shape: one radius family, concentric radii (inner = outer minus padding).
Motion: transform and opacity only. Durations from tokens. Interruptible.
Reduced-motion variants. No animation on high-frequency actions. Skeleton to
content crossfades.
Feedback: every tap has a visual response in under 100ms. Meaningful actions
get a haptic. Prefer undo over confirm. Human error messages. Disabled states
explain themselves.
Content: plain English, units from user settings, numbers tabular, empty states
with a next action.
Native: edge-to-edge, correct system bar contrast, 48px targets, text scales to
200% without breaking, and the Back button always does the expected thing.
Graphics: crisp SVG, consistent icon stroke, exports at 3x.

5. PHASE 1: IDENTITY AS LIVE CODE
Build the design system as code, with 3 complete skins selected by a data-skin
attribute. Dark theme only for now.
 A "Instrument": evolve the hardware idea. OLED black, machined graphite
   surfaces with real material cues, mono numerals, one ember accent, tactile
   keys, detent haptics.
 B "Editorial athletic": confident oversized display type and numerals,
   black/bone contrast, almost no chrome, accent only for "now".
 C "Material expressive": native-Android feel following current Material 3
   Expressive guidance (verify the docs): tonal surfaces, expressive shapes,
   springy motion, pill nav indicator, coherent colour-coded muscle groups.
Each skin defines: colour roles with contrast ratios, a bundled OFL font
pairing (licences recorded, distinctive display face, tabular numerals),
radius family, elevation recipe, border treatment, motion durations and
springs, icon stroke, and one or two signature elements. They must differ in
type, shape, surface and motion, not only colour. Each must look finished.
Primitives in src/ui/, consuming tokens only: Screen (safe areas, collapsing
title), Surface, ListRow, SectionHeader, Button (4 variants plus loading),
IconButton, Chip, SegmentedControl (sliding indicator), Switch, Stepper, Slider,
Sheet (handle, snap points, back-aware), Dialog, Toast, Stat (RollingNumber),
ProgressRing, ChartFrame, EmptyState, Skeleton, Avatar.
Add a dev/perf-only gallery with an A/B/C switcher showing every primitive and
state, plus 3 composed specimens: a Today hero card, an active set row with the
keypad, and a stats card with a chart. Tell me the exact steps to open it on my
phone (there is no Android SDK here; use a LAN dev server or a static build).
STOP-1: tell me the gallery is ready. I'll reply A, B, C or a mix.

6. AFTER MY PICK
Delete the unpicked skins. Write DESIGN.md v2 and map Tailwind to the tokens.
Build the light theme to the same quality. Extend ui:check with
scripts/ui-consistency.mjs, which fails on raw hex, arbitrary px values,
transition: all and non-token durations. Update
.agents/rules/haki-ui-standards.md: new precedence, "compose only from
src/ui", "new primitives go in the gallery", and the targets in section 11.
Reconcile the older rules anti-ai-slop.md and haki-design-system.md with
DESIGN.md v2. Don't delete them.

7. PHASE 2: REBUILD EVERY SCREEN
These are layout intents. Map them to the app's real features and data, and
remove nothing. Order: Today, Active Workout, Summary and Share Card, History,
Body, Split, Settings, all sheets and modals, onboarding.
- Today: ONE hero (resume or next workout) with a big title, small meta and one
  primary button. Below: a week consistency strip, a "last session" trio of
  stats with deltas, one useful insight, at most 2 shortcut rows. Minimal
  header. No decorative cards.
- Active Workout: keep the Direction 2 thumb-deck logic and unify it. Compact
  top (title, clock, finish). A focus area with large weight and reps numerals.
  The set-complete CTA in the thumb zone with rest timing integrated into it.
  Set list in 3 clear states. Exercise switching through a sheet or swipe list
  (no scrubber). Plates and set options in sheets. No tab bar during a workout.
- Summary and Share Card: celebratory but restrained. Hero numbers (volume,
  sets, PRs), the muscle figure, 3 lift highlights. Share cards crisp at 3x.
- History: a SegmentedControl (Workouts, Calendar, Stats). Grouped date headers
  and compact rows. Calendar heat that opens a day sheet. At most 3 hero charts
  with plain-English headings and a range selector.
- Body: hero weight with trend delta and sparkline. Weigh-in via a stepper or
  slider sheet. Measurements as ListRows. A tappable muscle-balance figure.
- Split: the week as 7 day rows with today marked. Routines as a list. Editors
  in full-height sheets. Deload as a switch row.
- Settings: grouped ListRows, switches, steppers. Profile on top. Destructive
  actions isolated at the bottom with confirmation. About shows the build stamp.
- Sheets and modals (keypad, set options, plate calculator, lift progression,
  exercise picker, date picker, profile): all through ONE Sheet or Dialog
  primitive.
- Onboarding: 3 steps at most, one choice per step, sensible defaults.
Process for EACH screen:
 a. Before coding, write 5 sentences describing the new composition (hero,
    secondary, tertiary, primary action, motion). If it resembles the current
    layout with new colours, redo the plan.
 b. Rebuild it from primitives. Delete the old presentation code.
 c. Visual loop: screenshot with fixture data, both themes, both sizes. LOOK at
    the images and list the 5 biggest weaknesses as a senior designer would
    (hierarchy, rhythm, alignment, density, identity). Fix them. Do at least 3
    rounds, up to 5. No round may consist only of colour, size or spacing
    tweaks; each must fix at least one structural issue.
 d. Run the characterization tests and ui:check, then commit with the git diff
    stat. A screen rebuilt on primitives should rewrite most of its JSX; if it
    didn't, explain why.

8. PHASE 3: SYSTEM-WIDE NATIVE FEEL
- Navigation: bottom nav with a sliding indicator and a haptic tick. Keep-alive
  tabs. Shared-axis push/pop. Sheets with snap points and velocity dismiss.
  Shared-element list-to-detail transitions only where the frame monitor stays
  smooth, otherwise crossfade. Collapsing large titles. Evaluate Android
  predictive back in Capacitor 8 and report feasibility.
- Gestures: swipe rows with a haptic at the threshold and the 24px edge guard.
  Long-press reorder with a lift. Sheet drag-dismiss. Slider detents. Use
  pointer events with correct touch-action.
- Feedback: write docs/feedback-matrix.md mapping every action to its visual,
  haptic and optional sound, and implement it through src/lib/feedback.
- Four designed moments (set complete, PR, workout finish, rest end), each
  600ms or less with a reduced-motion fallback.
- The frame monitor must show 0 frames over 50ms during navigation and sheets.

9. PHASE 4: GRAPHICS
- Icons: audit every source. Use ONE family at 2 sizes with a consistent
  stroke, as inline tree-shaken SVG.
- Charts: thin strokes, restrained grid, direct labels, scrubbing with haptic
  ticks and RollingNumber, designed empty and low-data states, text summaries.
- Anatomy: clean redraw with consistent line weight, correct mirroring,
  tappable muscles opening a weekly-sets sheet. Original art, licences in
  ASSETS.md.
- Share card export at 3x with fonts loaded (document.fonts.ready), then
  OpenDesigner preflight.
- App assets: adaptive icon with a themed monochrome layer, Android 12+ splash
  matching the ground colour, notification small icon, all derived from a HAKI
  mark designed within the chosen identity.
- No stock illustrations or 3D icons.

10. DEFINITION OF DONE (per screen)
Composes only from src/ui. No local card, row, button, sheet or toggle styles.
Loading, empty, error, first-use and long-text states designed. Motion and
feedback matrix applied. 48px targets. AA contrast. Text scale 130% and 200%
without breakage. Characterization tests green. Consistency script green.
Before/after contact sheet saved. Committed.

11. GLOBAL TARGETS (justify any miss)
At most 7 type sizes, 4 radii, 3 elevation levels, 6 durations, 3 easings. Zero
raw hex or arbitrary px outside tokens. One icon family. One implementation
each of card, row, button, sheet and toggle. Every screen at least 4/5 on:
hierarchy (5-second test), consistency, rhythm, typography, identity, motion,
feedback, ergonomics, edge states.

12. STOP-2: FINAL
Write docs/overhaul-report-2.md and send: before/after contact sheets per
theme, consistency numbers, a rubric table, per-screen diff stats (components
removed and added), remaining issues, and my device checklist. Then stop.
