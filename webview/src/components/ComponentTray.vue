<script setup lang="ts">
import { ref } from 'vue';
import { type BFormDocument, nextNodeId } from '@shared/schema';

const props = defineProps<{
  doc: BFormDocument;
}>();

const emit = defineEmits<{
  (e: 'mutate'): void;
  (e: 'go-to-handler', msgName: string): void;
}>();

const expanded = ref(false);

function addShortcut() {
  props.doc.shortcuts ??= [];
  props.doc.shortcuts.push({
    id: nextNodeId(),
    key: 's',
    cmd: true,
    msg: 'SaveClicked',
  });
  expanded.value = true;
  emit('mutate');
}

function removeShortcut(idx: number) {
  props.doc.shortcuts?.splice(idx, 1);
  emit('mutate');
}

function addTimer() {
  props.doc.timers ??= [];
  props.doc.timers.push({
    id: nextNodeId(),
    name: `timer_${props.doc.timers.length + 1}`,
    delayMs: 1000,
    msg: 'TimerTick',
  });
  expanded.value = true;
  emit('mutate');
}

function removeTimer(idx: number) {
  props.doc.timers?.splice(idx, 1);
  emit('mutate');
}
</script>

<template>
  <div class="component-tray" :class="{ expanded }">
    <div class="tray-header" @click="expanded = !expanded">
      <span class="tray-title">
        {{ expanded ? '▾' : '▸' }} Component Tray
        <span class="tray-count">
          ({{ (doc.shortcuts?.length ?? 0) }} shortcuts, {{ (doc.timers?.length ?? 0) }} timers)
        </span>
      </span>
      <div class="tray-actions" @click.stop>
        <button class="mini-btn" @click="addShortcut">+ Shortcut (v.key)</button>
        <button class="mini-btn" @click="addTimer">+ Timer (cmds.after)</button>
      </div>
    </div>

    <div v-if="expanded" class="tray-body">
      <div v-for="(sc, idx) in (doc.shortcuts ?? [])" :key="sc.id" class="tray-chip">
        <span class="tray-kind">KEY</span>
        <label class="tray-mod"><input type="checkbox" v-model="sc.cmd" @change="emit('mutate')" />Ctrl</label>
        <label class="tray-mod"><input type="checkbox" v-model="sc.shift" @change="emit('mutate')" />Shift</label>
        <input class="tray-input small" v-model="sc.key" @input="emit('mutate')" placeholder="Escape / s" />
        <span class="tray-arrow">→</span>
        <input class="tray-input" v-model="sc.msg" @input="emit('mutate')" placeholder="MsgName" />
        <button class="icon-btn" title="Go to handler" @click="emit('go-to-handler', sc.msg)">⚡</button>
        <button class="icon-btn danger" @click="removeShortcut(idx)">×</button>
      </div>

      <div v-for="(tm, idx) in (doc.timers ?? [])" :key="tm.id" class="tray-chip">
        <span class="tray-kind timer">TMR</span>
        <input class="tray-input small" v-model="tm.name" @input="emit('mutate')" placeholder="name" />
        <input type="number" class="tray-input tiny" v-model.number="tm.delayMs" @input="emit('mutate')" min="10" />
        <span class="tray-unit">ms →</span>
        <input class="tray-input" v-model="tm.msg" @input="emit('mutate')" placeholder="MsgName" />
        <button class="icon-btn" title="Go to handler" @click="emit('go-to-handler', tm.msg)">⚡</button>
        <button class="icon-btn danger" @click="removeTimer(idx)">×</button>
      </div>

      <div v-if="!(doc.shortcuts?.length) && !(doc.timers?.length)" class="tray-empty">
        Add keyboard shortcuts (v.key) or delayed timers (cmds.after) here.
      </div>
    </div>
  </div>
</template>
