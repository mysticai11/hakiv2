# AGENTS.md

**Project:** Offline-first workout logger & body/training analytics app (HAKI) built with React Native (Expo).

Read this file first, every session.

---

## 0. PERMANENT BAN — DO NOT REBUILD THE OLD UI STRUCTURE

> **USER MANDATE (2026-12-07):** The entire previous UI structure, button styles, shapes, screen layouts, and setup were **explicitly rejected as completely rubbish** and **permanently deleted** (`legacy-ui/`, `legacy-reference/`, `docs/rebuild/`, `src/ui/`, `src/design-system/`, old `src/theme/`, and all old `app/` screens).

**STRICT RULE FOR EVERY AGENT:** Never recreate, imitate, reskin, or incrementally tweak that removed structure. All future UI must start from a genuinely clean slate with user-approved architecture. Specifically banned forever:

- **No old Logger spreadsheet cards:** Never build `SET / KG / REPS / RIR / LOG` column grids with inline `[Log]` + `[Delete]` buttons per row, `[+ Add set | Log all | Swap lift]` toolbars, bordered progression `[Apply]` boxes, stacked bordered lift cards below, or a sticky timer box covering lists.
- **No old Session / Split deck boxes:** Never build `+ Empty Session | Edit Split` 2-up rounded rectangles above stacked `Full Body A / B / C` bordered cards with right-side `Start` rectangles, horizontal rounded muscle chips, and bottom icon-chevron settings link rows.
- **No old Body / Today box stack:** Never place top-right circular icon buttons (`Scale` / avatar) above a shrunk anatomy box, horizontal rounded chip strip, stat row, and a stacked `UP NEXT` bordered card + floating white `Start` pill dock.
- **No old Record / History chrome:** Never stack `[Recap]` buttons, underline sub-tabs, rounded `<Search...>` input boxes, `7D | 30D | 90D` rows, charts, and month ledger lists in that old layout.
- **No old Settings form & generic hardware shapes:** Never ship stacked form switch sections, pill-chip option strips (`60s 90s 120s`), generic rounded-box button shapes, or monochrome box wireframes disguised as a redesign.
- **Zero legacy references:** Never reintroduce `legacy-ui/`, `legacy-reference/`, or `docs/rebuild/`. Keep backend/data/domain (`src/domain/`, `src/data/`, `src/state/`, `src/native/`) and pure mathematical vector paths (`src/graphics/anatomy/anatomyVectors.ts`) separated from UI decisions.

---

## 1. Source of truth (highest priority wins)

1. **The user's explicit instructions** in the current chat (including the new clean-slate design direction once approved).
2. `docs/BACKEND_ENGINEERING_RULES.md`: mandatory invariants (`B1`–`B10`) for `src/domain/`, `src/data/`, and `src/state/`.
3. **Current official docs**: Apple HIG, Material 3 Expressive, Expo, Reanimated, Skia, React Native (`package.json` versions logged in `docs/DECISIONS.md`).
4. **Installed skills** (Section 2, under `.agents/skills/`): advisory workflows; never override Sections 0, 1, or 4.

---

## 2. Pinned Skills in `.agents/skills/`

Installed pinned versions are recorded with commit SHAs and script inspection notes in `docs/DECISIONS.md`. **Before following or running anything from a skill**, read its `SKILL.md` and inspect any scripts.

| Skill | Source Repo | Use it for | Do NOT use it for |
|---|---|---|---|
| **Anthropic `frontend-design`** | `anthropics/skills` | Aesthetic direction and avoiding templated defaults | Web-only CSS/hover rules |
| **UI UX Pro Max** | `nextlevelbuilder/ui-ux-pro-max-skill` | Stack `react-native` ergonomics, accessibility, typography & chart selection | Cookie-cutter glass/neon templates |
| **Impeccable** | `pbakaus/impeccable` | `shape`, `critique`, `audit` (`audit.native.md`), `polish`, `distill` | Web DOM detector assertions |
| **Superpowers** | `obra/superpowers` | `brainstorming`, `writing-plans`, `test-driven-development`, `verification-before-completion` | Visual direction decisions |

---

## 3. Safety and Quality Rules

- Never run install scripts or remote commands from a skill without inspecting them first and informing the user.
- No fabricated training data. Empty states must remain honest when no history exists.
- Accessibility and performance remain mandatory: `>= 44 dp` touch targets (`48 dp` primary/log controls), WCAG AA contrast, Reduce Motion support, scaled font resilience (`130%+`), and smooth 60/120 fps motion on Android.
- Keep native changes (`package.json`, `app.config.ts`, `modules/`, `android/`) batched intentionally so Metro dev-client live reload stays unbroken during JS/TS UI work.

---

## 4. Mandatory Backend & Long-Term Edge-Case Gate

Every change to `src/domain/`, `src/data/`, or `src/state/` MUST comply with `docs/BACKEND_ENGINEERING_RULES.md` (`B1`–`B10`) and ship with unit tests passing `npm.cmd run verify`:
- **Zero / Single-Point Stability:** Clean `0` and `1` outputs with zero `NaN`, `Infinity`, or divide-by-zero issues.
- **Timezone, DST & Calendar Safety:** Strict UTC-noon `dateKey` arithmetic (`parseDateKeyParts`, `addDaysToDateKey`, `getIsoWeekStartKey`), zero `new Date(dateKey)` or `toISOString().slice(0, 10)`.
- **Dual-Unit Invariance:** Exact `lb` / `kg` stepper & progression snapping (`B1`), warm-up exclusion, and `1 <= reps <= 10` E1RM bounds (`B2`).
- **Backdated Edit Determinism & SQLite Atomicity:** Chronological PR recomputation inside serialized WAL transactions + pre-migration snapshots (`B6`, `B8`).
- **Scale Budget:** Single-pass `O(total_sets)` selectors passing 1,500-workout / 30,000-set benchmarks in `< 25 ms` (`B5`).
