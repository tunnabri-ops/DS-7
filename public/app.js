'use strict';
const sourceEl = document.getElementById('source');
const scoreEl = document.getElementById('score');
const resultsEl = document.getElementById('results');

const SAMPLE = `<!DOCTYPE html>
<html>
<head><style>
  body { font-family: Inter, sans-serif; line-height: 1.1; }
  .hero { background: linear-gradient(135deg, #7c3aed, #2563eb); color: #9ca3af; height: 100vh; }
  .card { padding: 4px 6px; width: 900px; transition: all .3s; }
  .note { font-size: 10px; color: #aaaaaa; background-color: #ffffff; }
</style></head>
<body><div class="hero"><h1>Unlock Synergy</h1><h3>Seamless</h3>
<div class="card"><div class="card"><img src="x.png">
<p class="note">tiny</p><div onclick="go()">Start</div>
<input type="email" placeholder="Email"></div></div></div></body></html>`;

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

async function audit() {
  const source = sourceEl.value.trim();
  if (!source) { scoreEl.textContent = 'Paste some HTML or CSS first.'; return; }
  scoreEl.textContent = 'Auditing…';
  const res = await fetch('/api/audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source, name: 'studio' }),
  });
  const data = await res.json();
  if (!res.ok) { scoreEl.textContent = data.error || 'Audit failed.'; return; }
  scoreEl.textContent = `Score ${data.score}/100 (${data.grade}) — ` +
    `P0 ${data.bySeverity.P0} · P1 ${data.bySeverity.P1} · P2 ${data.bySeverity.P2} · P3 ${data.bySeverity.P3}`;
  resultsEl.replaceChildren();
  if (data.palette.length) {
    const wrap = el('div', null, 'swatches');
    for (const p of data.palette.slice(0, 12)) {
      const s = el('div', null, 'swatch');
      s.style.background = p.hex;
      s.title = `${p.hex} ×${p.count}`;
      wrap.appendChild(s);
    }
    resultsEl.appendChild(wrap);
  }
  if (!data.findings.length) {
    resultsEl.appendChild(el('p', 'No findings. Ship it.'));
    return;
  }
  for (const f of data.findings) {
    const box = el('div', null, 'finding');
    box.appendChild(el('span', `${f.severity} ${f.rule}${f.line ? ` · line ${f.line}` : ''}  `, 'sev'));
    box.appendChild(el('span', f.message));
    if (f.fix) box.appendChild(el('div', `Fix: ${f.fix}`, 'fix'));
    resultsEl.appendChild(box);
  }
}

document.getElementById('audit').addEventListener('click', audit);
document.getElementById('sample').addEventListener('click', () => {
  sourceEl.value = SAMPLE;
  audit();
});
