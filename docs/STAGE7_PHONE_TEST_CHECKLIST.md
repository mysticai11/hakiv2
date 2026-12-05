# Stage 7 — 10-Minute Physical Android Phone QA & Profiling Checklist

Target Artifact: **Release-variant APK** (`app-release.apk`, Hermes V1 + R8 enabled, `arm64-v8a`).
Never benchmark a debug/dev-client APK.

---

## 0. Install Release APK via ADB

```bash
adb install -r app-release.apk
```

---

## 1. Automated Cold-Start & Frame Budget Profiling (`adb`)

### A. Cold Start Timing (TTID — Target: `<= 1200ms` mid-tier, `<= 800ms` flagship)
```bash
adb shell am force-stop app.haki.strength
adb shell am start-activity -W -n app.haki.strength/.MainActivity
# Record TotalTime & WaitTime across 3 runs (discard first JIT warm-up run if needed).
```

### B. GPU Frame Pacing / Janky Frames (Target: `< 1%` janky frames, p95 `<= 16.6ms` at 60Hz / `<= 8.3ms` at 120Hz)
```bash
# Reset counters before scrolling History (heavy list) & Active Workout Logger
adb shell dumpsys gfxinfo app.haki.strength reset

# Perform 30s of fast scrolling, keypad taps, and sheet transitions, then capture:
adb shell dumpsys gfxinfo app.haki.strength framestats | grep -E "Total frames|Janky frames|50th percentile|90th percentile|95th percentile|99th percentile"
```

### C. Memory & Skia Surface Leak Check (Target: stable RSS after 5 offscreen poster renders)
```bash
adb shell dumpsys meminfo app.haki.strength | grep -E "TOTAL PSS|Native Heap|Graphics"
# Export 5x 1080x1920 posters in SharePosterSheet, then re-run meminfo.
# Confirm Graphics / Native Heap returns to baseline (Skia .dispose() verified).
```

### D. Force-Stop Durability & Rest Timer Survival
```bash
# 1. Start a workout, log 1 set (11.25 kg x 6) so the Rest Timer foreground notification starts.
# 2. Wait 5 seconds, then kill the app hard:
adb shell am force-stop app.haki.strength

# 3. Wait 5 seconds, relaunch HAKI, tap Resume:
#    PASS if 11.25 kg set is intact AND session clock reflects real wall-clock elapsed time (never frozen at 00:08).
```

---

## 2. 10-Minute Manual Gym-Floor Gate

- [ ] **Today & Streak (`DEC-1`)**: Weekly split-target streak (`x/3/wk`), Resume banner, and 7d metrics match logged history; zero calories/nutrition copy anywhere.
- [ ] **CustomKeypad Precision**:
  - Tap blank weighted set -> renders `—` (never `0`).
  - Tap `✓ Log set` while blank -> non-blocking toast appears, digits still type immediately.
  - Enter `1.25` and `11.25` -> displays `"1.25"` and `"11.25"` (never rounded to `1.3` / `11.3`), Gboard never flashes.
- [ ] **Android 14–16 Rest Timer Notification (`haki-rest-timer`)**:
  - Logging a set promotes ongoing countdown notification (`specialUse`).
  - Tap `-15s`, `+15s`, and `Skip` from the lock screen / shade -> pill inside app updates in lockstep.
- [ ] **Single-Sheet Finish Chain**:
  - `Finish` -> `+5` snap -> `Save workout` -> `Session Complete` -> `Share summary poster` -> `Done`.
  - Confirm **0 frames of Today flash** between steps and Android system Back gesture dismisses cleanly at every step.
- [ ] **Offscreen Skia Poster Export (`1080×1350` & `1080×1920`)**:
  - Save to Gallery & Share sheet both produce sharp PNGs with bundled `HakiSans` & `JetBrainsMono` fonts (no missing glyphs/boxes), including optional selfie + top scrim.
- [ ] **History, Detail & Body**:
  - `History -> Workouts`: monthly rollup total includes the featured `LATEST` workout.
  - `Workout Detail`: read-only by default; `Edit` opens `CustomKeypad` (never covered by Gboard); empty `INFO` column stays hidden.
  - `Body`: switching `Weight` <-> `Measure` resets scroll top with zero bounce; site selector dot slot never collides with label; swipe-to-delete Undo restores entry.
- [ ] **SAF Auto-Backup & Restore (`haki-vault-backup`)**:
  - In `Settings -> Backup & Vault`, select a Downloads subfolder & set a Keystore passphrase.
  - Finish a workout -> confirm `haki-auto-<timestamp>.haki` appears in the folder without `.bin` suffix and without UI freeze (`Dispatchers.IO`).
  - Export manual `.haki` + place an unrelated `.txt` file in the folder -> verify retention prunes only `haki-auto-*.haki` beyond 7 newest.
  - Run `Restore from backup (Merge default)` on a `.haki` file -> dry-run preview shows exact counts before confirming.
- [ ] **Light Theme & Accessibility (`1.3×` OS Font Scale)**:
  - Toggle `Settings -> Light` -> check contrast across Today, Logger, History, Stats, Body, and Sheets.
  - Enable Android `1.3×` font scale -> confirm zero clipped primary CTAs or truncated exercise titles.

---

## 3. Running Maestro E2E Flows on Connected Phone

```bash
maestro test tests/maestro/
# Or run individually:
maestro test tests/maestro/01_cold_start_and_gym_loop.yaml
maestro test tests/maestro/02_force_stop_durability.yaml
maestro test tests/maestro/03_history_body_settings.yaml
```
