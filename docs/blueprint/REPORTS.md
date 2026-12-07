# HAKI Clean-Slate Rebuild — Phase Reports

## Phase 0 Report (`2026-12-07`)

- **Clean-Slate Baseline & Hygiene:**
  - Committed clean-slate baseline snapshot after deleting `legacy-ui/`, `legacy-reference/`, `docs/rebuild/`, `src/ui/`, `src/design-system/`, old `src/theme/`, and old `app/` routes.
  - Purged tracked stale spec in `public/assets/aistudio/`, stale local `dist/`, stale Maestro flows (`tests/maestro/`), `legacy-reference` quarantine blocklist in `metro.config.js`, stale design-guide text in `docs/DECISIONS.md`, old tile comment in `src/graphics/anatomy/anatomyVectors.ts`, and replaced `src/navigation/types.ts` with a minimal `{ BlankSlate: undefined }` stub.
- **Workflow Rules & Skill Updates (`/learn`):**
  - Reinforced zero-carryover mandate in `AGENTS.md` §0 and appended §5 locking the approved stack, banned packages, SkSL premultiplied alpha + dithering + Reduce Motion rules, nearest-neighbor `PixelFX` laws, and clean-slate paths (`docs/blueprint/`, `src/kit/`, `src/theme/`).
  - Created `.agents/skills/haki-rebuild-gates/SKILL.md` encoding Gates G0–G6 and the Android Dev Client workflow.
- **Static & Native Fixes:**
  - Fixed `eslint.config.mjs` Guardrail 3 overriding Guardrail 2's `TemplateElement` raw-color check and banned `@shopify/react-native-skia` imports.
  - Fixed `modules/haki-rest-timer/.../RestTimerForegroundService.kt` (`ensureForegroundBeforeStop()` ensures `startForeground()` runs before `stopSelf()` on expired `ACTION_UPDATE`, plus replaced `"Rest · $exerciseName"` middot) and updated `tests/audit/sprint0Claims.test.ts`.
- **Batched Native Engine Upgrade:**
  - Upgraded `@shopify/react-native-skia` -> `react-native-skia@^3.14.0`; added `expo-build-properties@~58.0.12` (`android.minSdkVersion: 26` in `app.config.ts`), `react-native-turbo-haptics@^1.2.0`, `react-native-sortables@^1.10.1`.
  - Updated `plugins/withHakiAndroidReleaseHardening.js` ProGuard rules (`com.reactnative.skia.**`, `com.turbohaptics.**`), `src/graphics/skiaGuard.ts`, `jest.config.js`, `vitest.config.ts`, `tests/shims/{expoAudio,turboHaptics}.ts`, and `src/native/{haptics,audio}.ts` (with offline `assets/audio/rest_chime.wav` + `tests/native/hapticsAndAudio.test.ts`).
- **Automated Verification:** Confirmed green via `npm.cmd run verify` (`tsc --noEmit`: 0 errors; `eslint src app tests scripts app.config.ts`: 0 errors/warnings; `vitest run`: 26/26 test files, 138/138 tests passing; `jest --config jest.config.js`: 1/1 suite, 2/2 tests passing) and `npm.cmd run build` (`890` modules bundled cleanly with `assets/audio/rest_chime.wav` (`32KB`)).
- **Untested on Hardware Yet:** Physical Android APK compilation (`.github/workflows/android-apk.yml`, `build_variant: debug`, `arm64-v8a`) and on-device Graphite/Vulkan + Turbo Haptics + foreground rest timer test pending user CI Dev Client run.


## Phase 1 Report (`2026-12-07`) — HARD STOP AT GATE G1

- **Brand Identity & Logo Concepts (`/logo-design`):**
  - Authored and iteratively visually refined 3 single-path monochrome marks + wordmark lockups (`Tension H`, `Cantilever Plinth`, `Keystone HK`).
  - Replaced v1 `Shear H` after visual inspection caught that its diagonal bridge read like Cyrillic `И` at `16 px`; v2 `Tension H` resolved legibility across `256 / 64 / 32 / 16 px` chips.
  - All 6 SVGs passed `svg_audit.py` at `100/100 (0 issues found)` and rendered cleanly to `docs/blueprint/renders/haki_logo_concepts_greyscale.{png,svg}`.
