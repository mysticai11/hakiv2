# HAKIV2 — Stage 0 (`M0.2`) Read-Only Legacy Audit Report

**Audit Date:** 2026-12-04  
**Scope:** Strictly read-only inspection of `/legacy-reference/` (zero packages installed, zero React Native app code written).  
**Canonical Target Specification:** `docs/IMPLEMENTATION_PLAN.md` (Stages 0–8, `DEC-1`–`DEC-5` locked).

---

## Executive Summary & Risk Register

The legacy HAKI prototype (`legacy-reference/src/`) contains cleanly structured domain algorithms (`analytics.js`, `exercises.js`, `program.js`, `templates.js`, `insights/engine.js`) alongside a monolithic IndexedDB/Capacitor store (`store.js`), a Web-Crypto `.haki` serializer (`backupCrypto.js`), an HTML5 Canvas poster renderer (`shareCard.js`), and a `localStorage`-backed rest timer (`restTimer.js`).

This audit confirms the exact root causes of every known v1 defect and uncovers **10 critical/high-severity architectural & correctness risks** that Stage 2 (`src/domain/`, SQLite WAL, `.haki` compatibility) must resolve cleanly:

| Severity | Finding | Exact Legacy Citation | Impact on HAKIV2 Stage 2+ |
|---|---|---|---|
| **P0** | **`.haki` v1 uses Web Crypto (`AES-256-GCM` + `PBKDF2-HMAC-SHA-256`, 100k iter) + optional `gzip` + key-ordered JSON AAD** | `backupCrypto.js:11–18, 73–87, 134–235` | Hermes lacks `crypto.subtle` and Web `CompressionStream`. Native Kotlin/C++ crypto + gzip must match AAD key order and appended 16-byte GCM tag byte-for-byte, or legacy `.haki` backups will fail decryption. |
| **P0** | **Legacy Restore defaults to destructive `'replace'` with ZERO confirmation or dry-run preview on `.json`** | `SettingsScreen.jsx:57, 137–162`; `store.js:1684–1835` | One tap overwrites all local data. Stage 2/6 must default to `Merge`, enforce dry-run preview counts, and execute restore inside a single SQLite transaction. |
| **P0** | **Resumed session clock freezes at `00:08` / `00:11`** | `TodayScreen.jsx:314–315, 338`; `WorkoutScreen.jsx:51–86`; `App.jsx:78–90`; `store.js:500–506, 1190–1196` | `TodayScreen` computes elapsed seconds inline during render with NO timer subscription; `WorkoutScreen` turns the tiny header clock into a silent pause toggle; `App.jsx` `LiveSessionClock` misses `pausedAtMs`/`visibilitychange`; draft writes are debounced 500 ms. |
| **P0** | **Load precision corruption (`1.25 kg` -> `"1.3"` -> overwritten as `1.3 kg`)** | `formatters.js:5–9`; `WorkoutScreen.jsx:327`; `ActiveThumbDeck.jsx:381–391` | `formatWeightNumber` rounds to 1 decimal (`Math.round(val * 10) / 10`). Opening or stepping a `1.25 kg` set seeds `"1.3"` into the keypad and overwrites `1.25` with `1.3` on commit/next tap. |
| **P0** | **`History -> Workouts` monthly rollup omits the latest session** | `HistoryScreen.jsx:329–352` (`const rest = filteredWorkouts.slice(1)`) | The `"Latest"` session is sliced out before monthly grouping, so the current month's header count & volume silently exclude the most recent workout (contradicting `Calendar` `monthStats` at lines `315–326`). |
| **P1** | **Top-3 muscle tags disagree across `History`, `Share Poster`, `Recap`, and `Today`** | `analytics.js:67–102`; `shareCard.js:210–282, 352, 753, 2033–2039`; `TodayScreen.jsx:287–289` | Four separate ranking algorithms (appearance order vs. secondary `0.5` assist score vs. unsorted `Map` order vs. unweighted exercise list). Must unify on a single canonical `rankWorkoutMuscles` function. |
| **P1** | **`Est. 1RM` allows up to 20 reps; `5RM`/`8RM` use `reps >= N` instead of exact/documented bounds; warm-ups leak into session validity & set counters** | `analytics.js:34–40, 367–371, 615–627`; `WorkoutScreen.jsx:731–733`; `HistoryScreen.jsx:564`; `shareCard.js:1905–1914` | Violates `<= 10` rep E1RM guardrail; warm-up-only workouts count as completed sessions; `60 × 10` displays identically as both `5×60` and `8×60`. |
| **P1** | **Volume rounding inconsistency & dead `bilateralDumbbell` helper** | `analytics.js:42–65, 468, 483`; `WorkoutScreen.jsx:735`; `shareCard.js:1854–1864` | `History` sums per-workout rounded integers while `Stats` and `Recap` sum raw floats; `getSetTonnageKg` never multiplies `bilateralDumbbell` by 2 despite `WorkoutScreen.jsx:735` passing `(s, ex, customExercises)`. |
| **P1** | **Rest timer loses expired notifications on force-stop & relies on `localStorage` + Web Audio** | `restTimer.js:56–80, 161–182` | Expired timer on cold restart is silently deleted (`localStorage.removeItem`) with zero chime/completion banner; Web Audio is muted in background; no Android Foreground Service countdown. |
| **P1** | **Dual schema bugs: `program.targets` vs `program.muscleTargets`, hardcoded `2026-12-04` block start, nutrition string leak, & `"10s"` shorthand** | `TodayScreen.jsx:202`; `HistoryScreen.jsx:161, 671, 885`; `program.js:263, 350`; `analytics.js:834`; `shareCard.js:2175, 2244, 2260, 2333, 2421, 2544` | `insights` reads `undefined` `program.muscleTargets`; `analytics.js:834` emits `"150-200 kcal a day"` (violates strength-only guardrail); monthly recap hardcodes `"30d span"` even for calendar months; `"10s"` and `"1 working sets"` copy defects. |

---

## 1. Pure Domain Engines & Coupling Matrix

Every file in `legacy-reference/src/data/` and `legacy-reference/src/insights/` was audited for DOM, Web API, IndexedDB, `localStorage`, and Capacitor dependencies.

