#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const { auditText, reportMarkdown, contrastRatio, RULES } = require('../src/audit');

const HELP = `DS-7 — deterministic design audit for HTML/CSS. No model, no API key.

Usage:
  ds7 audit <file|dir> [...] [--format text|json|md] [--min-score N]
  ds7 contrast <foreground> <background>
  ds7 rules
  ds7 serve [--port N]
  ds7 mcp

audit exits 1 when a score is below --min-score (default: never fails),
so it can gate CI. Directories are scanned for .html/.htm/.css files.
`;

function collect(target, out) {
  const stat = fs.statSync(target);
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(target).sort()) {
      if (entry === 'node_modules' || entry.startsWith('.')) continue;
      collect(path.join(target, entry), out);
    }
  } else if (/\.(html?|css)$/i.test(target)) {
    out.push(target);
  }
  return out;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(HELP); return 0; }

  if (cmd === 'rules') {
    for (const r of RULES) console.log(`${r.severity}  ${r.id.padEnd(24)} [${r.category}] ${r.title}`);
    return 0;
  }
  if (cmd === 'contrast') {
    const ratio = contrastRatio(rest[0], rest[1]);
    if (ratio === null) { console.error('Could not parse one of the colours.'); return 2; }
    console.log(`${rest[0]} on ${rest[1]}: ${ratio}:1 ` +
      `(AA normal ${ratio >= 4.5 ? 'pass' : 'FAIL'}, AA large ${ratio >= 3 ? 'pass' : 'FAIL'})`);
    return ratio >= 4.5 ? 0 : 1;
  }
  if (cmd === 'serve') {
    const i = rest.indexOf('--port');
    if (i >= 0) process.env.PORT = rest[i + 1];
    require('../src/server');
    // server.js only listens when run directly; start it here instead.
    const { createServer } = require('../src/server');
    const port = Number(process.env.PORT || 4177);
    createServer().listen(port, '127.0.0.1', () =>
      console.log(`DS-7 studio at http://127.0.0.1:${port}`));
    return 0;
  }
  if (cmd === 'mcp') {
    require('../src/mcp');
    const readline = require('readline');
    const { handle } = require('../src/mcp');
    const rl = readline.createInterface({ input: process.stdin });
    rl.on('line', (line) => {
      if (!line.trim()) return;
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      const out = handle(msg);
      if (out) process.stdout.write(JSON.stringify(out) + '\n');
    });
    return 0;
  }
  if (cmd === 'audit') {
    let format = 'text';
    let minScore = null;
    const targets = [];
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === '--format') format = rest[++i];
      else if (rest[i] === '--min-score') minScore = Number(rest[++i]);
      else targets.push(rest[i]);
    }
    if (!targets.length) { console.error('audit needs at least one file or directory.'); return 2; }
    const files = targets.flatMap((t) => collect(t, []));
    if (!files.length) { console.error('No .html/.css files found.'); return 2; }
    const results = files.map((f) =>
      auditText(fs.readFileSync(f, 'utf8'), { name: f }));
    if (format === 'json') {
      console.log(JSON.stringify(results, null, 2));
    } else if (format === 'md') {
      console.log(results.map(reportMarkdown).join('\n'));
    } else {
      for (const r of results) {
        console.log(`\n${r.source} — score ${r.score}/100 (${r.grade}) ` +
          `P0 ${r.bySeverity.P0} P1 ${r.bySeverity.P1} P2 ${r.bySeverity.P2} P3 ${r.bySeverity.P3}`);
        for (const f of r.findings) {
          console.log(`  ${f.severity} ${f.rule}${f.line ? ` (line ${f.line})` : ''}: ${f.message}`);
          if (f.fix) console.log(`      fix: ${f.fix}`);
        }
        if (!r.findings.length) console.log('  no findings');
      }
    }
    if (minScore !== null && results.some((r) => r.score < minScore)) return 1;
    return 0;
  }
  console.error(`Unknown command: ${cmd}\n\n${HELP}`);
  return 2;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { main };
