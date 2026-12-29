<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  type BAlign,
  type BColor,
  type BFormDocument,
  type BFormNode,
  type BGridTrack,
  type BJustify,
  type BSizing,
  type BStateType,
  type BTextAlign,
  isContainerNode,
} from '@shared/schema';
import { collectMessages } from '@shared/codegen';
import ColorInput from './ColorInput.vue';

const props = defineProps<{
  doc: BFormDocument;
  node: BFormNode | null;
  parentFreeform: boolean;
  previewCode: string;
}>();

const emit = defineEmits<{
  (e: 'mutate'): void;
  (e: 'toggle-freeform', payload: { id: string; enabled: boolean }): void;
  (e: 'go-to-handler', payload: { msgName: string; payload?: 'bool' | 'u64' | 'str' }): void;
  (e: 'generate-tests'): void;
  (e: 'open-view-file'): void;
  (e: 'open-handler-file'): void;
}>();

const activeTab = ref<'inspector' | 'messages' | 'form' | 'code'>('inspector');
const allMessages = computed(() => collectMessages(props.doc));

function addManualMessage() {
  props.doc.messages.push({ name: `Action${props.doc.messages.length + 1}` });
  emit('mutate');
}

const isContainer = computed(() => (props.node ? isContainerNode(props.node) : false));

function setCustomProp(name: string, val: string) {
  if (!props.node) return;
  props.node.customProps ??= {};
  props.node.customProps[name] = val;
  emit('mutate');
}

function sizingKind(s?: BSizing, fallback: 'fill' | 'hug' = 'hug'): 'fill' | 'hug' | 'fixed' {
  return s?.kind ?? fallback;
}

function sizingPt(s?: BSizing): number {
  return s?.kind === 'fixed' ? s.pt : 120;
}

function setSizingKind(axis: 'w' | 'h', kind: 'fill' | 'hug' | 'fixed') {
  if (!props.node) return;
  if (kind === 'fixed') {
    const prev = props.node.box[axis];
    const pt = prev?.kind === 'fixed' ? prev.pt : 120;
    props.node.box[axis] = { kind: 'fixed', pt };
  } else {
    props.node.box[axis] = { kind };
  }
  emit('mutate');
}

function setSizingPt(axis: 'w' | 'h', raw: string) {
  if (!props.node) return;
  const pt = parseFloat(raw);
  props.node.box[axis] = { kind: 'fixed', pt: Number.isFinite(pt) ? pt : 0 };
  emit('mutate');
}

function setPadSide(side: 'top' | 'right' | 'bottom' | 'left', raw: string) {
  if (!props.node) return;
  const val = parseFloat(raw);
  const pad = props.node.box.pad ?? { top: 0, right: 0, bottom: 0, left: 0 };
  pad[side] = Number.isFinite(val) ? val : 0;
  props.node.box.pad = pad;
  emit('mutate');
}

function setStyleColor(field: 'bg' | 'hoverBg' | 'pressedBg' | 'color' | 'border', val: BColor | undefined) {
  if (!props.node) return;
  props.node.style[field] = val;
  emit('mutate');
}

function setNumBox(field: 'gap' | 'minW' | 'maxW' | 'minH' | 'maxH', raw: string) {
  if (!props.node) return;
  const v = parseFloat(raw);
  props.node.box[field] = Number.isFinite(v) && v > 0 ? v : undefined;
  emit('mutate');
}

function setNumStyle(field: 'borderW' | 'radius' | 'opacity' | 'scale' | 'fontSize', raw: string) {
  if (!props.node) return;
  const v = parseFloat(raw);
  props.node.style[field] = Number.isFinite(v) ? v : undefined;
  emit('mutate');
}

function setAlign(raw: string) {
  if (!props.node) return;
  props.node.box.align = raw as BAlign;
  emit('mutate');
}

function setJustify(raw: string) {
  if (!props.node) return;
  props.node.box.justify = raw as BJustify;
  emit('mutate');
}

function setTextAlign(raw: string) {
  if (!props.node) return;
  props.node.style.textAlign = raw as BTextAlign;
  emit('mutate');
}

function updateSegmentLabels(raw: string) {
  if (!props.node) return;
  props.node.segmentLabels = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  emit('mutate');
}

function addGridCol() {
  if (!props.node) return;
  const cols = props.node.gridCols ?? [];
  cols.push({ kind: 'fr', n: 1 });
  props.node.gridCols = cols;
  emit('mutate');
}

