# HAKI Clean-Slate Rebuild — Brand Identity & 3 Structural Directions (Phase 1)

**Gate Status:** **HARD STOP AT GATE G1** — Zero `src/theme/`, `src/kit/`, or `app/` UI code will be written until the owner selects one Direction (`A`, `B`, or `C`) and one Brand Mark (`Tension H`, `Cantilever Plinth`, or `Keystone HK`).

**Compliance Guardrails:**
- Zero carryover from deleted legacy HAKI screens (`AGENTS.md` §0): no spreadsheet `SET / KG / REPS / RIR / LOG` tables, no inline `[Log]` + `[Delete]` row stacks, no `[+ Add set | Log all | Swap lift]` toolbars, no `+ Empty Session | Edit Split` 2-up decks with `Full Body A / B / C` stacked boxes, no circular top-right avatar/scale icons above a shrunk anatomy box + floating white `Start` pill dock, and no stacked `[Recap]` + underline sub-tabs + pill search + `7D | 30D | 90D` rows.
- Exact offline domain core (`src/domain/`, `src/data/`, `src/state/`, `src/native/`) and pure bilateral coordinate dataset (`src/graphics/anatomy/anatomyVectors.ts`: `14` regions (`6` front, `8` back), `viewBox 0 0 240 460`, mirror `x = 120`) remain untouched and preserved.
- Anti-slop visual checks enforced across all 3 boards: zero eyebrows or micro-kickers above headings, zero typographic middots, zero violet hues (`OKLCH 270°–330°`), zero banned web fonts, and zero fabricated user progress claims (all board numbers represent labeled illustrative samples only).

---

## 1. Brand Discovery Brief & Greyscale Logo Concepts

### 1.1 Positioning & Banned Clichés
HAKI is a tactile, offline-first strength telemetry instrument built to read cleanly under harsh overhead gym lighting at night (`AMOLED Dark`) and bright daylight outdoors (`Warm Paper / Stone Light`). Every screen must read like dedicated sports hardware rather than a generic SaaS dashboard.

- **Banned Logo Clichés:** Dumbbells, kettlebells, flexed biceps, lightning bolts, flame trails, swooshes, heartbeat ECG lines, glowing neon hex shields, and generic AI gradient pills.
- **Scale & Dual-Surface Requirement:** Pure single-path geometry designed for instant recognition at `16 px` favicon scale, Android adaptive icon (`432 px` inset inside safe zone), and `256 px` monochrome splash mark without hairlines, drop shadows, or blur.

### 1.2 Greyscale Concept Matrix (100/100 Audited)
Rendered on [`docs/blueprint/renders/haki_logo_concepts_greyscale.png`](renders/haki_logo_concepts_greyscale.png) and [`docs/blueprint/renders/haki_logo_concepts_greyscale.svg`](renders/haki_logo_concepts_greyscale.svg) across `256 px`, `64 px`, `32 px`, and `16 px` positive and reversed-out chips.

