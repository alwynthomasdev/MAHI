# MAHI

*Mahi* is te reo Māori for work or task. MAHI is a small, local-first desktop
task tracker (Electron + Vue 3), a simplified sibling of
[Ptah](https://github.com/alwynthomasdev/Ptah).

## Features

- **Today**: tasks due today or overdue that aren't Done, Archived or in the
  Backlog. Change
  priority and status inline, or move a task with **Postpone** (Today,
  Tomorrow, 3 days, next Monday, 1 week, 1 month). Away from today the presets
  count from the day the task is on, not from today.
- **Calendar week**: drag a card to another day to reschedule it. Tick several
  cards to drag them together, or to postpone them all from the bar above.
- **List**: everything not archived or in the backlog, with title search, status / priority /
  label filters, and order by due date, priority, title, created or updated.
- **Swimlanes**: Scheduled · WIP · On Hold · Done. Drag cards between lanes;
  Done cards have a one-click **Archive** button.
- **Backlog**: give a task the Backlog status to park it. Whatever its due
  date, it stays off Today, List, Swimlanes and the Calendar and adds nothing
  to any effort total; it lives on the Backlog tab, where **Schedule** brings
  it back (due today if its date has passed).
- **Archive** and **Recycle bin**: deleting is soft, so you can restore,
  delete forever or empty the bin.
- **Add task window**: the **+ Add task** button (top right, or Ctrl+N) opens a
  small always-on-top window. Type a title and press Enter; it stays open for
  the next one. Everything else takes its default (Medium, Scheduled, due today).
- **Effort**: give a task an effort of None (0), Easy (1), Moderate (2) or
  Hard (3). Today, every Calendar day and the Today & overdue swimlanes show
  the day's total against a daily limit (12 by default): green, amber above
  70% of the limit, red above it. Done tasks still count; On Hold, Backlog and
  archived tasks do not. It is a guide to whether a day is overloaded; nothing is blocked.
- **Effort tab**: a pie chart and table of where the effort of Done and
  archived tasks went, by label. Tasks with no effort are left out; a task with several labels counts in full
  towards each; tasks with no label show as "No label".
- **Links**: attach links to a task (e.g. `PROJ-123` → its Jira page). They
  show as chips in the edit dialog and open in your browser.
- **Claude Desktop**: one click adds MAHI to Claude Desktop (see below).
- **Settings**: light / dark / system theme, daily effort limit, data folder,
  import / export (choose which statuses to export), **Add to Claude Desktop**
  and **Check for updates**.

Click any task to edit its title, description, priority, status, effort, due date, labels and links.
The dialog also shows when the task was created; a task file with no created
date is taken as created on 1 October 2026.

## Using MAHI with Claude Desktop

In **Settings → Claude Desktop**, click **Add to Claude Desktop**. Claude
Desktop opens an Install dialog; click **Install**. That's it: in any Claude
Desktop chat you can now ask things like:

- "What's on my MAHI list today?"
- "Add a MAHI task to renew the car insurance next Friday, high priority."
- "Create a Jira for MAHI task *Fix login bug* and link it." (with the Atlassian
  connector on, Claude creates the ticket and adds it to the task's links)
- "Make a MAHI task for WEB-42."

Claude can list, search, read, create, edit and delete tasks (deleting moves them
to the Recycle Bin). It works on your task files directly, so MAHI doesn't need
to be open; if it is, it refreshes as Claude makes changes. It follows the data
folder set in MAHI, so changing the folder needs no reinstall. The claude.ai
website and mobile apps can't reach it — they run in the cloud, not on your computer.

## Data on disk

Tasks live in `~/MAHI` by default (change it in Settings):

```
~/MAHI/
  tasks/<id>.json        one file per task
  .recyclebin/<id>.json  deleted tasks (with deletedAt)
```

A task file:

```json
{
  "id": "7c0e6a4e-…",
  "title": "Renew passport",
  "description": "",
  "priority": "Medium",
  "status": "Scheduled",
  "effort": "None",
  "due": "2026-09-27",
  "labels": ["admin"],
  "created": "2026-09-27T09:00:00.000Z",
  "updated": "2026-09-27T09:00:00.000Z"
}
```

Exports are a single file, `{ "app": "MAHI", "version": 1, "exportedAt": "…",
"tasks": [ …task objects… ] }`. Import accepts the same shape (or a bare array
of tasks). Missing or invalid fields fall back to defaults, entries without a
title are skipped, and an id that already exists gets a new id, so importing
never overwrites a task.

## Development

```bash
npm install
npm run dev        # Vite + Electron with hot reload
npm test           # Vitest
npm run typecheck
npm run lint
npm run dist       # installer into release/<version>/
```

## Releases and updates

Pushing a `vX.Y.Z` tag runs `.github/workflows/release.yml`. It creates a
**draft** GitHub Release whose notes are the matching `CHANGELOG.md` section,
then builds Windows (NSIS), macOS (dmg) and Linux (AppImage) installers and
attaches them. Publish the draft to ship it. On launch, and from Settings,
installed copies check GitHub Releases for a newer version and offer to
download and install it. macOS builds are unsigned, so they don't self-update.

In Claude Code, the `git-manager` subagent (`.claude/agents/git-manager.md`)
drafts the release: it picks the version bump, writes the changelog section,
commits, tags and pushes, and asks for approval before each of those steps.
