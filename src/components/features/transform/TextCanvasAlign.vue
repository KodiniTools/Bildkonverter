<template>
  <!-- Text am Bild ausrichten: je Klick eine Achse -->
  <div class="control-group">
    <label>
      <AppIcon name="canvas-center" :size="14" />
      {{ $t('textPanel.alignOnImage', 'Auf dem Bild ausrichten') }}
    </label>
    <div class="align-grid" role="group" :aria-label="$t('textPanel.alignOnImage')">
      <button
        v-for="anchor in ANCHORS"
        :key="anchor"
        type="button"
        class="align-btn"
        :title="$t(`textPanel.anchor.${anchor}`)"
        :aria-label="$t(`textPanel.anchor.${anchor}`)"
        @click="$emit('align-text-on-canvas', anchor)"
      >
        <AppIcon :name="`canvas-${anchor}`" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue';
import type { TextCanvasAnchor } from '@/composables/text/types';

const ANCHORS: TextCanvasAnchor[] = ['left', 'center', 'right', 'top', 'middle', 'bottom'];

defineEmits<{
  'align-text-on-canvas': [anchor: TextCanvasAnchor];
}>();
</script>

<style scoped lang="scss">
@use './shared' as *;

.align-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: var(--ds-space-1);
}

.align-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: var(--ds-control-md);
  padding: 0;
  border: var(--ds-border-width) solid var(--ds-border-strong);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-2);
  color: var(--ds-text);
  cursor: pointer;
  transition: background-color var(--ds-duration) var(--ds-ease);

  &:hover {
    background: var(--ds-surface-3);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--ds-focus-ring);
  }
}
</style>
