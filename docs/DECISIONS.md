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
- Verified `2026-12-06`: `expo@58.1.1`, `react@19.3.1`, `react-native@0.88.1`, `react-native-reanimated@4.8.1`, `react-native-worklets@0.14.1`, `react-native-gesture-handler@3.5.1`, `@shopify/react-native-skia@2.14.0`, `react-native-svg@15.16.2`, `@lodev09/react-native-true-sheet@4.2.0`, `@shopify/flash-list@2.3.3`, `react-native-keyboard-controller@1.25.0`, `react-native-safe-area-context@5.11.1`, `zustand@5.1.0`.
- Verified `2026-12-06` API/Docs Check:
  - `@shopify/react-native-skia@2.14.0` (`Paragraph/TextStyle.d.ts`): supports `fontVariations?: SkTextFontVariations[]` (`{ axis: 'wght' | 'wdth', value: number }`) & `fontFeatures?: SkTextFontFeatures[]` (`tnum`).
  - `react-native@0.88.1` (`StyleSheetTypes.d.ts`) + `react-native-reanimated@4.8.1`: supports `fontVariant: ['tabular-nums']` and `withSpring(..., { reduceMotion: ReduceMotion.System })` + `fontVariationSettings` via Reanimated 4 Shadow Node bindings.
  - Stack reconciliation against `DESIGN_GUIDE_2026_REACT_NATIVE.md`: App ships `@lodev09/react-native-true-sheet@4.2.0` (native bottom sheets instead of `@gorhom/bottom-sheet`), `react-native-reanimated@4.8.1` + Worklets (instead of `moti`), `@shopify/react-native-skia@2.14.0` + `d3-shape` paths (instead of `victory-native`), and monoline SVG / `lucide-react-native` vector icons; `expo-blur` and `lucide-react-native` require single pre-G2 native check only if native blur/icon package is added, otherwise crisp pure RN/SVG icons + surface scrim fallback work with zero extra native build dependencies.

---

## UI Clean-Slate Reset (`2026-12-07`)
- **All Old UI Structure Permanently Removed:** Previous screen layouts, button styles, shapes, setup chrome, `legacy-ui/`, `legacy-reference/`, and `docs/rebuild/` specs were rejected and permanently deleted (see `AGENTS.md` §0). Future UI must be designed completely fresh from scratch without borrowing structure, buttons, tables, or forms from any prior version.
- **Bundled Font Assets Available:** Font files stored under `assets/fonts/` remain unopinionated static files (`DMSans-*`, `IBMPlexMono-*`, `HakiSans-*`, `JetBrainsMono-*`) pending new clean-slate typography selection.
