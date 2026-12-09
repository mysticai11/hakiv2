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
- **Skia v3 Guard & Path Morph Safety:** Whenever `src/graphics/skiaGuard.ts` probes `RNSkiaModule.install()` early, it MUST call `ensureSkiaWorkletBridge()` afterwards so `ReactNativeSkia` custom serializable and `__skiaScheduleOnUI` register in `react-native-worklets`. Always guard `interpolatePaths` with `prevPath.isInterpolatable(nextPath)` and never call `TrueSheet.dismiss()` before the sheet has been presented.
- **Clean-Slate Directories:** Keep `legacy-ui/`, `legacy-reference/`, `docs/rebuild/`, `src/ui/`, and `src/design-system/` permanently deleted (`tests/audit/phase3Guards.test.ts`). Place new architecture specs in `docs/blueprint/` and new reusable primitives in `src/kit/` + `src/theme/`.

---

## 6. Locked Editorial Design & Logger Laws (v6 Lock)

- **Glossary, Whitespace & RIR-Only Progression:** Use one strict vocabulary everywhere (`Exercise`, `Workout`, `Session`, `Load`, `Body weight`, `Plan`, `Block`). Separate paired metadata with a middot flanked by non-breaking spaces (`80\u00A0kg\u00A0·\u00A02:30\u00A0rest`) so units never wrap away from values; avoid `/` separator symbols. Autoregulate progression strictly from logged RIR and performance. **Permanently retired (user decision 2026-12-09):** the manual Energy/Readiness toggle and `readinessStore.ts`, the `Today's Energy` sheet, and the `Quick Fresh` sheet (`TrainFreshSheet.tsx`) — never rebuild them. Step loads cleanly in the active display unit (`lb` / `kg`) with single-decimal body weight formatting, and never default non-bodyweight lifts to `BW`.
- **Shared Chrome, Touch Safety & 3D Volumetric Stage:** Apply a shared safe-area `ScreenHeader` (`insets.top`) and dynamic `useBottomOverlayHeight()` scroll padding everywhere. Replace permanent inline `Undo` buttons in Logger with a shared 5 s `ToastSnackbar`; separate destructive links by `>= 16–24 dp` (`RESET` typing for data wipe); require `>= 8 dp` pan / `< 6 dp` tap release gating + drag cooldown on the 3D Skia volumetric-shaded anatomical stage; keep ruled paper lines strictly underneath content at `<= 6%` opacity and align inner highlight radii with outer card radii.
- **Movable 3D Turntable Anatomy (Zero Feet Clipping):** Render the complete carved bilateral figure (`assets/anatomy/{front,back}_{dark,light}.png` mapped inside `14`-region `src/graphics/anatomy/anatomyVectors.ts` hitboxes) intact head-to-toe over a grounded directional contact shadow with cylindrical volumetric Skia shading + `1 px` silhouette rim light and non-color `Loaded / Fresh` legend — NEVER use bottom fade masks chopping feet. Drive horizontal rotation via `Gesture.Pan()` + `withDecay` momentum + critically-damped `0°`/`180°` settle (`perspective: 950`, width-clamped bounds, cosine-faded elbow leader) paired with an accessible `48 dp` `180°` orbital button (zero static top-bar `Front | Back` pills). Keep `Start` CTAs separated by `>= 12 dp` from secondary controls and tabs.
- **3-Plane Material Depth & Uniform UI Accents (Zero Coral/Orange UI Chrome):** Preserve carved musculature artwork in `assets/anatomy/*.png` intact while keeping UI accents 100% free of cheap coral/amber/orange:
  - **Dark Carbon (4-level depth, source of truth `src/theme/tokens.ts` + `tests/theme/editorialTokens.test.ts`):** Recessed well (`#090A0C`) < Canvas ground (`#0D0E10`) < Card surface (`#151619`) < Elevated (`#1C1E22`), each with a 1 dp top specular lip, accented with warm ivory CTA (`#F3F1EA`, ink `#0D0E10`).
  - **Daylight Paper (4-level depth):** Recessed well (`#E3DDD1`) < Canvas ground (`#F1EDE4`) < Card surface (`#FAF8F4`) < Elevated (`#FFFFFF`), accented with ink CTA (`#141518`).
  - **Native RN stack only:** bundled `Newsreader` / `Plus Jakarta Sans` / `JetBrains Mono` fonts and native `expo-audio` `.wav` cues (`mixWithOthers` so gym music never pauses). Never introduce Web Audio, DOM, CSS or Tailwind APIs into native code. `public/assets/aistudio/` stays permanently deleted.
  - **Mineral Sage (`#79B490` / `#265A3C`):** Completed sets, on-target goals, and positive progression ONLY.
  - **Danger (`#DC6E76` / `#8C2D2D`):** Destructive/validation error states ONLY (never decorative UI).
