import { describe, expect, it } from 'vitest';
import { createTask, type Task } from '@models/Task';
import { queryTasks } from '@mcp/query';

function task(id: string, over: Partial<Task>): Task {
  return { ...createTask({ title: id }, id, new Date(2026, 0, 1)), ...over };
}

const today = '2026-09-27';
const tasks = [
  task('alpha', { priority: 'Low', due: '2026-09-30', labels: ['work'] }),
  task('bravo', {
    priority: 'Highest',
    due: '2026-09-25',
    status: 'WIP',
    description: 'Quarterly REPORT',
  }),
  task('charlie', { priority: 'Medium', due: '2026-09-27', status: 'Done', labels: ['Reporting'] }),
  task('delta', { priority: 'High', due: '2026-09-27', status: 'Archive', labels: ['work'] }),
  task('echo', { due: '2026-09-20', status: 'Backlog' }),
];
const ids = (r: Task[]) => r.map((t) => t.id);

describe('queryTasks', () => {
  it('leaves out Archive unless asked for', () => {
    expect(ids(queryTasks(tasks, {}, today))).not.toContain('delta');
    expect(ids(queryTasks(tasks, { statuses: ['Archive'] }, today))).toEqual(['delta']);
  });

  it('matches text across title, description and labels', () => {
    expect(ids(queryTasks(tasks, { text: 'report' }, today))).toEqual(['bravo', 'charlie']);
    expect(ids(queryTasks(tasks, { text: 'ALPH' }, today))).toEqual(['alpha']);
  });

  it('applies an inclusive due range', () => {
    const r = queryTasks(tasks, { dueFrom: '2026-09-25', dueTo: '2026-09-27' }, today);
    expect(ids(r)).toEqual(['bravo', 'charlie']);
  });

  it('ANDs status, priority and label filters', () => {
    expect(
      ids(queryTasks(tasks, { labels: ['WORK'], priorities: ['Low', 'High'] }, today)),
    ).toEqual(['alpha']);
  });

  it('todayOnly matches the Today view', () => {
    expect(ids(queryTasks(tasks, { todayOnly: true }, today))).toEqual(['bravo']);
  });

  it('sorts and limits', () => {
    // Medium ties break on due date: echo (09-20) before charlie (09-27).
    const r = queryTasks(tasks, { sort: { key: 'priority', dir: 'desc' }, limit: 2 }, today);
    expect(ids(r)).toEqual(['bravo', 'echo']);
  });
});
