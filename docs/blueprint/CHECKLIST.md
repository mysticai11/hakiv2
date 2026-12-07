# HAKI Clean-Slate Rebuild — Master Progress Checklist

**Branch:** `rebuild/native-frontend`  
**Invariant Core:** `src/domain/`, `src/data/`, `src/state/`, `src/native/`, and pure vector coordinates in `src/graphics/anatomy/anatomyVectors.ts` remain preserved (`B1`–`B10`). Zero carryover from any prior UI structure, button style, logger table, or design motif (`AGENTS.md` §0).

---

| Phase / Gate | Status | Outputs & Verification |
|---|---|---|
| **Phase 0 — Clean-Slate Hygiene & Single Native Batch** | `DONE` | Committed clean-slate baseline; removed `public/assets/aistudio/`, `dist/`, `tests/maestro/`, `legacy-reference` Metro blocklist; reset `src/navigation/types.ts`; applied `/learn` (`AGENTS.md` §5 + `.agents/skills/haki-rebuild-gates/SKILL.md`); fixed `eslint.config.mjs` Guardrail 3 override; fixed `RestTimerForegroundService.kt` Android 12+ `startForeground()` guard; upgraded to `react-native-skia@^3.14.0` + `expo-build-properties@~58.0.12` (`minSdkVersion: 26`) + `react-native-turbo-haptics@^1.2.0` + `react-native-sortables@^1.10.1` + offline `assets/audio/rest_chime.wav`; authored `docs/blueprint/{CHECKLIST,AUDIT,REPORTS}.md`. Ready for CI Dev Client APK build. |
| **Phase 1 — Brand Identity & 3 Structural Directions** | `DONE` | `/logo-design` greyscale concept sheet (`Tension H`, `Cantilever Plinth`, `Keystone HK` — `100/100` SVG audit), 4 bespoke `16x16` `/pixel-art` badges, 10 dual-theme non-violet `/pixelfx` sheets (`semi_alpha=0` Light peaks), 3 high-DPI structural direction boards (`Stadium Telemetry`, `Bathymetric Contour`, `Monolith Architect`) rendered with real `anatomyVectors.ts` paths + non-banned OFL fonts, and `docs/blueprint/DIRECTION.md`. |
| **GATE G1 — Owner Direction Lock** | `WAITING FOR OWNER APPROVAL` | Owner selects direction (`A`/`B`/`C`) & brand mark (`1`/`2`/`3`) in `HAKI_PHASE1_GATE_G1.md` before any Phase 2 design-system or screen code. |
| **Phase 2 — Core Engine & Prototype Gallery** | `PENDING` | `src/theme/` (Dark+Light tokens, M3 Expressive motion, SkSL shaders) + `src/kit/` + 5–6 live signature prototypes in `app/dev/PrototypeGallery.tsx`. |
| **GATE G2 — Android Dev Client 120Hz Sign-Off** | `PENDING` | Owner validates live feel, haptics, shaders, and PixelFX on physical Android phone via Metro. |
| **Phase 3A — Fresh Navigation Shell & Back Arbiter** | `PENDING` | G1-approved adaptive shell, safe areas, predictive Back, `TrueSheet` registry. |
| **Phase 3B — Screens Brick by Brick** | `PENDING` | Active Workout Flow → Home/Atlas → Splits/Library → History/Analytics → Body → Settings/Backup/Onboarding (each passing anti-reskin gate). |
| **Phase 4 — Motion & 120Hz Stress Pass** | `PENDING` | Gesture interruption, rapid-tap debounce, background/resume timer survival, Reduce Motion, 1,500-workout scroll benchmark. |
| **Phase 5 — Visual Craft & App Icon Finalization** | `PENDING` | `impeccable` `audit.native.md` + `ui-ux-pro-max` `pro-rules.md`; adaptive icon + splash wired into `app.config.ts`; Dark/Light/`130%+` scale inspection. |
| **Phase 6 — Full Regression & 20-Point Re-Audit** | `PENDING` | Rewritten Maestro flows, signed Release APK via CI, full offline hardware regression, honest Appendix B scores in `docs/blueprint/REPORTS.md`. |