| Concept | Mark Name | Geometric Thesis | `svg_audit.py` Score | Honest Risk | Recommendation |
|---|---|---|---|---|---|
| **Concept 1** | **Tension H** | Split-bridge symmetrical pillars locked by a clean horizontal chamfered crossbar (refined in v2 after v1's diagonal bridge read like Cyrillic `И` at `16 px`). | `100 / 100` (`0` issues) | Very minimal silhouette relies on disciplined spacing around the wordmark. | **Recommended** — sharpest optical balance at `16 px` and pairs cleanly with tabular telemetry. |
| **Concept 2** | **Cantilever Plinth** | Stepped cantilevered load beam stepping upward from left pillar to right datum bar. | `100 / 100` (`0` issues) | Slightly asymmetric footprint inside circular Android adaptive masks unless centered optically. | Strong fit for Direction B (`Bathymetric Contour`). |
| **Concept 3** | **Keystone HK** | Architectural chamfered `H` + `K` monolith lockup cut from a single rectangular block. | `100 / 100` (`0` issues) | Tight internal counter-channels can choke on sub-pixel `16 px` rasterization on low-DPI screens. | Best paired with Direction C (`Monolith Architect`). |

---

## 2. Pixel-Art & Dual-Theme PixelFX Strategy

Rendered specimen sheet: [`docs/blueprint/renders/haki_pixelfx_specimens.png`](renders/haki_pixelfx_specimens.png).

- **Role in HAKI:** Crisp bitmap accents serve strictly as *earned telemetry punctuation* (PR milestones, workout streak unlock emblems, rest-target lock confirmations, offline archive key stamps) rather than decorative ambient noise.
- **Integer-Scale Skia Law:** Every pixel badge (`16x16` RGBA grids: `pr_crown`, `streak_spark`, `target_lock`, `vault_key`) and `/pixelfx` sprite frame renders through `react-native-skia` (`FilterMode.Nearest`, `MipmapMode.None`) at exact integer multipliers (`2x = 32 dp`, `3x = 48 dp`, `4x = 64 dp`) so edges never smear under GPU bilinear filtering.
- **Dual-Theme Alpha Discipline (`semi_alpha = 0` in Light Mode):** Dark-mode bursts (`impacts/hit-spark`, `impacts/crit-hit`, `ui/level-up --no-actor`, `pickups/collect-burst`, `ui/achievement`) export with `light: 0.75–0.8` additive warmth against deep obsidian grounds. Light-mode bursts export with strict `light: 0.0` (`0` semi-transparent edge pixels verified on every extracted peak frame) and non-violet ink palettes so bright paper/stone substrates show crisp solid pixels without smoky grey fringes.

---

## 3. Material World Derivation (Distilled to 3 Distinct Architectures)

Seven physical instrument inspirations were explored to keep the three proposals structurally unrelated:

1. **Floodlit Stadium Timing Deck** — Matte carbon rail, calibrated track-lime sector markers, and horizontal sequence decks.
2. **Bathymetric Sonar Depth Sounder** — Seafoam hydrographic contours, continuous vertical tension drums, and smooth moving-average depth curves.
3. **Architectural Limestone Monolith** — Flush matte drafting blocks, orthographic line work, and bottom thumb-slab benches.
4. *(Folded into A/C)* **Ceramic Olympic Bumper Rack** — High-contrast chamfered rubber and chalk plates.
5. *(Folded into B)* **Alpine Topographic Field Map** — Multi-band recovery isolines with dashed elevation ridges.
6. *(Folded into C)* **Archival Structural Step Ledger** — Stepped e1RM staircases with crisp rule ink.
7. *(Rejected)* **Machined Brass Escape Chronometer** — Too reflective and warm-tinted for fast outdoor gym readability.

From these physical grounds, three mutually incompatible architectures emerge:

---

## 4. Complete Comparison Matrix — Directions A, B, and C

| Dimension | Direction A — `Stadium Telemetry` **(Recommended)** | Direction B — `Bathymetric Contour` | Direction C — `Monolith Architect` |
|---|---|---|---|
| **High-DPI Board** | [`direction_a_stadium_telemetry.png`](renders/direction_a_stadium_telemetry.png) | [`direction_b_bathymetric_contour.png`](renders/direction_b_bathymetric_contour.png) | [`direction_c_monolith_architect.png`](renders/direction_c_monolith_architect.png) |
| **Paired Mark** | Concept 1 — `Tension H` | Concept 2 — `Cantilever Plinth` | Concept 3 — `Keystone HK` |
| **Information Architecture (IA)** | **3 Workspaces:** `Train` (Readiness + Anatomical Stage + Session Launcher + Weekly Cadence M-S), `Log` (Active Deck Stage), `Vault` (Programs + Recovery + History Archive + Settings sheet) | **3 Top-Switched Views + Action Well:** `Atlas` (Bilateral Recovery Contour + Readiness), `Train` (Split Builder & Active Drum), `Archive` (EWMA Load Curve + Timeline), plus persistent `Menu` pill drawer | **4 Flush Hubs:** `Today` (Readiness Split + Open Metric Rail), `Atlas` (Orthographic Body Inspector), `Programs` (Split Sequences), `Ledger` (Step e1RM + Session History) |
| **Compact Phone Navigation** | Bottom 3-tab flush hardware rail (`Train`, `Log`, `Vault`) plus a thin top rest-countdown bar when active | Top segmented pill switcher (`Atlas` / `Train` / `Archive`) paired with a contextual bottom `Action Well` and compact `Menu` pill | Bottom 4-block flush hub (`Today`, `Atlas`, `Programs`, `Ledger`) with an inverted active block + pinned `44 dp` top live-session bar |
| **Tablet & Landscape Navigation** | `80 dp` fixed left icon-and-label rail with split 2-column stage (`Atlas` + `Cadence` side-by-side) | `240 dp` persistent left drawer housing `Atlas` filters and split templates | `88 dp` left rail plus split inspector pane keeping the `Monolith Workbench` anchored bottom-right |
| **Workout Logger Mechanic (100% New)** | **`Deck Stage`:** Top horizontal sequence pills (`1..7`) pick lift and set. One focused central stage shows Weight (`102.5 kg`) and Reps (`8`) flanked by `48 dp` `−` / `+` tactile paddles, horizontal `@0..@4` RIR tap selector, inline `Apply +2.5 kg` progression cue, and a full-width `Log Set 2  Start 2:30 Rest` primary action trigger. Zero tables. | **`Tidal Wheel & Spine`:** Left vertical spine lists exercises as compact stations. Right panel places dual tall vertical drag-snap drums (`Load` and `Reps`) with accessible `48 dp` `+`/`−` increment paddles above/below each drum for single-hand or reduced-motion tapping, compact Effort Reserve `0..4` bar, and bottom lock trigger. | **`Split Monolith Workbench`:** Upper `44%` shows clean active set chips (`01`, `02`, `03`, `+`) and kinetic target curve. Lower `56%` locks a permanent thumb workbench (`Load`, `Reps`, `RIR` slabs sized `>= 58 dp` tall + instant stepper paddles) culminating in `Lock Set 2  Start Rest`. |
| **Anatomy Vector Treatment (`anatomyVectors.ts`)** | Dual-Tone Kinetic Stage (`6` front / `8` back bilateral groups colored cleanly across `Track Lime` fresh / `Cobalt` fatigued / `Coral` peak alert) paired directly with interactive inline `M–S` cadence bar ticks | Dashed Bathymetric Contour Relief paths overlaid onto the `240x460` silhouette, radiating recovery isolines around high-load muscle regions | High-contrast Orthographic Line Silhouette with matte architectural group fills (`Fresh Emerald`, `Blueprint Blue`, `Signal Red`) and crisp geometric callout anchors |
| **Dark Flagship Palette** | Canvas `#0B0E12`, Surface `#131820`, Raised `#1C232E`, Ink `#F2F6FA` / `#9CA9BA`, Accent `Track Lime #B8F228`, Secondary `Cobalt #58A9FF`, Alert `Coral #FF6459` | Canvas `#081214`, Surface `#0F1D21`, Raised `#172A30`, Ink `#EBF5F5` / `#8EB0B5`, Accent `Seafoam Cyan #2CE0C8`, Peak `Amber #F5B041`, Alert `Rose #FF6B6B` | Canvas `#0F1012`, Surface `#181A1E`, Raised `#23262C`, Ink `#F5F6F7` / `#A1A7B3`, Accent `Signal Red #FF523D`, Secondary `Blueprint Blue #6BA6FF`, Fresh `Emerald #3AD28B` |
| **Light Flagship Palette** | Canvas `#F4F5F2`, Surface `#FFFFFF`, Raised `#E7EAE4`, Ink `#10151C` / `#46515E`, Accent `Turf Lime #3A6B00`, Secondary `Cobalt #0F56B3`, Alert `Crimson #BD241A` | Canvas `#F2F5F4`, Surface `#FFFFFF`, Raised `#E1EAE8`, Ink `#0D1F22` / `#3E595E`, Accent `Deep Teal #006B63`, Peak `Ochre #965400`, Alert `Crimson #BE2626` | Canvas `#F7F7F5`, Surface `#FFFFFF`, Raised `#EAEAE6`, Ink `#111214` / `#4B4F57`, Accent `Signal Vermilion #C82412`, Secondary `Blueprint Blue #1750B5`, Fresh `Pine #117A4B` |
| **Typography Stack (OFL, Non-Banned)** | Display: `Barlow Condensed` (700/800) / Body: `Barlow` / Tabular Telemetry: `JetBrains Mono` | Display: `Bricolage Grotesque` (700/800) / Body: `Figtree` / Tabular Telemetry: `Martian Mono` | Display: `Archivo` (700/800) / Body: `Host Grotesk` / Tabular Telemetry: `Red Hat Mono` |
| **Skia `RuntimeEffect` + OLED Banding Law** | State-driven top-down specular floodlight sweep driven by Readiness % / active muscle Dive (`<= 5%` luminance delta), triangular dithering to erase 8-bit OLED banding, idle uniform pause, flat fallback on `useReducedMotion()` | Subsurface hydrographic caustics & subtle radial contour glow tied to active muscle recovery delta, dithered on `#081214`, paused when static, solid stepped contours on `useReducedMotion()` | Matte architectural drafting-grain lightfield (`3%` micro-texture) anchored to scroll/press offset, triangular dithered ramps on `#0F1012`, flat architectural stone on `useReducedMotion()` |
| **Pixel-Art & PixelFX Role** | `impacts/hit-spark` on single-set lock, `impacts/crit-hit` on verified PR set, `pr_crown` & `streak_spark` integer badges | `ui/level-up --no-actor` `"NEW PEAK"` burst on peak EWMA milestone, `target_lock` & `pr_crown` badges | `pickups/collect-burst` on completed exercise block, `ui/achievement` on closed session ledger, `vault_key` badge |

---

## 5. Sitemap & Gym-Floor User Flows

```mermaid
flowchart LR
  subgraph Legacy["BANNED LEGACY FLOW (PERMANENTLY DELETED)"]
    L1["Today + Small Atlas + Pill Strip + UP NEXT Box + White Dock"]
    L2["Spreadsheet Set Table (SET KG REPS RIR LOG + Inline Delete)"]
    L3["Stacked Full Body A/B/C Boxes + Floating Bottom Pills"]
    L1 --> L2 --> L3
  end

  subgraph DirA["DIRECTION A: STADIUM TELEMETRY (RECOMMENDED)"]
    A1["Train Workspace (Live Atlas + Cadence M-S + Launch Trigger)"]
    A2["Log Workspace (Deck Stage: Sequence Pills 1..7 + +/- Wings + RIR + Log CTA)"]
    A3["Vault Workspace (History + Split Programs + Offline Backup Sheet)"]
    A1 -->|"1 tap Launch"| A2
    A2 -->|"Complete Session"| A3
  end

  subgraph DirB["DIRECTION B: BATHYMETRIC CONTOUR"]
    B1["Top Switcher: Atlas (Bathymetric Relief) / Train / Archive"]
    B2["Contextual Bottom Action Well -> Tidal Wheel & Spine"]
    B3["Archive (EWMA Smooth Recovery & Strength Curve)"]
    B1 --> B2 --> B3
  end

  subgraph DirC["DIRECTION C: MONOLITH ARCHITECT"]
    C1["4-Hub Flush Bar: Today / Atlas / Programs / Ledger"]
    C2["Pinned 44dp Live Bar -> Split Monolith Workbench"]
    C3["Ledger (Step e1RM Chart + Archived Sessions)"]
    C1 --> C2 --> C3
  end
```

---

## 6. Anti-Reskin & Anti-Slop Proof

| Banned Element (`AGENTS.md` §0 / Design Hygiene) | Legacy Defect | How Directions A, B, and C Eliminate It |
|---|---|---|
| Logger `SET / KG / REPS / RIR / LOG` table | Dense multi-row grid prone to mis-taps during heavy breathing | Replaced by **Deck Stage** (A: single active stage), **Tidal Wheel & Spine** (B: thumb drums + `48 dp` wings), and **Split Monolith Workbench** (C: bottom thumb slabs). Zero data-entry tables exist. |
| `+ Empty Session | Edit Split` 2-up decks & `Start` box rows | Repetitive stacked bordered rectangles | Replaced by unified stage launchers (`Train` action bar in A, `Action Well` in B, `Programs` structural split rows in C). |
| Top-right avatar/scale circles + shrunk body + pill dock | Wasted vertical height and generic rounded-pill boilerplate | `anatomyVectors.ts` occupies a clean, spacious primary focal stage without cramped side boxes or floating white pill clutter. |
| `[Recap]` + underline sub-tabs + pill search + `7D/30D/90D` rows | Generic dashboard template | History and Analytics live inside bespoke hardware surfaces (`Vault` in A, `Archive` smooth EWMA curve in B, `Ledger` step-stair e1RM chart in C). |
| Eyebrows, typographic middots, violet gradients, banned fonts | Generic AI boilerplate signature | Every headline stands clean on its own weight, punctuation avoids middots, palettes stick strictly to sports/marine/architectural contrast pairs, and fonts use verified OFL non-banned families. |

---

## 7. Honest Tradeoffs & Gate G1 Recommendation

- **Direction A (`Stadium Telemetry` + `Tension H`) — Recommended:**
  - *Strengths:* Fastest single-thumb logging flow between heavy sets; clean 3-tab bottom thumb ergonomics (`Train`, `Log`, `Vault`); sharpest contrast outdoors (`Turf Lime #3A6B00` on pure white) and indoors (`Track Lime #B8F228` on `#0B0E12`); clearest visual separation from every prior HAKI screen.
  - *Tradeoff:* Single-set active focus on `Deck Stage` relies on horizontal sequence pills (`1..7`) to glance at upcoming sets rather than showing every future set simultaneously.
- **Direction B (`Bathymetric Contour` + `Cantilever Plinth`):**
  - *Strengths:* Most distinctive visual identity on the anatomy stage (`dashed contour lines`); drag-drum tactile novelty; spacious `Archive` EWMA visualization.
  - *Tradeoff:* Top segmented navigation requires slightly longer thumb reach on tall `6.7"+` phones when switching hubs mid-session (partially mitigated by the bottom `Action Well`), and vertical drums require disciplined haptic detent calibration + accessible `48 dp` paddles.
- **Direction C (`Monolith Architect` + `Keystone HK`):**
  - *Strengths:* Zero ambiguity on state transitions (`4-block inverted flush bar` + `pinned 44 dp live bar`); highest text crispness for dense split sequences; forgiving `58 dp` bottom slab targets when fatigued.
  - *Tradeoff:* Rigid architectural blocks feel more utilitarian and less fluid/organic than Direction A or B, and `44% / 56%` fixed split leaves slightly less headroom for long exercise names at `130%+` font scale unless names wrap cleanly to 2 lines.

### GATE G1 — Owner Decision Required
Reply to lock your choices before **Phase 2 (`src/theme/`, `src/kit/`, and `app/dev/PrototypeGallery.tsx`)** begins:
1. **Direction:** `A` (`Stadium Telemetry`, Recommended), `B` (`Bathymetric Contour`), or `C` (`Monolith Architect`) — plus any specific structural tweaks.
2. **Brand Mark:** `Concept 1` (`Tension H`, Recommended), `Concept 2` (`Cantilever Plinth`), or `Concept 3` (`Keystone HK`).
3. **`/learn` Proposal:** Approve or defer `learning_proposal_phase1.md` updates to `.agents/skills/haki-rebuild-gates/SKILL.md`.