| Legacy Module | Classification | Key Exported Functions | Coupling / Environment Dependencies | Stage 2 Porting Strategy |
|---|---|---|---|---|
| `src/data/exercises.js` (189 lines) | **100% Pure** | `MUSCLE_META`, `EXERCISE_CATALOG` (63 lifts), `MUSCLE_FILTERS`, `EXERCISE_MAP`, `normalizeExerciseName`, `getExerciseById`, `getAllExercises`, `searchExercises`, `getSwapAlternatives` | None | Port cleanly to `src/domain/exercises/` with strict TypeScript types and canonical muscle order. |
| `src/data/templates.js` (258 lines) | **100% Pure** | `WEEKDAY_LABELS`, `SPLIT_PRESETS` (4 presets), `cloneSplit`, `getDefaultSplit` | Imports `exercises.js` only | Port to `src/domain/program/presets.ts`. |
| `src/data/program.js` (579 lines) | **100% Pure** | `deriveProgramTargets`, `createFullBody3DayProgram`, `normalizeProgram`, `getProgramTrainingDaysCount`, `getBlockWeekInfo`, `hydrateProgramLift`, `resolveProgramDay`, `programToSplitShape`, `syncSplitEditIntoProgram`, `computePlannedWeeklyVolume` | Imports `exercises.js` only. Uses `new Date()` default in `getBlockWeekInfo` (`:350`) and hardcodes `'2026-12-04'` (`:263, :350`). | Port to `src/domain/program/`; remove hardcoded `'2026-12-04'` and inject `anchorDate`. |
| `src/data/analytics.js` (971 lines) | **Pure Logic (with 1 guardrail leak)** | `computeE1RM`, `isBilateralDumbbellExercise`, `getSetTonnageKg`, `computeWorkoutVolumeKg`, `getWorkoutMuscles`, `scaleSwapWeightKg`, `parseRepRange`, `suggestNext`, `suggestNextProgression`, `hasCompletedSets`, `getUniqueTrainingDays`, `getNiceScale`, `computePeriodAnalytics`, `getExerciseHistorySeries`, `computeExercisePRRecords`, `compareWorkoutToPrevious`, `computeSmoothedWeightSeries`, `computeBodyWeightProgress`, `getMeasurementSeries`, `buildWidgetSnapshot` | Imports `exercises.js` only. Defaults to `new Date()` (injectable). **Guardrail violation at `:834`**: `"Consider adding about 150-200 kcal a day"` (nutrition/calorie copy). | Port to `src/domain/analytics/`; fix E1RM `<= 10` guardrail, warm-up filtering, tie-breaks, rounding, and remove calorie text at `:834`. |
| `src/data/formatters.js` (110 lines) | **Pure JS (Locale-dependent)** | `formatWeightNumber`, `formatTonnageDisplay`, `isExerciseBodyweight`, `formatSetPill`, `formatPrevSet`, `formatDateShort`, `formatChartDate`, `formatRest`, `formatDuration`, `getHardSetsCount`, `formatMuscleList`, `formatElapsedClock` | Uses `Intl`/`toLocaleString`/`toLocaleDateString('en-US', ...)`. | Replace with strict `src/domain/formatters/` (2-decimal `kg` precision, explicit `—` empty states, zero `"10s"` shorthand, proper singular/plural). |
| `src/insights/engine.js` (430 lines) | **Pure Logic** | `detectRecentPRs`, `buildBeatLastTimeTarget`, `analyzeProgressionAndPlateaus`, `computeNoGuiltConsistency`, `summarizeWeeklyMuscleBalance`, `buildTrainingInsights` | Imports `analytics.js`, `exercises.js`, `formatters.js`. | Port to `src/domain/insights/`; fix `program.targets` wiring and align weekly target streak (`DEC-1`). |
| `src/data/anatomyPaths.js` (110 lines) | **100% Pure Data** | `ANATOMY_VIEWBOX` (`200x340`), `FRONT_BODY_SHELL`, `BACK_BODY_SHELL`, `FRONT_DETAIL_PATHS`, `BACK_DETAIL_PATHS`, `FRONT_MUSCLE_PATHS`, `BACK_MUSCLE_PATHS` | None (raw SVG path `d` strings). | Port directly into Skia renderer (`Skia.Path.MakeFromSVGString`) in Stage 5/6. |
| `src/data/backupCrypto.js` (235 lines) | **Web-API Coupled** | `isEncryptedBackup`, `inspectBackupHeader`, `encryptVaultPayload`, `decryptVaultPayload` | `globalThis.crypto.subtle`, `crypto.getRandomValues`, `TextEncoder`/`TextDecoder`, `btoa`/`atob`, Web Streams `CompressionStream('gzip')`/`DecompressionStream('gzip')`, `new Response(...)`. | Re-implement byte-compatible codec in Stage 2 (`M2.3`) using native/RN AES-256-GCM + PBKDF2-HMAC-SHA-256 + gzip, verified against golden `.haki` fixtures. |
| `src/data/store.js` (1859 lines) | **Heavily Coupled** | `HakiStore` singleton (state, CRUD, active session draft, PR recalculation, backup import/export) | `indexedDB` (`haki_personal_v2` / store `state` / keys `haki_v2_vault`, `haki_v2_active_draft`), `localStorage`, `@capacitor/preferences`, `native.js`. | Replace completely with normalized SQLite WAL + SQLCipher repository (`M2.2`) + pure domain selectors. |
| `src/data/restTimer.js` (241 lines) | **Heavily Coupled** | `RestTimerManager` (`start`, `adjust`, `skip`, `getState`, `subscribe`) | `localStorage` (`haki_rest_timer_v2`), `@capacitor/core`, `@capacitor/local-notifications`, `window.AudioContext`, `setInterval(500ms)`, `native.js`. | Replace with persisted SQLite `rest_timer_state` + Kotlin Foreground Service (`modules/haki-rest-timer`, `M4.5`). |
| `src/data/shareCard.js` (2575 lines) | **DOM Canvas Coupled** | `extractPosterData`, `renderShareCardToCanvas`, `getRecapWorkouts`, `extractRecapData`, `renderRecapShareCardToCanvas` | `document.createElement('canvas')`, `document.fonts`, `Path2D`, `Image`, 2D Canvas API. | Extract pure view-model builders to `src/domain/share/`; rewrite rendering using Offscreen RN Skia (`M6.1`–`M6.2`). |
| `src/data/native.js` (395 lines) | **Capacitor / DOM Coupled** | `nativeBridge` (haptics, file share, widget sync, audio chime, status bar, back button) | 8 Capacitor plugins + `HakiWidgetBridge` + `document`/`window`/`navigator`. | Replace with Expo modules (`expo-haptics`, `expo-sharing`, `modules/haki-rest-timer`, `modules/haki-vault-backup`). |
| `src/insights/visibility.js` (39 lines) | **DOM Coupled** | `areInsightsVisible`, `setInsightsVisible` | `localStorage` (`haki_insights_visible`). | Move boolean preference into SQLite `profiles` / `app_settings` table. |