function removeGridCol(idx: number) {
  if (!props.node?.gridCols) return;
  props.node.gridCols.splice(idx, 1);
  emit('mutate');
}

function updateGridColKind(idx: number, kind: BGridTrack['kind']) {
  if (!props.node?.gridCols) return;
  if (kind === 'fixed') props.node.gridCols[idx] = { kind: 'fixed', pt: 120 };
  else if (kind === 'fr') props.node.gridCols[idx] = { kind: 'fr', n: 1 };
  else props.node.gridCols[idx] = { kind: 'auto' };
  emit('mutate');
}

function updateGridColVal(idx: number, raw: string) {
  if (!props.node?.gridCols) return;
  const track = props.node.gridCols[idx];
  const v = parseFloat(raw);
  if (track.kind === 'fixed') track.pt = Number.isFinite(v) ? v : 100;
  else if (track.kind === 'fr') track.n = Number.isFinite(v) ? v : 1;
  emit('mutate');
}

function addStateField() {
  props.doc.stateFields.push({
    name: `field_${props.doc.stateFields.length + 1}`,
    type: 'str',
    defaultValue: '',
  });
  emit('mutate');
}

function removeStateField(idx: number) {
  props.doc.stateFields.splice(idx, 1);
  emit('mutate');
}
</script>

