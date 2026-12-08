# HAKI remaining fixes (verified against the agent's build)

Source: 8 screenshots and a 97 s recording of the agent's result. Everything marked **seen** is visible there. **[verify]** means I inferred it and the agent must confirm in code. Items from `HAKI_UIUX_Fix_List.md` that were not visible in this footage are listed last: do not assume they are fixed.

Order of work: Group A (regressions the agent introduced), then B (still broken), then C (not visible in footage).

---

## Group A: new problems introduced by the agent

- **A1. Snackbar covers the RIR rail (seen, Logger after logging a set).** "Set 3 logged · Undo" renders inside the scroll flow above "Up next" and hides "Reps left in tank / Solid control". **Fix:** anchor it directly above the action bar (absolute, `bottom = actionBarHeight + 8`), never in the scroll content. **Check:** RIR rail fully visible while the snackbar shows.
- **A2. Undo points at the wrong exercise (seen in recording).** After logging the last set of Leg Press, the screen auto-advances to Romanian Deadlift while "Set 2 logged / Undo" is still showing, so Undo appears to belong to the new exercise. **Fix:** tie the snackbar to an exercise id and set id, show the exercise name in it ("Leg Press · Set 2 logged"), clear it on exercise change or move to the next exercise only after the snackbar is dismissed. Prefer no auto-advance: show a "Next exercise" button instead. **Check:** Undo always reverts the set named in the snackbar.
- **A3. Page scrolls and clips the title (seen).** After logging, "Machine Lateral Raise" has its top cut off under the sticky header. **Fix:** do not auto-scroll on log; keep content offset unchanged. **Check:** title fully visible after logging.
- **A4. Set state mismatch [verify] (seen in Image 2).** Snackbar says "Set 3 logged", but the Set 3 pill shows no done mark and the CTA reads "Log Set 1". **Fix:** the pill state, CTA label and "Up next" line all derive from one `sets[]` array.
- **A5. Rest controls overlap their container (seen).** The "+30s" and "×" round buttons sit on the pill border and the × circle sticks out at the right. **Fix:** give the group a fixed layout (row, 8 dp gaps, container padding 4 dp, buttons 40 dp inside a 48 dp pill).
- **A6. Poster segmented label truncates (seen, Poster Studio):** "Dark Carb…". **Fix:** use "Dark" / "Light" labels in this control, or stack the two controls on separate rows. Labels must never truncate.
- **A7. Label ghosting while a segmented thumb moves (seen in 12 fps frames):** text appears doubled for a few frames. **Fix:** replace with `<Rail>` from the kit (label colour interpolates; no duplicate text layer).

## Group B: still broken after the agent's pass

- **B1. Theme names and order (seen, Settings):** "Carbon Dark | Cotton Paper". **Fix:** "Daylight Paper | Dark Carbon" (light first) in onboarding, Settings and Poster.
- **B2. Plan cards 2 to 4 have no selection indicator (seen, onboarding step 2).** Only the selected card shows a dot. **Fix:** every card shows an empty ring that fills when selected.
- **B3. Vocabulary (seen):** "Lift 3 of 7", "Explore 82 lifts", "7 planned lifts", "Search workouts or lifts…". **Fix:** use "exercise" everywhere ("Exercise 3 of 7", "82 exercises").
- **B4. Chips clipped at the edge with no cue (seen, Split Balance):** "Full Body 3-Da…", "Full Bo…". **Fix:** edge fade plus a peek of the next chip, snap scrolling.
- **B5. Callout outside the margin (seen, Train):** "0 sets / Fresh today" and its line run past the 24 dp right margin. **Fix:** clamp the callout inside the margin.
- **B6. Export error has no cause or action (seen, Poster):** "Unable to export poster on this device." **Fix:** say why (permission denied vs storage vs unsupported), offer "Allow photo access" and a "Share instead" fallback.
- **B7. Heat-map legend does not match the colours (seen, Stats and Train):** the legend uses a white dot ("Loaded") and a hollow ring ("Fresh"), but the figure uses red and green. **Fix:** legend swatches use the same red and green fills, with the labels.
- **B8. Data contradiction (seen):** Stats shows "Glutes 0 / 0 target" (also Calves, Core) while Split Balance says glutes "need +2 sets" against a baseline of about 4. **Fix:** one source of weekly targets feeds both screens. A target of 0 must never display as "on target".
- **B9. Discard Workout [verify]:** now red outline with a divider, but still a full-width pill the same height as the primary. **Fix:** smaller text-style destructive button with a 24 dp gap, and a confirm when sets are logged ("Discard 5 sets?").
- **B10. Motion is basic, not engineered (seen):**
  - Theme switch is a hard swap in one frame with a small ripple.
  - Unit thumb slides with a short timing curve, no spring or smear.
  - Step changes are a plain fade.
  - Log Set shows a snackbar and fade only.
  - No evidence of press squash, card tilt, number roll or hold-repeat.
  **Fix:** `HAKI_Motion_Kit` Tasks 1 to 5. Haptics cannot be judged from a recording.

## Group C: from the earlier list, NOT visible in this footage (confirm each in the app)

B2 calendar blank cell outline, B3 Timeline "Share Week" overlap, B4 mini-player covering content (Train "+ Empty Workout", Stats heat-map label), B5 coaching "9 reps" vs "Target ×8", B7 plurals ("1 sessions"), B9 logger bottom inset strip, B10 poster overlaps at 12 exercises, B11 progression-style label truncation, N1 loader timeout and error, N5 sheet-in-sheet behaviour, N6/N7 back-stack after onboarding, N8 Split Balance unsaved-changes prompt, T2 double-tap guard on Log Set, T9 dirty-sheet dismissal, T15 keyboard handling.

## What the agent did fix (seen)

Weight shows "—" with a disabled "Enter load × 6" instead of BW; "Build my plan" label; Poster header no longer under the status bar; "Body weight" pill with icon; two-line Train meta row; Energy chip removed; Danger zone in Settings; History empty state with "Go to Train"; chevrons on Weight Trend and Strength Record; dumbbell Train icon and sliders settings icon; stronger dark-mode figure; drag handles and overflow menu in the Split Balance day editor; Undo moved from a permanent button to a snackbar (position bug in A1).
