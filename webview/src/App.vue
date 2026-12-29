<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, toRaw } from 'vue';
import {
  type BFormDocument,
  type BFormNode,
  type BNodeKind,
  type CustomComponentDef,
  createCustomNode,
  createDefaultForm,
  createNode,
  findDuplicateSiblingKeys,
  findNodeById,
  findParentOf,
  isContainerNode,
  nextNodeId,
} from '@shared/schema';
import { generateViewBlood } from '@shared/codegen';
import type { ExtensionToWebviewMessage } from '@shared/protocol';
import { getVsCodeApi } from './vscode';
import ToolboxPanel from './components/ToolboxPanel.vue';
import NodeTreeItem from './components/NodeTreeItem.vue';
import AddNodeModal from './components/AddNodeModal.vue';
import ViewportNode from './components/ViewportNode.vue';
import InspectorPanel from './components/InspectorPanel.vue';
import ComponentTray from './components/ComponentTray.vue';

const vscode = getVsCodeApi();

const doc = ref<BFormDocument>(createDefaultForm('main_menu', 'app'));
const fileName = ref('main_menu.bform.json');
const selectedId = ref<string>(doc.value.root.id);
const showOutlines = ref(true);
const zoom = ref(1);
const showAddModal = ref(false);
const addTargetParentId = ref<string | null>(null);
const previewCode = ref(generateViewBlood(doc.value));
const customComponents = ref<CustomComponentDef[]>([]);
const checkStatus = ref<{ ok: boolean; output: string } | null>(null);
const checking = ref(false);

const selectedNode = computed(() => findNodeById(doc.value.root, selectedId.value));
const selectedParent = computed(() => findParentOf(doc.value.root, selectedId.value));
const activeContainer = computed(() =>
  selectedNode.value && isContainerNode(selectedNode.value)
    ? selectedNode.value
    : selectedParent.value ?? doc.value.root,
);
const selectedParentFreeform = computed(() => Boolean(selectedParent.value?.freeform));
const duplicateIds = computed(() => findDuplicateSiblingKeys(doc.value.root));

const statePreview = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {};
  for (const f of doc.value.stateFields) {
    map[f.name] = f.defaultValue;
  }
  return map;
});

