import { isDateString, todayDate } from '@shared/dates';

export const PRIORITIES = ['Lowest', 'Low', 'Medium', 'High', 'Highest'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const STATUSES = ['Backlog', 'Scheduled', 'WIP', 'On Hold', 'Done', 'Archive'] as const;
export type Status = (typeof STATUSES)[number];

export const EFFORTS = ['None', 'Easy', 'Moderate', 'Hard'] as const;
export type Effort = (typeof EFFORTS)[number];

export const DEFAULT_PRIORITY: Priority = 'Medium';
export const DEFAULT_STATUS: Status = 'Scheduled';
export const DEFAULT_EFFORT: Effort = 'None';

export const PRIORITY_RANK: Record<Priority, number> = {
  Lowest: 0,
  Low: 1,
  Medium: 2,
  High: 3,
  Highest: 4,
};

/** What each effort level adds to its day's load (see `Effort.ts`). */
export const EFFORT_POINTS: Record<Effort, number> = {
  None: 0,
  Easy: 1,
  Moderate: 2,
  Hard: 3,
};

/** A related item elsewhere, e.g. a Jira ticket: `{ label: 'PROJ-123', url }`. */
export interface TaskLink {
  label: string;
  /** Always http(s). */
  url: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: Status;
  effort: Effort;
  /** Local calendar date, `YYYY-MM-DD`. */
  due: string;
  labels: string[];
  links: TaskLink[];
  /** ISO timestamps. `created` is set once and never changes. */
  created: string;
  updated: string;
  /** Set only while the task sits in the recycle bin. */
  deletedAt?: string;
}

export interface NewTaskInput {
  title: string;
  description?: string;
  priority?: Priority;
  status?: Status;
  effort?: Effort;
  due?: string;
  labels?: string[];
  links?: Partial<TaskLink>[];
}

export type TaskPatch = Partial<
  Omit<Task, 'id' | 'created' | 'updated' | 'deletedAt' | 'links'>
> & {
  /** Replaces the whole list; normalized like on create. */
  links?: Partial<TaskLink>[];
};

export function isPriority(v: unknown): v is Priority {
  return typeof v === 'string' && (PRIORITIES as readonly string[]).includes(v);
}

export function isStatus(v: unknown): v is Status {
  return typeof v === 'string' && (STATUSES as readonly string[]).includes(v);
}

export function isEffort(v: unknown): v is Effort {
  return typeof v === 'string' && (EFFORTS as readonly string[]).includes(v);
}

/** Trim, drop empties, de-duplicate case-insensitively (first spelling wins). */
export function normalizeLabels(labels: unknown): string[] {
  if (!Array.isArray(labels)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of labels) {
    if (typeof raw !== 'string') continue;
    const l = raw.trim();
    if (!l || seen.has(l.toLowerCase())) continue;
    seen.add(l.toLowerCase());
    out.push(l);
  }
  return out;
}

function httpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** Keep http(s) links only; label defaults to the URL; one entry per URL (first wins). */
export function normalizeLinks(links: unknown): TaskLink[] {
  if (!Array.isArray(links)) return [];
  const seen = new Set<string>();
  const out: TaskLink[] = [];
  for (const raw of links) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const url = httpUrl(r.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const label = typeof r.label === 'string' && r.label.trim() ? r.label.trim() : url;
    out.push({ label, url });
  }
  return out;
}

export function requireTitle(title: unknown): string {
  const t = typeof title === 'string' ? title.trim() : '';
  if (!t) throw new Error('Title is required.');
  return t;
}

/** Build a new task, applying defaults (Medium, Scheduled, no effort, due today). */
export function createTask(input: NewTaskInput, id: string, now: Date = new Date()): Task {
  const ts = now.toISOString();
  return {
    id,
    title: requireTitle(input.title),
    description: input.description ?? '',
    priority: isPriority(input.priority) ? input.priority : DEFAULT_PRIORITY,
    status: isStatus(input.status) ? input.status : DEFAULT_STATUS,
    effort: isEffort(input.effort) ? input.effort : DEFAULT_EFFORT,
    due: isDateString(input.due) ? input.due : todayDate(now),
    labels: normalizeLabels(input.labels),
    links: normalizeLinks(input.links),
    created: ts,
    updated: ts,
  };
}

/** Apply a patch, validating each field that is present. */
export function applyPatch(task: Task, patch: TaskPatch, now: Date = new Date()): Task {
  const next: Task = { ...task };
  if (patch.title !== undefined) next.title = requireTitle(patch.title);
  if (patch.description !== undefined) next.description = String(patch.description);
  if (patch.priority !== undefined) {
    if (!isPriority(patch.priority)) throw new Error(`Invalid priority "${patch.priority}".`);
    next.priority = patch.priority;
  }
  if (patch.status !== undefined) {
    if (!isStatus(patch.status)) throw new Error(`Invalid status "${patch.status}".`);
    next.status = patch.status;
  }
  if (patch.effort !== undefined) {
    if (!isEffort(patch.effort)) throw new Error(`Invalid effort "${patch.effort}".`);
    next.effort = patch.effort;
  }
  if (patch.due !== undefined) {
    if (!isDateString(patch.due)) throw new Error(`Invalid due date "${patch.due}".`);
    next.due = patch.due;
  }
  if (patch.labels !== undefined) next.labels = normalizeLabels(patch.labels);
  if (patch.links !== undefined) next.links = normalizeLinks(patch.links);
  next.updated = now.toISOString();
  return next;
}

function isTimestamp(v: unknown): v is string {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v));
}

/** What a task with no usable `created` is taken to have: 1 Oct 2026, local midnight. */
export const FALLBACK_CREATED = new Date(2026, 9, 1).toISOString();

/**
 * Coerce an untrusted object (a file on disk, an import) into a Task. Bad or
 * missing fields fall back to defaults rather than throwing; only a missing
 * title is fatal. `id` comes from the object when it is a non-empty string,
 * otherwise from `fallbackId`. A missing `created` becomes `FALLBACK_CREATED`;
 * `TaskRepository` writes that back to the file.
 */
export function normalizeTask(raw: unknown, fallbackId: string, now: Date = new Date()): Task {
  if (!raw || typeof raw !== 'object') throw new Error('Task must be an object.');
  const r = raw as Record<string, unknown>;
  const updated = isTimestamp(r.updated) ? r.updated : undefined;
  const created = isTimestamp(r.created) ? r.created : FALLBACK_CREATED;
  const task: Task = {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : fallbackId,
    title: requireTitle(r.title),
    description: typeof r.description === 'string' ? r.description : '',
    priority: isPriority(r.priority) ? r.priority : DEFAULT_PRIORITY,
    status: isStatus(r.status) ? r.status : DEFAULT_STATUS,
    effort: isEffort(r.effort) ? r.effort : DEFAULT_EFFORT,
    due: isDateString(r.due) ? r.due : todayDate(now),
    labels: normalizeLabels(r.labels),
    links: normalizeLinks(r.links),
    created,
    updated: updated ?? created,
  };
  if (isTimestamp(r.deletedAt)) task.deletedAt = r.deletedAt;
  return task;
}
