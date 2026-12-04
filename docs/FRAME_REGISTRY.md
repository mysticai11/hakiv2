# PEAK / HAKI — Visual Frame Registry

This registry tracks all visual design references, coordinate dimensions, measured design tokens, and source files across the application.

---

## 1. Reference Image Catalog

| File | Screen(s) Shown | Status | Key Visual Architecture & Components |
|---|---|---|---|
| `docs/frames/train-plan-today-chest-back-a.jpg` | **Workout: PLAN / TODAY (`W1`)** | **Approved Reference** | - Active Program bar: `HYPERTHROPHY Week 2 / 12 (17%)`<br>- Today's Session card: `CHEST & BACK A`, 5 exercises, 45 min<br>- Dual anatomical front/back muscle scans with orange pec/lat hot spots<br>- 5-exercise prescription rows with set/rep/RIR pills<br>- Solid glowing orange `START WORKOUT` pill |
| `docs/frames/train-active-set-incline-press.jpg` | **Workout: ACTIVE SET (`W2`)** | **Approved Reference** | - Exercise Header: `INCLINE BARBELL PRESS`, `SET 1 / 3`<br>- Volumetric dot-matrix bench presser with glowing chest activation<br>- 3 large steppers: `WEIGHT (60.0 kg)`, `REPS (10)`, `RIR (2)`<br>- Integrated Rest Dock: `01:30` clock, progress bar, `+30s` button<br>- Outlined glowing orange `COMPLETE SET` pill & `SKIP SET` action |
| `docs/frames/exercise-detail-substitutes.jpg` | **1. Exercise Detail (`W4`)**<br>**2. Exercise Substitutes (`W5`)** | **Approved Reference** | - **W4:** 5 tabs (Overview, Form, Tips, Mistakes, Data), 3D wireframe illustration, front/back muscle scan, metadata pills (Type, Equipment, Angle, Movement, Experience), Quick Programming card, Instructions list, Key Cues, `VIEW SUBSTITUTES` button<br>- **W5:** Base exercise pill, 5 filter chips (All, Similar, Easier, Harder, Variation), 3 filter dropdowns, Ranked substitute cards with % match bars (95% Similar, 92% Similar, 84% Easier, 80% Variation, 76% Harder), Selection Guide |
| `docs/frames/progress-tdee-weight-history.jpg` | **1. TDEE History (`P1`)**<br>**2. Weight History (`P2`)** | **Approved Reference** | - **TDEE History:** Current TDEE `2,420 kcal`, 30D change `+48 kcal (+2.0%)`, 8-week area gradient trend chart (2.2k–2.6k), Adaptive Method / High Confidence badge<br>- **Weight History:** Current Weight `80.0 kg`, 30D change `-0.8 kg (-1.0%)`, 8-week area gradient line chart, Goal Progress bar `62%`, rate `0.25 kg/wk`, ETA `~20 weeks` |
| `docs/frames/analytics-volume-body-measurements.jpg` | **1. Volume Analytics (`P3`)**<br>**2. Body Analytics (`P4`)** | **Approved Reference** | - **Volume Analytics:** Total volume `98,460 kg`, 24 sessions, `+7.8%` vs prev 4 weeks. Weekly volume dot-matrix / halftone vertical bars (Sep 28 to Oct 19). Muscle volume horizontal distribution bars (Chest, Back, Legs, Shoulders, Arms)<br>- **Body Analytics:** Upper torso scan with chest highlights. Weight, 30d change, BMI `26.1`, Body Fat `24.3%`. Weight trend chart. 6 Key Measurements grid with 30d deltas (Chest, Waist, Hips, Arm, Thigh, Shoulder) |
| `docs/frames/progression-macro-evolution-modals.jpg` | **1. Progression Detected (`M2`)**<br>**2. System Conflict: Macros (`M1`)**<br>**3. Evolution Unlocked (`M3`)** | **Approved Reference** | - **M2:** 2-session trigger checklist, load comparison (`80.0 kg` $\to$ `82.5 kg`), `ACCEPT NEW LOAD` vs `HOLD WEIGHT`<br>- **M1:** Caloric deficit delta (`2,400` $\to$ `2,600 kcal`, `+200 kcal`), 3 stacked action pills (`INCREASE CALORIES`, `LOWER PROTEIN`, `LOWER FAT`)<br>- **M3:** Tactical perspective grid, Swordsman Novice $\to$ Intermediate Ascended evolution, `+500 XP` star badge, perk unlock description |
| `docs/frames/avatar-collection-details.jpg` | **1. Avatar Collection (`F2`)**<br>**2. Avatar Details (`F3`)** | **Approved Reference** | - **F2:** Collection tabs (All, Owned, Locked, Class), Class progress bar `OWNED 4 / 12 (33%)`, 3×3 archetype roster (Swordsman, Berserker, Monk, Ranger, Assassin, Paladin, Samurai, Warden, Druid)<br>- **F3:** Dot-matrix Swordsman hero art in sun halo, equipped badge, rarity, unlock date, stat buffs (+10% Training XP, +5% Streak XP, +5% Consistency), lore description |
| `docs/frames/ui-ux-specification-v1-master.jpg` | **Master Specification Sheet v1.0** | **Architectural Authority** | - Complete 67-screen inventory<br>- 5-tab navigation hierarchy (`HOME · WORKOUT · NUTRITION · PROGRESS · PROFILE`)<br>- Design tokens, hex codes, typography, radii<br>- 7 standard screen states with verbatim copy |

---

## 2. Token Measurement & Style Authority

*Scale factor:* $1024\text{ px} \approx 390\text{ pt}$ (Divide raw pixels by $\approx 2.63$)

| Component / Property | Measured Value (px) | UI Token / CSS Value | Notes |
|---|---|---|---|
| Surface Background | — | `#0F0F0F` | True obsidian dark |
| Card Background | — | `#1A1A1A` | Elevated surface |
| Border Stroke | 1px | `#2A2A2A` | Crisp subtle boundary (`#ffffff14` on gradients) |
| Primary Accent | — | `#FF6A00` | High-voltage electric ember |
| Glow Filter | — | `rgba(255, 106, 0, 0.35)` | Neon phosphor spread |
| Success Stroke | — | `#32D74B` | Applied to checkmarks, +30d gains |
| Alert Color | — | `#FF3B30` | Applied to conflict icons |
| Text Color | — | `#EDEDED` | Crisp readable off-white |
| Muted Text | — | `#847C74` | Subtle grey labels |
| Card Border Radius | 38–42px | `14–16px` | Rounded corners |
| Button Border Radius | 9999px | `9999px` (full pill) | CTAs are always pills |
| Screen Horizontal Padding | 42px | `16px` | Standard safe margin |
| Modal Card Inset Padding | 50–55px | `20px` | Inner card breathing room |
| Dot-Matrix Title Size | 58–64px | `22–24px` | Uppercase 5×7 glyphs |
| Stepper Diameter | 110px | `42px` | 44pt accessible touch target |
| Bottom Tab Bar Height | 165px | `64px` | Floating blurred HUD bar with reticle brackets |
