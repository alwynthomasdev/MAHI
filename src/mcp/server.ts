import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerTaskTools, type McpDeps } from './tools';

export type { McpDeps } from './tools';

const INSTRUCTIONS = `MAHI is the user's local task tracker. Each task has a title, description,
priority (Lowest..Highest), status (Backlog, Scheduled, WIP, On Hold, Done, Archive),
effort (None, Easy, Moderate, Hard), a due date (local YYYY-MM-DD), labels and
links (label + URL to related items elsewhere, such as Jira tickets).
Backlog tasks are parked and do not show on Today. Deleting moves a task to the
Recycle Bin. List results include "today" so relative dates can be resolved.
When the user asks to create a ticket in another tool (e.g. Jira) for a MAHI task,
create it with that tool, then add it to the MAHI task's links with update_task.
When creating a MAHI task from such a ticket, put the ticket in its links.`;

/** A fresh MCP server exposing MAHI's task tools. Cheap; build one per request. */
export function createMcpServer(deps: McpDeps, version = '0.0.0'): McpServer {
  const server = new McpServer({ name: 'mahi', version }, { instructions: INSTRUCTIONS });
  registerTaskTools(server, deps);
  return server;
}
