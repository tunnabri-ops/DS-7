'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { auditText, reportMarkdown, RULES } = require('./audit');

const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function createServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST' && url.pathname === '/api/audit') {
      let data = '';
      req.on('data', (c) => { data += c; if (data.length > 2_000_000) req.destroy(); });
      req.on('end', () => {
        try {
          const { source, name } = JSON.parse(data || '{}');
          if (typeof source !== 'string' || !source.trim()) {
            return sendJson(res, 400, { error: 'source (HTML or CSS text) is required' });
          }
          const result = auditText(source, { name: name || 'pasted source' });
          sendJson(res, 200, { ...result, markdown: reportMarkdown(result) });
        } catch (err) {
          sendJson(res, 400, { error: String(err.message || err) });
        }
      });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/rules') {
      return sendJson(res, 200, { rules: RULES });
    }
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, tool: 'DS-7' });
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const full = path.join(PUBLIC, path.basename(file));
    if (fs.existsSync(full) && TYPES[path.extname(full)]) {
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] });
      return res.end(fs.readFileSync(full));
    }
    sendJson(res, 404, { error: 'not found' });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4177);
  createServer().listen(port, '127.0.0.1', () => {
    console.log(`DS-7 studio at http://127.0.0.1:${port}`);
  });
}

module.exports = { createServer };
