# AGENTS.md

**Project:** Offline-first workout logger & body/training analytics app (HAKI) built with React Native (Expo).

Read this file first, every session.

---

## 0. PERMANENT BAN — DO NOT REBUILD THE OLD UI STRUCTURE

> **USER MANDATE (2026-12-07):** The entire previous UI structure, button styles, shapes, screen layouts, and setup were **explicitly rejected as completely rubbish** and **permanently deleted** (`legacy-ui/`, `legacy-reference/`, `docs/rebuild/`, `src/ui/`, `src/design-system/`, old `src/theme/`, and all old `app/` screens).

**STRICT RULE FOR EVERY AGENT:** Never recreate, imitate, reskin, polish, or incrementally tweak that removed structure. **Other than the pure mathematical anatomical vector dataset (`src/graphics/anatomy/anatomyVectors.ts`), ZERO layouts, shapes, button styles, setup flows, or screen mechanics from any prior HAKI UI may exist or be rebuilt — including the previous workout logger spreadsheet/table layout and rejected Phase-3 monochrome/Vernier/dock/datum-rail motifs.** All future UI must start from a genuinely clean slate with user-approved architecture. Specifically banned forever:

- **No old Logger spreadsheet cards:** Never build `SET / KG / REPS / RIR / LOG` column grids with inline `[Log]` + `[Delete]` buttons per row, `[+ Add set | Log all | Swap lift]` toolbars, bordered progression `[Apply]` boxes, stacked bordered lift cards below, or a sticky timer box covering lists.
- **No old Session / Split deck boxes:** Never build `+ Empty Session | Edit Split` 2-up rounded rectangles above stacked `Full Body A / B / C` bordered cards with right-side `Start` rectangles, horizontal rounded muscle chips, and bottom icon-chevron settings link rows.
- **No old Body / Today box stack:** Never place top-right circular icon buttons (`Scale` / avatar) above a shrunk anatomy box, horizontal rounded chip strip, stat row, and a stacked `UP NEXT` bordered card + floating white `Start` pill dock.
- **No old Record / History chrome:** Never stack `[Recap]` buttons, underline sub-tabs, rounded `<Search...>` input boxes, `7D | 30D | 90D` rows, charts, and month ledger lists in that old layout.
- **No old Settings form & generic hardware shapes:** Never ship stacked form switch sections, pill-chip option strips (`60s 90s 120s`), generic rounded-box button shapes, or monochrome box wireframes disguised as a redesign.
- **Zero legacy references:** Never reintroduce `legacy-ui/`, `legacy-reference/`, or `docs/rebuild/`. Keep backend/data/domain (`src/domain/`, `src/data/`, `src/state/`, `src/native/`) and pure mathematical vector paths (`src/graphics/anatomy/anatomyVectors.ts`) separated from UI decisions.

---

## 1. Source of truth (highest priority wins)

1. **The user's explicit instructions** in the current chat (including the new clean-slate design direction once approved).
2. `docs/BACKEND_ENGINEERING_RULES.md`: mandatory invariants (`B1`–`B10`) for `src/domain/`, `src/data/`, and `src/state/`.
3. **Current official docs**: Apple HIG, Material 3 Expressive, Expo, Reanimated, Skia, React Native (`package.json` versions logged in `docs/DECISIONS.md`).
4. **Installed skills** (Section 2, under `.agents/skills/`): advisory workflows; never override Sections 0, 1, or 4.

---

## 2. Pinned Skills in `.agents/skills/`

Installed pinned versions are recorded with commit SHAs and script inspection notes in `docs/DECISIONS.md`. **Before following or running anything from a skill**, read its `SKILL.md` and inspect any scripts.

| Skill | Source Repo | Use it for | Do NOT use it for |
|---|---|---|---|
| **Anthropic `frontend-design`** | `anthropics/skills` | Aesthetic direction and avoiding templated defaults | Web-only CSS/hover rules |
| **UI UX Pro Max** | `nextlevelbuilder/ui-ux-pro-max-skill` | Stack `react-native` ergonomics, accessibility, typography & chart selection | Cookie-cutter glass/neon templates |
| **Impeccable** | `pbakaus/impeccable` | `shape`, `critique`, `audit` (`audit.native.md`), `polish`, `distill` | Web DOM detector assertions |
| **Superpowers** | `obra/superpowers` | `brainstorming`, `writing-plans`, `test-driven-development`, `verification-before-completion` | Visual direction decisions |

