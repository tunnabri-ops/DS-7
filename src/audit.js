'use strict';

// DS-7 core: deterministic design audit for HTML/CSS text.
// No model, no network, no dependencies. Every rule is a plain check
// over the source text, so the same input always gives the same report.

const NAMED = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000',
  blue: '#0000ff', purple: '#800080', violet: '#ee82ee', indigo: '#4b0082',
  gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080',
  teal: '#008080', orange: '#ffa500', pink: '#ffc0cb', yellow: '#ffff00',
  cyan: '#00ffff', magenta: '#ff00ff', lime: '#00ff00', maroon: '#800000',
  olive: '#808000', aqua: '#00ffff', fuchsia: '#ff00ff', coral: '#ff7f50',
  crimson: '#dc143c', gold: '#ffd700', lavender: '#e6e6fa', salmon: '#fa8072',
  skyblue: '#87ceeb', slategray: '#708090', slategrey: '#708090',
  darkgray: '#a9a9a9', darkgrey: '#a9a9a9', lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3', rebeccapurple: '#663399', transparent: null,
};

function parseColor(raw) {
  if (!raw) return null;
  let s = String(raw).trim().toLowerCase();
  if (s in NAMED) s = NAMED[s];
  if (!s) return null;
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length >= 6) {
      const c = {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
      };
      if (h.length === 8) {
        const a = parseInt(h.slice(6, 8), 16) / 255;
        if (a < 1) c.a = a;
      }
      return c;
    }
    return null;
  }
  // rgb()/rgba(): comma or space syntax, 0-255 or percentage channels,
  // optional alpha after a comma or slash: rgb(0 0 0 / 50%).
  m = s.match(/^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/);
  if (m) {
    const chan = (v) => (v.endsWith('%') ? Math.round(parseFloat(v) * 2.55) : +v);
    const c = { r: chan(m[1]), g: chan(m[2]), b: chan(m[3]) };
    const a = parseAlpha(m[4]);
    if (a !== null && a < 1) c.a = a;
    return c;
  }
  m = s.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)/);
  if (m) {
    const c = hslToRgb(+m[1], +m[2] / 100, +m[3] / 100);
    const a = parseAlpha(m[4]);
    if (a !== null && a < 1) c.a = a;
    return c;
  }
  return null;
}

function parseAlpha(v) {
  if (v == null) return null;
  const n = v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null;
}

// Flatten a translucent colour over an opaque backdrop.
function compositeOver(fg, bg) {
  if (fg.a == null || fg.a >= 1) return fg;
  const mix = (f, b) => Math.round(f * fg.a + b * (1 - fg.a));
  return { r: mix(fg.r, bg.r), g: mix(fg.g, bg.g), b: mix(fg.b, bg.b) };
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) { const v = Math.round(l * 255); return { r: v, g: v, b: v }; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(f(p, q, h + 1 / 3) * 255),
    g: Math.round(f(p, q, h) * 255),
    b: Math.round(f(p, q, h - 1 / 3) * 255),
  };
}

