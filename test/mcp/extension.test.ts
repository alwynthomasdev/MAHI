import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildExtension } from '@mcp/extension';

describe('buildExtension', () => {
  const configPath = 'C:\\Users\\someone\\AppData\\Roaming\\MAHI\\config.json';
  const zip = buildExtension({
    serverJs: new TextEncoder().encode('// server'),
    icon: new Uint8Array([137, 80, 78, 71]),
    configPath,
    version: '1.8.0',
  });
  const files = unzipSync(zip);

  it('is a zip with manifest, server and icon at the expected paths', () => {
    expect(Object.keys(files).sort()).toEqual(['icon.png', 'manifest.json', 'server/index.js']);
    expect(strFromU8(files['server/index.js'])).toBe('// server');
  });

  it('writes a valid node manifest that passes MAHI’s config path', () => {
    const m = JSON.parse(strFromU8(files['manifest.json']));
    expect(m).toMatchObject({
      manifest_version: '0.3',
      name: 'mahi',
      display_name: 'MAHI',
      version: '1.8.0',
      author: { name: expect.any(String) },
      icon: 'icon.png',
      server: {
        type: 'node',
        entry_point: 'server/index.js',
        mcp_config: {
          command: 'node',
          args: ['${__dirname}/server/index.js', `--config=${configPath}`],
        },
      },
    });
    expect(m.tools.map((t: { name: string }) => t.name)).toContain('update_task');
  });
});