- **Layman-First Copy & v3 Labels:** Present telemetry in plain language (`Estimated 1-Rep Max`, `Reps left in tank`, `Up next`, `Weekly Balance`, `Needs +2 sets`, `Weight lifted`, `Est.`) — zero raw jargon (`e1RM`, `MEV/MAV/MRV`, `RIR`), zero purple/orange hues (`OKLCH 270°–330°`), Strength Standards labeled `"Approximate guide"`, and CSV Import labeled `"Beta — review mappings before importing"`. Clear WCAG AA (`>= 4.5:1` tertiary, `>= 7.5:1` secondary, `>= 12:1` primary).
- **Physics-Backed Living Skia Background & Modern Gliding Selectors:**
  - `EditorialSurface` drives a 120Hz Skia v3 SkSL lightfield (`u_spot`, `u_paperStrength`, `u_ripple`) spring-coupled to 3D turntable yaw, scroll velocity, and milestone shockwave pulses (`u_paperStrength = 0.0` pure dithered Carbon Dark vs `1.0` embossed Cotton Paper Light; static under `useReducedMotion()`).
  - Replace static bordered selection boxes (`0..4` effort strip, bottom dock, segmented options) with `SlidingTrackSelector` — recessed machined wells housing a raised top-bevel thumb that glides magnetically on tap **or** horizontal pan with live `triggerWorkletHaptic('selection')` detents.
- **Effortless Auto-Jump Logger & Zero-Collision Rest Lane (Vernier/Rolling Wheels Banned):**
  - Pre-fill Weight (`snapToStepKg`) and Reps cleanly, pair tap-to-type displays with `>= 48 dp` `−` / `+` accelerated steppers, gliding `0..4` effort track, and matte `Log Set` driving predictive auto-jump (`Weight -> Reps -> Next Set -> Next Exercise`) with 1-tap `Undo` and persisted resume cursor. Dock active Rest Timer inside its permanently reserved top header lane with `>= 48 dp` `+30s` / `× Skip` (`>= 10 dp` deadzone).
- **Typography, Critically-Damped Motion, Switches & Targets:**
  - `Newsreader` display titles, `Plus Jakarta Sans` controls, tabular `JetBrains Mono` readouts. All springs critically damped (`zeta >= 0.90`, zero rubber bounce); directional digit odometer settles (`160 ms`); `EditorialToggle` (`>= 48 × 48 dp` hitbox); `>= 48 dp` primary/stepper targets, `>= 8–12 dp` control gaps, `>= 24 dp` horizontal edge clearance.
- **3-Tier Skia `<Atlas>` Sakuga & `16×16` Pixel-Foil Archival Stamps:**
  - Render `pixelfx` (`light: 0`, `semi_alpha: 0`, Frost/Ink/Sage) via Skia v3 `<Atlas>` + `useImageAsTexture` (`FilterMode.Nearest`, integer `2×`/`3×`, `0` React re-renders, disabled under `useReducedMotion()`): Tier 1 `280 ms` lift-block glint + ripple, Tier 2 `480 ms` true PR parry + `40 ms` card recoil + `prPulse`, Tier 3 `550 ms` session/calibration lock burst.
  - Render bespoke `16×16` (`2×` = `32 dp` nearest-neighbor) foil-sheen archival pixel stamps (`ArchivalPixelSeal`) exclusively on `IronPassport`, shareable `FinishWorkout` PR summary, and Encrypted Vault seal (never in daily nav or logger chrome).
- **Spacious Multi-Screen IA & Full-Feature Parity:** Quiet 3-tab shell (`Train`, `Programs`, `History`) + thin live `Resume` bar. `Train` pairs the clutter-free 3D Turntable hero with a 1-line factual rhythm strip (`Streak / x-of-5 / 7d Load`) and header `Weigh-In` pill (`WeighInSheet` `48 dp` steppers). `History` uses gliding `Timeline | Calendar | Stats | PRs` views, full-visibility Day session cards grouped under Weekly Summary capstone cards, and a full Skia `PosterStudio` (`Day / Week / Month`, `4:5 / 9:16`, `Dark / Light`, `Full / Framed`, optional selfie photo, muscle heatmap, barbell plates). Pushed clean studios (`WorkoutDetail`, `LiftDossier`, `BodyTrend`, `IronPassport`, `SplitSimulator`, `MesocyclePlanner`, `ExerciseLibrary`, `SettingsVault`), `EditorialSheet` cross-platform modals, SQLite-persisted 3-step Calibration onboarding, and calm factual records (zero cartoonish streak flames or XP badges).
- **Non-Punitive Personalization (`excludedMuscles`) & Live Plan Calibration:** Persist optional `excludedMuscles: CanonicalMuscleId[]` in SQLite (`app_settings` + backup allowlist). When a split lacks a muscle group, surface 1 calm science-backed explanation (`Add Exercise` or `Skip This Muscle`); once skipped, zero deficit warnings or low-radar penalties appear anywhere (`SplitSimulator`, `History`, `Train`), with a 1-tap restore tray. Pair live split telemetry (`Push : Pull`, active balance, frequency) with a `~1.8 s` `Calibrating Your Plan` reveal on Save (instant under `useReducedMotion()`).
- **Real-Device Export, Dry-Run Safety & Period Math Parity:** Offscreen Skia poster capture canvases MUST render the complete high-DPI poster composition (selfie/scrim, title, stats, plates, lifts/bars/grid, carved anatomy, `ArchivalPixelSeal`), never blank rectangles. Vault backup restores MUST display `BackupDryRunSummary` before calling `commitRestore`. History `Stats` windows (`7D / 30D / 90D`) MUST anchor strictly to `todayKey` and normalize multi-week muscle sets to weekly averages against weekly targets.



