# PEAK / HAKI — Frontend-Only Strategy & Antigravity Prompt Pack (v2)

**Scope Reset:** The science and maths backend (energy, nutrition, training, progression, personalisation, orchestrator, storage, tests) **already exists and is not being rebuilt.** This pack builds **only the frontend**, exactly in the look of the reference frames, and connects it to the existing backend through one thin adapter.

---

## 1. The Three Principles

1. **The backend is read-only.** The frontend never edits backend calculation files and never re-implements a formula. If a number is on screen, the backend produced it.
2. **One door.** The UI communicates with the backend via the service adapter: `src/services/peakService.js` and `src/context/PeakContext.jsx`.
3. **The frames are the contract for the look.** Match them exactly (layout, spacing, type, colour, copy strings, art). Frame *numbers and names* are placeholders; real values come from the backend.

---

## 2. Directory Layout in HAKI

```
Haki/
├── src/
│   ├── backend/               ← READ-ONLY backend engines, orchestrator, storage, tests
│   ├── services/
│   │   └── peakService.js     ← THE ADAPTER (clean boundary between UI and backend)
│   ├── context/
│   │   └── PeakContext.jsx    ← React Context & usePeak hook
│   ├── design/                ← tokens, typography, components
│   ├── screens/               ← onboarding, workout, nutrition, progress, profile
│   └── figure/                ← dot-matrix procedural figure engine
├── docs/
│   ├── PEAK_Implementation_Plan.md
│   ├── FRONTEND_STRATEGY.md
│   ├── SCIENTIFIC_BACKING.md
│   ├── ARCHITECTURE.md
│   ├── FRAME_REGISTRY.md
│   └── frames/                ← All reference frame images
│       ├── progression-macro-evolution-modals.jpg
│       ├── avatar-collection-details.jpg
│       └── ui-ux-specification-v1-master.jpg
├── demo/
│   └── peak-demo.html
└── tests/                     ← Automated engine test suites
```

---

## 3. Reference Frame Index & Analysis

### 3.1 Frame Group 1: Modals & Sheets (`docs/frames/progression-macro-evolution-modals.jpg`)

1. **PROGRESSION DETECTED (`M2`):**
   - **Header:** Trend icon (orange line chart) + Close `✕`
   - **Title:** `PROGRESSION DETECTED` (Doto / JetBrains Mono bold)
   - **Copy:** "You hit the top of the range on Bench Press for 2 sessions."
   - **Card:** Dark surface with subtle hairline outline. Shows exercise icon, name (`Bench Press`), `Current Load: 80.0 kg` $\to$ `Next Weight: 82.5 kg` (orange text and arrow).
   - **Checklist:**
     - `✓ Completed 12 reps (target: 8-12)`
     - `✓ In 2 consecutive sessions`
   - **Actions:**
     - `ACCEPT NEW LOAD`: Full pill, orange background with outer phosphor glow.
     - `HOLD WEIGHT`: Full pill, dark background with hairline border.

2. **SYSTEM CONFLICT: MACROS (`M1`):**
   - **Header:** Warning triangle icon in glowing orange + Close `✕`
   - **Title:** `SYSTEM CONFLICT: MACROS`
   - **Copy:** "To hit your protein and fat minimums, you need 200 more calories."
   - **Data Card:**
     - Fire icon: `Current Calories` $\to$ `2,400 kcal`
     - Plus icon: `Required Calories` $\to$ `2,600 kcal`
     - Line separator $\to$ `Difference` $\to$ `+200 kcal` (orange highlight)
   - **Actions:**
     - `INCREASE CALORIES` (primary glowing orange pill)
     - `LOWER PROTEIN` (secondary hairline pill)
     - `LOWER FAT` (secondary hairline pill)