---

## 2. `.haki` Encrypted Vault Format, `.json` Schema & Legacy Restore Behaviour

### 2.1 Exact `.haki` Wire Format (`legacy-reference/src/data/backupCrypto.js`)

A `.haki` file is a **UTF-8 JSON document** (`JSON.stringify(container, null, 2)` at `SettingsScreen.jsx:126`) with the following exact envelope (`backupCrypto.js:158–178`):

```json
{
  "format": "HAKI_ENCRYPTED_VAULT",
  "version": 1,
  "appVersion": "3.0.0",
  "schemaVersion": 3,
  "createdAt": "2026-12-04T18:00:00.000Z",
  "compressed": true,
  "crypto": {
    "cipher": "AES-GCM",
    "keyLength": 256,
    "tagLength": 128,
    "iv": "<base64 of 12 random bytes>",
    "kdf": {
      "algorithm": "PBKDF2-HMAC-SHA-256",
      "iterations": 100000,
      "salt": "<base64 of 16 random bytes>"
    }
  },
  "ciphertext": "<base64 of rawCiphertext || 16-byte GCM auth tag>"
}
```

#### Cryptographic Parameters (Verified Line-by-Line)
- **Format Constants (`backupCrypto.js:11–18`):**
  - `ENCRYPTED_FORMAT_ID = 'HAKI_ENCRYPTED_VAULT'`
  - `ENCRYPTED_FORMAT_VERSION = 1`
  - `KDF_ITERATIONS = 100000`
  - `SALT_BYTES = 16` (128-bit random salt)
  - `IV_BYTES = 12` (96-bit random nonce/IV)
  - `TAG_LENGTH_BITS = 128` (16-byte authentication tag)
- **Passphrase Handling (`backupCrypto.js:135–138, 195–197`):**
  - Trimmed via `String(passphrase || '').trim()`.
  - Encrypt requires `cleanPassphrase.length >= 6`; decrypt only checks non-empty.
  - Encoded as UTF-8 bytes (`TextEncoder`).
- **KDF (`deriveAesKey`, `backupCrypto.js:89–111`):**
  - `PBKDF2` with `HMAC-SHA-256`, `iterations: 100000` (reads `obj.crypto.kdf.iterations` on decrypt), `salt: 16 bytes`, deriving a `256`-bit `AES-GCM` key.
- **Pre-Encryption Compression (`maybeCompressGzip` / `maybeDecompressGzip`, `backupCrypto.js:51–71`):**
  - Plaintext JSON string is UTF-8 encoded, then compressed via Web `CompressionStream('gzip')` if available (`compressed: true`). If `CompressionStream` is unavailable or throws, raw UTF-8 bytes are encrypted with `compressed: false`.
  - On decrypt (`:222–228`), if `obj.compressed === true`, bytes are gunzipped before UTF-8 decoding and `JSON.parse`.
- **Ciphertext & Tag Framing (`backupCrypto.js:173–175, 214–219`):**
  - Uses Web Crypto `subtle.encrypt({ name: 'AES-GCM', iv, additionalData, tagLength: 128 }, key, payloadBytes)`.
  - Web Crypto returns a single `ArrayBuffer` containing **`ciphertext || authTag`** (the 16-byte GCM authentication tag is appended to the end of the ciphertext), then base64-encoded into `container.ciphertext`.
- **CRITICAL AAD Contract (`buildAadString`, `backupCrypto.js:73–87`):**
  The GCM `additionalData` is the UTF-8 encoding of `JSON.stringify` over an object with **strictly fixed key order and no whitespace**:
  ```js
  JSON.stringify({
    format: header.format,
    version: header.version,
    appVersion: header.appVersion,
    schemaVersion: header.schemaVersion,
    createdAt: header.createdAt,
    cipher: header.crypto?.cipher,
    kdfAlg: header.crypto?.kdf?.algorithm,
    iterations: header.crypto?.kdf?.iterations,
    salt: header.crypto?.kdf?.salt,
    iv: header.crypto?.iv,
    compressed: header.compressed,
  })
  ```
  - **Compatibility Warning:** Any change in key order, whitespace, or coercion of `undefined` fields (note `JSON.stringify` omits `undefined` keys) will fail AES-GCM tag verification when decrypting legacy v1 `.haki` files.
- **Self-Verification (`backupCrypto.js:180–187`):**
  - After encrypting, `encryptVaultPayload` immediately runs `await decryptVaultPayload(container, cleanPassphrase)` to prove round-trip integrity before handing the file to the user.

#### React Native / Hermes Compatibility Risks (`M2.3`)
1. **No Web Crypto `crypto.subtle` in Hermes:** Must use native Kotlin `javax.crypto.SecretKeyFactory("PBKDF2WithHmacSHA256")` + `javax.crypto.Cipher("AES/GCM/NoPadding")` with `GCMParameterSpec(128, iv)` (note: Java `Cipher` in `AES/GCM/NoPadding` also appends the 16-byte tag to the end of ciphertext, matching Web Crypto 1:1!) or a vetted audited native/JSI crypto module.
2. **No `CompressionStream` / `DecompressionStream` in Hermes:** Must use Kotlin `java.util.zip.GZIPInputStream`/`GZIPOutputStream` (or `pako` in JS for Jest unit parity) so `compressed: true` v1 `.haki` files decrypt seamlessly.
3. **100,000 PBKDF2 iterations on JS thread:** Running 100k iterations in pure JS blocks Hermes for >1.5 s; running it off-main-thread in Kotlin (`Dispatchers.Default`) takes ~15–40 ms and keeps UI at 60/120 fps.

### 2.2 Plaintext `.json` Vault Schema (`legacy-reference/src/data/store.js:1641–1673`)