- **Pixel-Art Badges & Dual-Theme PixelFX Specimens (`/pixel-art` + `/pixelfx`):**
  - Authored 4 BOM-free UTF-8 `16x16` badges (`pr_crown`, `streak_spark`, `target_lock`, `vault_key`) via `grid.py` (refined `target_lock` center pixels after visual check).
  - Exported 10 non-violet dual-theme `/pixelfx` bursts (`fx_dark` `light: 0.75–0.8`, `fx_light` `light: 0.0`) and verified `semi_alpha=0` across all 5 Light-mode peak frames (`hit_spark_light`, `crit_hit_light`, `level_up_light`, `collect_burst_light`, `achievement_light`) on `docs/blueprint/renders/haki_pixelfx_specimens.png` (`264,020` bytes).
- **3 High-DPI Clean-Slate Direction Boards (`docs/blueprint/DIRECTION.md`):**
  - Rendered `direction_a_stadium_telemetry.png` (`757,223` bytes), `direction_b_bathymetric_contour.png` (`798,424` bytes), and `direction_c_monolith_architect.png` (`552,287` bytes) directly from real `src/graphics/anatomy/anatomyVectors.ts` bilateral geometry with live non-banned Google Fonts, SVG marks, and PixelFX previews.
  - Completed round-2 visual polish pass adding `Weekly Cadence M–S` bars in Direction A, separating `crit-hit` PixelFX from `@3` in Direction A, spacing `Nov 08 / Nov 24 / Dec 07` evenly in Direction B, and replacing Direction C's 3-tile row with an inline open bar.
  - Authored `docs/blueprint/DIRECTION.md`, `HAKI_PHASE1_GATE_G1.md`, and `learning_proposal_phase1.md` with zero UI (`src/theme/`, `src/kit/`, `app/`), `AGENTS.md`, or `.agents/` modifications (plus 1 standalone `perf(domain)` monomorphic inner-loop refactor in `src/domain/selectors/train.ts` (`selectPRLedgerEntries` / `accumulatePRLedgerSets`) keeping the B5 `< 25 ms` benchmark green).
- **Automated Verification:** Confirmed green via `npm.cmd run verify` (`tsc --noEmit`: 0 errors; `eslint src app tests scripts app.config.ts`: 0 errors/warnings; `vitest run`: 26/26 test files, 138/138 tests passing; `jest --config jest.config.js`: 1/1 suite, 2/2 tests passing).


## Phase 2 Report (`2026-12-07`) — HARD STOP AT GATE G2

- **Gate G1 & `/learn` Lock (`AGENTS.md` §6 + `.agents/skills/haki-rebuild-gates/SKILL.md`):**
  - Applied owner-approved editorial laws and tooling/profiling guardrails (`§6` Warm Obsidian + Museum Paper, sculpted figure mandate, permanent ban on rolling weight drums/Vernier wheels, Effortless Auto-Jump Logger + non-colliding top Rest Timer lane, `Newsreader` + `Plus Jakarta Sans` + `JetBrains Mono`).
- **Assets & Theme Engine (`src/theme/` + `assets/`):**
  - Derived and bundled 4 lossless sculpted bilateral anatomy assets (`assets/anatomy/{front,back}_{dark,light}.png`) preserving terracotta & mineral sage muscle relief across Warm Obsidian (`#0A0A09`) and carved limestone (`#F7F5F0`).
  - Downloaded and SFNT-verified (`00010000`) 8 static OFL `.ttf` fonts (`Newsreader-{Regular,Medium,SemiBold}.ttf`, `PlusJakartaSans-{Regular,Medium,SemiBold,Bold}.ttf`, `JetBrainsMono-Medium.ttf`) inside `assets/fonts/` and declared `*.png` / `*.ttf` in `src/assets.d.ts`.
  - Built `src/theme/{tokens,shaders,ThemeProvider,index}.ts(x)`: harmonized Warm Obsidian (`#0A0A09` / `#151412` / `#1F1E1B`, strictly `R >= B`) + Museum Paper (`#F7F5F0` / `#FFFFFF` / `#ECE9E1`) with lifted text/interactive contrast (`>= 4.5:1` tertiary, `>= 7.5:1` secondary, `>= 12:1` primary) and premultiplied-alpha dithered `EDITORIAL_SURFACE_SKSL`.
