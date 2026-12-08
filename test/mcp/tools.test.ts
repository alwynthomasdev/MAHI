import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppContext } from '@core/AppContext';
import { createMcpServer } from '@mcp/server';
import { makeTmpDir } from '../helpers/tmp';

let dir: string;
let cleanup: () => Promise<void>;
let ctx: AppContext;
let client: Client;
let onChange: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  ({ dir, cleanup } = await makeTmpDir());
  ctx = await AppContext.open(dir);
  onChange = vi.fn();
  const server = createMcpServer({ getContext: () => ctx, onChange });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(clientSide);
});
afterEach(async () => {
  await client.close();
  await cleanup();
});

/** Call a tool and parse its JSON text result. */
async function callTool(name: string, args: Record<string, unknown> = {}) {
  const res = (await client.callTool({ name, arguments: args })) as {
    isError?: boolean;
    content: { type: string; text: string }[];
  };
  const text = res.content[0]?.text ?? '';
  return { isError: !!res.isError, text, data: res.isError ? undefined : JSON.parse(text) };
}

describe('MCP task tools', () => {
  it('exposes the six task tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'create_task',
      'delete_task',
      'get_task',
      'list_tasks',
      'search_tasks',
      'update_task',
    ]);
  });

  it('creates, reads, searches, updates and deletes a task', async () => {
    const created = await callTool('create_task', {
      title: 'Renew passport',
      description: 'Photos from the post office',
      labels: ['admin'],
      due: '2030-01-15',
    });
    expect(created.data).toMatchObject({
      title: 'Renew passport',
      status: 'Scheduled',
      priority: 'Medium',
    });
    const id = created.data.id as string;
    expect(onChange).toHaveBeenCalledTimes(1);

    const got = await callTool('get_task', { id });
    expect(got.data.description).toBe('Photos from the post office');

    const found = await callTool('search_tasks', { query: 'post office' });
    expect(found.data.count).toBe(1);
    expect(found.data.tasks[0]).toMatchObject({ id, title: 'Renew passport' });
    expect(found.data.tasks[0].description).toBeUndefined();

    const listed = await callTool('list_tasks', { labels: ['ADMIN'] });
    expect(listed.data.count).toBe(1);
    expect(listed.data.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const updated = await callTool('update_task', { id, status: 'WIP', priority: 'High' });
    expect(updated.data).toMatchObject({
      id,
      status: 'WIP',
      priority: 'High',
      title: 'Renew passport',
    });

    const deleted = await callTool('delete_task', { id });
    expect(deleted.isError).toBe(false);
    expect(await ctx.tasks.list()).toHaveLength(0);
    await expect(fs.access(path.join(dir, '.recyclebin', `${id}.json`))).resolves.toBeUndefined();

    // create, update, delete — reads never broadcast.
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('records links (e.g. a Jira ticket) and finds tasks by them', async () => {
    const { data: task } = await callTool('create_task', { title: 'Fix login bug' });
    const jira = { label: 'WEB-42', url: 'https://acme.atlassian.net/browse/WEB-42' };
    const { data: updated } = await callTool('update_task', { id: task.id, links: [jira] });
    expect(updated.links).toEqual([jira]);

    const found = await callTool('search_tasks', { query: 'web-42' });
    expect(found.data.tasks.map((t: { id: string }) => t.id)).toEqual([task.id]);
    expect(found.data.tasks[0].links).toEqual([jira]);

    const bad = await callTool('update_task', { id: task.id, links: [{ url: 'not a url' }] });
    expect(bad.isError).toBe(true);
  });

  it('reports errors as tool errors, without broadcasting', async () => {
    const missing = await callTool('get_task', { id: 'nope' });
    expect(missing.isError).toBe(true);
    expect(missing.text).toMatch(/not found/);

    const badPath = await callTool('update_task', { id: '../escape', title: 'x' });
    expect(badPath.isError).toBe(true);

    const badStatus = await callTool('create_task', { title: 'x', status: 'Someday' });
    expect(badStatus.isError).toBe(true);

    expect(onChange).not.toHaveBeenCalled();
    expect(await ctx.tasks.list()).toHaveLength(0);
  });
});
