<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  type BNodeKind,
  type CustomComponentDef,
  isContainerKind,
  NODE_CATALOG,
} from '@shared/schema';

const props = defineProps<{
  customComponents: CustomComponentDef[];
}>();

const emit = defineEmits<{
  (e: 'quick-add', kind: BNodeKind): void;
  (e: 'quick-add-custom', def: CustomComponentDef): void;
  (e: 'refresh-components'): void;
  (e: 'create-manifest'): void;
  (e: 'import-manifest'): void;
}>();

const query = ref('');

const filteredBuiltins = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return NODE_CATALOG;
  return NODE_CATALOG.filter(
    (entry) =>
      entry.label.toLowerCase().includes(q) ||
      entry.kind.toLowerCase().includes(q) ||
      entry.bloodCall.toLowerCase().includes(q),
  );
});

const groupedBuiltins = computed(() => {
  const groups: Record<string, typeof NODE_CATALOG> = {};
  for (const item of filteredBuiltins.value) {
    (groups[item.category] ??= []).push(item);
  }
  return groups;
});

const groupedCustom = computed(() => {
  const q = query.value.trim().toLowerCase();
  const list = q
    ? props.customComponents.filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.call.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q),
      )
    : props.customComponents;

  const groups: Record<string, CustomComponentDef[]> = {};
  for (const item of list) {
    (groups[item.category] ??= []).push(item);
  }
  return groups;
});

function onDragBuiltin(e: DragEvent, kind: BNodeKind) {
  e.dataTransfer?.setData('text/bloodform-new-kind', kind);
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'copy';
  }
}

function onDragCustom(e: DragEvent, def: CustomComponentDef) {
  e.dataTransfer?.setData('text/bloodform-custom-id', def.id);
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'copy';
  }
}
</script>

<template>
  <div class="toolbox-pane">
    <div class="panel-header">
      <span>Toolbox</span>
      <div class="panel-header-actions">
        <button
          class="mini-btn"
          title="Create an empty bloodform.components.json manifest file"
          @click="emit('create-manifest')"
        >New Manifest</button>
        <button
          class="mini-btn"
          title="For custom UI library - import a bloodform.components.json manifest"
          @click="emit('import-manifest')"
        >Import JSON</button>
        <button
          class="icon-btn"
          title="Rescan workspace *.blood files & component manifests"
          @click="emit('refresh-components')"
        >↻</button>
      </div>
    </div>
    <div class="toolbox-search-wrap">
      <input
        v-model="query"
        class="toolbox-search"
        placeholder="Filter controls & custom..."
      />
    </div>
    <div class="toolbox-scroll">
      <!-- Custom / Manifest / Workspace Libraries -->
      <div v-for="(items, category) in groupedCustom" :key="`custom-${category}`" class="toolbox-group">
        <div class="toolbox-group-title custom-cat">★ {{ category }}</div>
        <div class="toolbox-grid">
          <div
            v-for="item in items"
            :key="item.id"
            class="toolbox-tile custom-tile"
            :class="{ container: item.isContainer }"
            draggable="true"
            :title="`${item.description ?? item.call} (${item.call}) - drag to canvas or double-click`"
            @dragstart="onDragCustom($event, item)"
            @dblclick="emit('quick-add-custom', item)"
          >
            <span class="tile-kind">{{ item.isContainer ? 'box' : 'fn' }}</span>
            <span class="tile-label">{{ item.label }}</span>
          </div>
        </div>
      </div>

      <!-- Built-in pkg/ui Nodes -->
      <div v-for="(items, category) in groupedBuiltins" :key="category" class="toolbox-group">
        <div class="toolbox-group-title">{{ category }}</div>
        <div class="toolbox-grid">
          <div
            v-for="item in items"
            :key="item.kind"
            class="toolbox-tile"
            :class="{ container: isContainerKind(item.kind) }"
            draggable="true"
            :title="`${item.description} (${item.bloodCall}) - drag to canvas or double-click`"
            @dragstart="onDragBuiltin($event, item.kind)"
            @dblclick="emit('quick-add', item.kind)"
          >
            <span class="tile-kind">{{ item.kind }}</span>
            <span class="tile-label">{{ item.label.replace(/\s*\(.*\)/, '') }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
