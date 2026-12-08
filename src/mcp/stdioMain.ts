import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { AppContext } from '@core/AppContext';
import { createMcpServer } from './server';

/**
 * The Claude Desktop extension's server (`server/index.js` inside MAHI.mcpb;
 * entry `extensionMain.ts`, bundled by scripts/build-mcp.mjs). Claude Desktop
 * runs it with its own Node as `index.js --config=<MAHI config.json>`. It works on the task
 * files directly, so MAHI need not be open; MAHI's folder watcher picks up the
 * changes. Plain Node: never import `electron` here.
 */

declare const __MAHI_VERSION__: string;

export function defaultDataDir(): string {
  return path.join(os.homedir(), 'MAHI');
}

/** The data folder MAHI is set to use, read fresh so a change in Settings applies at once. */
export async function readDataDir(configFile: string | undefined): Promise<string> {
  if (!configFile) return defaultDataDir();
  try {
    const cfg = JSON.parse(await fs.readFile(configFile, 'utf8')) as { dataDir?: unknown };
    return typeof cfg.dataDir === 'string' && cfg.dataDir ? cfg.dataDir : defaultDataDir();
  } catch {
    return defaultDataDir();
  }
}

export function configArg(argv: string[]): string | undefined {
  return argv.find((a) => a.startsWith('--config='))?.slice('--config='.length) || undefined;
}

/** An AppContext for the current data folder, rebuilt only when the folder changes. */
export function fileContext(configFile: string | undefined): () => Promise<AppContext> {
  let cached: { dir: string; ctx: AppContext } | null = null;
  return async () => {
    const dir = await readDataDir(configFile);
    if (cached?.dir !== dir) cached = { dir, ctx: await AppContext.open(dir) };
    return cached.ctx;
  };
}

/** Serve MAHI's tools over stdio. Started by `extensionMain.ts`. */
export async function startStdioServer(argv: string[] = process.argv): Promise<void> {
  const configFile = configArg(argv);
  const version = typeof __MAHI_VERSION__ === 'string' ? __MAHI_VERSION__ : '0.0.0';
  // stderr ends up in Claude Desktop's mcp-server-MAHI.log.
  console.error(
    `[mahi] MCP server v${version} starting; data folder ${await readDataDir(configFile)}`,
  );
  const server = createMcpServer(
    { getContext: fileContext(configFile), onChange: () => {} },
    version,
  );
  await server.connect(new StdioServerTransport());
}
