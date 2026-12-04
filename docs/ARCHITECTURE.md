# HAKI / PEAK — System Architecture & Migration Guide

## 1. Architectural Overview

HAKI is designed as an offline-first, performance-critical application bridging advanced sports science algorithms with a responsive React 19 mobile interface via Capacitor.

```
┌─────────────────────────────────────────────────────────────┐
│                       UI Presentation Layer                  │
│       (React 19 + Vite + Tailwind CSS + Lucide Icons)       │
├─────────────────────────────────────────────────────────────┤
│                       Peak Context & Hooks                  │
│       (PeakContext.jsx, usePeak, single-init lifecycle)     │
├─────────────────────────────────────────────────────────────┤
│                       Service Boundary                      │
│       (peakService.js: unified, decoupled API facade)       │
├─────────────────────────────────────────────────────────────┤
│                    Central Event Orchestrator               │
│       (orchestrator.js, state.js: reactive event bus)       │
├──────────────────────────────┬──────────────────────────────┤
│       Scientific Engines     │       Persistence Layer      │
│  - EKF Energy & TDEE         │  - Capacitor SQLite (Native) │
│  - Double Progression Model  │  - LocalStorage (Web/Dev)    │
│  - Dynamic Catchup Engine    │  - Transactional Backup      │
│  - Macro & Calorie Engine    │  - Audit Log Storage         │
└──────────────────────────────┴──────────────────────────────┘
```

---

## 2. Key Subsystems

### 2.1 UI Layer (`src/`)
- **React 19 & Vite 8:** Lightning-fast HMR and bundle compilation.
- **Tailwind CSS v3:** Custom design tokens honoring the PEAK tactical obsidian design system:
  - Surface base: `#0A0A0D` / `#0F0F0F`
  - Elevated surfaces: `#121216` / `#1E1E1E`
  - High-voltage Ember: `#FF6A00` / `#FF5A1F`
  - Crisp typography: Inter / JetBrains Mono

### 2.2 Service Layer (`src/services/peakService.js`)
Decouples React components from backend internals. React screens never import database drivers or engine math directly; all interactions flow through typed, asynchronous service methods:
- `peakService.init()`
- `peakService.getWorkoutState()`
- `peakService.logSet(exerciseId, setIndex, weight, reps, rir)`
- `peakService.calculateProgression(exerciseId)`
- `peakService.logWeight(weightKg)`
- `peakService.exportBackup()`

### 2.3 Reactive Context (`src/context/PeakContext.jsx`)
- Single-initialization guard with loading and error boundaries.
- Live subscription to orchestrator events (`EVENT_WEIGHT_LOGGED`, `EVENT_WORKOUT_COMPLETED`, etc.).
- Auto-refreshing reactive state accessible via `usePeak()`.

### 2.4 Dual Persistence Engine (`src/backend/db.js`)
- Primary on mobile: `@capacitor-community/sqlite` for ACID-compliant, encrypted on-device relational storage.
- Primary in browser/dev: Web `localStorage` / IndexedDB polyfill.
- Automatic runtime detection with zero code changes between platforms.

---

## 3. Directory Layout

```
Haki/
├── docs/
│   ├── SCIENTIFIC_BACKING.md    # Mathematical and physiological derivations
│   └── ARCHITECTURE.md          # System architecture and lifecycle
├── demo/
│   ├── peak-demo.html           # Standalone 3D volumetric HUD demonstration
│   ├── peak.css                 # Standalone HUD tokens and styles
│   └── peak/                    # Volumetric particle generator and tokens
├── src/
│   ├── App.jsx                  # Main application shell with HUD preview
│   ├── index.css                # Global Tailwind CSS directives
│   ├── main.jsx                 # Vite application mount
│   ├── context/
│   │   └── PeakContext.jsx      # React Context & usePeak hook
│   ├── services/
│   │   └── peakService.js       # Decoupled service facade
│   └── backend/                 # Validated calculation & persistence engines
│       ├── db.js                # Dual SQLite/LocalStorage engine
│       ├── storage.js           # Domain store & event logging
│       ├── storage-sessions.js  # Workout session persistence
│       ├── storage-catchup.js   # Rescheduling store
│       ├── state.js             # Reactive state container
│       ├── engines/             # Pure calculation engines
│       │   ├── energy.js        # Kalman TDEE & metabolic model
│       │   ├── nutrition.js     # Macro partitioning
│       │   ├── progression.js   # Progression engine
│       │   └── training.js      # Volume & fatigue math
│       ├── lib/                 # Core utilities & orchestrator
│       │   ├── orchestrator.js  # Central lifecycle coordinator
│       │   ├── calc.js          # E1RM & formulas
│       │   ├── catchup.js       # Missed session redistribution
│       │   └── plan-generator.js# Dynamic routine builder
│       └── data/                # Canonical exercise & split databases
└── tests/                       # Complete automated verification suite
```

