---
name: ds7-design-audit
description: Run a deterministic design audit on HTML/CSS after building or editing UI. Catches contrast failures, accessibility gaps, responsive risks and AI-design tells (purple-blue gradients, nested cards, gray-on-colour) ranked P0 to P3, with fixes. No model or API key needed.
---

# DS-7 design audit

Use this after you create or edit any HTML or CSS file, before calling the
work done.

## Run it

```bash
node bin/ds7.js audit <file-or-directory> --format md
```

Or call the `audit_design` tool if the DS-7 MCP server is connected
(`node bin/ds7.js mcp`).

## Act on the report

1. Fix every **P0** (contrast, alt text, labels, focus outline). These block
   real users; they are not style preferences.
2. Fix **P1** next (tiny text, heading order, lang/viewport, clickable divs).
3. Treat **P2** tells seriously when the page is meant to look designed:
   purple-to-blue gradients, nested cards and gray-on-colour are what make
   agent-built pages look agent-built. Replace them with a deliberate
   palette, one surface with spacing, and tinted text.
4. **P3** items are polish; fix them when they are cheap.
5. Re-run the audit and report the before/after score. Do not claim a page
   is polished while P0/P1 findings remain.

## Judgement calls

- A finding can be wrong when the cascade overrides it elsewhere. Verify
  before churn, and say so plainly if you keep the flagged code.
- The score measures absence of known tells, not good design. Hierarchy,
  spacing rhythm and copy are still on you.
- For a quick colour check: `node bin/ds7.js contrast '#767676' '#ffffff'`.