---

## 3. Safety and Quality Rules

- Never run install scripts or remote commands from a skill without inspecting them first and informing the user.
- No fabricated training data. Empty states must remain honest when no history exists.
- Accessibility and performance remain mandatory: `>= 44 dp` touch targets (`48 dp` primary/log controls), WCAG AA contrast, Reduce Motion support, scaled font resilience (`130%+`), and smooth 60/120 fps motion on Android.
- Keep native changes (`package.json`, `app.config.ts`, `modules/`, `android/`) batched intentionally so Metro dev-client live reload stays unbroken during JS/TS UI work.

---

## 4. Mandatory Backend & Long-Term Edge-Case Gate

Every change to `src/domain/`, `src/data/`, or `src/state/` MUST comply with `docs/BACKEND_ENGINEERING_RULES.md` (`B1`–`B10`) and ship with unit tests passing `npm.cmd run verify`:
- **Zero / Single-Point Stability:** Clean `0` and `1` outputs with zero `NaN`, `Infinity`, or divide-by-zero issues.
- **Timezone, DST & Calendar Safety:** Strict UTC-noon `dateKey` arithmetic (`parseDateKeyParts`, `addDaysToDateKey`, `getIsoWeekStartKey`), zero `new Date(dateKey)` or `toISOString().slice(0, 10)`.
- **Dual-Unit Invariance:** Exact `lb` / `kg` stepper & progression snapping (`B1`), warm-up exclusion, and `1 <= reps <= 10` E1RM bounds (`B2`).
- **Backdated Edit Determinism & SQLite Atomicity:** Chronological PR recomputation inside serialized WAL transactions + pre-migration snapshots (`B6`, `B8`).
- **Scale Budget:** Single-pass `O(total_sets)` selectors passing 1,500-workout / 30,000-set benchmarks in `< 25 ms` (`B5`).

---

## 5. Verified 2026 Native Graphics, Motion & Dependency Guardrails

- **Approved Native Engine Stack:** `react-native-skia@3.14.0` (Graphite + Vulkan 1.1, `android.minSdkVersion: 26` via `expo-build-properties`), `react-native-reanimated@4.8.1`, `react-native-worklets@0.14.1` (`scheduleOnRN`, never `runOnJS`), `react-native-gesture-handler@3.5.1`, `@lodev09/react-native-true-sheet@4.2.0`, `react-native-keyboard-controller@1.25.0`, `react-native-turbo-haptics@1.2.0`, and pure-JS `react-native-sortables@1.10.1`.
- **Banned / Rejected Packages (Do Not Re-Add):** `@gorhom/bottom-sheet` (redundant with `TrueSheet`), `expo-glass-effect` (iOS-only), `react-native-shine` (deprecated `react-native-wgpu` bloat), `react-native-filament` (`worklets-core` conflict), `react-native-wgpu` (deprecated), `victory-native` (v2 Skia peer lock), `react-native-fast-confetti` (v2 Skia `<3` peer lock), `react-native-theme-switch-animation` (unmaintained non-Skia), `react-native-tickle` / `@renegades/react-native-tickle` / `@camchis/react-native-tickle` (`nitro-modules` / iOS AHAP focus), `@native-springs/shaders` (separate OpenGL ES pipeline), `react-native-number-flow` (minimal alpha), and any `@shopify/react-native-skia`-scoped v2 wrapper.
- **SkSL Shader & OLED Laws:** Every Skia `RuntimeEffect` shader must output premultiplied alpha (`half4(rgb * a, a)`), apply blue-noise or triangular dithering on subtle dark luminance ramps (preventing 8-bit AMOLED banding), pause uniforms when idle/static, pre-compile off interaction frames, and degrade cleanly to flat stepped surfaces under `useReducedMotion()`.
- **Pixel-Art & PixelFX Integration Law:** Crisp pixel badges, micro-icons, and earned PR/milestone `/pixelfx` sheets must render via Skia with `FilterMode.Nearest` at exact integer scale factors (zero blurry bilinear filtering) and integrate deliberately alongside the sleek GPU instrument aesthetic rather than noisy ambient spam.
- **Android 12+ Foreground Service & Release Law:** Any service started via `startForegroundService` (`modules/haki-rest-timer`) must call `startForeground()` before `stopSelf()`. Batch native dependency changes upfront and verify CI APK builds preserve R8/ProGuard keep rules and 16 KB ELF page alignment.
- **Clean-Slate Directories:** Keep `legacy-ui/`, `legacy-reference/`, `docs/rebuild/`, `src/ui/`, and `src/design-system/` permanently deleted (`tests/audit/phase3Guards.test.ts`). Place new architecture specs in `docs/blueprint/` and new reusable primitives in `src/kit/` + `src/theme/`.

