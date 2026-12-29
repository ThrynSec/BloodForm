<script setup lang="ts">
import { computed, type CSSProperties, ref } from 'vue';
import {
  type BAlign,
  type BColor,
  type BFormNode,
  type BJustify,
  type BNodeKind,
  type BSizing,
  type ContainerKind,
  isContainerNode,
} from '@shared/schema';

const props = defineProps<{
  node: BFormNode;
  selectedId: string;
  showOutlines: boolean;
  theme: 'dark' | 'light';
  statePreview: Record<string, string>;
  zoom: number;
  parentKind?: ContainerKind;
  parentFreeform?: boolean;
  isRoot?: boolean;
}>();

const emit = defineEmits<{
  (e: 'select', id: string): void;
  (e: 'move-node', payload: { sourceId: string; targetId: string; position: 'before' | 'inside' | 'after' }): void;
  (e: 'insert-node', payload: { kind: BNodeKind; targetId: string; position: 'before' | 'inside' | 'after'; x?: number; y?: number }): void;
  (e: 'insert-custom', payload: { customId: string; targetId: string; position: 'before' | 'inside' | 'after'; x?: number; y?: number }): void;
  (e: 'resize-node', payload: { id: string; w?: number; h?: number }): void;
  (e: 'position-node', payload: { id: string; x: number; y: number }): void;
  (e: 'edit-text', payload: { id: string; text: string }): void;
  (e: 'go-to-handler', payload: { msgName: string; payload?: 'bool' | 'u64' | 'str' }): void;
}>();

const isContainer = computed(() => isContainerNode(props.node));
const isSelected = computed(() => props.selectedId === props.node.id);
const isHorizontalParent = computed(() => props.parentKind === 'row');
const isTextEditable = computed(() =>
  ['label', 'button', 'toggle', 'switch', 'field', 'rolling_number', 'card', 'dialog'].includes(props.node.kind),
);
const dropPos = ref<'before' | 'inside' | 'after' | null>(null);
const rootEl = ref<HTMLElement | null>(null);
const editingText = ref(false);
const draftText = ref('');
const inlineInput = ref<HTMLInputElement | null>(null);

function handleDoubleClick(e: MouseEvent) {
  if (e.ctrlKey || e.metaKey) {
    const msgName = props.node.onClickMsg?.trim() || props.node.onChangeMsg?.trim();
    if (msgName) {
      const payload = props.node.onChangeMsg
        ? (props.node.kind === 'toggle' ? 'bool' : props.node.kind === 'segments' ? 'u64' : props.node.kind === 'field' ? 'str' : undefined)
        : undefined;
      emit('go-to-handler', { msgName, payload });
      return;
    }
  }
  beginInlineEdit();
}

function beginInlineEdit() {
  if (!isTextEditable.value) return;
  draftText.value = props.node.text ?? '';
  editingText.value = true;
  requestAnimationFrame(() => {
    inlineInput.value?.focus();
    inlineInput.value?.select();
  });
}

function commitInlineEdit() {
  if (!editingText.value) return;
  editingText.value = false;
  emit('edit-text', { id: props.node.id, text: draftText.value });
}

function cancelInlineEdit() {
  editingText.value = false;
}

