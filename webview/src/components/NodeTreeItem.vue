<script setup lang="ts">
import { computed, ref } from 'vue';
import { type BFormNode, type BNodeKind, isContainerNode } from '@shared/schema';

const props = defineProps<{
  node: BFormNode;
  depth: number;
  selectedId: string;
  duplicateIds: Set<string>;
  isRoot?: boolean;
}>();

const emit = defineEmits<{
  (e: 'select', id: string): void;
  (e: 'add-child', parentId: string): void;
  (e: 'delete-node', id: string): void;
  (e: 'move-node', payload: { sourceId: string; targetId: string; position: 'before' | 'inside' | 'after' }): void;
  (e: 'insert-node', payload: { kind: BNodeKind; targetId: string; position: 'before' | 'inside' | 'after' }): void;
  (e: 'insert-custom', payload: { customId: string; targetId: string; position: 'before' | 'inside' | 'after' }): void;
}>();

const collapsed = ref(false);
const dropPos = ref<'before' | 'inside' | 'after' | null>(null);

const isContainer = computed(() => isContainerNode(props.node));
const isSelected = computed(() => props.selectedId === props.node.id);
const isDup = computed(() => props.duplicateIds.has(props.node.id));

function onDragStart(e: DragEvent) {
  if (props.isRoot) {
    e.preventDefault();
    return;
  }
  e.dataTransfer?.setData('text/bloodform-node-id', props.node.id);
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
  }
}

function onDragOver(e: DragEvent) {
  e.preventDefault();
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const relY = (e.clientY - rect.top) / rect.height;
  if (props.isRoot) {
    dropPos.value = 'inside';
  } else if (isContainer.value && relY > 0.25 && relY < 0.75) {
    dropPos.value = 'inside';
  } else if (relY <= 0.5) {
    dropPos.value = 'before';
  } else {
    dropPos.value = 'after';
  }
}

function onDragLeave() {
  dropPos.value = null;
}

function onDrop(e: DragEvent) {
  e.preventDefault();
  const pos = dropPos.value;
  dropPos.value = null;
  if (!pos) return;

  const customId = e.dataTransfer?.getData('text/bloodform-custom-id');
  if (customId) {
    emit('insert-custom', { customId, targetId: props.node.id, position: pos });
    return;
  }

  const newKind = e.dataTransfer?.getData('text/bloodform-new-kind') as BNodeKind | undefined;
  if (newKind) {
    emit('insert-node', { kind: newKind, targetId: props.node.id, position: pos });
    return;
  }

  const sourceId = e.dataTransfer?.getData('text/bloodform-node-id');
  if (!sourceId || sourceId === props.node.id) return;
  emit('move-node', { sourceId, targetId: props.node.id, position: pos });
}
</script>

<template>
  <div class="tree-node-wrap">
    <div
      class="tree-row"
      :class="{
        selected: isSelected,
        'drop-before': dropPos === 'before',
        'drop-inside': dropPos === 'inside',
        'drop-after': dropPos === 'after',
      }"
      :style="{ paddingLeft: `${8 + depth * 14}px` }"
      :draggable="!isRoot"
      @click.stop="emit('select', node.id)"
      @dragstart="onDragStart"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <button
        v-if="isContainer"
        class="twisty"
        @click.stop="collapsed = !collapsed"
        :title="collapsed ? 'Expand' : 'Collapse'"
      >
        {{ collapsed ? '▸' : '▾' }}
      </button>
      <span v-else class="twisty-spacer" />

      <span class="kind-pill" :class="{ container: isContainer, custom: node.kind === 'custom' }">
        {{ node.kind === 'custom' ? (node.customLabel || 'custom') : node.kind }}
      </span>
      <span class="node-key" :title="`key: ${node.key}`">{{ node.key }}</span>
      <span v-if="isDup" class="dup-badge" title="Duplicate sibling key! Blood requires unique sibling keys.">!</span>

      <span class="tree-actions">
        <button
          v-if="isContainer"
          class="icon-btn"
          title="Add child node"
          @click.stop="emit('add-child', node.id)"
        >+</button>
        <button
          v-if="!isRoot"
          class="icon-btn danger"
          title="Delete node"
          @click.stop="emit('delete-node', node.id)"
        >×</button>
      </span>
    </div>

    <div v-if="isContainer && !collapsed">
      <NodeTreeItem
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :depth="depth + 1"
        :selected-id="selectedId"
        :duplicate-ids="duplicateIds"
        @select="emit('select', $event)"
        @add-child="emit('add-child', $event)"
        @delete-node="emit('delete-node', $event)"
        @move-node="emit('move-node', $event)"
        @insert-node="emit('insert-node', $event)"
        @insert-custom="emit('insert-custom', $event)"
      />
    </div>
  </div>
</template>