`store.exportVaultBundle()` emits schema v3:
```json
{
  "app": "haki",
  "version": "3.0.0",
  "schemaVersion": 3,
  "exportedAt": "<ISO>",
  "theme": "dark",
  "activeProfileId": "default",
  "profiles": [ /* full normalized profile objects */ ],
  "profile": { "id": "...", "name": "...", "unit": "kg", "...": "..." },
  "program": { "...": "..." },
  "activeProgramId": "fullbody-3day-v1",
  "block": { "...": "..." },
  "weightGoal": null,
  "hasDismissedEffortTip": false,
  "customExercises": [],
  "routines": [],
  "muscleTargets": {},
  "workouts": [],
  "weights": [],
  "measurements": []
}
```
- `store.inspectBackup` (`:1675–1682`) and `store.importBackup` (`:1684–1713`) also support legacy `app: 'regain'` and legacy `payload.partitions[]` (pre-v2 format).
- Verified in `legacy-reference/fixtures/haki-demo.json` (lines 1–120): matches schema v3 verbatim (`app: "haki"`, `version: "3.0.0"`, `schemaVersion: 3`, `profiles[0].program` = `fullbody-3day-v1` with `increment: 1.25` lifts).

### 2.3 Legacy Restore Confirmation Behaviour & Data-Loss Risks

Audited in `SettingsScreen.jsx:57, 137–178, 450–476, 586–609` and `store.js:1684–1835`:

1. **Destructive Default (`'replace'`):**
   - `SettingsScreen.jsx:57`: `const [importMode, setImportMode] = useState('replace');`
   - `store.js:1684`: `async importBackup(rawInput, { passphrase = '', mode = 'replace' } = {})`
   - Both UI and store default to wiping all local history instead of `Merge`.
2. **ZERO Confirmation Modal and ZERO Dry-Run Preview on Plaintext `.json`:**
   - `SettingsScreen.jsx:149–155`: When `header.isEncrypted` is `false`, `handleFileChosen` immediately calls `await store.importBackup(content, { mode: importMode })` inside `FileReader.onload`! Picking a `.json` file while the default `Replace` pill is active immediately destroys local data with no confirmation dialog, no summary of incoming vs. existing counts, and no undo.
3. **Passphrase-Only Sheet on `.haki` (`SettingsScreen.jsx:586–609`):**
   - `decryptSheet` asks only for the passphrase and displays `"Mode: Replace all local data"` as passive muted text, then imports immediately upon submit without previewing decrypted counts or conflicts.
4. **Unsafe Merge Deduplication & Non-Transactional Writes (`store.js:1715–1835`):**
   - `mergeWorkoutsPreferNewer` (`:1715–1733`) deduplicates by `w.id` comparing `String(endTime || dateKey)` lexicographically (fails if one record has `endTime` ISO and another only has `dateKey`, or if IDs collide across profiles).
   - `dedupeById` (`:1761–1768`) for `weights`, `measurements`, `routines`, and `customExercises` silently drops records missing `.id` and blindly lets incoming overwrite local on ID collision without checking timestamps.
   - Multi-profile backups imported in `'merge'` mode (`:1759–1798`) **ignore `payload.profiles`** and merge only top-level `payload.workouts/weights/measurements` into `this.activeProfile`.
   - `importBackup` mutates `this.profiles` in memory first and only then calls `await this.persist()` (`:1825`) — no atomic rollback if persistence fails.

---

## 3. Numeric Precision, Volume Rounding, `5RM`/`8RM`, & Warm-Up Rules

### 3.1 Load Storage vs. Display Precision (`1.25 kg` -> `"1.3"` Corruption Chain)

- **Storage (`store.js:126`, `WorkoutScreen.jsx:264, 351–353`):**
  - `weightKg` is stored in `kg` with up to 2 decimal places (`Math.round(next * 100) / 100`).
  - Built-in program lifts explicitly specify **`increment: 1.25`** (`program.js:47, 70, 120, 129, 165, 181`, and `SettingsScreen.jsx:72` offers `[1.25, 2.5, 5]` kg steps).
- **Formatting Defect (`legacy-reference/src/data/formatters.js:5–9`):**
  ```js
  export function formatWeightNumber(kg, unit = 'kg') {
    const n = Number(kg) || 0;
    const val = unit === 'lb' ? n * 2.20462 : n;
    return String(Math.round(val * 10) / 10);
  }
  ```
  Rounding to 1 decimal (`* 10 / 10`) turns `1.25 -> "1.3"`, `11.25 -> "11.3"`, `2.75 -> "2.8"` everywhere in the UI (`formatSetPill`, `formatPrevSet`, `LiftProgressionSheet`, `ShareCard`, `WorkoutScreen`).
- **Active Data-Corruption Loop (`WorkoutScreen.jsx:327` + `ActiveThumbDeck.jsx:381–391`):**
  1. Opening the keypad on a `11.25 kg` set seeds `weightStr: String(formatWeightNumber(11.25, 'kg'))` = **`"11.3"`** (`WorkoutScreen.jsx:327`).
  2. Tapping `+1.25` in `ActiveThumbDeck.jsx:381–391` (`handleQuickStepWeight`) computes `roundedKg = 11.25` (2 decimals), calls `onStepWeight(..., 11.25)`, and **immediately overwrites `weightStr` with `formatWeightNumber(11.25, 'kg')` = `"11.3"`** (line `388`)!
  3. Switching to `Reps`, tapping `Log set`, or tapping `+1.25` again parses `"11.3"` via `toKgFromStr(weightStr)` (`ActiveThumbDeck.jsx:306–310`), **permanently corrupting stored `11.25` to `11.3`** (and the next `+1.25` step yields `12.55` -> `"12.6"`!).
- **`lb` Conversion Drift:**
  - `2.20462` is hardcoded in 6+ places (`formatters.js:7, 14`, `analytics.js:107`, `ActiveThumbDeck.jsx:309, 386`, `WorkoutScreen.jsx:352`, `shareCard.js:1857`) instead of a single exact constant (`2.20462262185`), and `lb -> kg` rounds to 2 decimals (`Math.round((n / 2.20462) * 100) / 100`).
- **Empty State Defect (`ActiveThumbDeck.jsx:465`):**
  - Renders `${weightStr || '0'} ${unit}` -> shows `"0 kg"` instead of `"—"` for an unentered weighted set.