- **Reusable Editorial Primitives & Live Gallery (`src/kit/` + `app/dev/PrototypeGallery.tsx` + `src/App.tsx`):**
  - Built `EditorialSurface`, `BrandMark` (`Tension H`), `TactileButton`, `SculptedAnatomyStage` (14-region tap hitboxes + bottom fade dissolve + single elbow leader), `MuscleDiveSheet` (native `TrueSheet` + Back Arbiter registration + `.web.tsx` Modal fallback so Web export bundles cleanly without optional DOM peers), `EffortlessLoggerStage` (permanently reserved top Rest Timer lane, `48 dp` steppers, tap-to-type `Weight -> Reps` auto-jump, `0..4` RIR strip, 1-tap `Undo` via `findNextAutoAdvanceTarget`), and `ThemeWipeOverlay`.
  - Built interactive 3-tab `app/dev/PrototypeGallery.tsx` (`Train`, `Log`, `Lab`) and wired `KeyboardProvider` + `ThemeProvider` inside `src/App.tsx` (zero changes to `package.json`, `app.config.ts`, `modules/`, or `android/`).
- **Automated Verification & Bundling:**
  - `npm.cmd run verify` passed exit code `0`: `tsc --noEmit` (0 errors), `eslint src app tests scripts app.config.ts` (0 errors/warnings), `vitest run` (`27/27` test files, `141/141` tests passing including `tests/theme/editorialTokens.test.ts`), `jest --config jest.config.js` (`2/2` suites, `4/4` tests passing including `tests/components/prototypeGallery.test.tsx`).
  - `npm.cmd run build` passed exit code `0`: `expo export --platform web` bundled `1331` modules and `15` assets (`4` sculpted PNGs, `rest_chime.wav`, `10` TTF fonts); cleaned up transient `dist/`.
- **Untested on Physical Hardware (Gate G2):** On-device Android 120Hz Graphite/Vulkan shader, `TrueSheet`, Turbo Haptics, and keyboard auto-jump feel pending owner sign-off via `npx expo start --dev-client`.

### Phase 2 Gate G2 Hardware Polish (`2026-12-07`)
- **Accent & Figure Overhaul (`AGENTS.md` §6):** Replaced orange obsidian (`#EE6C3E` / `#0A0A09`) with **Monochrome Alabaster & Surgical Crimson** (`#0A0A0A` / `#141414` / `#1F1F1F` Dark, `#F7F6F2` / `#FFFFFF` / `#EBE9E2` Light, `#E04F5C` / `#B82937` Surgical Crimson) and re-tinted all 4 sculpted anatomy PNGs cleanly in `assets/anatomy/`.
- **Android Haptics & Zero-Truncation Layout:** Added direct Android LRA `Vibration.vibrate` pulse fallback in `src/native/haptics.ts` (`getHapticsEngineMode()`) for immediate tactile clicks when running over Metro on older Dev Client APKs; eliminated text clipping and awkward gaps in `TactileButton.tsx`, `EffortlessLoggerStage.tsx` (Lane 1, auto-jump preview, and `Log Set` + `Undo` row), and `PrototypeGallery.tsx` (`2×2` haptic grid).
- **120Hz Reanimated Motion Overhaul:** Added shared-axis `FadeInDown` workspace transitions, spring-driven sliding tab indicator bar, breathing Surgical Crimson muscle focus halo + sliding `Front | Back` pill + `FadeIn` cross-flip on `SculptedAnatomyStage`, spring digit pop pulses + `FadeInRight` lift transitions + `LinearTransition` rail/undo choreography on `EffortlessLoggerStage`, and an expanding circular iris sweep on `ThemeWipeOverlay`.
- **Verification:** `npm.cmd run verify` (`27/27` Vitest `141/141`, `2/2` Jest `4/4`, `tsc` 0, `eslint` 0) and `npm.cmd run build` (`1331` modules / `15` assets) passed cleanly (`exit 0`).
