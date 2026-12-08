---
name: haki-motion-craft
description: >-
  Guides implementation of HAKI's 120Hz physics motion, 3-plane material depth,
  Skia v3 Atlas Sakuga VFX, 16x16 pixel-foil archival stamps, interactive Skia
  charts, reactive SkSL backgrounds, worklet haptics, and cross-platform
  EditorialSheet modals on Expo 58 + Reanimated 4 + Skia 3.14.
  Use whenever building or upgrading any HAKI screen, sheet, chart, or visual primitive.
---

# HAKI Motion, Skia v3 & Material Craft Runbook

## 1. Verified `react-native-skia@3.14.0` Capabilities & Boundaries

- **Available & Preferred:** `<Canvas>`, `<Fill>`, `<Shader>` (`Skia.RuntimeEffect.Make`), `<Atlas>` + `useImageAsTexture` (`FilterMode.Nearest`, `MipmapMode.None`), `<Path start={0} end={t} />`, `interpolatePaths` (always guarded with `prevPath.isInterpolatable(nextPath)`), and Reanimated `useDerivedValue` uniform records. After any pre-import `RNSkiaModule.install()` probe in `src/graphics/skiaGuard.ts`, ensure `ensureSkiaWorkletBridge()` registers `ReactNativeSkia` custom serializable and `__skiaScheduleOnUI`.
- **Does NOT Exist:** `makeImageFromView` is NOT in `react-native-skia@3.14.0`. Never reference it. For screen-level theme transitions (`ThemeWipeOverlay`), animate GPU-only `transform: [{ scale }]` + `opacity` (or a Skia SkSL iris shader) — never per-frame `width`/`height` layout properties.
- **Module-Level Guard:** Cache `require('react-native-skia')` once at module load behind `isSkiaGpuAvailable()` and always expose a clean fallback path for Jest (`!isSkiaGpuAvailable()`), Web, and `useReducedMotion()`.
- **Single Shared Tab Canvas:** Wrap the main tab shell inside ONE `EditorialSurface` + ambient context (`spotXShared`, `spotYShared`, `triggerRipple()`) rather than spawning multiple simultaneous full-screen Vulkan canvases across tabs.
- **SkSL Material Split:** Drive `u_paperStrength` (`0.0` Dark pure dithered carbon vs `1.0` Light embossed laid cotton paper tooth), keep `half4(half3(rgb) * alpha, alpha)` premultiplied alpha + `triNoise`, and render any SVG cotton paper fallback ONLY when `!skiaBackdrop`.

## 2. 3-Plane Materiality & Physics-Gliding Controls

- **3 Distinct Planes (`src/theme/tokens.ts`):**
  - *Recessed Well (`palette.well` + `wellBorder`):* Tracks (`SlidingTrackSelector`), sunken troughs.
  - *Ground (`palette.ground`):* Quiet canvas (`#0B0B0B` Dark / `#EBE5D7` Light Cotton).
  - *Raised Surface (`palette.surface` + `surfaceGradient` + `bevelTop` + `getElevationStyle`):* Tactile cards and lifted gliding thumbs casting true directional shadow (`castShadow` / `contactShadow`).
- **`SlidingTrackSelector`:** Prefer magnetic gliding tracks (`Gesture.Pan()` + tap + `MOTION.springs.glide` + velocity stretch + live `triggerWorkletHaptic('selection')` detent on index crossing) over bordered boxes for `0..4` effort, bottom dock indicators, and compact segmented choices. Minimum height `>= 48 dp`.

## 3. Worklet Haptics (`src/native/haptics.ts`)

- Capture the shareable `triggerHaptics` JSI HostFunction once on JS startup, mirror `hapticsEnabled` inside Reanimated `makeMutable(true)` (safely guarded if imported in Vitest Node env), and execute `turboTrigger(type)` directly inside worklets with `scheduleOnRN(fallbackWorkletTick, type)` fallback when native TurboHaptics is absent.
- Never fire both `TactileButton` and caller haptics on the same press (`silentHaptic?: boolean` when caller owns specialized haptics such as `haptics.logSet()`).

## 4. Cross-Platform Modals (`EditorialSheet.{tsx,web.tsx}`)

- `@lodev09/react-native-true-sheet@4.2.0`'s Web entry requires `@radix-ui/react-dialog` (not installed). Wrap EVERY modal sheet in `src/kit/EditorialSheet` (`TrueSheet` + `sheetRegistry` on Native, 3-plane styled `Modal` on Web) so `npm.cmd run build` passes cleanly everywhere. Track `isPresentedRef` so `TrueSheet.dismiss()` never fires before `present()` mounts the native view, and wrap `.present()` / `.dismiss()` promises with `.catch(() => {})`.

## 5. 3-Tier `<Atlas>` Sakuga & `16×16` Pixel-Foil Archival Stamps

- **Sprite Generation (`pixelfx`):** Render `1×` horizontal sheets with `light: 0` and zero semi-transparent alpha (`node C:\Users\singh\.gemini\config\skills\pixelfx\tools\render.mjs <fx> --sheet --opts ...`), verifying with `check.mjs`:
  - Tier 1 (`glint_{dark,light}.png`, `~280 ms`): `impacts/hit-spark` on genuine newly-completed lift blocks + background ripple.
  - Tier 2 (`pr_parry_{dark,light}.png`, `~480 ms`): `impacts/parry` on true PRs + `40 ms` card recoil (`MOTION.springs.recoil`) + `prPulse()`.
  - Tier 3 (`finish_lock_{dark,light}.png`, `~550 ms`): `pickups/collect-burst` on session finish / calibration lock.