3. **EVOLUTION UNLOCKED (`M3`):**
   - **Background:** Futuristic tactical grid with radial orange phosphor bloom.
   - **Corner Reticles:** HUD framing accents.
   - **Title:** `EVOLUTION UNLOCKED` in 5×7 algorithmic dot-matrix glyphs.
   - **Visual Centerpiece:**
     - Left: Dim grey dot-matrix novice Swordsman.
     - Arrow: Orange animated glyph `>>`.
     - Right: Ascended Swordsman in glowing orange circular halo holding illuminated katana.
   - **Tier Badge:** "You are now" $\to$ `INTERMEDIATE` (in rounded orange bordered chip).
   - **Stats Breakdown:**
     - Level: `4 → 5`
     - XP Bonus: `+500 XP` (highlighted in orange star badge)
     - New Perks: "Higher training tolerance and refined progression"
   - **Action:** `CONTINUE` (solid orange glowing pill).

---

### 3.2 Frame Group 2: Avatar System (`docs/frames/avatar-collection-details.jpg`)

1. **AVATAR COLLECTION Screen:**
   - **Header:** `< | AVATAR COLLECTION` with options menu `...`
   - **Filter Tabs:** `ALL` (active orange pill), `OWNED`, `LOCKED`, `CLASS`
   - **Class Progress Card:**
     - `CLASS: SWORDSMAN`
     - `OWNED 4 / 12` $\to$ Progress bar showing `33% COLLECTION`
   - **3×3 Avatar Roster Grid:**
     1. `SWORDSMAN` (Equipped badge with orange ring)
     2. `BERSERKER` (Unlocked, muscular silhouette)
     3. `MONK` (Unlocked, seated meditation silhouette)
     4. `RANGER` (Unlocked, bow drawn)
     5. `ASSASSIN` (Unlocked, hooded dual daggers)
     6. `PALADIN` (Locked icon, shield silhouette)
     7. `SAMURAI` (Locked icon, armored helmet)
     8. `WARDEN` (Locked icon, plate armor)
     9. `DRUID` (Locked icon, nature stance)
   - **Bottom Navigation Bar:** 5-tab bar with `PROFILE` selected via orange reticle brackets.

2. **AVATAR DETAILS Screen:**
   - **Header:** `< | AVATAR DETAILS` with options `...`
   - **Hero Art:** High-density dot-matrix Swordsman in glowing ember sun halo.
   - **Header Data:**
     - Name: `SWORDSMAN` in dot-matrix font
     - Badge: `✓ EQUIPPED` in orange pill
     - Class: `SWORDSMAN`
     - Rarity: `COMMON`
     - Unlocked: `JAN 15, 2026`
   - **Bonuses Panel:**
     - Barbell icon: `Training XP Gain` $\to$ `+10%`
     - Fire icon: `Streak XP Gain` $\to$ `+5%`
     - Lightning icon: `Consistency Bonus` $\to$ `+5%`
   - **Unlock Condition Panel:** Lock icon $\to$ `DEFAULT AVATAR`
   - **Bio Card:** File icon $\to$ "A disciplined warrior who grows stronger through consistent training."
   - **Sticky Footer Action:** `✓ EQUIPPED` button.

---

### 3.3 Frame Group 3: Master Specification Sheet (`docs/frames/ui-ux-specification-v1-master.jpg`)

- **01 Product Overview:** Natural hypertrophy training, intelligent planning, catch-up scheduling, full manual control.
- **02 Navigation Architecture:** App Launch $\to$ Onboarding $\to$ Plan Generation / Customization $\to$ Main App (5 tabs: Home, Workout, Nutrition, Progress, Profile).
- **03 Screen Inventory (67 Screens Total):**
  - Onboarding (12)
  - Core / Main App (18)
  - Training & Exercises (10)
  - Nutrition & Supplements (6)
  - Progress & Analytics (6)
  - Planning & Adaptation (4)
  - Gamification (3)
  - System & Utility (8)
- **04 Design System:** Color Palette (`#FF6A00`, `#EDEDED`, `#0F0F0F`, `#1A1A1A`, `#2A2A2A`, `#FF3B30`), Typography (PEAK Dot heading, JetBrains Mono / IBM Plex Mono subheading, Inter / Roboto body), Spacing (4/8/12/16/24), Radii (12-16px).
- **07 Screen States:** Offline, Syncing, Success, Error, Empty State, Loading.

