# 0004. UI stack: React 19 with Primer, plus a thin brand layer

Status: Proposed

## Context
The product uses GitHub's visual language throughout. GitHub publishes Primer: @primer/react 38.49.0 (MIT; peers React 18 or 19), @primer/octicons-react 19.43.1 (MIT) and @primer/primitives 11.10.1 (MIT). @primer/react's dependency list no longer includes styled-components, so styles are CSS plus custom properties. The Octicons LICENSE is MIT; GitHub's logo and trademark usage rules are separate and were not reviewed, so the app does not use the GitHub logo as its own branding.
The PR triage design uses custom tokens (paper/ink, orange accent, Barlow Condensed, IBM Plex, hard-offset shadows). The maintainer decided that Primer is the base.
Sources: https://primer.style/product/getting-started/react/, https://github.com/primer/react/blob/main/LICENSE, https://github.com/primer/octicons/blob/main/LICENSE

## Decision
- Base: `@primer/react` components, `@primer/octicons-react` icons, `@primer/primitives` CSS variables. Wrap the app in `ThemeProvider` (color mode auto) and `BaseStyles`, and import both the light and dark primitives theme CSS. Dark mode uses Primer's own dark theme and follows the system setting; there is no separate dark palette and no manual toggle in v1.
- Layout and structure follow the triage design: groups, stat cards, rows, queue panel, keyboard map, states, accessibility rules. Visual tokens follow Primer.
- One brand file, `packages/ui/src/theme/foreman.css`, defines only:
  - `--fm-accent`, `--fm-accent-ink`, `--fm-accent-wash` (brand orange, for the primary "Fix it" button, running dot and running-row edge; light and dark values),
  - layout sizes (`--fm-row-h`, `--fm-gap`, `--fm-panel-w` 340 px, `--fm-menu-w`),
  - an optional ornament flag (the sawtooth), off by default in the app.
- Semantic colors always come from Primer, never from the brand file.
- Components read tokens only; a host can replace the brand file without touching components.
- No Tailwind, no CSS-in-JS, no bundled fonts (Primer's system stack). No Storybook in v1: states (loading, rate limited, disconnected, empty, no matches) are rendered from fixtures in a dev-only route and checked by the Playwright test.
- Browser support: desktop is Electron 45's Chromium 156. Foreman web, later: current and previous major of Chrome, Edge, Firefox, Safari. Container queries and `:has()` are allowed.
- Components are presentational: data and actions are props. The package has no fetch code and does not import Electron.

### Triage design tokens mapped onto Primer
| Design token | Primer variable (verify names against primitives 11 at M0) |
|---|---|
| paper | `--bgColor-default` |
| ground, ground-2 | `--bgColor-inset`, `--bgColor-muted` |
| ink, ink-2, muted | `--fgColor-default`, `--fgColor-default` at lower emphasis, `--fgColor-muted` |
| rule, rule-2 | `--borderColor-default`, `--borderColor-muted` |
| ok, ok-wash | `--fgColor-success`, `--bgColor-success-muted` |
| bad, bad-wash | `--fgColor-danger`, `--bgColor-danger-muted` |
| attention group bar and wash | `--fgColor-severe`, `--bgColor-severe-muted` (Primer's orange) |
| orange, orange-ink, orange-wash | `--fm-accent`, `--fm-accent-ink`, `--fm-accent-wash` (brand layer only) |
| radius 3 px | `--borderRadius-medium` |
| hard-offset shadow on menus | Primer overlay shadow |
| display, sans, mono fonts | Primer font stacks; no bundled fonts |
| `--tri-*` aliases | renamed `--fm-*` (layout only) |

## Consequences
- The app looks like GitHub with a small Foreman accent, not like the original wireframes. Layout and behaviour match the wireframes; the wireframes should be restyled against Primer before M1 UI work.
- Dark mode comes for free but the accent needs a dark value and a contrast check.
- Primer upgrades flow in through one dependency; the cost is Primer's component API changes (it is a 38.x major line).
- Status is never color alone: each state keeps its shape and word, using Octicons.
