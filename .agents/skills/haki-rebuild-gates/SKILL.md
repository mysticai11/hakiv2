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