---

## 6. Locked Editorial Design & Logger Laws (Gate G1)

- **Mandatory Full-Figure Sculpted Anatomy (Zero Feet Clipping):** Always render the complete bilateral human figure (`assets/anatomy/{front,back}_{dark,light}.png` mapped inside `14`-region hitboxes from `src/graphics/anatomy/anatomyVectors.ts`) head-to-toe with both feet cleanly visible above a soft ground contact shadow — NEVER use bottom fade masks that chop or dissolve the figure's feet. Dock `Front | Back` and utility icons in the top header rail away from elbow leader callouts, and keep primary `Start` actions separated by `>= 12 dp` from secondary buttons and bottom tabs.
- **Uniform Accent Color Grammar:** Enforce strictly consistent meaning for every accent across all screens:
  - **Surgical Crimson (`#E04F5C` / `#B82937`):** Active selection, active rest/logging timers, primary chart curves, and low-volume/gap alerts ONLY.
  - **Mineral Sage (`#79B490` / `#2C6243`):** Completed sets, on-target/progressing health states, and achieved milestones/goals ONLY.
  - **Monochrome Carbon/Paper Ink:** All static headers, baselines, structural containers, and non-active pills.
- **Layman-First Everyday Copy:** Present all training telemetry in plain human language (`Estimated 1-Rep Max`, `Reps left in tank`, `Up next`, `Weekly Balance`, `Needs +2 sets`, `Weight Lifted`, `Est.`) — avoid raw technical jargon (`e1RM`, `MEV/MAV/MRV`, `RIR`, `EST`) on primary user labels.
- **Monochrome Alabaster & Surgical Crimson Co-Flagship Standard (Orange Obsidian Rejected):**
  - Preserve `>= 70%` quiet negative space on home/atlas stages with max `1` active elbow focus pointer unless drilling deeper.
  - Dark surfaces use Pure Carbon Charcoal (`#0A0A0A` ground, `#141414` surface, `#1F1F1F` elevated, strictly `R >= B` neutral — zero orange/warm brown or cool olive cast); Light surfaces use Museum Paper (`#F7F6F2` ground, `#FFFFFF` surface, `#EBE9E2` elevated).
  - Strictly matte Alabaster Bone (`#F4F2EC`) primary CTAs in Dark mode and Carbon Obsidian (`#111111`) in Light mode — zero outer button glows, zero neon halos, zero orange accents, zero purple/violet hues (`OKLCH 270°–330°`), zero middots (`·`), and zero eyebrow kickers above titles.
  - Accent hierarchy stays locked to **Surgical Crimson Oxide** (`#E04F5C` Dark / `#B82937` Light — reserved sparingly for active muscle focus & timer arcs) and **Mineral Sage** (`#79B490` Dark / `#2C6243` Light). Every visible label, metric, and interactive control must clear WCAG AA (`>= 4.5:1` tertiary ink, `>= 7.5:1` secondary ink).
  - **Tactile Motion & Zero-Truncation Budget:** Every workspace change, Front/Back anatomy flip, numeric step change, and modal sheet MUST ship perceptible Reanimated v4 spring transitions (`useReducedMotion()` respected), reliable Android haptic feedback (`TurboHaptics` JSI + direct Android `Vibration` LRA fallback when older APKs lack `TurboHaptics`), and responsive/wrappable layouts with zero truncated buttons or logger readouts.
  - Do NOT display retro pixel-art badges or noisy PixelFX across editorial navigation or logging chrome; restrict subtle earned sparks strictly to rare hidden milestones (`< 1s`, never colliding with text or icons).
