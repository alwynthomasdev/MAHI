import { execFileSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeTmpDir } from '../helpers/tmp';

/**
 * Runs the real bundled extension server (dist-electron/mcp/server.js) the way
 * Claude Desktop does: `node server.js --config=<MAHI config.json>` over stdio.
 */
const SERVER = path.resolve('dist-electron/mcp/server.js');

let dir: string;
let cleanup: () => Promise<void>;
let client: Client;
let config: string;

const writeConfig = (dataDir: string) => fs.writeFile(config, JSON.stringify({ dataDir }));
const taskFiles = async (dataDir: string) => fs.readdir(path.join(dataDir, 'tasks'));

beforeAll(async () => {
  execFileSync(process.execPath, ['scripts/build-mcp.mjs']);
  ({ dir, cleanup } = await makeTmpDir());
  config = path.join(dir, 'config.json');
  await writeConfig(path.join(dir, 'a'));
  client = new Client({ name: 'claude-desktop-sim', version: '1.0.0' });
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [SERVER, `--config=${config}`] }),
  );
}, 60_000);

afterAll(async () => {
  await client?.close();
  await cleanup?.();
});

describe('bundled extension server', () => {
  it('serves the six task tools', async () => {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(6);
  });

  it('writes to the data folder named in MAHI’s config, following changes', async () => {
    await client.callTool({ name: 'create_task', arguments: { title: 'In A' } });
    expect(await taskFiles(path.join(dir, 'a'))).toHaveLength(1);

    await writeConfig(path.join(dir, 'b'));
    await client.callTool({ name: 'create_task', arguments: { title: 'In B' } });
    expect(await taskFiles(path.join(dir, 'b'))).toHaveLength(1);
    expect(await taskFiles(path.join(dir, 'a'))).toHaveLength(1);
  });
});