function toHex(c) {
  return '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

function luminance(c) {
  const f = (v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}

function contrastRatio(a, b) {
  const ca = typeof a === 'string' ? parseColor(a) : a;
  const cb = typeof b === 'string' ? parseColor(b) : b;
  if (!ca || !cb) return null;
  // Translucent text is judged as painted on its background; a translucent
  // background is flattened over white, the usual page backdrop.
  const bgFlat = compositeOver(cb, { r: 255, g: 255, b: 255 });
  const fgFlat = compositeOver(ca, bgFlat);
  const l1 = luminance(fgFlat);
  const l2 = luminance(bgFlat);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

function hue(c) {
  const r = c.r / 255, g = c.g / 255, b = c.b / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max === min) return null;
  const d = max - min;
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return ((h * 60) + 360) % 360;
}

function saturation(c) {
  const max = Math.max(c.r, c.g, c.b), min = Math.min(c.r, c.g, c.b);
  return max === 0 ? 0 : (max - min) / max;
}

function isGrayish(c) {
  return saturation(c) < 0.12;
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

// Split CSS into flat rule blocks: selector { declarations }.
// Nested at-rules are flattened one level; good enough for linting.
function cssBlocks(css) {
  const blocks = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(clean)) !== null) {
    const lead = m[1].length - m[1].trimStart().length;
    blocks.push({
      selector: m[1].trim().replace(/\s+/g, ' '),
      body: m[2],
      index: m.index + lead,
    });
  }
  return blocks;
}

function declarations(body) {
  const out = {};
  for (const part of body.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const prop = part.slice(0, i).trim().toLowerCase();
    const value = part.slice(i + 1).trim();
    if (prop) out[prop] = value;
  }
  return out;
}

const RULES = [
  { id: 'low-contrast', severity: 'P0', category: 'accessibility', title: 'Text/background contrast below WCAG AA (4.5:1)' },
  { id: 'img-alt', severity: 'P0', category: 'accessibility', title: 'Image without alt text' },
  { id: 'input-label', severity: 'P0', category: 'accessibility', title: 'Form control without a label' },
  { id: 'focus-outline', severity: 'P0', category: 'accessibility', title: 'Focus outline removed with no visible replacement' },
  { id: 'click-div', severity: 'P1', category: 'accessibility', title: 'Clickable div/span instead of a button or link' },
  { id: 'tabindex', severity: 'P1', category: 'accessibility', title: 'Positive tabindex breaks natural tab order' },
  { id: 'heading-skip', severity: 'P1', category: 'structure', title: 'Heading level skipped' },
  { id: 'multiple-h1', severity: 'P2', category: 'structure', title: 'More than one h1' },
  { id: 'missing-lang', severity: 'P1', category: 'structure', title: 'html element has no lang attribute' },
  { id: 'missing-viewport', severity: 'P1', category: 'responsive', title: 'No viewport meta tag' },
  { id: 'fixed-width', severity: 'P2', category: 'responsive', title: 'Large fixed pixel width can overflow small screens' },
  { id: 'vh-only', severity: 'P3', category: 'responsive', title: '100vh without a dvh/svh fallback' },
  { id: 'purple-blue-gradient', severity: 'P2', category: 'slop', title: 'Purple-to-blue gradient, the default AI palette' },
  { id: 'gradient-text', severity: 'P2', category: 'slop', title: 'Gradient-clipped headline text' },
  { id: 'nested-cards', severity: 'P2', category: 'slop', title: 'Card nested inside another card' },
  { id: 'gray-on-color', severity: 'P2', category: 'slop', title: 'Gray text on a saturated background' },
  { id: 'single-font', severity: 'P3', category: 'typography', title: 'One generic font family carries the whole page' },
  { id: 'tiny-text', severity: 'P1', category: 'typography', title: 'Font size below 12px' },
  { id: 'tight-leading', severity: 'P2', category: 'typography', title: 'Line height too tight for body text' },
  { id: 'cramped-padding', severity: 'P3', category: 'spacing', title: 'Interactive/card padding under 8px' },
  { id: 'transition-all', severity: 'P3', category: 'motion', title: 'transition: all animates layout properties too' },
  { id: 'bounce-easing', severity: 'P3', category: 'motion', title: 'Overshoot/bounce easing on UI motion' },
  { id: 'no-reduced-motion', severity: 'P2', category: 'motion', title: 'Animations with no prefers-reduced-motion guard' },
  { id: 'important', severity: 'P3', category: 'maintainability', title: '!important overrides' },
  { id: 'inline-styles', severity: 'P3', category: 'maintainability', title: 'Many inline style attributes' },
  { id: 'huge-z-index', severity: 'P3', category: 'maintainability', title: 'z-index arms race (above 999)' },
];

const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));
const SEVERITY_WEIGHT = { P0: 12, P1: 7, P2: 4, P3: 2 };