- **Effortless Auto-Jump Logger & Zero-Collision Rest Lane (Rolling Weight Meters Banned):**
  - **Rolling weight wheels, Vernier dials, and old multi-column logger tables are permanently banned.**
  - Pre-fill Weight and Reps cleanly from progression/last-session defaults, pair spacious tap-to-type displays with `>= 48 dp` `−` / `+` tactile steppers, one clean `0..4` RIR strip, and a matte `Log Set` bar that triggers predictive **auto-jump** (`Weight → Reps → Next Set → Next Exercise`) with 1-tap `Undo` and 1-tap override.
  - Render active Rest Timer strictly inside its own **permanently reserved top header lane** (adjacent pill with subtle countdown arc and `+30s`) so it NEVER overlaps, truncates, or covers exercise titles, inputs, or action bars.
- **Typography Voice:** Editorial display/muscle/lift titles in `Newsreader`, controls in `Plus Jakarta Sans`, and sets/weights/timers in tabular `JetBrains Mono`.
- **Critically-Damped, Zero-Overshoot Motion Standard (No Rubber Bounce):**
  - Every spring must be critically damped (`zeta >= 0.90`, `damping >= 30` on switches/presses/settles) and timing curves use exponential settle (`Easing.out(Easing.cubic)`) — **zero rubber scale pops** (`1.12x`) on logger digits, **zero throbbing rest pills**, **zero wobbling `FadeInDown` card bounces**.
  - Numeric steps animate via subtle **vertical odometer settle** (`translateY: 6 -> 0`, `opacity: 0.35 -> 1`, `160 ms`); button presses crisp to `scale: 0.985` (`100 ms`); front/back anatomical breathing halos stay calm (`1.0 -> 1.28` over `2400 ms`).
- **Tactile Switches, Directional Depth & Frosted Scrims:**
  - Interactive boolean controls use custom `EditorialToggle` switches (`>= 48 × 48 dp` hitbox, `52 × 30 dp` sliding pill track, critically-damped thumb slide + subtle press stretch, `role="switch"`).
  - Surfaces layer directional SVG gradients (`surfaceGradient`), subtle `1 px` specular top rims (`specularRim`), directional drop shadows (`getElevationStyle` — never neon centered halos), and translucent `blurScrim` header/action docks.
- **Anti-Accidental-Touch Spacing & Edge Safety:**
  - Enforce `>= 48 dp` primary/stepper targets, `>= 8–12 dp` separation gaps between adjacent interactive controls (`+30s` vs. `× Skip`, `RIR` cells, and `Log Set` vs. `Undo`), and `>= 24 dp` horizontal edge clearance away from Android system back-swipe margins.
- **Earned Sakuga / PixelFX Micro-Celebrations (`EarnedVfxBurst`):**
  - Strictly reserved for genuine earned milestones (completing final lift sets, hitting PRs, or explicit sensory previews), rendered in dedicated non-colliding telemetry slots (`<= 450 ms`), themed to Surgical Crimson (`#E04F5C` / `#F4F2EC` Dark; `#B82937` / `#2C6243` / `#101010` Light) with zero semi-alpha blur, and completely disabled under `useReducedMotion()`.
- **Locked Phase 3 IA & Multi-Screen Ergonomics (`/grill-me` Lock):**
  - **3-Tab Quiet Shell + Focused Active Workout:** Bottom navigation stays calm (`Train`, `Programs`, `History`) with an expandable full-screen Active Workout focus route and a thin non-colliding Resume bar when mid-session.
  - **Spacious Pushed Architecture (Vast Across Screens):** Never cram dashboards into one crowded scroll page; push calm dedicated screens (`WorkoutDetail` / Tape Review, `LiftDossier`, `BodyTrend`, `IronPassport`, `ProgramStudio` / `SplitSimulator`, `SettingsVault`) keeping `>= 65–70%` breathing room, subtle ambient Skia liveliness (`EDITORIAL_SURFACE_SKSL` / smooth path reveals), and progressive disclosure in the Logger (`Lift Menu` TrueSheet + conditional Load Mode chip).
  - **Vast 3-Screen Onboarding:** Instrument calibration (`Carbon/Paper` + `KG/LB`), baseline/starter program or quick log import, and a rewarding deterministic calibration transition into `Train`.
  - **Factual Iron Passport (No Gamification):** Record milestone plates, BW multiples, club totals, and `"N sessions on plan"` adherence factually as archival records without streak flames or XP badges.


