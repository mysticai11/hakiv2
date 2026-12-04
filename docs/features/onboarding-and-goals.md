# Feature: Onboarding & Goal Personalization

## Overview
HAKI customizes its layout, primary card order, telemetry priorities, and adaptive targets based on the athlete's primary fitness objective:
- **`fat_loss` (Cut):** Strength preservation, caloric deficit budget, bodyweight trend priority.
- **`muscle_gain` (Bulk):** Hypertrophy volume, progressive overload hints, caloric surplus & protein priority.
- **`maintenance` (Longevity):** Consistency streak, TDEE stability, weekly symmetry balance.

Every feature remains 100% reachable across all goals. Personalization changes visual order, default tabs, copy, and mathematical biases only.

---

## Backend Engine & Mathematics

Source of truth: [`src/core/data/goalProfiles.js`](file:///src/core/data/goalProfiles.js)

```javascript
export const GOAL_PROFILES = Object.freeze({
  fat_loss: {
    primaryCardKey: 'calories_hero',
    defaultProgressTab: 'body',
    defaultPacePct: -0.75, // -0.75% bodyweight / week
    defaultProteinGramsPerKg: 2.2,
    recoveryBias: 'favors_slide_skip',
    calorieSpreadBias: 'smooth_overage'
  },
  muscle_gain: {
    primaryCardKey: 'workout_today',
    defaultProgressTab: 'strength',
    defaultPacePct: 0.25, // +0.25% bodyweight / week
    defaultProteinGramsPerKg: 2.0,
    recoveryBias: 'allows_spread',
    calorieSpreadBias: 'guard_undereating'
  },
  maintenance: {
    primaryCardKey: 'workout_today',
    defaultProgressTab: 'strength',
    defaultPacePct: 0.0,
    defaultProteinGramsPerKg: 1.8,
    recoveryBias: 'favors_slide_skip',
    calorieSpreadBias: 'weekly_average'
  }
});
```

### Exact Macro Derivation
Macro targets are derived so that protein, carbs, and fat strictly sum to the calorie target ($P \times 4 + C \times 4 + F \times 9 = T \pm 5\text{ kcal}$):
1. **Protein ($P$):** Weight in kg $\times$ `profile.defaultProteinGramsPerKg` (clamped 50g–350g).
2. **Fat ($F$):** $\max(0.7 \times \text{weightKg}, \text{round}((T \times 0.25) / 9))$ (clamped 30g–180g).
3. **Carbohydrates ($C$):** $\max(0, \text{round}((T - P \times 4 - F \times 9) / 4))$.

---

## Frontend Integration

1. **Today Screen Card Order (`TodayScreen.jsx`):**
   - For `fat_loss`, the `DAILY CALORIES` hero card is rendered at the top, followed by `TODAY'S WORKOUT`.
   - For `muscle_gain`, `TODAY'S WORKOUT` is rendered first, followed by `DAILY CALORIES`.
2. **Progress Screen Initial Tab (`ProgressScreen.jsx`):**
   - Defaults to `body` for `fat_loss` athletes to track the EKF filtered weight trend.
   - Defaults to `strength` for `muscle_gain` athletes to monitor e1RM progression and weekly hard sets.
3. **Settings Screen (`SettingsScreen.jsx`):**
   - Athletes can change their goal at any time with 1 tap, automatically recalculating calories, protein, and fat.