**Stage 2 Fix:** Preserve up to 2 decimal places (`1.25` -> `"1.25"`, `10.00` -> `"10"`, `10.50` -> `"10.5"`) in `src/domain/formatters/load.ts`, store exact numeric values (or micro-unit integers/canonical `kg` float with 2-dp display), and never feed rounded display strings back as mutation inputs.

### 3.2 Volume Aggregation, Rounding Discrepancies & Dead `bilateralDumbbell` Helper

- **`getSetTonnageKg` (`analytics.js:48–55`) vs. `isBilateralDumbbellExercise` (`analytics.js:42–46`):**
  - `analytics.js:5` header claims *"Bilateral dumbbell tonnage accuracy"*, and `isBilateralDumbbellExercise(ex, customExercises)` is exported (`:42–46`).
  - **HOWEVER**, `getSetTonnageKg(setRow, { includeIncomplete = false } = {})` (`:48–55`) **NEVER inspects `bilateralDumbbell` and NEVER multiplies by 2**! It unconditionally returns `w * r`.
  - Worse, `WorkoutScreen.jsx:735` calls `getSetTonnageKg(s, ex, customExercises)` passing 3 arguments — the 2nd argument (`ex`) is destructured for `{ includeIncomplete }` (undefined -> `false`) and the 3rd argument is silently ignored.
  - **Decision for Stage 2:** Keep single-recorded-load `weight * reps` parity for existing v1 backups (to avoid silently doubling legacy historical volume on migration) until Wave 2 (`M8.4` explicit load entry modes: per-side vs. total) introduces an explicit `loadMode` column!
- **Per-Workout vs. Period Rounding Drift:**
  - `computeWorkoutVolumeKg` (`analytics.js:57–65`) returns `Math.round(vol)` (integer per workout).
  - `HistoryScreen.jsx:318, 349` and `store.js:1627` sum pre-rounded workout integers (`sum + computeWorkoutVolumeKg(w)`).
  - `computePeriodAnalytics` (`analytics.js:468, 483`) and `extractRecapData` (`shareCard.js:1915, 1987`) sum raw float `getSetTonnageKg(s)` and round only at the very end (`Math.round(vol)`), causing 1–2 kg discrepancies between `History` and `Stats`/`Recap`.
- **Inconsistent Tonnage Formatters:**
  - `formatters.js:11–19` (`formatTonnageDisplay`) never converts to tonnes (`12,450 kg`).
  - `shareCard.js:1854–1864` (`formatRecapVolume`) converts `>= 10,000` to `"12.5 t"` (`kg`) or `"12.5k lb"` (`lb`) — duplicating formatting logic outside `formatters/`.

### 3.3 `Est. 1RM`, `5RM`, `8RM`, `10RM` Definitions

- **`computeE1RM(weightKg, reps)` (`analytics.js:34–40`):**
  - Formula: `r === 1 ? w : Math.round(w * (1 + Math.min(r, 20) / 30) * 10) / 10` (Epley).
  - **Defect:** Caps at `20` reps instead of HAKIV2's **`<= 10` rep guardrail**. Sets of 12–20 reps produce inflated E1RM estimates and false PR triggers.
  - **Stage 2 Contract:** Return `null` (or exclude from E1RM chart/PR calculation) when `reps > 10` or `reps <= 0` or `weightKg <= 0`.
