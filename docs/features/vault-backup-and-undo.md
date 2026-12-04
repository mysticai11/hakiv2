# Feature: Local Vault, Backup & Undo Safety

## Overview
HAKI is 100% offline-native. All workouts, nutrition logs, body measurements, and profile settings are stored locally in IndexedDB (`haki_durable_vault_v1`) and localStorage.

---

## Data Portability & Snapshot Protection

Source of truth: [`src/core/data/vaultManager.js`](file:///src/core/data/vaultManager.js) & [`src/core/data/undoManager.js`](file:///src/core/data/undoManager.js)

### 1. JSON Export & Import
- Athletes can export their complete database to a single `.json` file at any time from Settings.
- When importing a JSON backup:
  1. A pre-import snapshot is automatically saved to an isolated rollback database.
  2. Data schema is verified against models.
  3. If import fails, the previous state is restored immediately.

### 2. Multi-Action Undo Stack
- Global undo stack tracks reversible actions: set deletions, meal deletions, adaptive target applications, routine switches, and workout recovery plans.
- 5-second countdown timer allows 1-tap rollback before garbage collection.
