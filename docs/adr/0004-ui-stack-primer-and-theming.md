# 0004. UI stack: React 19 with Primer, plus a thin brand layer

Status: Proposed

## Context
The product uses GitHub's visual language throughout. GitHub publishes Primer: @primer/react 38.50.0 (MIT; peers React 18 or 19), @primer/octicons-react 19.44.0 (MIT) and @primer/primitives 11.10.1 (MIT). @primer/react's dependency list no longer includes styled-components, so styles are CSS plus custom properties. The Octicons LICENSE is MIT; GitHub's logo and trademark usage rules are separate and were not reviewed, so the app does not use the GitHub logo as its own branding.
The PR triage design uses custom tokens (paper/ink, orange accent, Barlow Condensed, IBM Plex, hard-offset shadows). The maintainer decided that Primer is the base.
Sources: https://primer.style/product/getting-started/react/, https://github.com/primer/react/blob/main/LICENSE, https://github.com/primer/octicons/blob/main/LICENSE

## Decision
- Base: `@primer/react` components, `@primer/octicons-react` icons, `@primer/primitives` CSS variables. `ThemeRoot` in `packages/ui/src/theme` wraps the app in `ThemeProvider` (color mode auto, from `@primer/react/next`, because the main entry's is deprecated) and `BaseStyles`, and imports both the light and dark primitives theme CSS. Dark mode uses Primer's own dark theme and follows the system setting; there is no separate dark palette and no manual toggle in v1.
- Layout and structure follow the triage design: groups, stat cards, rows, queue panel, keyboard map, states, accessibility rules. Visual tokens follow Primer.
- One brand file, `packages/ui/src/theme/foreman.css`, defines only what Primer does not provide:

  | Token | Light | Dark | Use |
  |---|---|---|---|
  | `--fm-accent` | `#ff5f1f` | `#ff5f1f` | Fix button fill, selected tab underline, run progress |
  | `--fm-accent-fg` | `#1f2328` | `#1f2328` | Text and icons on `--fm-accent` |
  | `--fm-accent-ink` | `#c2410c` | `#ff9a66` | Accent text, and the running dot on the wash |
  | `--fm-accent-wash` | `#fff1e8` | `#3a2216` | Run badge background |
  | `--fm-accent-border` | `#ffd0b5` | `#6b3a1f` | Run badge border |
  | `--fm-topbar-bg` | `#25292e` | `#010409` | Top bar background |
  | `--fm-awaiting` | `#768aa3` | `#768aa3` | Awaiting review dot |
  | `--fm-rail-w`, `--fm-nav-w`, `--fm-drawer-w` | 56, 240, 360 px | same | Collapsed nav, expanded nav, side drawer |

- Semantic colors always come from Primer, never from the brand file.
- Components read tokens only; a host can replace the brand file without touching components.
- No Tailwind, no CSS-in-JS, no bundled fonts (Primer's system stack). No Storybook in v1: states (loading, rate limited, disconnected, empty, no matches) are rendered from fixtures in a dev-only gallery route (`#/gallery`, left out of builds) and checked by the Playwright test.
- Browser support: desktop is Electron 45's Chromium 156. Foreman web, later: current and previous major of Chrome, Edge, Firefox, Safari. Container queries and `:has()` are allowed.
- Components are presentational: data and actions are props. The package has no fetch code and does not import Electron.

### Triage design tokens mapped onto Primer
Names checked against `@primer/primitives` 11.10.1.

| Design token | Primer variable |
|---|---|
| paper | `--bgColor-default` |
| ground | `--bgColor-default` for the page, `--bgColor-muted` for the nav and group headers |
| ground-2 | `--bgColor-neutral-muted` |
| ink, ink-2 | `--fgColor-default` |
| muted | `--fgColor-muted` |
| rule, rule-2 | `--borderColor-default`, `--borderColor-muted` |
| ok, ok-wash | `--fgColor-success`, `--bgColor-success-muted` |
| bad, bad-wash | `--fgColor-danger`, `--bgColor-danger-muted` |
| attention, attention-wash | `--fgColor-attention`, `--bgColor-attention-muted` |
| stale | `--fgColor-severe` |
| awaiting | `--fm-awaiting` (brand layer only) |
| orange, orange-ink, orange-wash | `--fm-accent`, `--fm-accent-ink`, `--fm-accent-wash` (brand layer only) |
| radius 3 px | `--borderRadius-medium` (6 px) for controls, `--borderRadius-large` (12 px) for cards and groups, `--borderRadius-full` for pills |
| hard-offset shadow | `--shadow-floating-small` for menus, `--shadow-floating-large` for dialogs |
| 4 px spacing base | `--base-size-4` to `--base-size-32` |
| display, sans | `--fontStack-sansSerif` |
| mono | `--fontStack-monospace` |
| `--tri-*` aliases | dropped, except the three `--fm-*` layout sizes |

### Contrast of the brand layer
WCAG AA needs 4.5:1 for text and 3:1 for dots, underlines and other graphics.

| Pair | Light | Dark |
|---|---|---|
| `--fm-accent-fg` on `--fm-accent` | 5.20 | 5.20 |
| `--fm-accent-ink` on `--bgColor-default` | 5.18 | 9.07 |
| `--fm-accent-ink` on `--bgColor-muted` | 4.86 | 8.30 |
| `--fm-accent-ink` on `--fm-accent-wash` | 4.69 | 7.09 |
| `--fgColor-onEmphasis` on `--fm-topbar-bg` | 14.63 | 20.54 |
| `--fm-accent` graphic on `--bgColor-default` | 3.04 | 6.23 |
| `--fm-awaiting` graphic on `--bgColor-default` | 3.54 | 5.35 |

- White on `--fm-accent` is 3.04 and fails for text, so the Fix label is dark in both modes.
- In light mode `--fm-accent` is below 3:1 on `--bgColor-muted` (2.86) and on `--fm-accent-wash` (2.75). Use `--fm-accent-ink` for graphics there.

## Consequences
- The app looks like GitHub with a small Foreman accent, not like the original wireframes. Layout and behaviour match the wireframes, which have been restyled against Primer.
- Dark mode comes for free, but every brand color needs a dark value and a contrast check.
- Primer upgrades flow in through one dependency; the cost is Primer's component API changes (it is a 38.x major line).
- Status is never color alone: each state keeps its shape and word, using Octicons.
