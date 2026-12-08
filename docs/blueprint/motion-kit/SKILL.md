---
name: haki-motion
description: Use for ANY task that touches how HAKI feels to touch: buttons, cards, segmented controls, steppers, timers, haptics, transitions. Contains real, type-checked code to copy plus a machine check that proves it is used.
---

# HAKI motion skill (read fully before touching code)

## Why this exists
A previous attempt received a long plan and shipped almost no motion. This kit is CODE, not advice.
You do not interpret it. You copy it, wire it, and prove it.

## Hard rules
1. Copy `src/motion/*` into the app unchanged (same filenames). Do not rewrite or "improve" it. If you believe a file is wrong, stop and report why.
2. Every pressable uses `<Press>`. Every segmented control uses `<Rail>`. Every weight/reps number uses `<RollingNumber>` with `useHoldRepeat`. Every rest timer uses `useRestTimer`. Every weight conversion uses `units.ts`.
3. Never hard-code animation numbers. Use `spring.*`, `dur.*`, `ease.*`, `press.*` from `tokens.ts`.
4. Do not change colours, fonts, spacing, copy or layout while wiring motion. Motion only.
5. Do one task at a time (TASKS.md). Stop after each task and show proof. Do not start the next task unprompted.
6. A task is NOT done until:
   - `scripts/verify-motion.sh src` prints no FAIL for the lines that task owns, and you paste its output.
   - You attach a 5 to 10 second screen recording of the changed behaviour (before and after if possible).
   - The app builds and the changed screens open without errors.
7. If you cannot do something (missing dependency, native rebuild needed), say so plainly. Do not mark it done.
8. Never claim haptics "work" from a recording. Say "wired, needs hands-on check".

## What is in the kit
- `tokens.ts` springs, durations, easings, press depths
- `haptics.ts` four haptics with a 70 ms gate and a Settings switch
- `Press.tsx` squash-and-spring pressable (optional card tilt, press-in/out hooks)
- `Rail.tsx` segmented control: spring thumb, smear, scrub, rubber band, snap
- `RollingNumber.tsx` odometer digits
- `useHoldRepeat.ts` long-press repeat with acceleration
- `useRestTimer.ts` drift-free rest timer (timestamp based)
- `units.ts` kg/lb stepping with no rounding drift, `plural()`
- `examples/WeightStepper.tsx` the reference wiring for a stepper

All files were type-checked against React Native 0.74, Reanimated 3.16, Gesture Handler 2.20 and expo-haptics 13. They have NOT been run on a device. Treat device behaviour as unproven until the owner confirms it.
