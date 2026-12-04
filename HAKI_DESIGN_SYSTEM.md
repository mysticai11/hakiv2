# HAKI Design System Specification

## 1. Visual Identity & Brand Philosophy
HAKI is an offline-first, high-craft athletic intelligence application. Its aesthetic is **Obsidian & Bone**:
* **Canvas**: Deep OLED obsidian and charcoal (`#07080B` / `#050506`).
* **Text & Structure**: Warm Bone ivory (`#F7F8FA` primary, `#C8CBD6` secondary, `#969AAE` muted).
* **Accent**: Signal Vermilion Ember (`#FF5232`) reserved for high-priority actions, active timers, and primary CTAs.
* **Status**: Muted Sage Emerald (`#34D399`) reserved exclusively for verified achievements and confirmed completions.
* **Surfaces**: Subtle, opaque elevated tiers (`#13151C` cards, `#1B1D27` wells, `#222532` inputs). Never use washed-out grey containers or noisy frosted glass over scrollable content.

---

## 2. Core Tokens & Scales

### Color Tokens
Token | Hex / Value | Usage
:--- | :--- | :---
`--bg-canvas` | `#07080B` | Deep OLED application background
`--surface-1` | `#13151C` | Primary cards, modal sheets
`--surface-2` | `#1B1D27` | Secondary wells, list rows, inactive pills
`--surface-input` | `#222532` | Form fields, number steppers, text inputs
`--text-1` | `#F7F8FA` | Primary headlines, metric values, high contrast
`--text-2` | `#C8CBD6` | Subtitles, descriptions, secondary copy
`--text-3` | `#969AAE` | Meta labels, timestamps, units, inactive icons
`--accent` | `#FF5232` | Primary buttons, active state indicators, timer dials
`--ok` | `#34D399` | Logged sets, target met indicators, sync success
`--line` | `rgba(255,255,255,0.11)` | Crisp structural divider borders
`--line-strong`| `rgba(255,255,255,0.20)` | Active container borders, focus rings

### Typography Scale
* **Display / Big Numbers**: `num-display` tabular numerals (32px–40px, font-black / 900 weight).
* **Headings (H1)**: 20px–24px, font-black, leading-tight, sentence case.
* **Section Titles (H2/H3)**: 14px–16px, font-extrabold / font-bold.
* **Body**: 13px–14px, font-sans, leading-relaxed (`c-ink2` / `--text-2`).
* **UI Labels & Data**: 11px–12px, font-mono or font-sans font-bold.
* **Kickers / Eyebrows**: 10px–11px, uppercase font-mono, used sparingly only for semantic category classification.
* **Tabular Numbers**: Mandatory for all weights, reps, timers, macros, and timestamps (`font-mono` or `tabular-nums`).

### Spacing & Touch Floors
* **Base Unit**: 4px grid (`space-y-1` = 4px, `space-y-2` = 8px, `space-y-3` = 12px, `space-y-4` = 16px, `p-4` = 16px, `p-6` = 24px).
* **Touch Target Floor**: Mandatory $\ge 44 \times 44\text{px}$ across all interactive buttons, inputs, icons, and chips (`min-h-[44px]`). Primary CTAs are 48px–54px.
* **Safe Areas**: `paddingTop: var(--safe-top-gap)`, `paddingBottom: calc(env(safe-area-inset-bottom, 16px) + 12px)`.

### Border-Radius Hierarchy
* **Pills / CTAs / Seg-Buttons**: `rounded-full` / `rounded-pill` (9999px).
* **Modal Sheets & Overlays**: `rounded-t-[32px]` (mobile) / `rounded-[32px]` (desktop dialogs).
* **Cards & Major Blocks**: `rounded-2xl` (16px–20px).
* **Inputs & List Items**: `rounded-xl` (12px–14px).
* **Keycaps & Small Controls**: `rounded-lg` (8px–10px).

### Elevation & Depth
* **Opaque Rendering**: All scroll bodies use solid background colors (`--surface-1`, `--surface-2`) for 60–120fps performance on Android WebView.
* **Backdrop Blur**: Strictly reserved for fixed headers (`--surface-header`) and the bottom navigation dock (`--surface-dock`).
* **Card Shadow**: `0 12px 28px -10px rgba(0, 0, 0, 0.80), inset 0 1px 0 0 rgba(255, 255, 255, 0.10)`.
* **Well Inset**: `inset 0 1.5px 3px rgba(0, 0, 0, 0.42)`.

---

## 3. Component Hierarchy & Rules

### Button Hierarchy
1. **Primary Action (CTA)**: `btn-cta` / `btn-primary-pill`. Full Warm Bone (`#F7F8FA`) with `#07080B` ink, or Signal Vermilion with white ink. High contrast, min-h 48px, active press `active:scale-[0.98]`.
2. **Secondary Action**: `btn-secondary` (`bg-[var(--surface-2)]`, border `--line`, text `--text-1`).
3. **Ghost / Tertiary**: Transparent with `--text-2` hover `--text-1`. Never clutter with borders when text is enough.
4. **Destructive**: Subdued dark ember background with vermilion border and text. Always confirm with an inline secondary step.

### Surface & Container Rules
* **No "Card in Card in Card"**: Use simple borderless rows or divider lines (`h-px bg-[var(--line)]`) to separate items inside a surface.
* **Flat Over Boxed**: When grouping related metrics (like Time / Sets / Volume), use a clean single 3-column well rather than 3 separate bordered cards.
* **Intentional Whitespace**: Let typography and vertical gaps (`space-y-4`) create rhythm instead of boxing every text line in a separate border.

### Bottom Sheets & Modals
* Always use `BottomSheet` or `DragBottomSheet` with touch grab-zone and live drag-to-dismiss.
* Register sheet with `nativeBridge.registerSheetCloser()` and `navigationStack.pushModal()`.
* Bottom action buttons must be permanently pinned (`shrink-0`) at the bottom of the modal, with all variable content in a scrollable middle container (`flex-1 min-h-0 overflow-y-auto`).

---

## 4. Interaction & Motion Rules
* **Press Physics**: All buttons, cards, and chips use `active:scale-[0.97]` or `active:scale-[0.98]` with `transition-transform duration-150`.
* **Haptics**: Tactical haptics mapped to native bridge (`nativeBridge.hapticLight()` for selections, `nativeBridge.hapticMedium()` for set completion, `nativeBridge.hapticHeavy()` for destructive actions).
* **Respect Reduced Motion**: No infinite bouncing, pulsing, or unnecessary sliding animations.
