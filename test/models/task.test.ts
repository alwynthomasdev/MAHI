import { describe, expect, it } from 'vitest';
import {
  FALLBACK_CREATED,
  applyPatch,
  createTask,
  normalizeLabels,
  normalizeLinks,
  normalizeTask,
} from '@models/Task';

const NOW = new Date(2026, 8, 27, 10, 0, 0); // 27 Sep 2026, local

describe('createTask', () => {
  it('applies defaults: Medium, Scheduled, due today', () => {
    const t = createTask({ title: '  Buy milk ' }, 'abc', NOW);
    expect(t).toMatchObject({
      id: 'abc',
      title: 'Buy milk',
      description: '',
      priority: 'Medium',
      status: 'Scheduled',
      effort: 'None',
      due: '2026-09-27',
      labels: [],
    });
    expect(t.created).toBe(t.updated);
  });

  it('keeps a valid effort', () => {
    expect(createTask({ title: 'A', effort: 'Hard' }, 'a', NOW).effort).toBe('Hard');
  });

  it('requires a title', () => {
    expect(() => createTask({ title: '   ' }, 'x', NOW)).toThrow(/Title is required/);
  });
});

describe('applyPatch', () => {
  const base = createTask({ title: 'A' }, 'a', NOW);

  it('validates enums and dates', () => {
    expect(() => applyPatch(base, { priority: 'Urgent' as never })).toThrow(/priority/);
    expect(() => applyPatch(base, { status: 'Nope' as never })).toThrow(/status/);
    expect(() => applyPatch(base, { effort: 'Huge' as never })).toThrow(/effort/);
    expect(() => applyPatch(base, { due: '2026-02-30' })).toThrow(/due/);
  });

  it('sets effort', () => {
    expect(applyPatch(base, { effort: 'Moderate' }).effort).toBe('Moderate');
  });

  it('stamps updated and normalizes labels', () => {
    const later = new Date(2026, 8, 28);
    const t = applyPatch(base, { labels: [' work', 'Work', 'home', ''] }, later);
    expect(t.labels).toEqual(['work', 'home']);
    expect(t.updated).toBe(later.toISOString());
    expect(t.created).toBe(base.created);
  });

  it('never changes created, even when a patch smuggles one in', () => {
    const patch = { title: 'B', created: '2000-01-01T00:00:00.000Z' } as never;
    expect(applyPatch(base, patch, new Date(2026, 8, 28)).created).toBe(base.created);
  });
});

describe('Backlog status', () => {
  it('is accepted on create, patch and read', () => {
    expect(createTask({ title: 'A', status: 'Backlog' }, 'a', NOW).status).toBe('Backlog');
    const base = createTask({ title: 'A' }, 'a', NOW);
    expect(applyPatch(base, { status: 'Backlog' }, NOW).status).toBe('Backlog');
    expect(normalizeTask({ title: 'A', status: 'Backlog' }, 'a', NOW).status).toBe('Backlog');
  });
});

describe('normalizeTask', () => {
  it('falls back to defaults on bad values', () => {
    const t = normalizeTask(
      { title: 'X', priority: 'bogus', status: 7, effort: 3, due: 'soon' },
      'fb',
      NOW,
    );
    expect(t).toMatchObject({
      id: 'fb',
      priority: 'Medium',
      status: 'Scheduled',
      effort: 'None',
      due: '2026-09-27',
    });
  });

  it('gives tasks saved before effort existed no effort', () => {
    expect(normalizeTask({ title: 'Old' }, 'fb', NOW).effort).toBe('None');
    expect(normalizeTask({ title: 'New', effort: 'Easy' }, 'fb', NOW).effort).toBe('Easy');
  });

  it('keeps a valid id and deletedAt', () => {
    const t = normalizeTask({ id: 'keep', title: 'X', deletedAt: NOW.toISOString() }, 'fb', NOW);
    expect(t.id).toBe('keep');
    expect(t.deletedAt).toBe(NOW.toISOString());
  });

  it('keeps created; a missing or bad one becomes 1 Oct 2026', () => {
    const stamp = '2026-01-02T03:04:05.000Z';
    expect(FALLBACK_CREATED).toBe(new Date(2026, 9, 1).toISOString());
    expect(normalizeTask({ title: 'X', created: stamp }, 'fb', NOW).created).toBe(stamp);
    expect(normalizeTask({ title: 'X' }, 'fb', NOW).created).toBe(FALLBACK_CREATED);
    expect(normalizeTask({ title: 'X', updated: stamp }, 'fb', NOW).created).toBe(FALLBACK_CREATED);
    expect(normalizeTask({ title: 'X', created: 'nope' }, 'fb', NOW).created).toBe(
      FALLBACK_CREATED,
    );
  });

  it('rejects entries without a title', () => {
    expect(() => normalizeTask({ priority: 'High' }, 'x')).toThrow();
    expect(() => normalizeTask(null, 'x')).toThrow();
  });
});

describe('normalizeLabels', () => {
  it('ignores non-strings', () => {
    expect(normalizeLabels(['a', 1, null, 'A', 'b'])).toEqual(['a', 'b']);
    expect(normalizeLabels('a')).toEqual([]);
  });
});

describe('links', () => {
  it('keeps http(s) links, defaults the label, de-dupes by URL', () => {
    expect(
      normalizeLinks([
        { label: ' PROJ-1 ', url: 'https://jira.example.com/browse/PROJ-1' },
        { url: 'http://example.com/a' },
        { label: 'dupe', url: 'https://jira.example.com/browse/PROJ-1' },
        { label: 'bad', url: 'javascript:alert(1)' },
        { label: 'no url' },
        'junk',
      ]),
    ).toEqual([
      { label: 'PROJ-1', url: 'https://jira.example.com/browse/PROJ-1' },
      { label: 'http://example.com/a', url: 'http://example.com/a' },
    ]);
    expect(normalizeLinks(undefined)).toEqual([]);
  });

  it('flows through create, patch and normalize', () => {
    const link = { label: 'PROJ-2', url: 'https://jira.example.com/browse/PROJ-2' };
    const t = createTask({ title: 'A', links: [link] }, 'a', NOW);
    expect(t.links).toEqual([link]);
    expect(applyPatch(t, { links: [] }, NOW).links).toEqual([]);
    expect(applyPatch(t, { title: 'B' }, NOW).links).toEqual([link]);
    expect(normalizeTask({ title: 'Old file' }, 'x', NOW).links).toEqual([]);
    expect(normalizeTask({ title: 'X', links: [link] }, 'x', NOW).links).toEqual([link]);
  });
});
