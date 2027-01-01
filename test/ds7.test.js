'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { auditText, reportMarkdown, parseColor, contrastRatio, RULES } = require('../src/audit');
const { handle } = require('../src/mcp');
const { createServer } = require('../src/server');

const ids = (r) => r.findings.map((f) => f.rule);

test('parseColor handles hex, rgb, hsl and named colours', () => {
  assert.deepStrictEqual(parseColor('#fff'), { r: 255, g: 255, b: 255 });
  assert.deepStrictEqual(parseColor('rgb(10, 20, 30)'), { r: 10, g: 20, b: 30 });
  assert.deepStrictEqual(parseColor('hsl(0, 100%, 50%)'), { r: 255, g: 0, b: 0 });
  assert.deepStrictEqual(parseColor('rebeccapurple'), { r: 102, g: 51, b: 153 });
  assert.strictEqual(parseColor('not-a-colour'), null);
});

test('contrastRatio matches WCAG reference values', () => {
  assert.strictEqual(contrastRatio('#000000', '#ffffff'), 21);
  assert.strictEqual(contrastRatio('#ffffff', '#ffffff'), 1);
  assert.ok(contrastRatio('#767676', '#ffffff') >= 4.5);
  assert.ok(contrastRatio('#aaaaaa', '#ffffff') < 4.5);
});

test('low contrast in one block is a P0 finding', () => {
  const r = auditText('.note { color: #aaaaaa; background-color: #ffffff; }');
  assert.ok(ids(r).includes('low-contrast'));
  assert.strictEqual(r.bySeverity.P0, 1);
});

test('purple-to-blue gradient and gradient text are flagged', () => {
  const r = auditText(
    '.hero { background: linear-gradient(135deg, #7c3aed, #2563eb); }\n' +
    'h1 { background: linear-gradient(90deg, #a855f7, #3b82f6); background-clip: text; }');
  assert.ok(ids(r).includes('purple-blue-gradient'));
  assert.ok(ids(r).includes('gradient-text'));
});

test('a warm solid palette is not flagged as slop', () => {
  const r = auditText('.hero { background: linear-gradient(135deg, #7c2d12, #b45309); color: #ffffff; }');
  assert.ok(!ids(r).includes('purple-blue-gradient'));
});

test('nested cards are detected through the element stack', () => {
  const r = auditText('<html lang="en"><body><div class="card"><div class="panel card">x</div></div></body></html>');
  assert.ok(ids(r).includes('nested-cards'));
});

test('sibling cards are fine', () => {
  const r = auditText('<html lang="en"><body><div class="card">a</div><div class="card">b</div></body></html>');
  assert.ok(!ids(r).includes('nested-cards'));
});

test('accessibility basics: alt, label, click-div, tabindex, lang, viewport', () => {
  const r = auditText(
    '<html><head><title>x</title></head><body><img src="a.png">' +
    '<input type="email"><div onclick="go()">Go</div>' +
    '<a href="#" tabindex="3">x</a></body></html>');
  for (const id of ['img-alt', 'input-label', 'click-div', 'tabindex', 'missing-lang', 'missing-viewport']) {
    assert.ok(ids(r).includes(id), `expected ${id}`);
  }
});

test('labelled controls and alt text pass', () => {
  const r = auditText(
    '<html lang="en"><head><meta name="viewport" content="width=device-width"></head>' +
    '<body><img src="a.png" alt="A chart"><label for="e">Email</label>' +
    '<input id="e" type="email"></body></html>');
  assert.strictEqual(r.findings.length, 0);
  assert.strictEqual(r.score, 100);
});

test('heading skips and multiple h1 are flagged', () => {
  const r = auditText('<html lang="en"><body><h1>a</h1><h3>b</h3><h1>c</h1></body></html>');
  assert.ok(ids(r).includes('heading-skip'));
  assert.ok(ids(r).includes('multiple-h1'));
});

test('typography and spacing rules fire', () => {
  const r = auditText(
    'body { font-family: Inter, sans-serif; line-height: 1.1; }\n' +
    '.fine { font-size: 10px; }\nbutton { padding: 2px 4px; }');
  for (const id of ['single-font', 'tight-leading', 'tiny-text', 'cramped-padding']) {
    assert.ok(ids(r).includes(id), `expected ${id}`);
  }
});

test('motion rules: transition all, bounce, reduced motion', () => {
  const r = auditText(
    '.a { transition: all .3s cubic-bezier(.34, 1.8, .64, 1); animation: pop 1s; }');
  for (const id of ['transition-all', 'bounce-easing', 'no-reduced-motion']) {
    assert.ok(ids(r).includes(id), `expected ${id}`);
  }
  const guarded = auditText(
    '.a { animation: pop 1s; }\n@media (prefers-reduced-motion: reduce) { .a { animation: none; } }');
  assert.ok(!ids(guarded).includes('no-reduced-motion'));
});

test('focus outline removal without replacement is P0', () => {
  const r = auditText('button { outline: none; }');
  assert.ok(ids(r).includes('focus-outline'));
  const ok = auditText('button { outline: none; } button:focus-visible { outline: 2px solid #000; }');
  assert.ok(!ids(ok).includes('focus-outline'));
});