<template>
  <aside class="inspector-panel">
    <div class="tab-bar">
      <button class="tab-btn" :class="{ active: activeTab === 'inspector' }" @click="activeTab = 'inspector'">
        Inspector
      </button>
      <button class="tab-btn" :class="{ active: activeTab === 'messages' }" @click="activeTab = 'messages'">
        Msgs ({{ allMessages.length }})
      </button>
      <button class="tab-btn" :class="{ active: activeTab === 'form' }" @click="activeTab = 'form'">
        State
      </button>
      <button class="tab-btn" :class="{ active: activeTab === 'code' }" @click="activeTab = 'code'">
        Code
      </button>
    </div>

    <!-- TAB 1: NODE INSPECTOR -->
    <div v-if="activeTab === 'inspector'" class="inspector-body">
      <div v-if="!node" class="empty-hint">Select a node in the View Tree or Viewport.</div>

      <template v-else>
        <!-- Node Identity -->
        <section class="prop-section">
          <div class="section-title">Node</div>
          <div class="prop-row">
            <label class="prop-label">Kind</label>
            <span class="readonly-pill">{{ node.kind === 'custom' ? (node.customCall || 'custom') : node.kind }}</span>
          </div>
          <div class="prop-row">
            <label class="prop-label">Key</label>
            <input
              class="prop-input"
              v-model="node.key"
              @input="emit('mutate')"
              placeholder="unique_sibling_key"
            />
          </div>
        </section>

        <!-- Custom Component Props -->
        <section v-if="node.kind === 'custom'" class="prop-section">
          <div class="section-title">Custom Component Props</div>
          <div class="prop-row">
            <label class="prop-label">Blood Call</label>
            <input
              class="prop-input"
              v-model="node.customCall"
              @input="emit('mutate')"
              placeholder="serum.button"
            />
          </div>
          <div v-for="pDef in (node.customPropDefs ?? [])" :key="pDef.name" class="prop-row">
            <label class="prop-label" :title="pDef.description || pDef.type">{{ pDef.name }}</label>

            <select
              v-if="pDef.options && pDef.options.length > 0"
              class="prop-select"
              :value="node.customProps?.[pDef.name] ?? pDef.default ?? ''"
              @change="setCustomProp(pDef.name, ($event.target as HTMLSelectElement).value)"
            >
              <option v-for="opt in pDef.options" :key="opt" :value="opt">{{ opt }}</option>
            </select>

            <select
              v-else-if="pDef.type === 'theme'"
              class="prop-select"
              :value="node.customProps?.[pDef.name] ?? '.Dark'"
              @change="setCustomProp(pDef.name, ($event.target as HTMLSelectElement).value)"
            >
              <option value=".Dark">.Dark</option>
              <option value=".Light">.Light</option>
            </select>

            <label v-else-if="pDef.type === 'bool'" class="check-flag">
              <input
                type="checkbox"
                :checked="(node.customProps?.[pDef.name] ?? pDef.default) === 'true'"
                @change="setCustomProp(pDef.name, ($event.target as HTMLInputElement).checked ? 'true' : 'false')"
              />
              {{ (node.customProps?.[pDef.name] ?? pDef.default) === 'true' ? 'true' : 'false' }}
            </label>

            <div v-else-if="pDef.type === 'msg'" class="msg-input-row">
              <input
                class="prop-input"
                :value="node.customProps?.[pDef.name] ?? ''"
                @input="setCustomProp(pDef.name, ($event.target as HTMLInputElement).value)"
                placeholder="MsgVariant"
              />
              <button
                v-if="(node.customProps?.[pDef.name] ?? '').trim()"
                class="icon-btn"
                title="Jump to handler arm in *.blood"
                @click="emit('go-to-handler', { msgName: (node.customProps?.[pDef.name] ?? '').trim() })"
              >⚡</button>
            </div>

            <input
              v-else
              class="prop-input"
              :type="pDef.type === 'number' ? 'number' : 'text'"
              :value="node.customProps?.[pDef.name] ?? ''"
              @input="setCustomProp(pDef.name, ($event.target as HTMLInputElement).value)"
              :placeholder="pDef.type === 'str' ? 'text or s.field' : pDef.type"
            />
          </div>
        </section>

        <!-- Content & Bindings -->
        <section
          v-if="['label', 'button', 'toggle', 'field', 'switch', 'segments', 'rolling_number', 'card', 'dialog', 'progress', 'image', 'canvas', 'editor', 'subform'].includes(node.kind)"
          class="prop-section"
        >
          <div class="section-title">Content & State</div>
          <div v-if="node.kind === 'progress'" class="prop-row">
            <label class="prop-label">Progress %</label>
            <input
              type="number"
              class="prop-input"
              min="0"
              max="100"
              :value="node.progressValue ?? 50"
              @input="node.progressValue = parseFloat(($event.target as HTMLInputElement).value) || 0; emit('mutate')"
            />
          </div>
          <div v-else-if="node.kind === 'subform'" class="prop-row">
            <label class="prop-label">Draw Fn</label>
            <input
              class="prop-input"
              v-model="node.subformFn"
              @input="emit('mutate')"
              placeholder="draw_header"
            />
          </div>
          <div v-else-if="node.kind !== 'segments'" class="prop-row">
            <label class="prop-label">{{ node.kind === 'card' || node.kind === 'dialog' ? 'Title' : 'Text' }}</label>
            <input class="prop-input" v-model="node.text" @input="emit('mutate')" />
          </div>
          <div class="prop-row">
            <label class="prop-label">Bind s.*</label>
            <input
              class="prop-input"
              v-model="node.stateBinding"
              @input="emit('mutate')"
              placeholder="state_field (optional)"
              list="state-fields-list"
            />
            <datalist id="state-fields-list">
              <option v-for="f in doc.stateFields" :key="f.name" :value="f.name" />
            </datalist>
          </div>
          <template v-if="node.kind === 'segments'">
            <div class="prop-row">
              <label class="prop-label">Labels</label>
              <input
                class="prop-input"
                :value="(node.segmentLabels ?? []).join(', ')"
                @input="updateSegmentLabels(($event.target as HTMLInputElement).value)"
                placeholder="One, Two, Three"
              />
            </div>
            <div class="prop-row">
              <label class="prop-label">Width</label>
              <input
                type="number"
                class="prop-input"
                :value="node.segmentWidth ?? 240"
                @input="node.segmentWidth = parseFloat(($event.target as HTMLInputElement).value) || 240; emit('mutate')"
              />
            </div>
          </template>
        </section>

        <!-- Messages -->
        <section class="prop-section">
          <div class="section-title">Messages (Msg)</div>
          <div class="prop-row">
            <label class="prop-label">on_click</label>
            <div class="msg-input-row">
              <input
                class="prop-input"
                v-model="node.onClickMsg"
                @input="emit('mutate')"
                placeholder="e.g. SaveClicked"
              />
              <button
                v-if="node.onClickMsg?.trim()"
                class="icon-btn"
                title="Jump to handler arm in *.blood"
                @click="emit('go-to-handler', { msgName: node.onClickMsg!.trim() })"
              >⚡</button>
            </div>
          </div>
          <div v-if="['toggle', 'field', 'segments'].includes(node.kind)" class="prop-row">
            <label class="prop-label">on_change</label>
            <div class="msg-input-row">
              <input
                class="prop-input"
                v-model="node.onChangeMsg"
                @input="emit('mutate')"
                placeholder="e.g. ValueChanged"
              />
              <button
                v-if="node.onChangeMsg?.trim()"
                class="icon-btn"
                title="Jump to handler arm in *.blood"
                @click="emit('go-to-handler', { msgName: node.onChangeMsg!.trim(), payload: node.kind === 'toggle' ? 'bool' : node.kind === 'segments' ? 'u64' : 'str' })"
              >⚡</button>
            </div>
          </div>
        </section>

        <!-- Layout (ui.Box) -->
        <section class="prop-section">
          <div class="section-title">Layout (ui.Box)</div>
          <div v-if="isContainer" class="prop-row">
            <label class="prop-label">Unsnap</label>
            <label class="check-flag">
              <input
                type="checkbox"
                :checked="Boolean(node.freeform)"
                @change="emit('toggle-freeform', { id: node.id, enabled: ($event.target as HTMLInputElement).checked })"
              />
              Freeform (drag anywhere)
            </label>
          </div>
          <div v-if="parentFreeform" class="prop-row">
            <label class="prop-label">Pos (X / Y)</label>
            <div class="sizing-row">
              <input
                type="number"
                class="prop-input small"
                :value="node.box.x ?? 0"
                @input="node.box.x = parseFloat(($event.target as HTMLInputElement).value) || 0; emit('mutate')"
                title="X (pt)"
              />
              <input
                type="number"
                class="prop-input small"
                :value="node.box.y ?? 0"
                @input="node.box.y = parseFloat(($event.target as HTMLInputElement).value) || 0; emit('mutate')"
                title="Y (pt)"
              />
            </div>
          </div>
          <div class="prop-row">
            <label class="prop-label">Width</label>
            <div class="sizing-row">
              <select
                class="prop-select"
                :value="sizingKind(node.box.w, 'fill')"
                @change="setSizingKind('w', ($event.target as HTMLSelectElement).value as 'fill' | 'hug' | 'fixed')"
              >
                <option value="fill">.Fill</option>
                <option value="hug">.Hug</option>
                <option value="fixed">.Fixed</option>
              </select>
              <input
                v-if="node.box.w?.kind === 'fixed'"
                type="number"
                class="prop-input small"
                :value="sizingPt(node.box.w)"
                @input="setSizingPt('w', ($event.target as HTMLInputElement).value)"
              />
            </div>
          </div>
          <div class="prop-row">
            <label class="prop-label">Height</label>
            <div class="sizing-row">
              <select
                class="prop-select"
                :value="sizingKind(node.box.h, 'hug')"
                @change="setSizingKind('h', ($event.target as HTMLSelectElement).value as 'fill' | 'hug' | 'fixed')"
              >
                <option value="hug">.Hug</option>
                <option value="fill">.Fill</option>
                <option value="fixed">.Fixed</option>
              </select>
              <input
                v-if="node.box.h?.kind === 'fixed'"
                type="number"
                class="prop-input small"
                :value="sizingPt(node.box.h)"
                @input="setSizingPt('h', ($event.target as HTMLInputElement).value)"
              />
            </div>
          </div>

          <template v-if="isContainer">
            <div class="prop-row">
              <label class="prop-label">Gap</label>
              <input
                type="number"
                class="prop-input"
                :value="node.box.gap ?? 0"
                @input="setNumBox('gap', ($event.target as HTMLInputElement).value)"
              />
            </div>
            <div class="prop-row">
              <label class="prop-label">Align</label>
              <select class="prop-select" :value="node.box.align ?? 'Start'" @change="setAlign(($event.target as HTMLSelectElement).value)">
                <option value="Start">.Start</option>
                <option value="Center">.Center</option>
                <option value="End">.End</option>
                <option value="Baseline">.Baseline</option>
              </select>
            </div>
            <div class="prop-row">
              <label class="prop-label">Justify</label>
              <select class="prop-select" :value="node.box.justify ?? 'Start'" @change="setJustify(($event.target as HTMLSelectElement).value)">
                <option value="Start">.Start</option>
                <option value="Center">.Center</option>
                <option value="End">.End</option>
                <option value="SpaceBetween">.SpaceBetween</option>
                <option value="SpaceAround">.SpaceAround</option>
                <option value="SpaceEvenly">.SpaceEvenly</option>
              </select>
            </div>
          </template>

          <div class="prop-row">
            <label class="prop-label">Pad (T/R/B/L)</label>
            <div class="insets-grid">
              <input type="number" class="prop-input tiny" :value="node.box.pad?.top ?? 0" @input="setPadSide('top', ($event.target as HTMLInputElement).value)" title="Top" />
              <input type="number" class="prop-input tiny" :value="node.box.pad?.right ?? 0" @input="setPadSide('right', ($event.target as HTMLInputElement).value)" title="Right" />
              <input type="number" class="prop-input tiny" :value="node.box.pad?.bottom ?? 0" @input="setPadSide('bottom', ($event.target as HTMLInputElement).value)" title="Bottom" />
              <input type="number" class="prop-input tiny" :value="node.box.pad?.left ?? 0" @input="setPadSide('left', ($event.target as HTMLInputElement).value)" title="Left" />
            </div>
          </div>

          <!-- Grid Columns -->
          <template v-if="node.kind === 'grid'">
            <div class="sub-header">
              <span>Grid Tracks</span>
              <button class="mini-btn" @click="addGridCol">+ Track</button>
            </div>
            <div v-for="(track, idx) in (node.gridCols ?? [])" :key="idx" class="grid-track-row">
              <select
                class="prop-select"
                :value="track.kind"
                @change="updateGridColKind(idx, ($event.target as HTMLSelectElement).value as BGridTrack['kind'])"
              >
                <option value="fr">.Fr</option>
                <option value="fixed">.Fixed</option>
                <option value="auto">.Auto</option>
              </select>
              <input
                v-if="track.kind !== 'auto'"
                type="number"
                class="prop-input tiny"
                :value="track.kind === 'fixed' ? track.pt : track.n"
                @input="updateGridColVal(idx, ($event.target as HTMLInputElement).value)"
              />
              <button class="icon-btn danger" @click="removeGridCol(idx)">×</button>
            </div>
          </template>
        </section>

        <!-- Style (ui.Style) -->
        <section class="prop-section">
          <div class="section-title">Style (ui.Style)</div>
          <ColorInput label="bg" :model-value="node.style.bg" @update:model-value="setStyleColor('bg', $event)" />
          <ColorInput label="hover_bg" :model-value="node.style.hoverBg" @update:model-value="setStyleColor('hoverBg', $event)" />
          <ColorInput label="pressed_bg" :model-value="node.style.pressedBg" @update:model-value="setStyleColor('pressedBg', $event)" />
          <ColorInput label="color" :model-value="node.style.color" @update:model-value="setStyleColor('color', $event)" />
          <ColorInput label="border" :model-value="node.style.border" @update:model-value="setStyleColor('border', $event)" />

          <div class="prop-row">
            <label class="prop-label">Border W</label>
            <input type="number" class="prop-input" min="0" step="0.5" :value="node.style.borderW ?? 0" @input="setNumStyle('borderW', ($event.target as HTMLInputElement).value)" />
          </div>
          <div class="prop-row">
            <label class="prop-label">Radius</label>
            <input type="number" class="prop-input" min="0" step="1" :value="node.style.radius ?? 0" @input="setNumStyle('radius', ($event.target as HTMLInputElement).value)" />
          </div>
          <div class="prop-row">
            <label class="prop-label">Font Size</label>
            <input type="number" class="prop-input" min="0" step="1" :value="node.style.fontSize ?? 0" @input="setNumStyle('fontSize', ($event.target as HTMLInputElement).value)" />
          </div>
          <div class="prop-row">
            <label class="prop-label">Weight</label>
            <select
              class="prop-select"
              :value="node.style.fontFace ?? 0"
              @change="node.style.fontFace = parseInt(($event.target as HTMLSelectElement).value, 10); emit('mutate')"
            >
              <option :value="0">Regular (0)</option>
              <option :value="1">Medium (1)</option>
              <option :value="2">Bold (2)</option>
            </select>
          </div>
          <div class="prop-row">
            <label class="prop-label">Text Align</label>
            <select class="prop-select" :value="node.style.textAlign ?? 'Left'" @change="setTextAlign(($event.target as HTMLSelectElement).value)">
              <option value="Left">.Left</option>
              <option value="Center">.Center</option>
              <option value="Right">.Right</option>
            </select>
          </div>
          <div class="prop-row">
            <label class="prop-label">Opacity</label>
            <input type="number" class="prop-input" min="0" max="1" step="0.05" :value="node.style.opacity ?? 1" @input="setNumStyle('opacity', ($event.target as HTMLInputElement).value)" />
          </div>
          <div class="prop-row">
            <label class="prop-label">Scale</label>
            <input type="number" class="prop-input" min="0.1" max="3" step="0.05" :value="node.style.scale ?? 1" @input="setNumStyle('scale', ($event.target as HTMLInputElement).value)" />
          </div>
          <div class="flags-row">
            <label class="check-flag">
              <input type="checkbox" v-model="node.style.animate" @change="emit('mutate')" />
              animate
            </label>
            <label class="check-flag">
              <input type="checkbox" v-model="node.style.fadeEnter" @change="emit('mutate')" />
              fade_enter
            </label>
            <label class="check-flag">
              <input type="checkbox" v-model="node.style.fadeExit" @change="emit('mutate')" />
              fade_exit
            </label>
            <label class="check-flag">
              <input type="checkbox" v-model="node.style.clipChildren" @change="emit('mutate')" />
              clip_children
            </label>
            <label class="check-flag">
              <input type="checkbox" v-model="node.style.overlay" @change="emit('mutate')" />
              overlay
            </label>
          </div>
        </section>
      </template>
    </div>

    <!-- TAB 2: MESSAGES / SIGNALS -->
    <div v-else-if="activeTab === 'messages'" class="inspector-body">
      <div class="sub-header">
        <span class="section-title">Msg Variants</span>
        <button class="mini-btn" @click="addManualMessage">+ Msg</button>
      </div>
      <div v-for="m in allMessages" :key="m.name" class="msg-list-card">
        <span class="msg-name">
          {{ m.name }}<span v-if="m.payload" class="msg-payload">({{ m.payload }})</span>
        </span>
        <button
          class="mini-btn"
          title="Insert/jump to handler arm in *.blood"
          @click="emit('go-to-handler', { msgName: m.name, payload: m.payload })"
        >
          ⚡ Handler
        </button>
      </div>
    </div>

    <!-- TAB 2: FORM & STATE -->
    <div v-else-if="activeTab === 'form'" class="inspector-body">
      <section class="prop-section">
        <div class="section-title">Blood Module</div>
        <div class="prop-row">
          <label class="prop-label">Namespace</label>
          <input class="prop-input" v-model="doc.namespace" @input="emit('mutate')" />
        </div>
        <div class="prop-row">
          <label class="prop-label">Form Name</label>
          <input class="prop-input" v-model="doc.formName" @input="emit('mutate')" />
        </div>
      </section>

      <section class="prop-section">
        <div class="section-title">Window</div>
        <div class="prop-row">
          <label class="prop-label">Title</label>
          <input class="prop-input" v-model="doc.window.title" @input="emit('mutate')" />
        </div>
        <div class="prop-row">
          <label class="prop-label">Width</label>
          <input type="number" class="prop-input" v-model.number="doc.window.width" @input="emit('mutate')" />
        </div>
        <div class="prop-row">
          <label class="prop-label">Height</label>
          <input type="number" class="prop-input" v-model.number="doc.window.height" @input="emit('mutate')" />
        </div>
        <div class="prop-row">
          <label class="prop-label">Theme</label>
          <select class="prop-select" v-model="doc.window.theme" @change="emit('mutate')">
            <option value="dark">.Dark</option>
            <option value="light">.Light</option>
          </select>
        </div>
      </section>

      <section class="prop-section">
        <div class="sub-header">
          <span class="section-title">State Fields</span>
          <button class="mini-btn" @click="addStateField">+ Field</button>
        </div>
        <div v-for="(field, idx) in doc.stateFields" :key="idx" class="state-field-card">
          <input class="prop-input" v-model="field.name" @input="emit('mutate')" placeholder="name" />
          <select class="prop-select" v-model="field.type" @change="emit('mutate')">
            <option v-for="t in (['bool', 'u64', 'i64', 'f32', 'str'] as BStateType[])" :key="t" :value="t">{{ t }}</option>
          </select>
          <input class="prop-input" v-model="field.defaultValue" @input="emit('mutate')" placeholder="default" />
          <button class="icon-btn danger" @click="removeStateField(idx)">×</button>
        </div>
      </section>
    </div>

    <!-- TAB 4: LIVE BLOOD CODE -->
    <div v-else class="inspector-body code-tab">
      <div class="code-actions">
        <button class="mini-btn" @click="emit('open-view-file')">*_view.blood</button>
        <button class="mini-btn" @click="emit('open-handler-file')">*.blood</button>
        <button class="mini-btn" @click="emit('generate-tests')">Gen Tests</button>
      </div>
      <pre class="code-preview"><code>{{ previewCode }}</code></pre>
    </div>
  </aside>
</template>
