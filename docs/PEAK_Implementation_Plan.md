# PEAK — Master Implementation Plan

| | |
|---|---|
| **Version** | 1.2 (spec-sheet audit applied, 12 Nov 2026) |
| **Date** | 12 Nov 2026 |
| **Audience** | The owner (Ak) and any coding agent (Cursor, Antigravity, Claude Code) |
| **Scope** | Product, architecture, engines wiring, design system, every v1 screen, motion, figure engine, testing, delivery phases |
| **Supersedes** | HAKI SDD **Part 4 only** (UI). HAKI Parts 0–3 and 5 stay the engine, data and cloud contract. The Cursor "PEAK SDD Plan" is absorbed and corrected here. |

> **How to read this.** Sections 0–3 are the rules and the facts. Sections 4–7 are the build. Sections 8–11 are execution, QA and risk. **Section 12 lists the questions only you can answer.** Every default in this document is marked `[DEFAULT]` where I chose it on your behalf, so you can overrule it in one line.

---

## 0. Agent operating rules (read before touching code)

1. **One phase at a time.** Do not start Phase N+1 until Phase N's exit criteria (Section 10) pass.
2. **Stage 0 audit is mandatory and read-only.** The plan names paths from the Cursor plan (`python git/regain/js/...`). Run the audit (Section 10, Phase 0) and correct this document before writing code.
3. **No invented science.** Numbers come from the Knowledge Pack (by ID), the policy file (by ID) or a named engineering constant. Anything marked `[O-xx]` in the SDD stays provisional and is labelled "heuristic" in the UI.
4. **UI never computes** TDEE, macros, load jumps, e1RM or similarity scores. Engines never touch DOM or storage. Repository is the only writer of raw logs. Orchestrator is the only writer of domain state.
5. **No generic restyling.** No Inter/Roboto as the face of the app, no stock components, no beige HAKI skin, no new colours. If a screen has no reference frame, design it by *composing existing PEAK components* (Section 6.4) and submit it for sign-off before building the next screen.
6. **Ask, don't guess.** If a frame and this document disagree, stop and raise it using the conflict register (Section 2.3).
7. **Every screen ships with all its states** (loading, empty, error, offline, success) or it is not done.

---

## 1. Product definition

### 1.1 What PEAK is
An offline-first, science-traceable training + nutrition + progress app. Tagline **TRAIN · FUEL · EVOLVE**. A gaming-grade HUD skin over a serious adaptive engine. It is **not a medical device**; every screen that gives a number carries a way to see *why*. **Full manual control** (spec sheet): every engine suggestion can be accepted, edited or ignored (targets, loads, plan, catch-up); only the safety layer cannot be overridden. Edited items are flagged `user_edited` and the engines respect them.

### 1.2 v1 job to be done
A natural trainee can: onboard in ≤ 3 minutes → get a feasible hypertrophy plan → log sets with weight/reps/RIR in the gym with one thumb → see the next session's load decided by the two-session rule → log food without ever producing negative carbs → see weekly calorie adjustments **only when data quality allows** → keep everything working with no internet.

### 1.3 Scope

| Tier | Content |
|---|---|
| **v1 (ship)** | Onboarding (12 screens), 5-tab shell, Home, Workout (plan, live set, rest, summary, exercise detail, substitutes, plan editor), Nutrition (targets, log, supplements, weekly Insight), Progress (weight trend, lifts, e1RM, PRs), Profile/System (settings, notifications, data & backup, privacy & security, app status), XP + Evolution modal, macro-conflict and progression sheets. Goals: **Build Muscle, Maintain.** |
| **v1.1** | Lose Fat (with extra safety copy, no aggressive deficit), HealthKit / Health Connect (steps, sleep, HRV), Readiness/Recovery cards on Home, catch-up polish, character/class select, **achievements** (non-streak), more figure archetypes. |
| **v2 / parked** | Barcode scan, multi-device sync polish, full 67-screen inventory, 3D anatomy per exercise, streak pressure mechanics (science §12 parks them). |

### 1.4 Honesty rules (user-visible)
- Say **"effective TDEE in your logging units"**, never "true metabolism".
- Estimates show a **range or confidence tier** (High / Medium / Low). e1RM is "estimated", never a fake confidence interval.
- Tier D parameters are labelled **heuristic** in explanations. The substitutes "% Match" is a **heuristic similarity**, not science (Section 5.7).
- Footer on Health & Safety, Plan Confirmation and Settings: **"This does not replace professional medical advice."**

---

## 2. Source of truth and conflicts

