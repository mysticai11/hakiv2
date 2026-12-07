# HAKI Engineering & Dependencies Log

## Locked Architecture Decisions (Backend & Offline Core)
- **Baseline PR rule:** Keep "no PR without a prior best"; first-ever sessions/loads establish a baseline rather than a false PR.
- **Database encryption scope:** Native SQLite WAL without SQLCipher; `.haki` export/auto-backup containers are encrypted with AES-256-GCM + PBKDF2-SHA256.
- **Web export & fallback:** Genuine browser `Blob` downloads on Web; explicit `ExportResult` statuses (`written | cancelled | unsupported | failed`).
- **Installed packages discipline:** Verify native module compatibility before modifying `package.json`, `app.config.ts`, `modules/`, or `android/`.

---

## Pinned Skills Installed in `.agents/skills/` (No Scripts Executed)
- **Anthropic `frontend-design`**
  - Source: `https://github.com/anthropics/skills` (`skills/frontend-design/`)
  - Pinned Commit SHA: `c82f95bc9d46711013adb11f692bcd915f559ce0`
  - Local Path: `.agents/skills/frontend-design/` (`SKILL.md`, `LICENSE.txt`)
  - Script Audit: Contains zero scripts.
- **UI UX Pro Max (`ui-ux-pro-max`)**
  - Source: `https://github.com/nextlevelbuilder/ui-ux-pro-max-skill` (`.claude/skills/ui-ux-pro-max/`)
  - Pinned Commit SHA: `9b553f6f9ae69c4fa6d9cbeccc97f96d4c229d87`
  - Local Path: `.agents/skills/ui-ux-pro-max/` (`SKILL.md`, `data/`, `references/`, `scripts/`)
  - Script Audit: Inspected `scripts/search.py` — local Python 3 stdlib BM25 search over bundled CSV data (`data/stacks/react-native.csv`, etc.). Zero network calls; none executed.
- **Impeccable (`impeccable`)**
  - Source: `https://github.com/pbakaus/impeccable` (`.agent/skills/impeccable/`)
  - Pinned Commit SHA: `2c8eadfe116fd49e53ac8bc7e0b90495758335e5`
  - Local Path: `.agents/skills/impeccable/` (`SKILL.md`, `reference/`, `scripts/`)
  - Script Audit: Inspected `scripts/impeccable` + `live-browser*.js` — native binary for web DOM detection; skipped on React Native native apps.
- **Superpowers (`brainstorming`, `writing-plans`, `test-driven-development`, `verification-before-completion`)**
  - Source: `https://github.com/obra/superpowers` (`skills/<name>/`)
  - Pinned Commit SHA: `22f0b463e7a5e579904dd6211a520321035526f7`
  - Local Paths: `.agents/skills/superpowers-brainstorming/`, `.agents/skills/superpowers-writing-plans/`, `.agents/skills/superpowers-test-driven-development/`, `.agents/skills/superpowers-verification-before-completion/`
  - Script Audit: Inspected `superpowers-brainstorming/scripts/server.cjs`; none executed.
- **Taste (`taste-skill`)**
  - Source: `https://github.com/Leonxlnx/taste-skill` (`skills/taste-skill/`)
  - Pinned Commit SHA: `952435f63acece7d2fcb4b4d3c1786c1c43603e0`
  - Local Path: `.agents/skills/taste-skill/` (`SKILL.md`, `LICENSE`, `references/{motion,cards,layout-v4,copy-tells,icons,perf,system}.md`)
  - Script Audit: Inspected repo tree & `SKILL.md` prior to save; downloaded pure Markdown + `LICENSE` only (excluded web DOM `.mjs` scripts and `Stop` hook scripts — none executed). Extracted crisp motion curves, copy-tell bans (zero middot chains/slop filler), focus rings, and quiet cardless hierarchy.

---

## Freshness Verification Against Installed `package.json`
- **Verified Phase 0 Native Stack (`2026-12-07`):** `expo@58.1.1`, `react@19.3.1`, `react-native@0.88.1` (New Architecture + React Compiler), `react-native-reanimated@4.8.1`, `react-native-worklets@0.14.1`, `react-native-gesture-handler@3.5.1`, `react-native-skia@^3.14.0` (Graphite + Vulkan 1.1, `android.minSdkVersion: 26` via `expo-build-properties@~58.0.12`), `react-native-svg@15.16.2`, `@lodev09/react-native-true-sheet@4.2.0`, `@shopify/flash-list@2.3.3`, `react-native-keyboard-controller@1.25.0`, `react-native-turbo-haptics@^1.2.0`, `react-native-sortables@^1.10.1`, `react-native-safe-area-context@5.11.1`, `zustand@5.1.0`.
- **Verified JS/Native Engine Notes:**
  - `react-native-skia@3.14.0` Android Java namespace is `com.reactnative.skia.*` (ProGuard rule updated in `plugins/withHakiAndroidReleaseHardening.js`), exposing `Skia.Surface.MakeOffscreen` and custom SkSL `RuntimeEffect` shaders.
  - `react-native-turbo-haptics@1.2.0` (`com.turbohaptics.*`) exposes synchronous JSI `'worklet'` haptic triggers (`triggerWorkletHaptic`) cleanly without Nitro dependencies.
  - Offline rest-complete chime (`assets/audio/rest_chime.wav`) wired through `expo-audio@58.0.12` (`playsInSilentMode: false`).

---

## Rejected Playbook Packages (`2026-12-07`)
- `@gorhom/bottom-sheet`: Redundant with native `@lodev09/react-native-true-sheet@4.2.0`.
- `expo-glass-effect`: iOS-only (degrades to plain `View` on Android).
- `react-native-shine` / `react-native-wgpu` / `react-native-filament`: Bloat (`react-native-wgpu` deprecated, `filament` pulls conflicting `worklets-core`). Author bespoke 20-line SkSL shaders instead.
- `victory-native` / `react-native-fast-confetti` / `@shopify/react-native-skia` v2 wrappers: Peer-locked below or onto scoped Skia v2, incompatible with `react-native-skia@3.14.0`.
- `react-native-theme-switch-animation`: Unmaintained (`0.8.0`), non-Skia; replace with GPU-only `scale`/`opacity` or custom Skia v3 SkSL iris reveal (`makeImageFromView` is not present in `react-native-skia@3.14.0`).
- `react-native-tickle` / `@renegades/react-native-tickle` / `@camchis/react-native-tickle`: 404/Nitro/iOS-AHAP focus.
- `native-springs-shaders` / `@native-springs/shaders`: 404 name / separate OpenGL ES pipeline.
- `react-native-number-flow`: Minimal View-only alpha; build bespoke tabular odometer roller wired to `src/domain/formatters/`.

---

## UI Clean-Slate Reset (`2026-12-07`)
- **All Old UI Structure Permanently Removed:** Previous screen layouts, button styles, shapes, setup chrome, `legacy-ui/`, `legacy-reference/`, `docs/rebuild/`, `public/assets/aistudio/`, `src/ui/`, and `src/design-system/` are permanently deleted (`AGENTS.md` §0). Future specs reside in `docs/blueprint/`, reusable UI primitives in `src/kit/` + `src/theme/`.
- **Bundled Font Assets Available:** Font files stored under `assets/fonts/` remain unopinionated static files (`DMSans-*`, `IBMPlexMono-*`, `HakiSans-*`, `JetBrainsMono-*`) pending Gate G1 clean-slate typography selection.
