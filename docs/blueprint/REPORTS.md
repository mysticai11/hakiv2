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