### 2.1 Precedence (highest wins)
1. **Safety rules** (Section 5.6) and SDD Part 0 governance.
2. **HAKI SDD Parts 1, 2, 3, 5** (math, product logic, contracts, cloud) + the corrections in Section 5.
3. **This document** for UI, IA, tokens, motion, figure engine.
4. **Reference frames** for *look* (layout, spacing, type, colour, art). Frame *data* (numbers, names) is placeholder, never spec.
5. **UI/UX Spec sheet image** for IA, inventory, navigation and token hex values, except where it conflicts with the frames (2.3).
6. **My HTML TRAIN mock** for live-set *interaction* (steppers, rest dock, cue phases). Its progression logic and timer are **wrong** and are replaced (5.3, 7.3).

### 2.2 Frame registry (what exists)

| Frame | Status | Notes |
|---|---|---|
| Launch, Basic Profile | **Provided** | Onboarding O1, O2 |
| Training Setup, Nutrition Setup, Health & Safety | **Provided** | Onboarding O7, O8, O9 |
| Your Plan, Customize Plan, Plan Confirmation | **Provided** | Onboarding O10, O11, O12 |
| TRAIN: Plan / Today (Chest & Back A) | **Provided (12 Nov)** | `docs/frames/train-plan-today-chest-back-a.jpg` |
| TRAIN: Active set (Incline Barbell Press) | **Provided (12 Nov)** | `docs/frames/train-active-set-incline-press.jpg` |
| Exercise Detail, Exercise Substitutes | **Provided (12 Nov)** | `docs/frames/exercise-detail-substitutes.jpg` |
| Progress: TDEE History, Weight History | **Provided (12 Nov)** | `docs/frames/progress-tdee-weight-history.jpg` |
| Analytics: Volume Analytics, Body Analytics | **Provided (12 Nov)** | `docs/frames/analytics-volume-body-measurements.jpg` |
| Progression sheet (Accept New Load / Hold Weight) | **Provided (12 Nov)** | `docs/frames/progression-macro-evolution-modals.jpg` (Frame 1) |
| Macro-conflict sheet (System Conflict: Macros) | **Provided (12 Nov)** | `docs/frames/progression-macro-evolution-modals.jpg` (Frame 2) |
| Evolution Unlocked (Intermediate tier promotion) | **Provided (12 Nov)** | `docs/frames/progression-macro-evolution-modals.jpg` (Frame 3) |
| Avatar Collection & Avatar Details (Swordsman) | **Provided (12 Nov)** | `docs/frames/avatar-collection-details.jpg` |
| Master UI/UX Specification v1.0 sheet | **Provided (12 Nov)** | `docs/frames/ui-ux-specification-v1-master.jpg` |
| Supplements, Plan Editor, Notifications | **Provided** | Onboarding / Settings / System |
| Data & Backup, Privacy & Security, App Status | **Provided** | System / Profile screens S2, S3, S4 |
| Home dashboard (PEAK Fitness OS, 8 cards) | **Provided** | Screen H1 |
| Goal, Experience, Equipment | **Not available** | Composed in-style from existing components |
| Nutrition tab, Workout calendar, Catch-up, Deload confirm | **No frame exists** | Designed in-style by composition, signed off before build |

### 2.3 Conflict register (frames vs frames vs logic) — decisions already made

