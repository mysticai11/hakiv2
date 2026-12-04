# Feature: Muscle Volume & 8-Axis Radar

## Overview
HAKI tracks weekly volume across 10 canonical muscle groups:
`chest`, `back`, `shoulders`, `biceps`, `triceps`, `quads`, `hamstrings`, `glutes`, `calves`, `abs`.

Volume is derived strictly on read from completed working sets and displayed across the week header, volume rows, and the 8-axis spider radar.

---

## Single Source of Truth

Source of truth: [`src/core/analytics/muscleVolume.js`](file:///src/core/analytics/muscleVolume.js) & [`src/core/analytics/analyticsAdapter.js`](file:///src/core/analytics/analyticsAdapter.js)

### Counting Rules ("Hard Sets"):
- Completed working sets count as `1.0`.
- Drop sets count as `0.5`.
- Secondary movers get `0.5` credit (e.g., Bench Press gives 1.0 to Chest, 0.5 to Triceps, 0.5 to Shoulders).
- Warmups, drafts, and sets with $\text{RIR} \ge 5$ (too easy) are excluded.

---

## Agreement Across UI Views

The function `getWeeklyMuscleVolumeViewModel()` feeds all three components:
1. **Week Header:** Shows exact workout count (`activeWeek.sessions workouts logged`).
2. **Volume Rows:** Shows total sets per muscle (`activeWeek.muscles[mu].sets`), current band (`None`, `Low`, `Productive`, `High`, `Very High`), and progress bar.
3. **8-Axis Radar (`VolumeRadarChart.jsx`):** Renders polygon vertices matching row sets. When no volume exists for the selected week, displays an empty-state message (never a loading spinner).

---

## Plan-Adapted Volume Landmarks

For athletes running low-volume workout plans (e.g. 2-day splits or HIT routines where a muscle receives 3–4 sets per week):
- Landmarks are dynamically scaled against their planned weekly sets (`computePlannedSetsPerMuscle`).
- Planned sets land comfortably inside the "Productive" zone rather than showing up as "Low".
- If the athlete lifts beyond their plan cap, an overflow marker (`+X OVER CAP`) appears on the row and progress bar.
- On Monday morning, the previous week is clearly badged as `"LAST WEEK"`.