test('responsive risks: fixed width and 100vh', () => {
  const r = auditText('.wrap { width: 900px; height: 100vh; }');
  assert.ok(ids(r).includes('fixed-width'));
  assert.ok(ids(r).includes('vh-only'));
  const ok = auditText('.wrap { width: 100%; max-width: 900px; height: 100vh; height: 100dvh; }');
  assert.ok(!ids(ok).includes('fixed-width'));
  assert.ok(!ids(ok).includes('vh-only'));
});

test('score drops with severity and grade follows', () => {
  const clean = auditText('p { color: #111111; background-color: #ffffff; }');
  const dirty = auditText('.x { color: #aaaaaa; background-color: #ffffff; font-size: 9px; }');
  assert.ok(dirty.score < clean.score);
  assert.ok(['A', 'B', 'C', 'D', 'F'].includes(dirty.grade));
});

test('findings carry line numbers and fixes', () => {
  const r = auditText('a { color: red; }\n.note { color: #aaaaaa; background-color: #fff; }');
  const f = r.findings.find((x) => x.rule === 'low-contrast');
  assert.strictEqual(f.line, 2);
  assert.ok(f.fix.length > 0);
});

test('palette extraction counts colours', () => {
  const r = auditText('.a { color: #ff0000; } .b { color: #ff0000; background: #00ff00; }');
  assert.deepStrictEqual(r.palette[0], { hex: '#ff0000', count: 2, grayish: false });
});

test('bundled examples: sloppy scores low, clean scores high', () => {
  const sloppy = auditText(fs.readFileSync(path.join(__dirname, '..', 'examples', 'sloppy.html'), 'utf8'));
  const clean = auditText(fs.readFileSync(path.join(__dirname, '..', 'examples', 'clean.html'), 'utf8'));
  assert.ok(sloppy.score < 50, `sloppy scored ${sloppy.score}`);
  assert.ok(clean.score >= 90, `clean scored ${clean.score}: ${JSON.stringify(clean.findings)}`);
});

test('markdown report includes score and findings table', () => {
  const md = reportMarkdown(auditText('.x { color: #aaaaaa; background-color: #ffffff; }', { name: 'x.css' }));
  assert.match(md, /Score \d+\/100/);
  assert.match(md, /low-contrast/);
});

test('rule catalogue is complete and severities are ranked', () => {
  assert.ok(RULES.length >= 24);
  assert.ok(RULES.every((r) => ['P0', 'P1', 'P2', 'P3'].includes(r.severity)));
});

test('MCP tools list and call work', () => {
  const list = handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.strictEqual(list.result.tools.length, 3);
  const call = handle({ jsonrpc: '2.0', id: 2, method: 'tools/call',
    params: { name: 'contrast_ratio', arguments: { foreground: '#000', background: '#fff' } } });
  assert.match(call.result.content[0].text, /21:1/);
  const bad = handle({ jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: { name: 'audit_design', arguments: {} } });
  assert.strictEqual(bad.result.isError, true);
});

test('studio server audits over HTTP', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const health = await fetch(`http://127.0.0.1:${port}/api/health`).then((r) => r.json());
    assert.strictEqual(health.ok, true);
    const res = await fetch(`http://127.0.0.1:${port}/api/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: '.x { color: #aaaaaa; background-color: #ffffff; }' }),
    }).then((r) => r.json());
    assert.ok(res.findings.some((f) => f.rule === 'low-contrast'));
    assert.match(res.markdown, /Design audit/);
    const page = await fetch(`http://127.0.0.1:${port}/`).then((r) => r.text());
    assert.match(page, /DS-7/);
  } finally {
    server.close();
  }
});
test('parseColor handles percentage channels and alpha', () => {
  assert.deepStrictEqual(parseColor('rgb(100% 0% 0%)'), { r: 255, g: 0, b: 0 });
  assert.deepStrictEqual(parseColor('rgb(0 0 0 / 50%)'), { r: 0, g: 0, b: 0, a: 0.5 });
  assert.strictEqual(parseColor('#00000080').a, 128 / 255);
});
test('contrastRatio composites translucent text over its background', () => {
  // 50% black on white paints as mid-gray, far below opaque black's 21:1.
  const ratio = contrastRatio('rgba(0, 0, 0, 0.5)', '#ffffff');
  assert.ok(ratio > 3 && ratio < 4.5, `expected ~3.9, got ${ratio}`);
  const r = auditText('.note { color: rgba(0,0,0,0.5); background-color: #ffffff; }');
  assert.ok(ids(r).includes('low-contrast'));
});
test('wrapped labels and decorative images are not false positives', () => {
  const r = auditText(
    '<html lang="en"><head><meta name="viewport" content="width=device-width"></head><body>' +
    '<label>Email <input type="email"></label>' +
    '<img src="divider.png" role="presentation">' +
    '<img src="texture.png" aria-hidden="true">' +
    '</body></html>');
  assert.ok(!ids(r).includes('input-label'));
  assert.ok(!ids(r).includes('img-alt'));
  const bare = auditText('<html lang="en"><body><label>Email</label><input type="email"></body></html>');
  assert.ok(ids(bare).includes('input-label'));
});
