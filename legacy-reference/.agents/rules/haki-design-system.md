# Haki Design System Rule

All frontend work in this repository must comply with the canonical design system tokens and specifications defined in `HAKI_DESIGN_SYSTEM.md` and `src/styles/tokens.css`.

- **Aesthetic**: Obsidian & Bone (`#07080B` canvas, `#13151C` surface-1, `#1B1D27` surface-2, `#F7F8FA` text).
- **Accents**: Signal Vermilion Ember (`#FF5232`) for active/primary actions; Muted Sage (`#34D399`) for verified achievements.
- **Components**: Reuse shared primitives in `src/components/ui/` (`Button.jsx`, `BottomSheet.jsx`, `FlagshipPrimitives.jsx`, `SegmentedControl.jsx`, `StepperInput.jsx`) rather than styling bespoke elements.
- **Touch Target Floor**: Mandatory $\ge 44 \times 44\text{px}$ across all interactive elements (`min-h-[44px]`).
- **Modals & Sheets**: Sibling backdrop + panel architecture with native hardware-back and drag-to-dismiss integration.
