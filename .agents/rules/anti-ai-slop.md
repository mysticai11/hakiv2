# Strict Anti-AI-Slop Frontend Rules

Every UI change and component created or modified in Haki must obey these rules to guarantee a distinctive, premium, and human-crafted mobile fitness experience.

## Prohibited Patterns (DO NOT)
1. **Never Card Everything**: Do NOT wrap every single metric, label, or row in its own bordered, rounded card. Avoid the "card inside card inside card" nesting trap.
2. **Never Over-Round Containers**: Do NOT apply massive arbitrary border-radii to every div. Follow the design system scale strictly (pills for actions, 16px–20px for cards, 12px for inputs).
3. **Never Add Gratuitous Gradients**: Do NOT paint colorful or washed-out gradients onto every background or card. Stick to solid, high-contrast Obsidian (`#07080B`), Surface-1 (`#13151C`), and Surface-2 (`#1B1D27`).
4. **Never Clutter Headings with Decorative Icons**: Do NOT paste a tiny icon in front of every heading or label. Icons are signposts for interactive controls, not generic decoration.
5. **Never Make Every Label Uppercase**: Do NOT overuse `ALL CAPS` eyebrows or kicker tags. Reserve uppercase solely for technical data units (`KG`, `MIN`, `RPE`) and semantic status badges.
6. **Never Make Every Metric Huge and Loud**: Information hierarchy requires contrast. Pick ONE hero number per screen/card; keep secondary metrics visually quiet and proportionate.
7. **Never Duplicate Information**: Do NOT repeat the same goal, status, or metric in multiple consecutive rows or cards.
8. **Never Add Unnecessary Explanatory Filler**: Cut verbose explanations. UI copy must be punchy, actionable, and minimal.
9. **Never Use Template Chrome**: Avoid artificial tells like appending `→` to every button, prefixing with `WORD — fragment`, or joining strings with repeated middle dots (`A · B · C`).
10. **Never Box Simple Lists**: When displaying a list of items (exercises, set logs, foods), use clean borderless rows with thin dividers rather than separate cards.

## Required Standards (DO)
1. **Use Whitespace Intentionally**: Create hierarchy and breathing room using vertical rhythm (`space-y-3`, `space-y-4`, `py-4`) instead of enclosing lines in borders.
2. **Prioritize Mobile Usability & Ergonomics**:
   - Maintain a minimum touch target floor of $\ge 44 \times 44\text{px}$ on all interactable elements.
   - Pin primary actions (`shrink-0`) to the bottom within natural thumb reach.
   - Use unified scroll containers (`flex-1 min-h-0 overflow-y-auto`) so inputs never push action buttons off-screen.
3. **Make Primary Actions Obvious**: One clear primary CTA per view (high contrast Warm Bone or Signal Vermilion pill), with secondary actions quiet and clearly subordinate.
4. **Use Tabular Figures for All Data**: Use `font-mono` or `tabular-nums` for all weights, reps, durations, timestamps, and macros to eliminate layout jitter.
5. **Progressive Disclosure**: Keep complex tools or rare settings hidden behind clean disclosures rather than dumping all controls on screen at once.
6. **Smooth Tactile Press Physics**: Ensure all buttons and cards provide instant tactile feedback (`active:scale-[0.98]` or `active:scale-[0.97]`).