function clonePlain<T>(val: T): T {
  return JSON.parse(JSON.stringify(toRaw(val))) as T;
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;

function syncToExtension(immediate = false) {
  const plain = clonePlain(doc.value);
  previewCode.value = generateViewBlood(plain);
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  if (immediate) {
    vscode.postMessage({ type: 'updateDocument', document: plain });
  } else {
    syncTimer = setTimeout(() => {
      syncTimer = null;
      vscode.postMessage({ type: 'updateDocument', document: clonePlain(doc.value) });
    }, 100);
  }
}

function editNodeText(payload: { id: string; text: string }) {
  const node = findNodeById(doc.value.root, payload.id);
  if (!node) return;
  node.text = payload.text;
  syncToExtension(true);
}

const selectedSupportsText = computed(() =>
  selectedNode.value
    ? ['label', 'button', 'toggle', 'switch', 'field', 'rolling_number'].includes(selectedNode.value.kind)
    : false,
);

function setQuickColor(field: 'bg' | 'color', hex: string) {
  if (!selectedNode.value) return;
  selectedNode.value.style[field] = {
    hex: hex.toUpperCase(),
    alpha: selectedNode.value.style[field]?.alpha ?? 1,
  };
  syncToExtension();
}

function resolveTargetContainer(): BFormNode {
  if (selectedNode.value && isContainerNode(selectedNode.value)) {
    return selectedNode.value;
  }
  return findParentOf(doc.value.root, selectedId.value) ?? doc.value.root;
}

function openAddModal(parentId?: string) {
  const target = parentId
    ? findNodeById(doc.value.root, parentId)
    : resolveTargetContainer();
  addTargetParentId.value = target?.id ?? doc.value.root.id;
  showAddModal.value = true;
}

function onPickNewNode(kind: BNodeKind) {
  showAddModal.value = false;
  const parent =
    (addTargetParentId.value ? findNodeById(doc.value.root, addTargetParentId.value) : null) ??
    doc.value.root;
  const node = createNode(kind);
  parent.children.push(node);
  selectedId.value = node.id;
  syncToExtension();
}

function quickAddFromToolbox(kind: BNodeKind) {
  const parent = resolveTargetContainer();
  const node = createNode(kind);
  parent.children.push(node);
  selectedId.value = node.id;
  syncToExtension(true);
}

function quickAddCustom(def: CustomComponentDef) {
  const parent = resolveTargetContainer();
  const node = createCustomNode(def);
  parent.children.push(node);
  selectedId.value = node.id;
  syncToExtension(true);
}

function insertNode(payload: { kind: BNodeKind; targetId: string; position: 'before' | 'inside' | 'after'; x?: number; y?: number }) {
  const { kind, targetId, position, x, y } = payload;
  const target = findNodeById(doc.value.root, targetId);
  if (!target) return;

  const node = createNode(kind);
  if (position === 'inside' && isContainerNode(target)) {
    if (target.freeform) {
      node.box.x = x ?? 20 + target.children.length * 16;
      node.box.y = y ?? 20 + target.children.length * 16;
      if (node.box.w?.kind === 'fill') {
        node.box.w = { kind: 'fixed', pt: 160 };
      }
    }
    target.children.push(node);
  } else {
    const targetParent = findParentOf(doc.value.root, targetId) ?? doc.value.root;
    const tIdx = targetParent.children.findIndex((c) => c.id === targetId);
    const insertAt = position === 'before' ? Math.max(0, tIdx) : tIdx + 1;
    targetParent.children.splice(insertAt, 0, node);
  }

  selectedId.value = node.id;
  syncToExtension(true);
}

function insertCustomNode(payload: { customId: string; targetId: string; position: 'before' | 'inside' | 'after'; x?: number; y?: number }) {
  const def = customComponents.value.find((c) => c.id === payload.customId);
  const target = findNodeById(doc.value.root, payload.targetId);
  if (!def || !target) return;

  const node = createCustomNode(def);
  if (payload.position === 'inside' && isContainerNode(target)) {
    if (target.freeform) {
      node.box.x = payload.x ?? 20 + target.children.length * 16;
      node.box.y = payload.y ?? 20 + target.children.length * 16;
    }
    target.children.push(node);
  } else {
    const targetParent = findParentOf(doc.value.root, payload.targetId) ?? doc.value.root;
    const tIdx = targetParent.children.findIndex((c) => c.id === payload.targetId);
    const insertAt = payload.position === 'before' ? Math.max(0, tIdx) : tIdx + 1;
    targetParent.children.splice(insertAt, 0, node);
  }

  selectedId.value = node.id;
  syncToExtension(true);
}

function positionNode(payload: { id: string; x: number; y: number }) {
  const node = findNodeById(doc.value.root, payload.id);
  if (!node) return;
  node.box.x = payload.x;
  node.box.y = payload.y;
  syncToExtension();
}

function toggleFreeform(payload: { id: string; enabled: boolean }) {
  const container = findNodeById(doc.value.root, payload.id);
  if (!container || !isContainerNode(container)) return;

  if (payload.enabled && !container.freeform) {
    // Snapshot current visual positions so children stay in place when unsnapping
    const containerEl = document.querySelector<HTMLElement>(`[data-node-id="${container.id}"]`);
    const cRect = containerEl?.getBoundingClientRect();
    container.children.forEach((child, idx) => {
      const childEl = document.querySelector<HTMLElement>(`[data-node-id="${child.id}"]`);
      if (cRect && childEl) {
        const r = childEl.getBoundingClientRect();
        child.box.x = Math.max(0, Math.round((r.left - cRect.left) / zoom.value));
        child.box.y = Math.max(0, Math.round((r.top - cRect.top) / zoom.value));
        if (child.box.w?.kind === 'fill') {
          child.box.w = { kind: 'fixed', pt: Math.max(40, Math.round(r.width / zoom.value)) };
        }
      } else {
        child.box.x = child.box.x ?? 16 + idx * 20;
        child.box.y = child.box.y ?? 16 + idx * 36;
      }
    });
  }

  container.freeform = payload.enabled;
  syncToExtension(true);
}

function resizeNode(payload: { id: string; w?: number; h?: number }) {
  const node = findNodeById(doc.value.root, payload.id);
  if (!node) return;
  if (payload.w !== undefined) {
    node.box.w = { kind: 'fixed', pt: payload.w };
  }
  if (payload.h !== undefined) {
    node.box.h = { kind: 'fixed', pt: payload.h };
  }
  syncToExtension();
}

function startWindowResize(e: MouseEvent) {
  e.preventDefault();
  e.stopPropagation();
  const startX = e.clientX;
  const startY = e.clientY;
  const startW = doc.value.window.width;
  const startH = doc.value.window.height;

  const onMove = (ev: MouseEvent) => {
    doc.value.window.width = Math.max(240, Math.round(startW + (ev.clientX - startX) / zoom.value));
    doc.value.window.height = Math.max(180, Math.round(startH + (ev.clientY - startY) / zoom.value));
    syncToExtension();
  };

  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

function deleteNode(id: string) {
  if (id === doc.value.root.id) return;
  const parent = findParentOf(doc.value.root, id);
  if (!parent) return;
  const idx = parent.children.findIndex((c) => c.id === id);
  if (idx >= 0) {
    parent.children.splice(idx, 1);
    selectedId.value = parent.id;
    syncToExtension();
  }
}

function duplicateSelected() {
  const cur = selectedNode.value;
  if (!cur || cur.id === doc.value.root.id) return;
  const parent = findParentOf(doc.value.root, cur.id);
  if (!parent) return;

  const rekey = (n: BFormNode): BFormNode => ({
    ...clonePlain(n),
    id: nextNodeId(),
    key: `${n.key}_copy`,
    children: n.children.map(rekey),
  });

  const copy = rekey(cur);
  const idx = parent.children.findIndex((c) => c.id === cur.id);
  parent.children.splice(idx + 1, 0, copy);
  selectedId.value = copy.id;
  syncToExtension();
}

function containsId(root: BFormNode, id: string): boolean {
  if (root.id === id) return true;
  return root.children.some((c) => containsId(c, id));
}

function moveNode(payload: { sourceId: string; targetId: string; position: 'before' | 'inside' | 'after' }) {
  const { sourceId, targetId, position } = payload;
  if (sourceId === doc.value.root.id || sourceId === targetId) return;

  const source = findNodeById(doc.value.root, sourceId);
  const sourceParent = findParentOf(doc.value.root, sourceId);
  const target = findNodeById(doc.value.root, targetId);
  if (!source || !sourceParent || !target) return;
  if (containsId(source, targetId)) return;

  const sIdx = sourceParent.children.findIndex((c) => c.id === sourceId);
  if (sIdx < 0) return;
  sourceParent.children.splice(sIdx, 1);

  if (position === 'inside' && isContainerNode(target)) {
    target.children.push(source);
  } else {
    const targetParent = findParentOf(doc.value.root, targetId) ?? doc.value.root;
    const tIdx = targetParent.children.findIndex((c) => c.id === targetId);
    const insertAt = position === 'before' ? Math.max(0, tIdx) : tIdx + 1;
    targetParent.children.splice(insertAt, 0, source);
  }

  selectedId.value = source.id;
  syncToExtension();
}

function generateNow() {
  vscode.postMessage({ type: 'generateNow', document: clonePlain(doc.value) });
}

function goToHandler(payload: { msgName: string; payload?: 'bool' | 'u64' | 'str' }) {
  if (!payload.msgName.trim()) return;
  vscode.postMessage({
    type: 'goToHandler',
    document: clonePlain(doc.value),
    msgName: payload.msgName.trim(),
    payload: payload.payload,
  });
}

function runCheck() {
  checking.value = true;
  checkStatus.value = null;
  vscode.postMessage({ type: 'runBloodCheck', document: clonePlain(doc.value) });
}

function runApp() {
  vscode.postMessage({ type: 'runBloodApp', document: clonePlain(doc.value) });
}

function generateTests() {
  vscode.postMessage({ type: 'generateTests', document: clonePlain(doc.value) });
}

function onKeyDown(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    deleteNode(selectedId.value);
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    duplicateSelected();
  }
}

function onMessage(event: MessageEvent<ExtensionToWebviewMessage>) {
  const msg = event.data;
  if (!msg) return;
  if (msg.type === 'documentLoaded') {
    doc.value = msg.document;
    fileName.value = msg.fileName;
    if (!findNodeById(doc.value.root, selectedId.value)) {
      selectedId.value = doc.value.root.id;
    }
    previewCode.value = generateViewBlood(doc.value);
  } else if (msg.type === 'codeGenerated') {
    previewCode.value = msg.previewCode;
  } else if (msg.type === 'componentsLoaded') {
    customComponents.value = msg.components;
  } else if (msg.type === 'checkResult') {
    checking.value = false;
    checkStatus.value = { ok: msg.ok, output: msg.output };
  }
}

onMounted(() => {
  window.addEventListener('message', onMessage);
  window.addEventListener('keydown', onKeyDown);
  vscode.postMessage({ type: 'ready' });
});

onUnmounted(() => {
  window.removeEventListener('message', onMessage);
  window.removeEventListener('keydown', onKeyDown);
});
</script>

<template>
  <div class="bloodform-shell">
    <!-- TOP TOOLBAR -->
    <header class="toolbar">
      <div class="toolbar-left">
        <span class="brand">BloodForm</span>
        <span class="file-pill">{{ fileName }}</span>
        <button class="btn primary" @click="openAddModal()">+ Add Node</button>
        <button class="btn" @click="duplicateSelected" :disabled="selectedId === doc.root.id" title="Ctrl+D">
          Duplicate
        </button>
      </div>

      <div class="toolbar-center">
        <button class="btn" :class="{ active: showOutlines }" @click="showOutlines = !showOutlines">
          Outlines
        </button>
        <button
          class="btn"
          @click="doc.window.theme = doc.window.theme === 'dark' ? 'light' : 'dark'; syncToExtension()"
        >
          {{ doc.window.theme === 'dark' ? 'Dark' : 'Light' }}
        </button>
        <div class="zoom-group">
          <button class="btn" @click="zoom = Math.max(0.5, +(zoom - 0.1).toFixed(1))">−</button>
          <span class="zoom-label">{{ Math.round(zoom * 100) }}%</span>
          <button class="btn" @click="zoom = Math.min(2, +(zoom + 0.1).toFixed(1))">+</button>
        </div>
      </div>

      <div class="toolbar-right">
        <button class="btn" @click="runCheck" :disabled="checking" title="Run blood check">
          {{ checking ? 'Checking...' : '✓ Check' }}
        </button>
        <button class="btn run-btn" @click="runApp" title="Run blood run in terminal">▶ Run</button>
        <button class="btn" @click="vscode.postMessage({ type: 'openHandlerFile' })">*.blood</button>
        <button class="btn accent" @click="generateNow">Generate</button>
      </div>
    </header>

    <!-- 3-PANE WORKSPACE -->
    <div class="workspace">
      <!-- LEFT: TOOLBOX + VIEW TREE -->
      <aside class="left-sidebar">
        <ToolboxPanel
          :custom-components="customComponents"
          @quick-add="quickAddFromToolbox"
          @quick-add-custom="quickAddCustom"
          @refresh-components="vscode.postMessage({ type: 'refreshComponents' })"
          @create-manifest="vscode.postMessage({ type: 'createManifest' })"
          @import-manifest="vscode.postMessage({ type: 'importManifest' })"
        />
        <div class="tree-pane">
          <div class="panel-header">
            <span>View Tree</span>
            <button class="mini-btn" @click="openAddModal(doc.root.id)">+ Node</button>
          </div>
          <div class="tree-scroll">
            <NodeTreeItem
              :node="doc.root"
              :depth="0"
              :selected-id="selectedId"
              :duplicate-ids="duplicateIds"
              :is-root="true"
              @select="selectedId = $event"
              @add-child="openAddModal($event)"
              @delete-node="deleteNode($event)"
              @move-node="moveNode($event)"
              @insert-node="insertNode($event)"
              @insert-custom="insertCustomNode($event)"
            />
          </div>
        </div>
      </aside>

      <!-- CENTER: VIEWPORT -->
      <main class="viewport-column">
        <div v-if="selectedNode" class="quick-bar">
          <span class="quick-badge">{{ selectedNode.kind }}:{{ selectedNode.key }}</span>
          <label class="quick-item quick-check" :title="`Unsnap children inside ${activeContainer.key} so you can drag them freely`">
            <input
              type="checkbox"
              :checked="Boolean(activeContainer.freeform)"
              @change="toggleFreeform({ id: activeContainer.id, enabled: ($event.target as HTMLInputElement).checked })"
            />
            <span>Unsnap ({{ activeContainer.key }})</span>
          </label>
          <label v-if="selectedSupportsText" class="quick-item">
            <span>Text</span>
            <input
              class="quick-text-input"
              v-model="selectedNode.text"
              placeholder="Double-click on canvas or edit here"
              @input="syncToExtension()"
            />
          </label>
          <label class="quick-item" title="Background color">
            <span>BG</span>
            <input
              type="color"
              class="color-swatch"
              :value="selectedNode.style.bg?.hex ?? '#1d202b'"
              @input="setQuickColor('bg', ($event.target as HTMLInputElement).value)"
            />
            <button
              v-if="selectedNode.style.bg"
              class="icon-btn"
              title="Clear background"
              @click="selectedNode.style.bg = undefined; syncToExtension(true)"
            >×</button>
          </label>
          <label class="quick-item" title="Text color">
            <span>Text Color</span>
            <input
              type="color"
              class="color-swatch"
              :value="selectedNode.style.color?.hex ?? '#f4f4f8'"
              @input="setQuickColor('color', ($event.target as HTMLInputElement).value)"
            />
            <button
              v-if="selectedNode.style.color"
              class="icon-btn"
              title="Clear text color"
              @click="selectedNode.style.color = undefined; syncToExtension(true)"
            >×</button>
          </label>
        </div>

        <div v-if="checkStatus" class="check-banner" :class="{ ok: checkStatus.ok, err: !checkStatus.ok }">
          <span class="check-banner-text">{{ checkStatus.output }}</span>
          <button class="icon-btn" @click="checkStatus = null">×</button>
        </div>

        <div class="viewport-stage" @click="selectedId = doc.root.id">
          <div
            class="window-frame"
            :class="doc.window.theme"
            :style="{
              width: `${doc.window.width}px`,
              height: `${doc.window.height}px`,
              transform: `scale(${zoom})`,
            }"
          >
            <div class="window-titlebar">
              <span class="window-dots">
                <i class="dot r" /><i class="dot y" /><i class="dot g" />
              </span>
              <span class="window-title">{{ doc.window.title }}</span>
              <span class="window-dims">{{ doc.window.width }}×{{ doc.window.height }}</span>
            </div>
            <div class="window-body">
              <ViewportNode
                :node="doc.root"
                :selected-id="selectedId"
                :show-outlines="showOutlines"
                :theme="doc.window.theme"
                :state-preview="statePreview"
                :zoom="zoom"
                :is-root="true"
                @select="selectedId = $event"
                @move-node="moveNode($event)"
                @insert-node="insertNode($event)"
                @insert-custom="insertCustomNode($event)"
                @resize-node="resizeNode($event)"
                @position-node="positionNode($event)"
                @edit-text="editNodeText($event)"
                @go-to-handler="goToHandler($event)"
              />
            </div>
            <span
              class="window-resize-corner"
              title="Drag to resize window"
              @mousedown="startWindowResize"
            />
          </div>
        </div>

        <ComponentTray
          :doc="doc"
          @mutate="syncToExtension()"
          @go-to-handler="goToHandler({ msgName: $event })"
        />
      </main>

      <!-- RIGHT: INSPECTOR -->
      <InspectorPanel
        :doc="doc"
        :node="selectedNode"
        :parent-freeform="selectedParentFreeform"
        :preview-code="previewCode"
        @mutate="syncToExtension"
        @toggle-freeform="toggleFreeform"
        @go-to-handler="goToHandler"
        @generate-tests="generateTests"
        @open-view-file="vscode.postMessage({ type: 'openGeneratedFile' })"
        @open-handler-file="vscode.postMessage({ type: 'openHandlerFile' })"
      />
    </div>

    <AddNodeModal
      v-if="showAddModal"
      @pick="onPickNewNode"
      @close="showAddModal = false"
    />
  </div>
</template>
