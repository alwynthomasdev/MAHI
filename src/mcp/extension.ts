import { strToU8, zipSync } from 'fflate';

/**
 * Builds MAHI.mcpb, a Claude Desktop Extension (https://github.com/modelcontextprotocol/mcpb):
 * a zip with `manifest.json`, the bundled server and an icon. Opening it in
 * Claude Desktop shows an Install dialog; Desktop then runs the server with
 * its own Node. The MAHI config path is baked into the args so the server
 * always follows MAHI's current data folder.
 */

export const EXTENSION_TOOLS = [
  { name: 'list_tasks', description: 'List tasks, filtered and sorted.' },
  { name: 'search_tasks', description: 'Search title, description, labels and links.' },
  { name: 'get_task', description: 'Read one task in full.' },
  { name: 'create_task', description: 'Create a task.' },
  { name: 'update_task', description: 'Edit a task, including its links.' },
  { name: 'delete_task', description: 'Move a task to the Recycle Bin.' },
];

export interface ExtensionInput {
  /** Contents of dist-electron/mcp/server.js. */
  serverJs: Uint8Array;
  /** PNG icon. */
  icon: Uint8Array;
  /** Absolute path to MAHI's config.json. */
  configPath: string;
  /** MAHI's version, used as the extension version. */
  version: string;
}

export function buildManifest(configPath: string, version: string) {
  return {
    manifest_version: '0.3',
    name: 'mahi',
    display_name: 'MAHI',
    version,
    description: 'Your MAHI tasks: list, search, read, create, edit and delete.',
    long_description:
      'Lets Claude work with the tasks in your local MAHI task tracker, even when MAHI is ' +
      'closed. Tasks can carry links to related items elsewhere, such as Jira tickets.',
    author: { name: 'Alwyn Thomas' },
    repository: { type: 'git', url: 'https://github.com/alwynthomasdev/MAHI.git' },
    icon: 'icon.png',
    server: {
      type: 'node',
      entry_point: 'server/index.js',
      mcp_config: {
        command: 'node',
        args: ['${__dirname}/server/index.js', `--config=${configPath}`],
        env: {},
      },
    },
    tools: EXTENSION_TOOLS,
    compatibility: { platforms: ['win32', 'darwin', 'linux'], runtimes: { node: '>=18.0.0' } },
  };
}

export function buildExtension({
  serverJs,
  icon,
  configPath,
  version,
}: ExtensionInput): Uint8Array {
  const manifest = JSON.stringify(buildManifest(configPath, version), null, 2);
  return zipSync({
    'manifest.json': strToU8(manifest),
    'server/index.js': serverJs,
    'icon.png': [icon, { level: 0 }],
  });
}
