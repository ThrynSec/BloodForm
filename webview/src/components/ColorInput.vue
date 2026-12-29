<script setup lang="ts">
import { ref, watch } from 'vue';
import type { BColor } from '@shared/schema';

const props = defineProps<{
  label: string;
  modelValue?: BColor;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: BColor | undefined): void;
}>();

const PRESETS = [
  '#14161D', '#1D202B', '#2A2E3D', '#3B4254',
  '#F4F4F8', '#9CA3AF', '#FFFFFF', '#000000',
  '#B91C1C', '#DC2626', '#EF4444', '#F87171',
  '#2563EB', '#3B82F6', '#10B981', '#F59E0B',
];

const showPalette = ref(false);
const hexDraft = ref(props.modelValue?.hex ?? '');

watch(
  () => props.modelValue?.hex,
  (next) => {
    hexDraft.value = next ?? '';
  },
);

function normalizeHex(raw: string): string | null {
  const s = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s.toUpperCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`.toUpperCase();
  }
  return null;
}

function onNativeColor(e: Event) {
  const hex = (e.target as HTMLInputElement).value.toUpperCase();
  hexDraft.value = hex;
  emit('update:modelValue', { hex, alpha: props.modelValue?.alpha ?? 1 });
}

function onHexInput(e: Event) {
  const val = (e.target as HTMLInputElement).value;
  hexDraft.value = val;
  const parsed = normalizeHex(val);
  if (parsed) {
    emit('update:modelValue', { hex: parsed, alpha: props.modelValue?.alpha ?? 1 });
  }
}

function onAlphaChange(e: Event) {
  const alpha = parseFloat((e.target as HTMLInputElement).value);
  emit('update:modelValue', {
    hex: props.modelValue?.hex ?? '#FFFFFF',
    alpha: Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1,
  });
}

function pickPreset(hex: string) {
  hexDraft.value = hex;
  emit('update:modelValue', { hex, alpha: props.modelValue?.alpha ?? 1 });
  showPalette.value = false;
}

function clear() {
  hexDraft.value = '';
  showPalette.value = false;
  emit('update:modelValue', undefined);
}
</script>

<template>
  <div class="color-field">
    <div class="prop-row">
      <label class="prop-label">{{ label }}</label>
      <div class="color-controls">
        <button
          type="button"
          class="swatch-trigger"
          :style="{ background: modelValue ? modelValue.hex : 'transparent' }"
          :class="{ empty: !modelValue }"
          title="Open color presets"
          @click="showPalette = !showPalette"
        />
        <input
          type="color"
          class="color-swatch"
          :value="modelValue?.hex ?? '#262936'"
          title="System color picker"
          @input="onNativeColor"
        />
        <input
          type="text"
          class="prop-input hex-input"
          :value="hexDraft"
          placeholder="#RRGGBB"
          @input="onHexInput"
        />
        <input
          v-if="modelValue"
          type="number"
          class="alpha-input"
          min="0"
          max="1"
          step="0.05"
          :value="modelValue.alpha"
          @input="onAlphaChange"
          title="Alpha (0..1)"
        />
        <button v-if="modelValue" type="button" class="icon-btn" @click="clear" title="Clear color">×</button>
      </div>
    </div>

    <div v-if="showPalette" class="color-palette">
      <button
        v-for="hex in PRESETS"
        :key="hex"
        type="button"
        class="palette-chip"
        :style="{ background: hex }"
        :title="hex"
        @click="pickPreset(hex)"
      />
    </div>
  </div>
</template>
