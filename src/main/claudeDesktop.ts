import { promises as fs } from 'node:fs';
import path from 'node:path';
import { app, shell } from 'electron';
import { buildExtension } from '@mcp/extension';
import { configPath } from './config';

/**
 * "Add to Claude Desktop": build MAHI.mcpb for this install and open it, so
 * Claude Desktop shows its Install dialog. The server comes from
 * dist-electron/mcp/server.js (scripts/build-mcp.mjs; inside app.asar when packaged).
 */
export async function installClaudeExtension(): Promise<void> {
  const serverFile = path.join(__dirname, '../mcp/server.js');
  const iconFile = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(__dirname, '../../build/icon.png');

  let serverJs: Buffer;
  try {
    serverJs = await fs.readFile(serverFile);
  } catch {
    throw new Error('The Claude extension has not been built. Run `npm run build:mcp`.');
  }
  const bundle = buildExtension({
    serverJs,
    icon: await fs.readFile(iconFile),
    configPath: configPath(),
    version: app.getVersion(),
  });

  const out = path.join(app.getPath('userData'), 'MAHI.mcpb');
  await fs.writeFile(out, bundle);
  const error = await shell.openPath(out);
  if (error) {
    shell.showItemInFolder(out);
    throw new Error(
      `Could not open the extension (${error}). Is Claude Desktop installed? ` +
        'You can also drag MAHI.mcpb from the folder just opened into Claude Desktop → Settings → Extensions.',
    );
  }
}
