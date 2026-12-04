# Feature: Nutrition & Calorie Intelligence

## Overview
HAKI calculates daily energy targets and smooths intake variations across weekly rolling windows, ensuring caloric deficits and surpluses are achieved sustainably without crash dieting or binge-restrict cycles.

---

## 1. Exact Macronutrient Derivation

Source of truth: [`src/core/data/goalProfiles.js`](file:///src/core/data/goalProfiles.js)

```javascript
export function deriveMacroTargets({ targetCalories, weightKg, goal, proteinGrams, fatGrams })
```

### Guarantees:
- **Formula:** $P \times 4 + C \times 4 + F \times 9 = T$
- **Delta:** Always within $\pm 5\text{ kcal}$ of target (due to rounding grams).
- **Floor:** Carbs are guarded to remain $\ge 10\text{g}$ to prevent keto acidosis unless explicitly chosen.

---

## 2. Weekly Calorie Smoothing & Surplus Rebalancing

Source of truth: [`src/core/analytics/calorieRebalancer.js`](file:///src/core/analytics/calorieRebalancer.js)

### Principles:
1. **Partial-Day Logging Guard:**
   - Days with $< 800\text{ kcal}$ logged are recognized as incomplete/forgotten days, not fasting, and are excluded from variance calculations.
2. **Surplus Smoothing:**
   - Over-budget days are spread over the next 3 to 4 days (or remaining days in the week).
   - Daily reduction is strictly capped at a maximum of $-10\%$ of target calories (e.g. max $-220\text{ kcal/day}$ on a 2200 kcal plan).
   - Daily target will never drop below the physiological floor ($\max(1200, BMR)$).
3. **Surplus/Bulking Mode Guard:**
   - For `muscle_gain` athletes, under-eating is protected by spreading missed calories up to $+250\text{ kcal/day}$ to preserve hypertrophy stimulus.

---

## Frontend Integration (`CalorieRebalancerCard.jsx` & `NutritionScreen.jsx`)

- Appears automatically on the Today screen when variance exceeds $40\text{ kcal/day}$.
- Provides 1-tap "Apply Smooth Rebalance" with full explanation of why it works.
- Includes a 5-second undo cycle.