| # | Conflict | Decision |
|---|---|---|
| 1 | **Tab bar differs**: Train frame = HOME·NUTRITION·WORKOUT·PROGRESS; Plan frame = HOME·WORKOUT·PROGRESS·NUTRITION; Spec sheet and the 6 later frames = HOME·WORKOUT·NUTRITION·PROGRESS·PROFILE. | **`HOME · WORKOUT · NUTRITION · PROGRESS · PROFILE`** (5 tabs). `[DEFAULT]` |
| 2 | Spec sheet says body font = Inter/Roboto; every frame renders body text in a **monospace** HUD face. | **Frames win: JetBrains Mono for body.** Inter/Roboto are not used. |
| 3 | Orange: spec `#FF6A00`; my mock `#FF5A1F`. | **`#FF6A00`** canonical. |
| 4 | Success green: mock `#4ade80`; frames ≈ `#32D74B`. | **`#32D74B`.** |
| 5 | Nutrition Setup: P160 + C320 + F65 = **2,505 kcal** but the frame says ≈ **2,420**. Home: 128/346/78 g = 2,598 kcal vs 3,024. | Frame numbers are placeholders. The UI prints **engine output only**; macro rows must always sum to target within rounding. Tested (Section 11). |
| 6 | Training Setup shows "4 days/week" with "5-day Split"; Your Plan says "5-day split" while Plan Confirmation says "4 days/week · Upper/Lower". | Split options are **filtered by frequency** (5.2). The frames' contradictory combinations cannot occur. |
| 7 | Step bar: Launch=1, Basic Profile=1, Training=4, Nutrition=5, Health=5, Plan=5, Customize=6, Confirm=6 of 6 pips. | Pips = **6 chapters** (6.4). |
| 8 | Home shows **Readiness 88%, Sleep, HRV, Steps, Active kcal**. PEAK has no sensor data in v1 and **no validated readiness algorithm**. | v1 Home keeps cards **01 Today's Training, 02 Calories, 03 Macros, 05 Progress, 08 Weekly Plan**. Cards **04, 06, 07** return in v1.1 with HealthKit/Health Connect. `[DEFAULT]` |
| 9 | Frames show **Lose Fat**; science §12 parks fat-loss. | Row shown, **disabled with "SOON"**. `[DEFAULT]` |
| 10 | Spec sheet lists a **Progress Engine**, **Scheduling Engine**, **Exercise DB** that the SDD's five engines don't include. | Added as pure modules in `core` (5.7–5.9). Same layer rules. |
| 11 | SDD gives **streak XP** (5/day); Cursor plan forbids streak pressure. | **Streak XP removed from v1.** No streak counters, no "don't break it" copy. XP is reward-only. |
| 12 | Mock rest = 90 s fixed; frames: "Rest 2–3 min" (compound). | Rest defaults by mechanic (policy `POL-REST`, 5.3). Timer shows 01:30 in the frame only as sample data. |
| 13 | Gender shown as Female/Male dropdown; Mifflin–St Jeor needs a sex term. | See 5.4. |
| 14 | **Buttons:** spec sheet and most frames use an **orange-outlined glowing pill with a dark fill** (NEXT, START JOURNEY, SAVE CHANGES). Solid orange appears only on START WORKOUT. | `PeakButton[primary]` = outlined glow pill; `[solid]` = START WORKOUT only. |
| 15 | **Radius:** spec = 12–16 px; my mocks used 24. | Spec wins: cards 14–16, CTAs full pill. |
| 16 | App Status frame says "Changes will sync automatically when you're back online"; v1 has no cloud (Phase 9). | Local-only copy until Phase 9 (S4 row). Never show a promise the build can't keep. |

---

## 3. Technology decisions

| Concern | Decision | Why |
|---|---|---|
| UI | **React 19 + Vite + TypeScript** | High component reuse, fast HMR, matches `Haki` scaffold. |
| Native shell | **Capacitor 8** (iOS + Android), PWA build as web target | Matches SDD. |
| Engines | **Pure ESM JavaScript**, verified by automated test suites | Existing `node --test` suites stay valid. |
| Storage | **SQLite** on device (`@capacitor-community/sqlite`), **LocalStorage/IndexedDB** on web, single Repository interface | SDD 3.2 / 3.7. |
| State | Orchestrator = single domain writer, exposed via `useSyncExternalStore` / `PeakContext`. UI-local drafts in component state. | Keeps "UI never computes" enforceable. |
| Fonts | **Self-hosted** Doto + JetBrains Mono (`@fontsource`, subsetted woff2) | Offline-first. Never call Google Fonts at runtime. |
| Haptics / wake | `@capacitor/haptics`, `@capacitor-community/keep-awake` during a session | Gym reliability. |

---

## 4. Data Model & Engine Rules (Summary)

- **`raw_workout_sets`**: Append-only; `is_warmup` flag excludes set from progression & volume.
- **`workout_sessions`**: Session status + `draft_json` makes mid-workout state fully resumable.
- **Progression**: 2-session qualification rule before triggering `INCREASE_LOAD`.
- **Catch-up**: Dynamic redistribution across remaining microcycle days with hard session caps ($\le 20$ sets, $\le 7$ exercises).
- **Macro Conflict**: Remainder carbs $< 0 \implies$ trigger `SYSTEM CONFLICT: MACROS` sheet.

---

## 5. Design System Tokens & Components

- `--surface`: `#0F0F0F`
- `--card`: `#1A1A1A`
- `--border`: `#2A2A2A`
- `--primary`: `#FF6A00`
- `--glow`: `rgba(255, 106, 0, 0.35)`
- `--text`: `#EDEDED`
- `--muted`: `#847C74`
- `--alert`: `#FF3B30`
- `--success`: `#32D74B`
- Radii: 12–16px (cards), 42px (steppers), full pills (CTAs).

