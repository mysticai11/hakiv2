---
trigger: always_on
---
# HAKI UI Standards (DESIGN.md v2)
Applies to every screen, component, feature UI, and visual change.

## Source of Truth and Precedence
1. `DESIGN.md` (v2 — Locked **Instrument** with Editorial borderless restraint)
2. Accessibility: `>= 48px` touch targets, WCAG AA contrast, `prefers-reduced-motion`, edge-to-edge safe areas, 130%/200% font scale resilience
3. `Impeccable` (critique at start, polish + `audit` + `ui:check` at end)
4. `Taste Skill` (for Summary, Share Card, and Onboarding)
5. `unslop` (detection pass only: glows, gradient text, emoji, shouty caps)

## Core Composition & Architecture Rules
- **Compose only from `src/ui/`**: No local card, row, button, sheet, switch, stepper, slider, dialog, or toast styling outside `src/ui/`.
- **New primitives go in the gallery**: Any new shared UI primitive added to `src/ui/` must be registered and exercised in `src/dev/IdentityGallery.jsx`.
- Zero raw hex values, arbitrary px brackets, `transition: all`, or hardcoded non-token durations outside `src/tokens.css` and SVG/Canvas renderers (`scripts/ui-consistency.mjs` enforces this on `ui:check`).
- Before coding any screen, write 5 sentences describing hero, secondary, tertiary, primary action, and motion.

## Global Section 11 Targets
- At most **7 type sizes** (`--type-hero` .. `--type-caption`), **4 radii** (`sm`/`md`/`lg`/`sheet`/`full`), **3 elevation levels**, **6 durations**, **3 easings**.
- **1 icon family** (`lucide-react` at uniform `--icon-stroke: 1.6`).
- **1 implementation each** of card (`Surface`), row (`ListRow`), button (`Button`), sheet (`Sheet`), and toggle (`Switch`).
- Strict color discipline: neutral `#8E8E99`/`#6D6D78` metadata kickers, `#FF5533`/`#E03E1A` strictly tiny 6px signal dots, `#22C55E`/`#15803D` strictly completion checks/live dot/100% ring, single-hue 4-stop red exclusively inside anatomical SVG silhouettes.

## Checks Every Time
- Run `npm.cmd run ui:check` (both `scripts/ui-consistency.mjs` AND `impeccable detect src/`) — must exit `0`.
- Run `npm.cmd run test:e2e` and `npm.cmd test` — all characterization & unit tests must stay green.
- Verify at `360x640` and `390x844` in both Obsidian Dark and Warm Paper Light.
- Never change workout data, storage, or calculation logic.
