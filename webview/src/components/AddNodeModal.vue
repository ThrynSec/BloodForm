<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { type BNodeKind, NODE_CATALOG } from '@shared/schema';

const emit = defineEmits<{
  (e: 'pick', kind: BNodeKind): void;
  (e: 'close'): void;
}>();

const query = ref('');
const inputRef = ref<HTMLInputElement | null>(null);

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return NODE_CATALOG;
  return NODE_CATALOG.filter(
    (entry) =>
      entry.label.toLowerCase().includes(q) ||
      entry.kind.toLowerCase().includes(q) ||
      entry.bloodCall.toLowerCase().includes(q) ||
      entry.category.toLowerCase().includes(q),
  );
});

const grouped = computed(() => {
  const groups: Record<string, typeof NODE_CATALOG> = {};
  for (const item of filtered.value) {
    (groups[item.category] ??= []).push(item);
  }
  return groups;
});

function pickFirst() {
  if (filtered.value.length > 0) {
    emit('pick', filtered.value[0].kind);
  }
}

onMounted(() => {
  inputRef.value?.focus();
});
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal-card">
      <div class="modal-header">
        <span>Add Blood UI Node</span>
        <button class="icon-btn" @click="emit('close')">×</button>
      </div>
      <input
        ref="inputRef"
        v-model="query"
        class="modal-search"
        placeholder="Search nodes (col, row, button, switch, grid...)"
        @keydown.enter="pickFirst"
        @keydown.esc="emit('close')"
      />
      <div class="modal-list">
        <div v-for="(items, category) in grouped" :key="category" class="modal-group">
          <div class="modal-group-title">{{ category }}</div>
          <button
            v-for="item in items"
            :key="item.kind"
            class="modal-item"
            @click="emit('pick', item.kind)"
          >
            <span class="modal-item-main">
              <strong>{{ item.label }}</strong>
              <code>{{ item.bloodCall }}</code>
            </span>
            <span class="modal-item-desc">{{ item.description }}</span>
          </button>
        </div>
        <div v-if="filtered.length === 0" class="modal-empty">No matching nodes</div>
      </div>
    </div>
  </div>
</template>
