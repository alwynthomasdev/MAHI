import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type { AppContext } from '@core/AppContext';
import { EFFORTS, PRIORITIES, STATUSES, type Task } from '@models/Task';
import { todayDate } from '@shared/dates';
import { queryTasks, type TaskQuery } from './query';

/** What the MCP layer needs from its host (the main process, or a test). */
export interface McpDeps {
  /** Current services. A getter, so a data-folder switch is picked up. */
  getContext(): AppContext | Promise<AppContext>;
  /** Called after every mutation, so open windows refresh. */
  onChange(): void;
}

// --- schemas ---------------------------------------------------------------

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe('Local calendar date, YYYY-MM-DD.');
const id = z.string().min(1).describe('Task id (a UUID).');
const status = z.enum(STATUSES);
const priority = z.enum(PRIORITIES);
const effort = z.enum(EFFORTS).describe('Effort points: None 0, Easy 1, Moderate 2, Hard 3.');

const filterShape = {
  statuses: z
    .array(status)
    .optional()
    .describe('Match any of these. When omitted, every status except Archive.'),
  priorities: z.array(priority).optional().describe('Match any of these.'),
  labels: z.array(z.string()).optional().describe('Task carries at least one of these.'),
  dueFrom: date.optional().describe('Due on or after this date (YYYY-MM-DD).'),
  dueTo: date.optional().describe('Due on or before this date (YYYY-MM-DD).'),
  todayOnly: z
    .boolean()
    .optional()
    .describe('Only the Today view: due today or earlier, not Done/Archive/Backlog.'),
  sortBy: z.enum(['due', 'priority', 'title', 'created', 'updated']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  limit: z.number().int().min(1).max(500).optional().describe('Return at most this many.'),
};

const editableShape = {
  description: z.string().optional(),
  priority: priority.optional(),
  status: status.optional(),
  effort: effort.optional(),
  due: date.optional(),
  labels: z.array(z.string()).optional().describe('Replaces the whole label list.'),
  links: z
    .array(
      z.object({
        label: z.string().optional().describe('Short name, e.g. a Jira key like PROJ-123.'),
        url: z.string().url().describe('http(s) URL.'),
      }),
    )
    .optional()
    .describe(
      'Related items elsewhere (e.g. Jira tickets). Replaces the whole list; to add one, ' +
        'send the existing links plus the new one.',
    ),
};

const LINK_HINT =
  " When you create a ticket elsewhere (e.g. Jira) for a MAHI task, add it to the task's links.";

type FilterArgs = z.infer<z.ZodObject<typeof filterShape>>;

// --- helpers ---------------------------------------------------------------

function json(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] };
}

/** Run a tool body, turning a throw into an MCP tool error the model can read. */
async function run(fn: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return json(await fn());
  } catch (e) {
    return {
      isError: true,
      content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }],
    };
  }
}

/** Lists omit the description to stay compact; `get_task` returns it. */
function summary(t: Task) {
  return {
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    effort: t.effort,
    due: t.due,
    labels: t.labels,
    links: t.links,
  };
}

function toQuery(args: FilterArgs, text?: string): TaskQuery {
  return {
    text,
    statuses: args.statuses,
    priorities: args.priorities,
    labels: args.labels,
    dueFrom: args.dueFrom,
    dueTo: args.dueTo,
    todayOnly: args.todayOnly,
    sort: args.sortBy ? { key: args.sortBy, dir: args.sortDir ?? 'asc' } : undefined,
    limit: args.limit,
  };
}

// --- tools -----------------------------------------------------------------

export function registerTaskTools(server: McpServer, deps: McpDeps): void {
  const tasks = async () => (await deps.getContext()).tasks;

  const find = async (query: TaskQuery) => {
    const today = todayDate();
    const found = queryTasks(await (await tasks()).list(), query, today);
    return { today, count: found.length, tasks: found.map(summary) };
  };

  const mutate = async <T>(fn: () => Promise<T>): Promise<T> => {
    const out = await fn();
    deps.onChange();
    return out;
  };

  server.registerTool(
    'list_tasks',
    {
      title: 'List tasks',
      description:
        'List MAHI tasks, optionally filtered and sorted. Archived tasks are left out unless ' +
        'requested via statuses. Descriptions are omitted; use get_task for the full task.',
      inputSchema: filterShape,
      annotations: { readOnlyHint: true },
    },
    (args) => run(() => find(toQuery(args))),
  );

  server.registerTool(
    'search_tasks',
    {
      title: 'Search tasks',
      description:
        'Case-insensitive text search over task title, description, labels and links (e.g. a Jira key), with the same ' +
        'filters as list_tasks.',
      inputSchema: { query: z.string().min(1).describe('Text to look for.'), ...filterShape },
      annotations: { readOnlyHint: true },
    },
    ({ query, ...args }) => run(() => find(toQuery(args, query))),
  );

  server.registerTool(
    'get_task',
    {
      title: 'Get task',
      description: 'Read one task in full, including its description and timestamps.',
      inputSchema: { id },
      annotations: { readOnlyHint: true },
    },
    (args) => run(async () => (await tasks()).get(args.id)),
  );

  server.registerTool(
    'create_task',
    {
      title: 'Create task',
      description:
        'Create a task. Defaults: priority Medium, status Scheduled, effort None, due today. ' +
        'Use status Backlog to park a task without scheduling it.' +
        LINK_HINT,
      inputSchema: { title: z.string().min(1), ...editableShape },
    },
    (args) => run(() => mutate(async () => (await tasks()).create(args))),
  );

  server.registerTool(
    'update_task',
    {
      title: 'Update task',
      description: "Change any of a task's fields. Only the fields given are changed." + LINK_HINT,
      inputSchema: { id, title: z.string().min(1).optional(), ...editableShape },
      annotations: { idempotentHint: true },
    },
    ({ id: taskId, ...patch }) =>
      run(() => mutate(async () => (await tasks()).update(taskId, patch))),
  );

  server.registerTool(
    'delete_task',
    {
      title: 'Delete task',
      description:
        'Delete a task. It moves to the MAHI Recycle Bin, where the user can restore it.',
      inputSchema: { id },
      annotations: { destructiveHint: true },
    },
    (args) =>
      run(async () => {
        await mutate(async () => (await tasks()).delete(args.id));
        return { deleted: args.id, movedTo: 'Recycle Bin' };
      }),
  );
}
