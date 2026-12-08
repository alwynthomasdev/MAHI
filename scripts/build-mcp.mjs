// Bundle the Claude Desktop extension's MCP server (src/mcp/extensionMain.ts) into
// one self-contained CommonJS file. MAHI zips it into MAHI.mcpb on demand
// (src/main/claudeDesktop.ts); Claude Desktop runs it with its own Node, so
// every dependency is inlined and `electron` must never be imported.
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

await build({
  entryPoints: ['src/mcp/extensionMain.ts'],
  outfile: 'dist-electron/mcp/server.js',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  minify: true,
  tsconfig: 'tsconfig.node.json',
  define: { __MAHI_VERSION__: JSON.stringify(version) },
  external: ['electron'],
  logLevel: 'warning',
});
