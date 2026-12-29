# DS-7

A deterministic design audit for HTML and CSS. Point it at a page or a
stylesheet and it reports contrast failures, accessibility gaps, responsive
risks and the usual AI-design tells — purple-to-blue gradients, cards nested
in cards, gray text on saturated colour, gradient-clipped headlines — ranked
**P0 (blocking) to P3 (polish)**, each with a concrete fix and a 0–100 score.

No model, no API key, no dependencies. The same input always produces the
same report, so it can gate CI the way a linter does.

## Why

Ask a coding agent for a landing page with no guidance and the same page
comes back every time: Inter everywhere, a purple-to-blue hero, rounded
cards inside rounded cards, grey text nobody can read. Taste is hard to
lint, but the tells are not — they are plain patterns in the source. DS-7
checks 26 of them as code, and leaves the judgement calls to you.

## Quick start

Requires Node.js 18+. There is nothing to install.

```bash
git clone https://github.com/tunnabri-ops/DS-7.git
cd DS-7

node bin/ds7.js audit examples/sloppy.html   # score 0/100, 23 findings
node bin/ds7.js audit examples/clean.html    # score 100/100, no findings
node bin/ds7.js audit ./src --format md --min-score 80
```

`--min-score` makes the command exit non-zero below the bar, so a pull
request can fail on design regressions:

```yaml
- run: node bin/ds7.js audit ./public --min-score 80
```

## Commands

| Command | What it does |
|---|---|
| `ds7 audit <file\|dir> [...]` | Audit HTML/CSS files (directories are scanned recursively). `--format text\|json\|md`, `--min-score N` for CI gating. |
| `ds7 contrast <fg> <bg>` | WCAG contrast ratio for a colour pair, with AA pass/fail. |
| `ds7 rules` | List every rule with severity and category. |
| `ds7 serve [--port N]` | Local web studio at `http://127.0.0.1:4177` — paste source, see score, palette swatches and findings. |
| `ds7 mcp` | MCP stdio server (`audit_design`, `contrast_ratio`, `list_rules`) for coding agents. |

## What it checks

- **Accessibility (P0/P1)** — WCAG AA contrast for colour pairs declared in
  the same block, images without `alt`, unlabelled form controls, removed
  focus outlines with no `:focus` replacement, clickable `div`s, positive
  `tabindex`, missing `lang`/viewport.
- **Structure** — skipped heading levels, multiple `h1`s.
- **Responsive** — large fixed pixel widths with no `max-width`, `100vh`
  with no `dvh` fallback.
- **AI-design tells** — purple-to-blue gradients (detected by hue, so any
  stops count), gradient-clipped headline text, cards nested in cards,
  neutral gray text on saturated backgrounds.
- **Typography & spacing** — one generic font carrying the whole page,
  sub-12px text, tight body line-height, cramped control padding.
- **Motion** — `transition: all`, overshoot/bounce easing, animations with
  no `prefers-reduced-motion` guard.
- **Maintainability** — `!important` piles, inline-style sprawl, z-index
  arms races.

Scoring: start at 100, subtract 12/7/4/2 per P0/P1/P2/P3 finding, floor at
0. Grades run A (≥90) to F (<50). Reports also extract the colour palette
(with usage counts) and the font families in play.

## For coding agents

`SKILL.md` in this repo tells an agent how to run the audit after editing
UI files and fix findings in severity order. Or wire up the MCP server:

```json
{ "mcpServers": { "ds7": { "command": "node", "args": ["bin/ds7.js", "mcp"] } } }
```

## Honest limits

- This is a source linter, not a browser. It reads HTML/CSS text; it does
  not render the page, run JavaScript, or resolve the cascade across files.
  Contrast is checked where foreground and background are declared in the
  same rule block — pairs assembled by inheritance or utility classes in
  separate rules can be missed, and a flagged pair might be overridden
  later in the cascade.
- Nested-card and heading checks parse tags with a lightweight scanner;
  severely malformed markup can confuse them.
- A high score means "none of the known tells", not "good design". Layout,
  hierarchy and copy still need a human (or a model) with taste.
- JSX/TSX files are not parsed; audit the rendered HTML or the CSS.

## Tests

```bash
npm test   # node --test, 22 tests, zero dependencies
```

## License

MIT. Inspired by [pbakaus/impeccable](https://github.com/pbakaus/impeccable) —
the idea that design quality for agent-built UI should be checked by
deterministic rules, not just prompted for. This is an independent
implementation with its own rules and code.
