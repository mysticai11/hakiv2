# HAKI Assets & Open-Source Font Licenses

All typography assets in `public/fonts/` are bundled locally for 100% offline execution. Zero external font CDN calls occur at runtime.

| Asset File | Family | Role | License | Source Package |
| :--- | :--- | :--- | :--- | :--- |
| `public/fonts/archivo-latin-var.woff2` | Archivo (600–800) | Screen headings, exercise names & display typography | **OFL-1.1** (SIL Open Font License 1.1) | `@fontsource/archivo` (`v5.3.0`) |
| `public/fonts/instrument-sans-latin-var.woff2` | Instrument Sans (400–700) | UI body copy, labels, actions & secondary context | **OFL-1.1** | `@fontsource-variable/instrument-sans` (`v5.3.0`) |
| `public/fonts/jetbrains-mono-latin-var.woff2` | JetBrains Mono (400–800) | Tabular numerals, workout clocks, weights, reps & counts | **OFL-1.1** | `@fontsource/jetbrains-mono` |

All vector icons render inline via `lucide-react` (`ISC` license) with uniform stroke width driven by skin tokens (`--icon-stroke: 1.6`). All anatomical artwork in `src/data/anatomyPaths.js` is original HAKI vector art.
