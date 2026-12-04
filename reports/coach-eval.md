# HAKI Coach V2 — Intent Scorer Evaluation Report

Generated: 2026-11-22T05:48:18.119Z

## Summary Metrics

| Metric | Value | Threshold | Pass |
|--------|-------|-----------|------|
| Top-1 Accuracy | 92.3% | ≥ 92% | ✅ |
| Wrong-Confident Rate | 1.5% | ≤ 2% | ✅ |
| Unambiguous Clarify Rate | 6.3% | ≤ 10% | ✅ |
| Ambiguous Clarify Rate | 100.0% | ≥ 90% | ✅ |
| Scorer p95 | 2.55ms | < 3ms | ✅ |

Corpus: 305 queries (305 dev + 0 held-out)
Unambiguous: 271 | Ambiguous: 20

## Top 10 Confused Pairs

| Expected | Predicted | Count |
|----------|-----------|-------|
| today_game_plan | meal_combo_solver | 1 |
| recovery_deload_check | diagnostic_soreness_fatigue | 1 |
| what_if | meal_combo_solver | 1 |
| explain_my_plan | exercise_cues | 1 |

## Wrong-Confident Queries (up to 20)

- `am i overtrained` → expected `recovery_deload_check` got `diagnostic_soreness_fatigue` (score=0.64)
- `squatt form tips` → expected `explain_my_plan` got `exercise_cues` (score=0.65)
- `today plan and meal suggestion` → expected `today_game_plan` got `meal_combo_solver` (score=1.00)
- `if i eat at a surplus what happens` → expected `what_if` got `meal_combo_solver` (score=0.82)

## Over-Clarified Unambiguous Queries (up to 20)

- `complete analysis of my training` → expected `full_executive_report` got action=`clarify` (score=0.47)
- `kitna vajan badhaun` → expected `goal_strategy` got action=`clarify` (score=0.48)
- `compare bench and incline bench` → expected `exercise_compare` got action=`clarify` (score=0.36)
- `not motivated today` → expected `companion_tired` got action=`clarify` (score=0.59)
- `skipped gym today` → expected `companion_missed` got action=`clarify` (score=0.42)
- `could not make it to the gym` → expected `companion_missed` got action=`clarify` (score=0.36)
- `no results after months` → expected `companion_discouraged` got action=`clarify` (score=0.42)
- `benchpress progress` → expected `strengths_and_wins` got action=`clarify` (score=0.51)
- `thak gaya hoon bohot` → expected `companion_tired` got action=`clarify` (score=0.47)
- `how am i doign` → expected `full_executive_report` got action=`clarify` (score=0.51)
- `i skipped my workout and feel bad` → expected `companion_missed` got action=`clarify` (score=0.47)
- `meri weakness kya hai` → expected `lagging_and_weak_points` got action=`fallback` (score=0.08)
- `i want to understand my entire training picture` → expected `full_executive_report` got action=`clarify` (score=0.47)
- `give me my overall health and training analysis` → expected `full_executive_report` got action=`clarify` (score=0.47)
- `am i doing enough back work` → expected `muscle_volume_or_progress` got action=`clarify` (score=0.47)
- `push pull imbalance` → expected `lagging_and_weak_points` got action=`clarify` (score=0.23)
- `forearms weak` → expected `lagging_and_weak_points` got action=`clarify` (score=0.23)