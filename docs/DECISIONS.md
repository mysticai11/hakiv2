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

---

## Freshness Verification Against Installed `package.json`
- Verified `2026-12-06`: `expo@58.1.1`, `react@19.3.1`, `react-native@0.88.1`, `react-native-reanimated@4.8.1`, `react-native-worklets@0.14.1`, `react-native-gesture-handler@3.5.1`, `@shopify/react-native-skia@2.14.0`, `react-native-svg@15.16.2`, `@lodev09/react-native-true-sheet@4.2.0`, `@shopify/flash-list@2.3.3`, `react-native-keyboard-controller@1.25.0`, `react-native-safe-area-context@5.11.1`, `zustand@5.1.0`.
