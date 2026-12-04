# HAKI Design System — Instrument Specification

**Status:** Locked (`data-skin="instrument"`)
**Rule Hierarchy:** `DESIGN.md` -> Accessibility (`>= 44/48px` targets, WCAG AA contrast, `rem` OS scaling, `prefers-reduced-motion`, safe areas) -> `anti-slop-mobile-ui` -> `ui-consistency.mjs`.

## 1. Product Truth & Personality
- **Context:** One-handed gym-floor strength logging instrument in glare, fatigue, and spotty offline gyms; Obsidian Dark (`#000000`) indoors, Warm Paper Light (`#F6F6F4`) outdoors.
- **Personality:** *Is:* Machined, High-Contrast, Immediate. *Is NOT:* Gamified, Bloated.
- **Signature Element:** High-contrast hardware perimeter chassis (`--chassis-border`), recessed numeric wells (`.ui-well`), and surgical Ember (`#FF5533`) active-logging state.
- **Anti-References:** SaaS purple gradients, translucent glassmorphism soup, multi-layer card nesting, Web-density 12–14px primary copy, and clipped/ellipsized labels.

## 2. Color & Accent Discipline (`src/tokens.css`)
- **Surfaces:** Ground `--bg`, 3 machined steps (`--surface-1` / `--surface-2` / `--surface-3`), recessed input/metric well (`--surface-well`), and high-contrast machined borders (`--hairline` 0.12 / `--hairline-strong` 0.24).
- **Primary Monochrome Ink:** `--primary` (`#FAFAFC` dark / `#0A0A0D` light), `--text-1` (`>= 18:1`), `--text-2` (`>= 7.4:1`), `--text-3` (`>= 4.9:1`).
- **Ember (`#FF5533` / `#E03E1A`):** Strictly surgical (`< 10%` viewport area) — `Log set` primary gym CTAs, live progress hairline, and `6px` active focus / rest LED dots.
- **Completion Green (`#22C55E` / `#15803D`):** Completed set checkmarks, active session dot, and `100%` completion states.
- **Heat Ramp (`--heat-1..4`):** Strictly for anatomical muscle SVG maps and share-card intensity legends.

## 3. Typography (Local OFL-1.1 Variable Fonts)
- **Display:** `Archivo` (`600–800`, `-0.025em`) — Screen & exercise titles.
- **UI Body:** `Instrument Sans` (`400–700`) — Controls, labels, descriptions (`Inter` banned).
- **Telemetry:** `JetBrains Mono` (`400–800`, `tabular-nums`) — Clocks, weights, reps, RIR, deltas.
- **7-Step `rem` Scale (`16px` root):** `--type-caption` `0.75rem` (12px), `--type-meta` `0.875rem` (14px), `--type-body` `1rem` (16px), `--type-h3` `1.125rem` (18px), `--type-h2` `1.375rem` (22px), `--type-h1` `1.875rem` (30px), `--type-hero` `3.25rem` (52px).

## 4. Grouping, Motion & Zero-Truncation Policy
- **Tier Ladder:** Whitespace -> Inset Hairlines (`px-4`) -> Tonal Surface (`L1/L2`) -> Card. Max container nesting depth = `2`.
- **Zero-Truncation:** Fixed heights on text containers (`RootHeader`, `PushHeader`, buttons, rows) are banned; use `minHeight` + `break-words` / `flex-wrap`. Any intentional single-line clip requires `/* slop-ok: <reason> */`.
- **Navigation & Logger:** All sub-screens and active workouts open as horizontal `PushHeader` push routes. During active sessions, completed non-active exercises auto-collapse into 1-line summary bars (`Expand` on tap); 1-tap `Log set` + 4x4 pocket keypad + `RIR` strip keep thumb reach immediate.
- **Motion:** Compositor-only `transform` / `opacity` (`65ms–220ms`); all animations disable or drop to instant cross-fade under `prefers-reduced-motion`.
