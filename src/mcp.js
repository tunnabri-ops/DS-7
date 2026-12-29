'use strict';
// Minimal MCP stdio server (JSON-RPC 2.0, newline-delimited).
const readline = require('readline');
const { auditText, reportMarkdown, contrastRatio, RULES } = require('./audit');

const TOOLS = [
  {
    name: 'audit_design',
    description: 'Run the deterministic DS-7 design audit on HTML or CSS text. Returns score, grade and findings ranked P0 (blocking) to P3 (polish), each with a fix.',
    inputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string', description: 'HTML or CSS source text' },
        name: { type: 'string', description: 'Optional label for the source' },
      },
      required: ['source'],
    },
  },
  {
    name: 'contrast_ratio',
    description: 'WCAG contrast ratio between two colours (hex, rgb(), hsl() or a named colour).',
    inputSchema: {
      type: 'object',
      properties: { foreground: { type: 'string' }, background: { type: 'string' } },
      required: ['foreground', 'background'],
    },
  },
  {
    name: 'list_rules',
    description: 'List every deterministic rule DS-7 checks, with severity and category.',
    inputSchema: { type: 'object', properties: {} },
  },
];

function callTool(name, args = {}) {
  if (name === 'audit_design') {
    if (typeof args.source !== 'string' || !args.source.trim()) throw new Error('source is required');
    const result = auditText(args.source, { name: args.name || null });
    return reportMarkdown(result) + '\n```json\n' + JSON.stringify(result, null, 2) + '\n```';
  }
  if (name === 'contrast_ratio') {
    const ratio = contrastRatio(args.foreground, args.background);
    if (ratio === null) throw new Error('could not parse one of the colours');
    return `${args.foreground} on ${args.background}: ${ratio}:1 ` +
      `(AA normal text needs 4.5:1, large text 3:1)`;
  }
  if (name === 'list_rules') {
    return RULES.map((r) => `${r.severity} ${r.id} [${r.category}] ${r.title}`).join('\n');
  }
  throw new Error(`unknown tool: ${name}`);
}

function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return { jsonrpc: '2.0', id, result: {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'ds7', version: '1.0.0' },
    } };
  }
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
  if (method === 'tools/call') {
    try {
      const text = callTool(params.name, params.arguments);
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } };
    } catch (err) {
      return { jsonrpc: '2.0', id, result: {
        content: [{ type: 'text', text: String(err.message || err) }], isError: true,
      } };
    }
  }
  if (id === undefined) return null; // notification
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } };
}

if (require.main === module) {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    const out = handle(msg);
    if (out) process.stdout.write(JSON.stringify(out) + '\n');
  });
}

module.exports = { handle, TOOLS };
