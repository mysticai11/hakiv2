# HAKI Development & Design Guidelines

## 1. System Architecture & Boundaries
- HAKI is 100% local-first, offline-first.
- Built with React, Vite, Tailwind CSS, and Capacitor.
- No mandatory backend services, external AI APIs, or cloud sync dependencies.

## 2. Design System & Anti-AI-Slop Standards
All user interface development must follow `HAKI_DESIGN_SYSTEM.md` and the strict anti-AI-slop rules:
- **Obsidian & Bone Aesthetic**: Deep OLED backgrounds (`#07080B`), subtle elevated surfaces (`#13151C`, `#1B1D27`), Warm Bone text (`#F7F8FA`), and restrained Signal Vermilion (`#FF5232`).
- **No Unnecessary Cards**: Avoid nesting cards within cards. Prefer clean, borderless list rows and intentional whitespace.
- **Typography Over Decoration**: Use typographic scale and weights for hierarchy; do not add decorative icons to every heading or label.
- **Restraint**: Spend boldness on the single most important metric or action on the screen; keep secondary elements quiet.
- **Mobile Usability Floor**: Every interactive button, chip, input, and icon must satisfy the $\ge 44 \times 44\text{px}$ touch target rule (`min-h-[44px]`).
- **Modal Safety**: All modal dialogs and bottom sheets must keep action buttons permanently pinned at the bottom (`shrink-0`) and place variable content inside a scrollable body (`flex-1 min-h-0 overflow-y-auto`) so the user can never get stuck.

## 3. Active Design Skills
The following professional design skills are installed and active in `.agents/skills/`:
- `frontend-design`: Distinctive visual identity, typography guidance, and anti-template review.
- `ui-ux-pro-max`: Design intelligence, accessibility guidelines, responsive layout rules, and component patterns.
- `web-design-guidelines`: Vercel Web Interface Guidelines compliance audit for accessibility, text rendering, and performance.
- `impeccable`: Rigorous design critique, craft floor enforcement, and visual polish.
- `modern-web-guidance`: Modern web standards and best practices.
- All UI changes must obey `.agents/rules/haki-ui-standards.md` with `DESIGN.md` as the source of truth.
