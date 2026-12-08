<script setup lang="ts">
import { ref } from 'vue';
import { normalizeLinks, type TaskLink } from '@models/Task';
import { call, mahi } from '../api';

/** Edit a task's links (e.g. Jira tickets): chips open in the browser, ✕ removes. */
const model = defineModel<TaskLink[]>({ required: true });

const label = ref('');
const url = ref('');
const error = ref<string | null>(null);

function add() {
  error.value = null;
  if (!url.value.trim()) return;
  const [link] = normalizeLinks([{ label: label.value, url: url.value }]);
  if (!link) {
    error.value = 'Enter a web address starting with http:// or https://';
    return;
  }
  model.value = normalizeLinks([...model.value, link]);
  label.value = url.value = '';
}

function remove(target: TaskLink) {
  model.value = model.value.filter((l) => l.url !== target.url);
}

function open(link: TaskLink) {
  call(mahi.app.openExternal(link.url)).catch((e) => {
    error.value = e instanceof Error ? e.message : String(e);
  });
}

/** Enter adds the link instead of submitting the dialog. */
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    add();
  }
}
</script>

<template>
  <div class="links">
    <div v-if="model.length" class="chips">
      <span v-for="l in model" :key="l.url" class="label chip">
        <button type="button" class="open" :title="l.url" @click="open(l)">↗ {{ l.label }}</button>
        <button type="button" class="x" :aria-label="`Remove ${l.label}`" @click="remove(l)">
          ✕
        </button>
      </span>
    </div>
    <div class="add">
      <input v-model="label" class="lbl" placeholder="Label, e.g. PROJ-123" @keydown="onKeydown" />
      <input v-model="url" class="url" placeholder="https://…" @keydown="onKeydown" />
      <button type="button" :disabled="!url.trim()" @click="add">Add</button>
    </div>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.links {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--fs-xs);
}
.open {
  border: none;
  background: none;
  padding: 0;
  color: var(--accent);
  font-size: inherit;
  cursor: pointer;
}
.open:hover {
  text-decoration: underline;
}
.x {
  border: none;
  background: none;
  padding: 0;
  font-size: 9px;
  color: var(--text-faint);
}
.add {
  display: flex;
  gap: 6px;
}
.lbl {
  width: 150px;
}
.url {
  flex: 1;
  min-width: 0;
}
.err {
  color: var(--danger);
  margin: 0;
  font-size: var(--fs-sm);
}
</style>