function auditText(source, options = {}) {
  const text = String(source || '');
  const findings = [];
  const add = (id, message, index, fix) => {
    const rule = RULE_BY_ID[id];
    findings.push({
      rule: id,
      severity: rule.severity,
      category: rule.category,
      title: rule.title,
      message,
      line: index == null ? null : lineOf(text, index),
      fix: fix || '',
    });
  };

  const isHtml = /<\s*(html|body|div|main|section|h1|p|a|button|img|form)\b/i.test(text);
  const styleChunks = [];
  if (isHtml) {
    const re = /<style[^>]*>([\s\S]*?)<\/style>/gi;
    let m;
    while ((m = re.exec(text)) !== null) styleChunks.push({ css: m[1], offset: m.index + m[0].indexOf(m[1]) });
  } else {
    styleChunks.push({ css: text, offset: 0 });
  }
  const allCss = styleChunks.map((c) => c.css).join('\n');
  const blocks = [];
  for (const chunk of styleChunks) {
    for (const b of cssBlocks(chunk.css)) blocks.push({ ...b, index: b.index + chunk.offset });
  }

  // --- CSS block rules ---
  const fonts = new Set();
  let hasAnimation = false;
  for (const block of blocks) {
    const d = declarations(block.body);
    const sel = block.selector;

    const fg = parseColor((d.color || '').replace(/!important/g, ''));
    const bgRaw = (d['background-color'] || d.background || '').replace(/!important/g, '');
    const bg = parseColor(bgRaw.split(/\s+/).find((t) => parseColor(t)) || bgRaw);
    if (fg && bg) {
      const ratio = contrastRatio(fg, bg);
      const large = /([2-9]\d|\d{3,})px/.test(d['font-size'] || '') ||
        parseFloat(d['font-size']) >= 24;
      const need = large ? 3 : 4.5;
      if (ratio !== null && ratio < need) {
        add('low-contrast',
          `${sel}: ${toHex(compositeOver(fg, compositeOver(bg, { r: 255, g: 255, b: 255 })))} on ${toHex(bg)} is ${ratio}:1, needs ${need}:1`,
          block.index,
          'Darken the text or lighten the background until the pair passes AA.');
      }
      if (isGrayish(fg) && luminance(fg) > 0.02 && luminance(fg) < 0.6 &&
          saturation(bg) > 0.35 && luminance(bg) > 0.02 && luminance(bg) < 0.7) {
        add('gray-on-color',
          `${sel}: gray text ${toHex(fg)} sits on saturated ${toHex(bg)}`,
          block.index,
          'Use a tint of the background hue, or plain white/black, instead of neutral gray.');
      }
    }

    const bgImage = d['background-image'] || d.background || '';
    if (/gradient\(/.test(bgImage)) {
      const stops = [...bgImage.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|\b(?:purple|violet|indigo|blue|cyan|fuchsia|magenta)\b/gi)]
        .map((x) => parseColor(x[0])).filter(Boolean);
      const hues = stops.map(hue).filter((h) => h !== null);
      const hasPurple = hues.some((h) => h >= 250 && h <= 320);
      const hasBlue = hues.some((h) => h >= 185 && h < 250);
      if (hasPurple && hasBlue) {
        add('purple-blue-gradient', `${sel}: gradient runs purple to blue`, block.index,
          'Pick a palette from the product, not the model default. One solid colour usually reads stronger.');
      }
    }
    if (/background-clip\s*:\s*text/.test(block.body) && /gradient\(/.test(block.body)) {
      add('gradient-text', `${sel}: headline text is clipped to a gradient`, block.index,
        'Set the headline in a solid colour; keep gradients for surfaces, not type.');
    }

    if (d['font-family']) {
      const first = d['font-family'].split(',')[0].trim().replace(/["']/g, '');
      if (first) fonts.add(first.toLowerCase());
    }
    const fs = d['font-size'] && d['font-size'].match(/([\d.]+)px/);
    if (fs && parseFloat(fs[1]) < 12) {
      add('tiny-text', `${sel}: font-size ${fs[1]}px`, block.index,
        'Raise to at least 12px, 14px for anything people must read.');
    }
    const lh = d['line-height'] && d['line-height'].match(/^([\d.]+)(px)?$/);
    if (lh && !lh[2] && parseFloat(lh[1]) < 1.25 && /(^|[\s,])(body|p|main|article|\.content|\.text)/.test(sel)) {
      add('tight-leading', `${sel}: line-height ${lh[1]}`, block.index,
        'Body copy wants roughly 1.5; headings can run tighter.');
    }
    if (d.padding && /(button|btn|card|input|select|textarea|a\b|\.chip|\.tag)/.test(sel)) {
      const vals = [...d.padding.matchAll(/([\d.]+)px/g)].map((x) => parseFloat(x[1]));
      if (vals.length && Math.min(...vals) < 8 && Math.max(...vals) < 16) {
        add('cramped-padding', `${sel}: padding ${d.padding}`, block.index,
          'Give controls at least 8px vertical and 12px horizontal padding.');
      }
    }
    if (d.transition && /\ball\b/.test(d.transition)) {
      add('transition-all', `${sel}: transition: ${d.transition}`, block.index,
        'Name the properties you mean, e.g. transition: background-color .2s, transform .2s.');
    }
    const bezier = block.body.match(/cubic-bezier\(\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,\s*([\d.-]+)\s*\)/);
    if (bezier && (parseFloat(bezier[2]) > 1 || parseFloat(bezier[4]) > 1)) {
      add('bounce-easing', `${sel}: cubic-bezier(${bezier.slice(1).join(', ')}) overshoots`, block.index,
        'Use a plain ease-out for UI; reserve bounce for playful, deliberate moments.');
    }
    if (d.animation || /@keyframes/.test(sel)) hasAnimation = true;
    if (d['z-index'] && parseInt(d['z-index'], 10) > 999) {
      add('huge-z-index', `${sel}: z-index ${d['z-index']}`, block.index,
        'Keep a small stacking scale (1, 10, 100) and fix the stacking context instead.');
    }
    const width = d.width && d.width.match(/^(\d+)px$/);
    if (width && parseInt(width[1], 10) > 480 && !/max-width/.test(block.body)) {
      add('fixed-width', `${sel}: width ${width[1]}px with no max-width`, block.index,
        'Use width: 100% with max-width, so the layout survives a phone.');
    }
    if (/(^|[\s:])100vh\b/.test(block.body) && !/100[sd]vh/.test(allCss)) {
      add('vh-only', `${sel}: 100vh with no dvh fallback`, block.index,
        'Add height: 100dvh after the 100vh line for mobile browser chrome.');
    }
  }

  if (hasAnimation && !/prefers-reduced-motion/.test(allCss)) {
    add('no-reduced-motion', 'Animations run for everyone, including people who asked the OS for less motion', null,
      'Wrap non-essential animation in @media (prefers-reduced-motion: no-preference).');
  }
  const genericFonts = ['inter', 'roboto', 'arial', 'helvetica', 'system-ui', 'sans-serif'];
  if (fonts.size === 1 && genericFonts.includes([...fonts][0])) {
    add('single-font', `Only "${[...fonts][0]}" is used anywhere`, null,
      'A display face for headings (or a deliberate system stack with weight contrast) gives the page a voice.');
  }
  const importantCount = (allCss.match(/!important/g) || []).length;
  if (importantCount >= 3) {
    add('important', `${importantCount} !important declarations`, null,
      'Fix specificity at the source; keep !important for utilities only.');
  }
  if (/outline\s*:\s*(none|0)\b/.test(allCss) && !/:focus/.test(allCss)) {
    add('focus-outline', 'outline removed and no :focus style anywhere', text.search(/outline\s*:\s*(none|0)/),
      'Style :focus-visible with a clear ring instead of deleting the outline.');
  }

  // --- HTML rules ---
  if (isHtml) {
    if (/<html\b(?![^>]*\blang=)/i.test(text)) {
      add('missing-lang', '<html> has no lang attribute', text.search(/<html\b/i),
        'Add lang="en" (or the page language) so screen readers pronounce it right.');
    }
    if (!/<meta[^>]+name=["']viewport["']/i.test(text) && /<head\b/i.test(text)) {
      add('missing-viewport', 'No viewport meta in <head>', text.search(/<head\b/i),
        'Add <meta name="viewport" content="width=device-width, initial-scale=1">.');
    }
    for (const m of text.matchAll(/<img\b[^>]*>/gi)) {
      // Decorative images marked as such need no alt.
      if (/\balt\s*=/.test(m[0])) continue;
      if (/\brole=["'](presentation|none)["']/i.test(m[0])) continue;
      if (/\baria-hidden=["']true["']/i.test(m[0])) continue;
      add('img-alt', m[0].slice(0, 80), m.index, 'Add alt text, or alt="" for purely decorative images.');
    }
    const labelFors = new Set([...text.matchAll(/<label[^>]+for=["']([^"']+)["']/gi)].map((m) => m[1]));
    // A control wrapped in its <label> is labelled too.
    const labelRanges = [...text.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/gi)]
      .map((m) => [m.index, m.index + m[0].length]);
    const wrappedInLabel = (index) => labelRanges.some(([a, b]) => index > a && index < b);
    for (const m of text.matchAll(/<(input|select|textarea)\b[^>]*>/gi)) {
      const tag = m[0];
      if (/type=["'](hidden|submit|button|reset)["']/i.test(tag)) continue;
      const id = (tag.match(/\bid=["']([^"']+)["']/) || [])[1];
      if (!/aria-label|aria-labelledby/.test(tag) && !(id && labelFors.has(id)) && !wrappedInLabel(m.index)) {
        add('input-label', tag.slice(0, 80), m.index,
          'Pair the control with a <label for="...">; a placeholder is not a label.');
      }
    }
    for (const m of text.matchAll(/<(div|span)\b[^>]*\bonclick\s*=/gi)) {
      add('click-div', `<${m[1]} onclick=...>`, m.index,
        'Use a real <button> so keyboard and screen-reader users can reach it.');
    }
    for (const m of text.matchAll(/\btabindex=["']([1-9]\d*)["']/g)) {
      add('tabindex', `tabindex="${m[1]}"`, m.index, 'Use tabindex="0" or "-1" and let DOM order do the work.');
    }
    const headings = [...text.matchAll(/<h([1-6])\b/gi)].map((m) => ({ level: +m[1], index: m.index }));
    if (headings.filter((h) => h.level === 1).length > 1) {
      add('multiple-h1', `${headings.filter((h) => h.level === 1).length} h1 elements`, null,
        'One h1 per page; demote the rest.');
    }
    for (let i = 1; i < headings.length; i++) {
      if (headings[i].level > headings[i - 1].level + 1) {
        add('heading-skip', `h${headings[i - 1].level} jumps to h${headings[i].level}`, headings[i].index,
          'Step through levels in order; style with classes, not heading rank.');
      }
    }
    // Nested cards: track open elements whose class looks card-like.
    const tagRe = /<(\/?)([a-z][a-z0-9]*)\b([^>]*)>/gi;
    const stack = [];
    let tm;
    while ((tm = tagRe.exec(text)) !== null) {
      const [, closing, name, attrs] = tm;
      if (['br', 'img', 'input', 'meta', 'link', 'hr', 'source'].includes(name.toLowerCase())) continue;
      if (closing) {
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].name === name.toLowerCase()) { stack.length = i; break; }
        }
        continue;
      }
      const cls = (attrs.match(/class=["']([^"']*)["']/) || [])[1] || '';
      const cardLike = /(^|[\s_-])(card|panel|tile|box)([\s_-]|$)/i.test(cls);
      if (cardLike && stack.some((s) => s.cardLike)) {
        add('nested-cards', `<${name} class="${cls}"> inside another card`, tm.index,
          'Flatten: one surface, spacing and dividers inside it, instead of boxes in boxes.');
      }
      if (!/\/\s*$/.test(attrs)) stack.push({ name: name.toLowerCase(), cardLike });
    }
    const inlineCount = (text.match(/\sstyle=["']/g) || []).length;
    if (inlineCount >= 5) {
      add('inline-styles', `${inlineCount} inline style attributes`, null,
        'Move repeated styling into classes so the design can change in one place.');
    }
  }

  findings.sort((a, b) =>
    SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity] ||
    (a.line || 0) - (b.line || 0));

  const penalty = findings.reduce((sum, f) => sum + SEVERITY_WEIGHT[f.severity], 0);
  const score = Math.max(0, 100 - penalty);
  const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 65 ? 'C' : score >= 50 ? 'D' : 'F';
  const bySeverity = { P0: 0, P1: 0, P2: 0, P3: 0 };
  const byCategory = {};
  for (const f of findings) {
    bySeverity[f.severity]++;
    byCategory[f.category] = (byCategory[f.category] || 0) + 1;
  }

  return {
    score,
    grade,
    findings,
    bySeverity,
    byCategory,
    palette: extractPalette(allCss),
    fonts: [...fonts],
    rulesChecked: RULES.length,
    source: options.name || null,
  };
}

function extractPalette(css) {
  const counts = new Map();
  for (const m of String(css).matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi)) {
    const c = parseColor(m[0]);
    if (!c) continue;
    const hex = toHex(c);
    counts.set(hex, (counts.get(hex) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([hex, count]) => ({ hex, count, grayish: isGrayish(parseColor(hex)) }));
}

function reportMarkdown(result) {
  const lines = [];
  lines.push(`# Design audit${result.source ? ` — ${result.source}` : ''}`);
  lines.push('');
  lines.push(`**Score ${result.score}/100 (${result.grade})** · ` +
    `P0 ${result.bySeverity.P0} · P1 ${result.bySeverity.P1} · ` +
    `P2 ${result.bySeverity.P2} · P3 ${result.bySeverity.P3} · ` +
    `${result.rulesChecked} deterministic rules, no model involved.`);
  lines.push('');
  if (!result.findings.length) {
    lines.push('No findings. Ship it.');
  } else {
    lines.push('| Severity | Rule | Where | Finding | Fix |');
    lines.push('|---|---|---|---|---|');
    for (const f of result.findings) {
      const clean = (s) => String(s).replace(/\|/g, '\\|');
      lines.push(`| ${f.severity} | ${f.rule} | ${f.line ? 'line ' + f.line : '—'} | ${clean(f.message)} | ${clean(f.fix)} |`);
    }
  }
  if (result.palette.length) {
    lines.push('');
    lines.push('Palette: ' + result.palette.slice(0, 12).map((p) => `\`${p.hex}\`×${p.count}`).join(' '));
  }
  if (result.fonts.length) lines.push(`Fonts: ${result.fonts.join(', ')}`);
  return lines.join('\n') + '\n';
}

module.exports = {
  auditText,
  reportMarkdown,
  parseColor,
  contrastRatio,
  extractPalette,
  RULES,
};
