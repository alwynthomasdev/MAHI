import { watch, type FSWatcher } from 'node:fs';
import type { FileStore } from '@storage/FileStore';

/**
 * Watch the task and recycle-bin folders so changes made outside MAHI (the
 * Claude Desktop extension, a sync tool, a text editor) refresh open windows.
 * Bursts are debounced into one `onChange`. MAHI's own writes also trigger it;
 * that just costs one extra reload.
 */
export function watchTasks(store: FileStore, onChange: () => void, delayMs = 250): () => void {
  let timer: NodeJS.Timeout | null = null;
  const fire = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      onChange();
    }, delayMs);
  };

  const watchers: FSWatcher[] = [];
  for (const dir of [store.tasksDir(), store.binDir()]) {
    try {
      const w = watch(dir, fire);
      w.on('error', (e) => console.warn(`[mahi] stopped watching ${dir}:`, e));
      watchers.push(w);
    } catch (e) {
      console.warn(`[mahi] cannot watch ${dir}:`, e);
    }
  }

  return () => {
    if (timer) clearTimeout(timer);
    for (const w of watchers) w.close();
  };
}