- **Archival Seals (`pixel-art`):** Author `16×16` `1×` sprite-text icons (`python -B C:\Users\singh\.gemini\config\skills\pixel-art\tools\grid.py` + `check.py`), rendered `2×` = `32 dp` nearest-neighbor inside `ArchivalPixelSeal` with diagonal specular foil sweep strictly for `IronPassport`, shareable PR cards, and Vault backup seal.

## 6. Poster Export Pipeline (`PosterStudioScreen`)

- Render off-screen/scaled posters cleanly inside a Skia `<Canvas ref={canvasRef}>` (complete high-DPI composition including background/photo/scrim, typography, stats, plates, exercise/recap data, carved figure, and nearest-neighbor `ArchivalPixelSeal`, with crisp RN/SVG fallback on Web/Jest), call `canvasRef.current?.makeImageSnapshot()` -> `image.encodeToBase64()`, write `poster.png` to `FileSystem.cacheDirectory` (`expo-file-system`), and hand off via `expo-sharing` (`shareAsync`) or `expo-media-library` (`saveToLibraryAsync`) with explicit graceful fallback on Web.

## 7. Cross-Screen Micro-Motion & Calibration Choreography

Every pushed studio screen (`SplitSimulator`, `MesocyclePlanner`, `WorkoutDetail`, `ExerciseLibrary`, `LiftDossier`, `BodyTrend`, `IronPassport`, `PosterStudio`, `SettingsVault`) must use the same critically-damped `Reanimated 4` craft as `Train` and `ActiveWorkout`:
- **Staggered Entrance:** Major vertical cards/sections enter with `FadeInDown` calibrated to `MOTION.durationMs.enter` (disabled under `useReducedMotion()`).
- **Structural Reflow:** Dynamic lists (split lifts, workout sets, weigh-ins, tape logs, blocks) apply `LinearTransition.springify().damping(22).stiffness(280)` (`zeta >= 0.90`) so additions/reorders/removals glide smoothly.
- **Plan Calibration Approval (`~1.8 s`):** Three sequential telemetry checkpoints (`Analyzing weekly volume balance` -> `Checking recovery spacing` -> `Locking progression targets`) drive a spring ring + Tier-3 `<Atlas>` Sakuga lock + `haptics.confirm()` (instant under `useReducedMotion()`).
- **Volumetric 3D Anatomy, Ghost-Touch Gate & Shared Feedback:** Drive `SculptedAnatomyStage` with cylindrical Skia `RuntimeEffect` lighting + `1 px` rim highlight and lifted Dark Carbon muscle contrast (`L13`), strict `>= 8 dp` pan / `< 6 dp` tap release hysteresis + `>= 220 ms` drag cooldown (`T14`), `react-native-sortables` drag handles in ordered workout editors (`T6`), and one root `ToastSnackbar` (`5 s` Undo window, `C13`).

## 8. ESLint Token & Verification Discipline

- Never write hex colors, `rgba(...)`, physical `marginLeft`/`Right`, `.toFixed()`, inline `kg`/`lb`, `runOnJS`, or raw numeric animation `duration` literals outside `src/theme/` and `src/domain/formatters/`. Register every animation timing in `MOTION.durationMs` and keep every `MOTION.springs` entry critically damped (`zeta >= 0.90`).

## 9. `HAKI_Motion_Kit` Primitives & Reanimated 4 Bridge (`src/motion/*`)

- **Standardized Motion Kit:** Place portable physics primitives in `src/motion/` (adapted from `docs/blueprint/motion-kit/`): `<Press>` (volume-preserving squash `sy = 1 - depth * d`, `sx = 1 + (1 - sy) * 0.45`, `perspective: 800` corner tilt, forwarding `testID` / `accessibility*` / `hitSlop`), `<Rail>` (single-label `interpolateColor`, velocity smear `scaleX`/`scaleY`, logarithmic edge rubber-band, projected-velocity snap, pan edge safety `activeOffsetX: [-6, 6]` / `failOffsetY: [-12, 12]`), `<RollingNumber>` (right-anchored character `Glyph` odometer keyed from right), `useHoldRepeat` (`400 ms -> 120 ms -> 60 ms` halts at `min`/`max`), `useRestTimer` (`Date.now()` end-timestamp), and `haptics.ts` (70 ms tick gate bridged directly to `hapticsEnabled` in `src/native/haptics.ts`).
- **Reanimated 4 & ESLint Compliance:** Always import `scheduleOnRN` from `react-native-worklets` (NEVER `runOnJS` from `react-native-reanimated`), route unit math/formatting cleanly through `src/domain/formatters/` (zero `.toFixed()` or inline unit literals in `src/motion/`), and consume animation timings from `MOTION.durationMs`.
- **Authentic GPU Radial Theme Wipe (`ThemeWipeOverlay`):** Theme transitions must animate a true circular GPU iris reveal anchored to the tapped toggle coordinates (`radial` shader + soft rim luminance over `MOTION.durationMs.slow`), never a 1-frame translucent alpha flash, degrading instantly under `useReducedMotion()`.
- **Verification Gate:** Run `bash scripts/verify-motion.sh` (scanning both `src/` and `app/`) alongside `CI=true npm.cmd run verify`.
- Verify every brick with `npm.cmd run verify` AND `npm.cmd run build` (cleaning `dist/` after check).
