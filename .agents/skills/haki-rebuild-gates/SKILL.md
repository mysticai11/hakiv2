---
name: haki-rebuild-gates
description: >-
  Guides phased clean-slate frontend rebuild execution for HAKI (Phases 0 through 6),
  enforcing G1/G2 owner approval gates, anti-reskin visible-difference checks, Android
  Dev Client hot-reload verification, and the 20-point Appendix B UX/UI re-audit.
  Use when executing any rebuild phase, gate review, or final verification pass on HAKI.
---

# HAKI Clean-Slate Rebuild Gates (G0–G6)

## Mandatory Stop Gates
1. **Gate G0 (Native Engine & Hygiene):** Complete clean-slate cleanup, ESLint/Kotlin fixes, and the single native batch (`react-native-skia@3.14.0`, `expo-build-properties`, `react-native-turbo-haptics`, `react-native-sortables`), pass `npm.cmd run verify`, and build one Android Dev Client APK via `.github/workflows/android-apk.yml` (`build_variant: debug`, `arm64-v8a`).
2. **Gate G1 (Direction & Brand Lock — HARD STOP):** Deliver 3 structurally distinct app directions (different IA, navigation, logger mechanic, dual Dark/Light palette, shader/pixel-art cohesion) plus `/logo-design` greyscale concepts in `docs/blueprint/DIRECTION.md`. Write zero app screen code until the user explicitly approves a direction.
3. **Gate G2 (Prototype Gallery on Device — HARD STOP):** Build `src/theme/` + 5–6 live signature primitives in `app/dev/PrototypeGallery.tsx` and validate 120Hz gesture feel, haptics, SkSL shaders, PixelFX, and circular Dark↔Light wipe on the user's Android phone via Metro Dev Client before building screens.

## Per-Screen Definition of Done (Phase 3A → 3B)
- Shell and navigation (`3A`) land before individual screens (`3B`).
- Every screen must pass the **Anti-Reskin Check**: layout composition, hierarchy, interaction model, and component anatomy must be genuinely new (zero carryover from any prior HAKI layout, logger table, or button chrome per `AGENTS.md` §0).
- Every control connects to real `src/state/` or `src/domain/` actions — zero decorative buttons or fabricated sample data.
- Ship real loading, empty, error, and undo states matching component geometry; verify `>= 48 dp` primary targets, WCAG AA contrast in both Dark and Light modes, `130%+` font scale, and `useReducedMotion()`.
- Pass `npm.cmd run verify` and update `docs/blueprint/CHECKLIST.md` + `docs/blueprint/REPORTS.md` after each milestone.

## Phase 4–6 Finish Sequence
- **Phase 4 (Motion Stress):** Verify velocity-preserving gesture interruption, rapid-tap stability, background/resume rest-timer survival, and 1,500-workout list scrolling on device.
- **Phase 5 (Craft & Brand):** Run `impeccable` `audit.native.md` + `craft-floor.md` + `ui-ux-pro-max` `pro-rules.md`; wire final adaptive icon and splash into `app.config.ts`.
- **Phase 6 (Verification):** Rewrite `tests/maestro/` flows for the new IA, build signed Android Release APK (`build_variant: release`), execute functional regression on hardware, and publish an honest 0–5 score across all 20 checks of the UX/UI audit rubric in `docs/blueprint/REPORTS.md`.

## Tooling, Asset & Verification Guardrails
- **Sculpted Anatomy & Dual-Theme Parity (v6):** Both `Machined Carbon` Dark (`#0B0B0B` ground / `#171717` lifted / `#F0F3F8` Sparkling Frost UI accent) and `Embossed Cotton Paper` Light (`#EBE5D7` ground / `#FCFBF7` stock / `#181A1F` Obsidian Ink UI accent) ship 3-plane depth, movable 3D turntable anatomy (carved muscles preserved intact head-to-toe), WCAG AA/AAA contrast (`>= 4.5:1`), `>= 48 dp` primary/stepper targets, and 120Hz reactive Skia shaders (`useReducedMotion()` flat fallback).
- **3-Tier `<Atlas>` Sakuga & Archival Pixel-Foil Seals:** Render `pixelfx` sheets (`light: 0`, `0` semi-alpha, Frost/Ink/Sage ramps) via Skia v3 `<Atlas>` + `FilterMode.Nearest` (`Tier 1 280 ms`, `Tier 2 480 ms`, `Tier 3 550 ms`); keep bespoke `16×16` pixel-foil archival stamps strictly inside `IronPassport`, shareable `FinishWorkout` PR summaries, and Encrypted Vault seals (zero retro badges in daily navigation or logger chrome).
- **Windows Tooling Hygiene:** Run skill Python utilities with `python -B` (avoiding `.gemini/__pycache__` clutter), author text data assets in BOM-free UTF-8, always call `npm.cmd` / `npx.cmd` in Windows PowerShell 5.1 (never bare `npx`, which hits `npx.ps1` execution policy blocks), and never pass POSIX `-o` to `Get-ChildItem`.
- **`ui-ux-pro-max` & Stack Filtering:** Use `ui-ux-pro-max` strictly for ergonomics (`react-native` stack); discard any purple palette presets, Reanimated v3 syntax, or `@gorhom/bottom-sheet` suggestions in favor of Reanimated v4 (`scheduleOnRN`), `react-native-skia@3.14+`, `TurboHaptics`, and `TrueSheet`.
- **`B5` Selector Cold-Start Profiling:** Never relax `< 25 ms` `B5` budgets or dismiss repeated timing failures as worker noise; profile cold vs. warm runs (`accumulatePRLedgerSets` monomorphic extraction pattern) so `npm.cmd run verify` stays deterministically green.
- **Domain Inner-Loop & State Parity:** Across 30k-set domain selectors (`dossier`, `passport`, `loadModes`), hoist `createBodyweightResolver(weights)`, reuse a shared `resolvedDefsCache: Map`, use `Set` membership checks, and verify chronological order before sorting copies. When expanding `SPLIT_PRESETS` / `PROGRAM_TEMPLATES`, keep `flagshipFinisher.test.ts` and `engines2.test.ts` catalog assertions synchronized; check `RestTimerState` via `endsAtMs !== null` (never `.isRunning`).

## Mandatory 20-Point Checklist & VFX Execution Discipline
- **Design With Appendix B Active:** Do not wait until Phase 6 to audit; validate every new screen and interactive primitive during creation against all 20 Appendix B categories (navigation clarity, hierarchy, `>= 8 dp` anti-accidental-touch spacing, feedback/undo recovery, critically-damped motion consistency, TalkBack accessibility, honest empty/offline states).
- **Earned PixelFX Asset Pipeline:** When generating `pixelfx` bursts (`impacts/parry`, `impacts/hit-spark`), pass explicit theme palettes with `light: 0` (eliminating additive haze), strip semi-transparent edge pixels (`alpha = 255` or `0`), upscale at clean integer factors (`3x Nearest`), verify crisp ink contrast on Paper (`#F7F6F2`) as well as Carbon (`#0A0A0A`), and confine rendering to `EarnedVfxBurst` telemetry slots.
- **High-Clarity Chart Standard:** Every progress curve, weight trend cone, and split radar chart MUST render dashed reference/goal baselines, clear start/peak/current numeric value callouts, clean X/Y date or muscle markers, color-keyed legends, and a single-sentence plain-English takeaway headline (`ChartLowDataState` for `< threshold` samples).
