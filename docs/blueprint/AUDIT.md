# HAKI Clean-Slate Baseline Audit (`Phase 0`)

**Date:** `2026-12-07`  
**Scope:** Backend & native seam readiness audit after 100% deletion of all legacy/prior UI layers.

---

## 1. Intact Core & Offline Data Seams
| Layer | Key Modules | Invariants Preserved |
|---|---|---|
| **Domain Core (`src/domain/`)** | `analytics`, `fatigue`, `progression`, `plates`, `posters`, `program`, `timers`, `workout`, `formatters`, `insights`, `exercises/catalog`, `backup/{cryptoPort,hakiCodec,importer}`, `selectors/*`, `vernier` | Pure TS (`no react/rn/expo`), UTC-noon `dateKey` arithmetic, `0.25 kg` quarter-unit snapping (`B1`), `1 <= reps <= 10` E1RM bounds (`B2`), warm-up exclusion, `O(total_sets)` selectors (`B5`). |
| **Persistence (`src/data/`)** | `vaultRepository.ts`, `migrations.ts`, `sqliteTransactionHelper.ts`, `preMigrationSnapshot.ts`, `platformDatabase.{ts,web.ts}`, `expoSqliteAdapter.ts`, `nodeSqliteAdapter.ts`, `webMemoryDatabase.ts`, `webCryptoAdapter.ts`, `nodeCryptoAdapter.ts` | SQLite WAL on native + IndexedDB/memory on Web, atomic `finalizeWorkoutTransaction`, chronological PR recomputation (`B6`, `B8`), `.haki` v1 AES-GCM + PBKDF2-SHA-256 (`100,000` iter) compatibility verified against `tests/parity/backend-fixtures/`. |
| **State Stores (`src/state/`)** | `activeSessionStore.ts`, `preferencesStore.ts`, `readinessStore.ts` | ~200 ms coalesced session writes flushed on backgrounding/finish/discard, serialized mutation chains, ID-anchored set/weight/measurement undo, readiness modes (`recover`, `steady`, `push`). |
| **Native Bridges (`src/native/` & `modules/`)** | `haptics.ts` (`react-native-turbo-haptics` + `expo-haptics`), `audio.ts` (`expo-audio` + `assets/audio/rest_chime.wav`), `restTimerService.ts` (`modules/haki-rest-timer`), `vaultBackupService.ts` (`modules/haki-vault-backup`), `exportResult.ts` | Android 12+ `ensureForegroundBeforeStop()` fix applied; explicit `ExportResultStatus` on native & web; 7-backup SAF retention policy. |
| **Pure Vector Asset (`src/graphics/`)** | `anatomy/anatomyVectors.ts` (decoupled from deleted theme tokens), `skiaGuard.ts` (`react-native-skia@3.14.0` probe) | 14 mirrored muscle groups (`6 front + 8 back`, `240×460` SVG geometry + centroid hit-testing) preserved cleanly; zero layout/styling imposed. |

---

## 2. Verified Installed Dependencies (`package.json`)
- **Framework:** `expo@58.1.1`, `react@19.3.1`, `react-native@0.88.1` (New Architecture + `reactCompiler: true`, `predictiveBackGestureEnabled: true`, `targetAbiPageSizeKb: 16`)
- **Graphics & Animation:** `react-native-skia@^3.14.0` (Graphite + Vulkan 1.1), `expo-build-properties@~58.0.12` (`android.minSdkVersion: 26`), `react-native-reanimated@4.8.1`, `react-native-worklets@0.14.1`, `react-native-gesture-handler@3.5.1`, `react-native-svg@15.16.2`
- **Native UX & Lists:** `@lodev09/react-native-true-sheet@4.2.0`, `react-native-keyboard-controller@1.25.0`, `@shopify/flash-list@2.3.3`, `react-native-sortables@^1.10.1`, `react-native-turbo-haptics@^1.2.0`
- **Navigation & Storage:** `@react-navigation/native@7.5.2`, `@react-navigation/bottom-tabs@7.22.0`, `@react-navigation/native-stack@7.21.1`, `expo-sqlite@58.0.18`, `expo-secure-store@58.0.3`, `expo-audio@58.0.12`, `zustand@5.1.0`

---

## 3. UI & Appendix B Baseline Note
All 14 old UI screens, design tokens, button styles, logger spreadsheets, and legacy directories have been permanently removed (`app/BlankSlateRoot.tsx` active only as vault bootstrap placeholder). Because there is intentionally zero legacy UI left to score pre-rebuild, all **20 Appendix B UX/UI audit checks** will run cleanly for record-keeping and verification at **Phase 6** once the brand-new UI is built.
