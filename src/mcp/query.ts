import { DEFAULT_SORT, isTodayTask, matchesFilter, sortTasks, type TaskSort } from '@models/Filter';
import type { Priority, Status, Task } from '@models/Task';

/** What `list_tasks` / `search_tasks` accept. Every field is optional and ANDed. */
export interface TaskQuery {
  /** Case-insensitive substring over title, description, labels and links. */
  text?: string;
  /** Any of these. When omitted, everything except Archive. */
  statuses?: Status[];
  priorities?: Priority[];
  /** Task must carry at least one of these (case-insensitive). */
  labels?: string[];
  /** Inclusive `YYYY-MM-DD` bounds on the due date. */
  dueFrom?: string;
  dueTo?: string;
  /** Only what the Today view shows: due today or earlier and still open. */
  todayOnly?: boolean;
  sort?: TaskSort;
  limit?: number;
}

function matchesText(task: Task, text: string): boolean {
  const q = text.toLowerCase();
  return (
    task.title.toLowerCase().includes(q) ||
    task.description.toLowerCase().includes(q) ||
    task.labels.some((l) => l.toLowerCase().includes(q)) ||
    task.links.some((l) => l.label.toLowerCase().includes(q) || l.url.toLowerCase().includes(q))
  );
}

/** Filter, sort and cap `tasks`. `today` is the local `YYYY-MM-DD` date. */
export function queryTasks(tasks: Task[], query: TaskQuery, today: string): Task[] {
  const text = query.text?.trim();
  const hits = tasks.filter((t) => {
    if (!query.statuses?.length && t.status === 'Archive') return false;
    if (
      !matchesFilter(t, {
        statuses: query.statuses,
        priorities: query.priorities,
        labels: query.labels,
      })
    ) {
      return false;
    }
    if (text && !matchesText(t, text)) return false;
    if (query.dueFrom && t.due < query.dueFrom) return false;
    if (query.dueTo && t.due > query.dueTo) return false;
    if (query.todayOnly && !isTodayTask(t, today)) return false;
    return true;
  });
  const sorted = sortTasks(hits, query.sort ?? DEFAULT_SORT);
  return query.limit ? sorted.slice(0, query.limit) : sorted;
}
