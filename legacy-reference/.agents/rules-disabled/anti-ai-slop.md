# Strict Anti-AI-Slop Frontend Rules (Reconciled with DESIGN.md v2)

All UI in HAKI is governed first by `DESIGN.md` v2 (`Instrument` with borderless restraint) and Accessibility, with `unslop` used as a detection pass.

## Detection Rules (Prohibited)
1. **No box-in-box nesting**: Outer cards use soft `0.065` hairlines; inner rows (`ListRow`) and stepper wells stay borderless or tonal without wireframe borders.
2. **No gratuitous glows, gradients, or gradient text**: Use `--bg`, `--surface-1..3`, and hairline/elevation tokens.
3. **No orange metadata kickers or decorative `|` bars**: Keep metadata in neutral zinc (`--text-tertiary`), reserving `--ember` strictly for 6px signal dots.
4. **No shouty `ALL CAPS` chrome or emoji labels**: Sentence case everywhere.
5. **No infinite pulsing attention dots** (only static 6px live dot) and no avatar presence dots.
6. **Clean whitespace and left alignment**: 4px grid rhythm, one primary thumb-zone action per screen, tabular numbers (`font-numeral`) on all data.
