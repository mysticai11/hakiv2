# Feature: Adaptive Target & TDEE Learning Phase

## Overview
HAKI calculates the athlete's true Total Daily Energy Expenditure (TDEE) and adjusts caloric and protein targets dynamically by analyzing bodyweight moving averages against logged caloric intake.

---

## The Learning Phase (0/15 Days)

Source of truth: [`src/core/analytics/adaptiveTarget.js`](file:///src/core/analytics/adaptiveTarget.js)

When an athlete starts using HAKI:
- **Days 0–14:** TDEE is computed via formula estimates (Katch-McArdle / Mifflin-St Jeor) adjusted for training frequency and bodyweight.
- The UI displays `Learning Your Metabolism` with progress (`X/15 days logged`).
- The Burn Rate tile on the Today screen displays `• EST.` and `est. kcal / day`.
- **Days 15+:** The engine transitions to `adaptive` mode, learning true metabolic burn rate directly from observed caloric intake and weight trend slope ($\Delta\text{Weight}$).

---

## Mathematical Safeguards

1. **Step Caps:**
   - In learning phase: max adjustment $\pm 100\text{ kcal/step}$.
   - In adaptive phase: max adjustment $\pm 150\text{ kcal/step}$.
2. **Rate of Loss / Gain Guardrails:**
   - Maximum weight loss rate: $1.0\%\text{ bodyweight/week}$ to prevent lean tissue catabolism.
   - Maximum weight gain rate: $0.5\%\text{ bodyweight/week}$ to limit adipose fat deposition.
3. **Calorie Floor:**
   - Females: $\ge 1200\text{ kcal/day}$.
   - Males: $\ge 1500\text{ kcal/day}$.
4. **Under-18 & Low BMI Safeguard:**
   - Deficit recommendations are strictly blocked for athletes under 18 or with BMI $< 18.5$.

---

## 5-Second Undo Cycle

When an athlete clicks "Apply" on a recommended target change:
- New targets take effect immediately in `userProfile`.
- A high-contrast toast banner appears with an "Undo" button.
- Tapping "Undo" rolls back the change atomically and restores previous targets.