function colorToCss(c?: BColor): string | undefined {
  if (!c) return undefined;
  const clean = c.hex.replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return c.hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = Math.max(0, Math.min(1, c.alpha ?? 1));
  return a >= 0.999 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`;
}

function alignToCss(a?: BAlign): string | undefined {
  switch (a) {
    case 'Start': return 'flex-start';
    case 'Center': return 'center';
    case 'End': return 'flex-end';
    case 'Baseline': return 'baseline';
    default: return undefined;
  }
}

function justifyToCss(j?: BJustify): string | undefined {
  switch (j) {
    case 'Start': return 'flex-start';
    case 'Center': return 'center';
    case 'End': return 'flex-end';
    case 'SpaceBetween': return 'space-between';
    case 'SpaceAround': return 'space-around';
    case 'SpaceEvenly': return 'space-evenly';
    default: return undefined;
  }
}

function applySizing(style: CSSProperties, axis: 'w' | 'h', s?: BSizing) {
  if (!s) return;
  if (s.kind === 'fixed') {
    if (axis === 'w') {
      style.width = `${s.pt}px`;
      style.flexShrink = 0;
    } else {
      style.height = `${s.pt}px`;
      style.flexShrink = 0;
    }
  } else if (s.kind === 'fill') {
    if (axis === 'w') {
      style.width = '100%';
      style.flex = style.flex ?? '1 1 auto';
    } else {
      style.height = '100%';
      style.flex = style.flex ?? '1 1 auto';
    }
  } else if (s.kind === 'hug') {
    if (axis === 'w') style.width = 'fit-content';
    else style.height = 'fit-content';
  }
}

const computedStyle = computed<CSSProperties>(() => {
  const { box, style, kind } = props.node;
  const css: CSSProperties = {
    position: 'relative',
    boxSizing: 'border-box',
  };

  if (props.node.freeform && isContainer.value) {
    css.display = 'block';
  } else if (kind === 'col' || kind === 'scroll' || kind === 'card' || kind === 'dialog' || (kind === 'custom' && props.node.customIsContainer)) {
    css.display = 'flex';
    css.flexDirection = 'column';
    if (kind === 'scroll') css.overflowY = 'auto';
  } else if (kind === 'row') {
    css.display = 'flex';
    css.flexDirection = 'row';
  } else if (kind === 'stack') {
    css.display = 'grid';
  } else if (kind === 'grid') {
    css.display = 'grid';
    const cols = props.node.gridCols?.length ? props.node.gridCols : [{ kind: 'fr' as const, n: 1 }];
    css.gridTemplateColumns = cols
      .map((t) => (t.kind === 'fixed' ? `${t.pt}px` : t.kind === 'fr' ? `${t.n}fr` : 'auto'))
      .join(' ');
  }

  if (props.parentFreeform && !props.isRoot) {
    css.position = 'absolute';
    css.left = `${box.x ?? 0}px`;
    css.top = `${box.y ?? 0}px`;
    if (!box.w) css.width = 'fit-content';
  }

  applySizing(css, 'w', box.w);
  applySizing(css, 'h', box.h);

  if (box.gap) css.gap = `${box.gap}px`;
  if (box.align) css.alignItems = alignToCss(box.align);
  if (box.justify) css.justifyContent = justifyToCss(box.justify);
  if (box.pad) {
    css.padding = `${box.pad.top}px ${box.pad.right}px ${box.pad.bottom}px ${box.pad.left}px`;
  }
  if (box.minW) css.minWidth = `${box.minW}px`;
  if (box.maxW) css.maxWidth = `${box.maxW}px`;
  if (box.minH) css.minHeight = `${box.minH}px`;
  if (box.maxH) css.maxHeight = `${box.maxH}px`;

  if (style.bg) css.backgroundColor = colorToCss(style.bg);
  if (style.color) css.color = colorToCss(style.color);
  if (style.border && (style.borderW ?? 0) > 0) {
    css.border = `${style.borderW}px solid ${colorToCss(style.border)}`;
  }
  if (style.radius) css.borderRadius = `${style.radius}px`;
  if (style.opacity !== undefined && style.opacity < 1) css.opacity = style.opacity;
  if (style.scale !== undefined && style.scale !== 1) css.transform = `scale(${style.scale})`;
  if (style.fontSize) css.fontSize = `${style.fontSize}px`;
  if (style.fontFace === 1) css.fontWeight = 500;
  if (style.fontFace === 2) css.fontWeight = 700;
  if (style.textAlign) css.textAlign = style.textAlign.toLowerCase() as CSSProperties['textAlign'];
  if (style.clipChildren) css.overflow = 'hidden';

  return css;
});

const displayText = computed(() => {
  const n = props.node;
  if (n.stateBinding?.trim()) {
    const val = props.statePreview[n.stateBinding.trim()] ?? `{s.${n.stateBinding.trim()}}`;
    return n.text ? `${n.text}: ${val}` : val;
  }
  return n.text ?? '';
});

const boolPreview = computed(() => {
  const key = props.node.stateBinding?.trim();
  if (!key) return false;
  return props.statePreview[key] === 'true';
});

const dropClasses = computed(() => {
  if (!dropPos.value) return {};
  if (dropPos.value === 'inside') return { 'vp-drop-inside': true };
  if (isHorizontalParent.value) {
    return {
      'vp-drop-before-h': dropPos.value === 'before',
      'vp-drop-after-h': dropPos.value === 'after',
    };
  }
  return {
    'vp-drop-before-v': dropPos.value === 'before',
    'vp-drop-after-v': dropPos.value === 'after',
  };
});

function onDragStart(e: DragEvent) {
  if (props.isRoot || props.parentFreeform) {
    e.preventDefault();
    return;
  }
  e.stopPropagation();
  e.dataTransfer?.setData('text/bloodform-node-id', props.node.id);
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
  }
}

function onFreeformMouseDown(e: MouseEvent) {
  if (!props.parentFreeform || props.isRoot || editingText.value || e.button !== 0) return;
  e.stopPropagation();
  emit('select', props.node.id);
  const startMouseX = e.clientX;
  const startMouseY = e.clientY;
  const startX = props.node.box.x ?? 0;
  const startY = props.node.box.y ?? 0;
  let moved = false;

  const onMove = (ev: MouseEvent) => {
    const dx = (ev.clientX - startMouseX) / props.zoom;
    const dy = (ev.clientY - startMouseY) / props.zoom;
    if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    moved = true;
    emit('position-node', {
      id: props.node.id,
      x: Math.max(0, Math.round(startX + dx)),
      y: Math.max(0, Math.round(startY + dy)),
    });
  };

  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

function onDragOver(e: DragEvent) {
  e.preventDefault();
  e.stopPropagation();
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  if (props.isRoot || props.node.freeform) {
    dropPos.value = 'inside';
    return;
  }
  const rel = isHorizontalParent.value
    ? (e.clientX - rect.left) / Math.max(1, rect.width)
    : (e.clientY - rect.top) / Math.max(1, rect.height);

  if (isContainer.value && rel > 0.2 && rel < 0.8) {
    dropPos.value = 'inside';
  } else if (rel <= 0.5) {
    dropPos.value = 'before';
  } else {
    dropPos.value = 'after';
  }
}

function onDragLeave(e: DragEvent) {
  e.stopPropagation();
  const current = e.currentTarget as HTMLElement;
  const related = e.relatedTarget as Node | null;
  if (!related || !current.contains(related)) {
    dropPos.value = null;
  }
}

function onDrop(e: DragEvent) {
  e.preventDefault();
  e.stopPropagation();
  const pos = dropPos.value ?? (isContainer.value ? 'inside' : 'after');
  dropPos.value = null;

  const customId = e.dataTransfer?.getData('text/bloodform-custom-id');
  if (customId) {
    let x: number | undefined;
    let y: number | undefined;
    if (props.node.freeform && pos === 'inside') {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      x = Math.max(0, Math.round((e.clientX - rect.left) / props.zoom));
      y = Math.max(0, Math.round((e.clientY - rect.top) / props.zoom));
    }
    emit('insert-custom', { customId, targetId: props.node.id, position: pos, x, y });
    return;
  }

  const newKind = e.dataTransfer?.getData('text/bloodform-new-kind') as BNodeKind | undefined;
  if (newKind) {
    let x: number | undefined;
    let y: number | undefined;
    if (props.node.freeform && pos === 'inside') {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      x = Math.max(0, Math.round((e.clientX - rect.left) / props.zoom));
      y = Math.max(0, Math.round((e.clientY - rect.top) / props.zoom));
    }
    emit('insert-node', { kind: newKind, targetId: props.node.id, position: pos, x, y });
    return;
  }

  const sourceId = e.dataTransfer?.getData('text/bloodform-node-id');
  if (!sourceId || sourceId === props.node.id) return;
  emit('move-node', { sourceId, targetId: props.node.id, position: pos });
}

function startResize(e: MouseEvent, axes: 'e' | 's' | 'se') {
  e.preventDefault();
  e.stopPropagation();
  const el = rootEl.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const startX = e.clientX;
  const startY = e.clientY;
  const startW = Math.round(rect.width / props.zoom);
  const startH = Math.round(rect.height / props.zoom);

  const onMove = (ev: MouseEvent) => {
    const dx = (ev.clientX - startX) / props.zoom;
    const dy = (ev.clientY - startY) / props.zoom;
    const payload: { id: string; w?: number; h?: number } = { id: props.node.id };
    if (axes === 'e' || axes === 'se') {
      payload.w = Math.max(24, Math.round(startW + dx));
    }
    if (axes === 's' || axes === 'se') {
      payload.h = Math.max(20, Math.round(startH + dy));
    }
    emit('resize-node', payload);
  };

  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}
</script>

<template>
  <div
    ref="rootEl"
    :data-node-id="node.id"
    class="vp-node"
    :class="[
      isContainer ? 'vp-container' : `vp-${node.kind}`,
      {
        selected: isSelected,
        outlined: showOutlines,
        'stack-container': node.kind === 'stack' && !node.freeform,
        'freeform-child': parentFreeform && !isRoot,
        light: theme === 'light',
      },
      dropClasses,
    ]"
    :style="node.kind === 'segments' ? { ...computedStyle, width: `${node.segmentWidth ?? 240}px` } : computedStyle"
    :draggable="!isRoot && !editingText && !parentFreeform"
    @click.stop="emit('select', node.id)"
    @mousedown="onFreeformMouseDown"
    @dblclick.stop="handleDoubleClick"
    @dragstart="onDragStart"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <!-- Inline text editor on double-click -->
    <input
      v-if="editingText"
      ref="inlineInput"
      v-model="draftText"
      class="vp-inline-input"
      @click.stop
      @mousedown.stop
      @keydown.enter.stop="commitInlineEdit"
      @keydown.esc.stop="cancelInlineEdit"
      @blur="commitInlineEdit"
    />

    <!-- Container children -->
    <template v-else-if="isContainer">
      <span v-if="showOutlines || isSelected" class="vp-tag">
        {{ node.kind === 'custom' ? (node.customCall || 'custom') : `${node.kind}:${node.key}` }}
      </span>
      <div v-if="(node.kind === 'card' || node.kind === 'dialog') && node.text" class="vp-card-title">
        {{ node.text }}
      </div>
      <div v-else-if="node.kind === 'custom' && (node.customProps?.title || node.customLabel)" class="vp-card-title">
        {{ node.customProps?.title || node.customLabel }}
      </div>
      <div v-if="node.children.length === 0" class="vp-empty-container">
        Drop controls into {{ node.kind === 'custom' ? (node.customLabel || node.key) : `${node.kind} (${node.key})` }}
      </div>
      <ViewportNode
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :selected-id="selectedId"
        :show-outlines="showOutlines"
        :theme="theme"
        :state-preview="statePreview"
        :zoom="zoom"
        :parent-kind="(node.kind === 'custom' ? 'col' : node.kind) as ContainerKind"
        :parent-freeform="Boolean(node.freeform)"
        @select="emit('select', $event)"
        @move-node="emit('move-node', $event)"
        @insert-node="emit('insert-node', $event)"
        @insert-custom="emit('insert-custom', $event)"
        @resize-node="emit('resize-node', $event)"
        @position-node="emit('position-node', $event)"
        @edit-text="emit('edit-text', $event)"
        @go-to-handler="emit('go-to-handler', $event)"
      />
    </template>

    <!-- Label -->
    <template v-else-if="node.kind === 'label'">
      {{ displayText || 'Label' }}
    </template>

    <!-- Button -->
    <template v-else-if="node.kind === 'button'">
      {{ node.text || 'Button' }}
    </template>

    <!-- Toggle -->
    <template v-else-if="node.kind === 'toggle'">
      <span class="vp-checkbox" :class="{ checked: boolPreview }">{{ boolPreview ? '✓' : '' }}</span>
      <span>{{ node.text || 'Toggle' }}</span>
    </template>

    <!-- Switch -->
    <template v-else-if="node.kind === 'switch'">
      <span>{{ node.text || 'Switch' }}</span>
      <span class="vp-switch-track" :class="{ on: boolPreview }">
        <span class="vp-switch-knob" />
      </span>
    </template>

    <!-- Field -->
    <template v-else-if="node.kind === 'field'">
      <span class="vp-field-placeholder">
        {{ node.stateBinding ? statePreview[node.stateBinding] || node.text || 'Text field' : node.text || 'Text field' }}
      </span>
    </template>

    <!-- Segments -->
    <template v-else-if="node.kind === 'segments'">
      <span
        v-for="(seg, idx) in (node.segmentLabels?.length ? node.segmentLabels : ['One', 'Two'])"
        :key="idx"
        class="vp-seg-item"
        :class="{ active: idx === 0 }"
      >
        {{ seg }}
      </span>
    </template>

    <!-- Rolling Number -->
    <template v-else-if="node.kind === 'rolling_number'">
      {{ displayText || '0' }}
    </template>

    <!-- Progress Bar -->
    <template v-else-if="node.kind === 'progress'">
      <div
        class="vp-progress-fill"
        :style="{
          width: `${Math.max(0, Math.min(100, node.progressValue ?? 50))}%`,
          backgroundColor: node.style.color ? colorToCss(node.style.color) : '#dc2626',
          borderRadius: `${node.style.radius ?? 5}px`,
        }"
      />
    </template>

    <!-- Image / Canvas / Editor / Subform placeholders -->
    <template v-else-if="node.kind === 'image'">
      <span class="vp-placeholder-chip">🖼 {{ node.text || 'image' }}</span>
    </template>
    <template v-else-if="node.kind === 'canvas'">
      <span class="vp-placeholder-chip">✎ canvas: {{ node.text || 'paint' }}</span>
    </template>
    <template v-else-if="node.kind === 'editor'">
      <span class="vp-placeholder-chip">▤ editor: {{ node.text || 'SharedDocument' }}</span>
    </template>
    <template v-else-if="node.kind === 'subform'">
      <span class="vp-placeholder-chip">⧉ {{ node.subformFn || 'draw_sub_panel' }}(s, mut v)</span>
    </template>

    <!-- Custom Component Leaf Preview -->
    <template v-else-if="node.kind === 'custom'">
      <div v-if="node.customPreviewKind === 'button'" class="vp-custom-btn">
        {{ node.customProps?.label || node.customProps?.text || node.customLabel || 'Custom Button' }}
      </div>
      <div v-else-if="node.customPreviewKind === 'badge'" class="vp-custom-badge">
        {{ node.customProps?.text || node.customProps?.label || node.customLabel || 'Badge' }}
      </div>
      <div v-else-if="node.customPreviewKind === 'input'" class="vp-custom-input">
        {{ node.customProps?.placeholder || node.customProps?.value || node.customLabel || 'Input...' }}
      </div>
      <div v-else class="vp-custom-box">
        <span class="vp-custom-call">★ {{ node.customCall }}</span>
        <span v-if="node.customProps?.title || node.customProps?.body" class="vp-custom-sub">
          {{ node.customProps?.title || node.customProps?.body }}
        </span>
      </div>
    </template>

    <!-- Spacer -->
    <template v-else-if="node.kind === 'spacer'">
      <span v-if="showOutlines || isSelected" class="vp-spacer-label">spacer</span>
    </template>

    <!-- WinForms-style resize handles on selected non-root node -->
    <template v-if="isSelected && !isRoot">
      <span class="resize-handle handle-e" title="Drag to set fixed width" @mousedown="startResize($event, 'e')" />
      <span class="resize-handle handle-s" title="Drag to set fixed height" @mousedown="startResize($event, 's')" />
      <span class="resize-handle handle-se" title="Drag to set fixed width & height" @mousedown="startResize($event, 'se')" />
    </template>
  </div>
</template>