- **`5RM` / `8RM` / `10RM` (`analytics.js:587–636`, `computeExercisePRRecords`):**
  - Currently computed as **heaviest weight among all completed working sets with `reps >= N`** (tie-break: higher `reps`):
    - `best5RM`: `reps >= 5` (`:615–618`)
    - `best8RM`: `reps >= 8` (`:620–623`)
    - `best10RM`: `reps >= 10` (`:625–628`)
  - `LiftProgressionSheet.jsx:46–53` displays `5RM / 8RM` as `5×60 · 8×60` (missing unit, and if the user's heaviest set was `60 kg × 10`, both `5RM` and `8RM` show identical `60` without clarifying `>=5r` / `>=8r`).
  - **Stage 2 Contract:** Document explicitly as `Best >=5r` / `Best >=8r` (with unit, e.g., `60 kg`) OR enforce strict rep-bucket definitions in `src/domain/analytics/pr.ts` and lock with unit tests in `M2.4`.

### 3.4 Warm-Up Exclusion Audit

| Surface / Function | Location | Excludes `setType === 'warmup'`? | Finding / Defect |
|---|---|---|---|
| `getSetTonnageKg` | `analytics.js:48–55` | Yes (`:50`) | Clean |
| `getWorkoutMuscles` | `analytics.js:67–102` | Yes (`:78`) | Clean |
| `computePeriodAnalytics` | `analytics.js:450–490` | Yes (`:457`) | Clean |
| `getExerciseHistorySeries` & `computeExercisePRRecords` | `analytics.js:526–636` | Yes (`:551, :603`) | Clean |
| `getHardSetsCount` | `formatters.js:77–82` | Yes (`:79`) | Clean |
| `store._recalculateAllPRs` & `getPersonalBestMap` | `store.js:1548–1600` | Yes | Clean |
| **`hasCompletedSets(workout)`** | **`analytics.js:367–371`** | **NO** | **BUG:** Only checks `s.isCompleted !== false`. A workout containing *only* warm-up sets counts as a completed session in History, Calendar, Recap, and Streak! |
| **`TodayScreen` active set count** | **`TodayScreen.jsx:291–300`** | **NO** | Counts warm-up sets in `activeDoneSets / activeTotalSets`. |
| **`WorkoutScreen` header progress** | **`WorkoutScreen.jsx:731–733`** | **NO** | Counts warm-up sets in header `completedSets / totalSets`. |
| **`HistoryScreen` Latest card sets** | **`HistoryScreen.jsx:564`** | **NO** | Shows warm-up sets inside Latest card exercise summary. |
| **`extractRecapData` best set** | **`shareCard.js:1901–1914`** | **NO** | Loops `doneSets` (including warm-ups) when selecting `bestSet` for each exercise on Weekly/Monthly recap cards. |
| **`store.getStreakDays`** | **`store.js:1602–1615`** | **NO** | Doesn't even call `hasCompletedSets(w)` and counts consecutive calendar days instead of `DEC-1` weekly split-target streak. |

---

## 4. Session Timer & Rest Timer Persistence (Why Resumed Sessions Freeze at `00:08` / `00:11`)

### 4.1 Session Elapsed Timer — Exact Root Causes of Frozen Clocks

`store.getActiveElapsedSeconds()` (`legacy-reference/src/data/store.js:1190–1196`) itself is timestamp-derived:
```js
getActiveElapsedSeconds() {
  const s = this.activeSession;
  if (!s || !s.startedAtMs) return 0;
  const endPoint = s.isPaused && s.pausedAtMs ? s.pausedAtMs : Date.now();
  const pausedMs = Number(s.totalPausedMs) || 0;
  return Math.max(0, Math.floor((endPoint - s.startedAtMs - pausedMs) / 1000));
}
```
Yet in practice, resumed sessions freeze at low values such as `00:08` or `00:11` due to **four compounding defects**:

1. **Primary Root Cause — `TodayScreen.jsx` Computes Elapsed Time Once During Render with NO Timer (`TodayScreen.jsx:314–315`):**
   - Line `315`:
     ```js
     const heroMeta = activeSession
       ? `${activeDoneSets}/${activeTotalSets} ${activeTotalSets === 1 ? 'set' : 'sets'} · ${formatElapsedClock(store.getActiveElapsedSeconds())}`
       : ...
     ```
   - `TodayScreen` has **no `setInterval`**, **no isolated `<LiveSessionClock>` component**, and **no `AppState`/`visibilitychange` listener**.
   - `App.jsx:78–90` deliberately isolated the 1-second tick inside `<LiveSessionClock>` in the bottom tab bar so `App` and tab screens would not re-render every second.
   - Consequently, when a user minimizes/leaves the active workout at e.g. `00:08` or `00:11` and views `Today`, `heroMeta` renders `00:08` and **never increments again** until an unrelated store mutation triggers a re-render.
   - Worse, `TodayScreen.jsx:338` hardcodes a green live dot (`bg-green`) regardless of `activeSession.isPaused`.
2. **Secondary Root Cause — Accidental Silent Pause on `WorkoutScreen` Header Clock (`WorkoutScreen.jsx:68–85`):**
   - `ElapsedClock` wraps the small header timestamp in a `<button onClick={onTogglePause}>` directly beneath the top-left Back arrow (`store.toggleActiveWorkoutPause()`, `store.js:1174–1188`).
   - Tapping near the header pauses the session (`isPaused = true`, `pausedAtMs = Date.now()`), which is persisted to IndexedDB (`DRAFT_KEY = 'haki_v2_active_draft'`).
   - On reopen/resume, `WorkoutScreen.jsx:62` (`if (isPaused) return undefined;`) stops the interval, and `TodayScreen` still displays a green `Live` badge next to the permanently frozen clock!
3. **Stale Dependency & Background Resume Gap (`App.jsx:78–90` & `WorkoutScreen.jsx:51–65`):**
   - `App.jsx:78–90` (`LiveSessionClock`) uses `useEffect(..., [sessionId, isPaused])` — omitting `pausedAtMs`/`totalPausedMs` and registering **no `visibilitychange` or Capacitor `appStateChange` listener** to immediately re-derive elapsed time on foreground resume.
4. **500 ms Debounced Draft Persistence (`store.js:500–506`):**
   - `updateActiveSession` (`:1158`) and `updateActiveSet` (`:1165`) call `_schedulePersistDraft()` which waits **`500 ms`** (`setTimeout`) before writing `haki_v2_active_draft` to IndexedDB.
   - On Android `am force-stop` or OS memory kill, `pagehide`/`beforeunload` do not fire, silently dropping the last 500 ms of logged sets or pause/resume state transitions.

**Stage 2/4 Fix:**
- Persist `started_at_ms`, `paused_at_ms`, `total_paused_ms`, `is_paused` synchronously inside SQLite WAL (`active_session` table) on every mutation (zero 500 ms debounce).
- Render a single isolated leaf `<LiveElapsedClock />` component on **every** surface showing live session time (`Today` hero, bottom bar pill, `Workout` header) that derives `elapsed` from persisted timestamps, ticks via a single 1 s interval when `!isPaused`, and immediately re-syncs on React Native `AppState` `'active'` transitions.
- Never make the header clock an unguarded accidental pause button (move Pause/Resume into explicit header overflow or require intentional control + show clear `Paused` indicator everywhere).

### 4.2 Rest Timer Persistence & Background Gaps (`legacy-reference/src/data/restTimer.js`)

- **Storage (`restTimer.js:12, 56–67`):** Persists `{ endsAtMs, totalSeconds, startedAtMs, exerciseName }` exclusively in **`localStorage`** (`TIMER_KEY = 'haki_rest_timer_v2'`), separate from IndexedDB.
- **Silent Expiry Loss on Cold Restart (`restTimer.js:69–78`, `_restore()`):**
  - If the app was backgrounded or force-stopped past `endsAtMs`, `_restore()` checks `if (parsed.endsAtMs > Date.now())` and, when false, immediately calls `localStorage.removeItem(TIMER_KEY)` without setting `restCompleteBanner`, playing audio, or firing completion feedback.
- **No Foreground Service / Live Notification (`restTimer.js:103–153`):**
  - Schedules only a one-shot `@capacitor/local-notifications` alert; no ongoing live countdown notification and no `-15s` / `+15s` / `Skip` notification actions.
  - Web Audio `AudioContext` (`native.js`) is suspended by Android WebView in background.
- **500 ms Polling Interval (`restTimer.js:176–182`):** Keeps a 500 ms JS interval running continuously while active.

**Stage 2/4 Fix:** Persist `rest_timer_state` (`ends_at_ms`, `total_seconds`, `exercise_name`, `acknowledged`) in SQLite WAL, handle expired-while-closed state cleanly on app launch, and implement the native Android Foreground Service in `modules/haki-rest-timer` (`M4.5`) with live countdown + `-15s` / `+15s` / `Skip` actions.

---

## 5. Monthly Rollup Aggregation, Recap Windows & Top-3 Muscle Selection

### 5.1 Monthly Workout Rollup Bug (`legacy-reference/src/screens/HistoryScreen.jsx:329–352`)

Exact legacy code (`HistoryScreen.jsx:329–352`):
```js
const workoutsByMonth = useMemo(() => {
  const rest = filteredWorkouts.slice(1);
  const groups = [];
  const byKey = new Map();
  for (const w of rest) {
    ...
    bucket.items.push(w);
    bucket.totalVolKg += computeWorkoutVolumeKg(w);
  }
  return groups;
}, [filteredWorkouts]);
```
- **Exact Defect:** Because `HistoryScreen` renders `filteredWorkouts[0]` separately as the `"Latest"` hero card (`HistoryScreen.jsx:491–604`), line `330` runs `filteredWorkouts.slice(1)` **before** building `workoutsByMonth`.
- **Observed Impact:**
  1. The current/latest month group header (e.g., `December 2026 · N sessions · X kg`) **omits the latest workout** from both `group.items.length` and `group.totalVolKg`.
  2. If the latest workout is the only workout in that month, that month's rollup header **disappears completely**.
  3. Meanwhile, `History -> Calendar` computes `monthStats` (`HistoryScreen.jsx:315–326`) across *all* workouts matching `monthPrefix`, so the Calendar tab and Workouts tab display **different session counts and different tonnage totals for the exact same month**!
- **Additional `HistoryScreen` Copy Defects Found:**
  - `HistoryScreen.jsx:671`: `${hardSets}s` (ambiguous `"10s"` — reads like 10 seconds instead of 10 sets).
  - `HistoryScreen.jsx:885`: `${wSets} working sets` (unpluralized `"1 working sets"`).
  - `HistoryScreen.jsx:359` & `shareCard.js:2007`: `w.durationMinutes || 45` fabricates a fake `45m` duration when `durationMinutes` is `0` or missing.

**Stage 2/5 Fix:** Compute monthly rollup totals (`sessionCount`, `totalVolumeKg`, `workingSets`) over **ALL** filtered completed workouts in each calendar month (never slicing out the Latest card from month aggregates); optionally visually mark the newest row as `"Latest"` *inside* its month group or clearly separate hero display from full-month totals.

### 5.2 `"This Month"` Recap Window Inconsistency (`legacy-reference/src/data/shareCard.js:1824–1852, 2175`)

- `getRecapWorkouts` (`shareCard.js:1824–1852`) behaves inconsistently depending on whether `monthPrefix` is passed:
  - With `monthPrefix`: filters `String(w.dateKey || '').startsWith(monthPrefix)` (**strict calendar month**).
  - Without `monthPrefix` (when `period === 'month'`): filters `(w.dateKey || '') >= formatDateKeyDaysAgo(29)` (**rolling 30 days**, labeled `LAST 30 DAYS`).
- Even when `monthPrefix` IS provided (strict calendar month), `renderRecapShareCardToCanvas` (`shareCard.js:2175`) hardcodes ``sub: ... : `${period === 'month' ? '30d' : '7d'} span` ``!
- **Locked `DEC-2` Contract:** `"This Month"` Recap is strictly **calendar month** (`YYYY-MM`, e.g., `Dec 1 – Dec 31` or month-to-date within that calendar month) with accurate day-span labels and aggregate summary cards (no 20-box unreadable 5-column grid from line `2444`).

### 5.3 Top-3 Muscle Selection & Tie-Break Divergence Across Surfaces

Four different, incompatible algorithms exist in the legacy codebase:

| Surface | File & Lines | Algorithm | Tie-Break Rule | Root Cause of Disagreement |
|---|---|---|---|---|
| **History (`Workouts` & `Detail`)** | `analytics.js:67–102` (`getWorkoutMuscles`) | Counts **primary muscle working sets only** (`workingCount`). | `b.sets - a.sets \|\| a.order - b.order` (order exercise appeared in workout). | Ignores tonnage & canonical muscle order. |
| **Session Share Poster (`4:5` / `9:16`)** | `shareCard.js:210–282` (`collectSessionMuscles`) & `:753` (`renderEditorialPoster`) | Counts primary working sets + `secondary * 0.5` (`assistScore`). Note: `extractPosterData` computes `musclesLine` via `getWorkoutMuscles` at `:352` then **ignores it** at `:753`, using `data.rankedMuscles.slice(0, 3)` instead! | Primary before secondary -> `b.sets - a.sets` -> `b.score - a.score` -> **`Map` insertion order** (no deterministic final tie-break). | When two primary muscles tie on sets (e.g., Chest 4 & Back 4), secondary credit from an isolation lift flips `Back` ahead of `Chest` on the poster while History keeps `Chest` first. |
| **Weekly / Monthly Recap Poster** | `shareCard.js:1926–1929, 2033–2039` (`extractRecapData`) | Counts primary working sets only. | `b.sets - a.sets` ONLY (**no tie-break at all**, relies on JS `Map` insertion order). | Order depends on whichever workout happened earliest in the period. |
| **Today Hero Focus Tags** | `TodayScreen.jsx:287–289` (`focusMuscles`) | `Array.from(new Set(scheduledExercises.map(...))).slice(0, 3)` | Pure scheduled exercise list order (no set weighting). | A 1-set opener beats a 4-set primary lift later in the day. |

**Stage 2 Canonical Contract (`src/domain/analytics/muscles.ts`):**
Implement ONE pure function `rankMuscles(exercises, catalog)` used identically by `Today`, `History`, `Session Complete`, `Share Poster`, and `Recap`:
1. Count completed working sets (`setType !== 'warmup'`) for `primaryMuscle` (excluding `'other'`).
2. Secondary tie-break: effective tonnage (`kg`) attributed to that `primaryMuscle` (excluding warm-ups).
3. Final deterministic tie-break: **canonical muscle order** (`CANONICAL_MUSCLE_ORDER`), never `Map` insertion order or exercise appearance order.
4. Slice top 3.

---

## 6. Exercise Library, Weekly Split / Program v3 Schema & Canonical Muscle Taxonomy

### 6.1 Canonical Muscle Taxonomy & Anatomy Path Parity

- **Tracked Muscles (10 canonical IDs):**
  - `exercises.js:7–19` (`MUSCLE_META`): `chest`, `back`, `shoulders`, `biceps`, `triceps`, `quads`, `hamstrings`, `glutes`, `calves`, `core` (+ fallback `other`).
  - `analytics.js:13–24` (`ANALYTICS_MUSCLES`): `chest`, `back`, `shoulders`, `quads`, `hamstrings`, `glutes`, `biceps`, `triceps`, `calves`, `core` (**different order**: lower body before arms!).
  - `anatomyPaths.js:42–109`:
    - `FRONT_MUSCLE_PATHS`: `back` (upper traps), `shoulders`, `chest`, `biceps`, `core`, `quads`, `calves`.
    - `BACK_MUSCLE_PATHS`: `shoulders`, `back`, `triceps`, `glutes`, `hamstrings`, `calves`.
    - Union = **exact 10 canonical muscles** (100% parity; `'other'` has no anatomical path).
- **Stage 2 Lock:** Freeze one `CANONICAL_MUSCLE_ORDER` constant (`['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps', 'calves', 'core']`) across `exercises`, `analytics`, `anatomy`, and `formatters`.

### 6.2 Exercise Library Schema (`legacy-reference/src/data/exercises.js:21–105`)

- **63 built-in exercises** with fields:
  `{ id, legacyIds?: string[], legacyNames?: string[], name, primaryMuscle, secondaryMuscle?, movementPattern, equipment ('barbell'|'dumbbell'|'cable'|'machine'|'bodyweight'), swapGroup, sets, reps, rest, cue, bodyweight?: boolean, bilateralDumbbell?: boolean }`.
- **Custom exercises** (`store.js:603–625`): `{ id: uid('cex'), name, primaryMuscle, secondaryMuscle, equipment, movementPattern, swapGroup, sets, reps, rest, cue, bodyweight, isCustom: true }`.
- **Lookup Compatibility (`getExerciseById`, `exercises.js:121–138`):** Matches by `id`, `legacyIds`, normalized `name`, and `legacyNames` — preserve this alias lookup table in Stage 2 so imported v1/v2/v3 backups resolve exercise metadata cleanly.

### 6.3 Weekly Split & Program v3 Schema Bugs

- **Dual Representation (`program.js` + `templates.js` + `store.js`):**
  - Schema v3 introduced `program` (`fullbody-3day-v1`, Mon/Wed/Fri A/B/C, `weekSchedule`, `days[]`, `block: { startDate, lengthWeeks, deload }`, derived `targets`) mirrored into legacy `split` (`days: { 0..6: { name, isRest, exercises[] } }`) via `programToSplitShape` and `syncSplitEditIntoProgram`.
- **Bug #1 — Wrong Property Name (`program.targets` vs `program.muscleTargets`):**
  - `program.js:269` sets `program.targets = deriveProgramTargets(...)`.
  - `TodayScreen.jsx:231` and `HistoryScreen.jsx:219` correctly pass `activeProgram?.targets` to `computePeriodAnalytics`.
  - **HOWEVER**, `TodayScreen.jsx:202` and `HistoryScreen.jsx:161` pass `programTargets: activeProgram?.muscleTargets || null` (always `null`!) to `buildTrainingInsights` — causing Insights weekly muscle-balance targets to silently fall back to profile defaults instead of the active program's targets!
- **Bug #2 — Hardcoded Block Start Date (`program.js:263, 350`):**
  - `createFullBody3DayProgram` (`:263`) and `getBlockWeekInfo` (`:350`) hardcode `startDate: '2026-12-04'` instead of deriving from user's program start date or first logged workout date.

---

## 7. Stage 2 Domain Contracts & `M0.3` Fixture Recommendations

### 7.1 Concrete Stage 2 Contracts Derived From This Audit
1. **Formatters (`src/domain/formatters/`):**
   - `formatWeight(kg, unit)`: up to 2 decimal places (`1.25 -> "1.25"`, `10 -> "10"`, `10.5 -> "10.5"`), canonical `KG_TO_LB = 2.20462262185`.
   - `formatTonnage(kg, unit)`: single source of truth across `Today`, `History`, `Stats`, `Share`, and `Recap`.
   - `formatSetCount(n)`: explicit `"1 set"` / `"10 sets"` (never `"10s"` or `"1 working sets"`).
   - `formatEmptyLoad()`: `"—"` (never `"0 kg"` for blank weighted inputs).
2. **Analytics (`src/domain/analytics/`):**
   - `computeE1RM(weightKg, reps)`: Epley with strict `1 <= reps <= 10` guardrail (returns `null` if `reps > 10`).
   - `hasCompletedWorkingSets(workout)`: requires at least 1 completed set with `setType !== 'warmup'`.
   - `computeWeeklySplitStreak(workouts, splitTargetDaysPerWeek, anchorDate)`: implements locked `DEC-1` (`3/3/wk` consecutive weeks meeting split target).
   - `rankWorkoutMuscles(exercises, catalog)`: single unified Top-3 ranking (working sets -> effective tonnage -> `CANONICAL_MUSCLE_ORDER`).
   - `groupWorkoutsByCalendarMonth(workouts)`: always includes ALL completed workouts in each calendar month (fixing `slice(1)` omission).
   - `getCalendarMonthRecap(workouts, monthPrefix)`: strict calendar month (`DEC-2`) with exact day count for the month.
3. **Persistence & Crypto (`src/data/` & `M2.3`):**
   - SQLite WAL + SQLCipher (`DEC-4`), zero debounced draft writes (immediate transactional write-through for `active_session` & `rest_timer_state`).
   - Byte-compatible `.haki` v1 decrypt/encrypt matching `HAKI_ENCRYPTED_VAULT` v1 (`AES-256-GCM` + 16-byte appended tag + `PBKDF2-HMAC-SHA-256` 100k iter + exact key-ordered AAD + `gzip`).
   - Restore defaults to `Merge` with mandatory dry-run preview counts and atomic SQLite transaction rollback on failure.

### 7.2 Fixtures Required in `M0.3` (After Owner Sign-Off)
To test every defect documented above in `M2.4`, `M0.3` should create:
- `fixtures/empty.json`: Fresh v3 vault (`0` workouts, `0` weights, default 3-day Full Body split).
- `fixtures/light.json`: 2–3 weeks of realistic workouts including `1.25 kg` micro-loaded lifts, warm-up-only and mixed warm-up/working sets, tied primary muscles (to prove unified Top-3 tie-break), `> 10` rep sets (to verify E1RM guardrail), and an active paused vs. running session snapshot.
- `fixtures/heavy.json`: 12 months / `150+` workouts across calendar month boundaries, multi-lift progression history, weigh-ins, and measurements (plus a golden v1 encrypted `.haki` fixture generated using the exact legacy wire contract for `M2.3` round-trip decryption tests).
