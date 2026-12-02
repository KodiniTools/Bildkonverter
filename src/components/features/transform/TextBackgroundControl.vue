<template>
  <!-- Hintergrundbox hinter dem Text -->
  <div class="control-group">
    <UiSwitch
      :model-value="!!selectedText.bgEnabled"
      :label="$t('textPanel.background', 'Hintergrundbox')"
      @update:model-value="toggle"
    />
    <div v-if="selectedText.bgEnabled" class="bg-controls">
      <div class="color-picker-row">
        <ColorField
          :model-value="selectedText.bgColor || '#000000'"
          :label="$t('textPanel.backgroundColor', 'Farbe der Box')"
          class="color-input"
          @update:model-value="update({ bgColor: $event })"
          @change="$emit('save-text-history')"
        />
        <input
          type="text"
          :value="selectedText.bgColor || '#000000'"
          class="color-text"
          maxlength="7"
          :aria-label="$t('textPanel.backgroundColor', 'Farbe der Box')"
          @input="update({ bgColor: ($event.target as HTMLInputElement).value })"
          @change="$emit('save-text-history')"
        />
      </div>
      <SliderField
        :model-value="selectedText.bgOpacity ?? 100"
        :min="0"
        :max="100"
        unit="%"
        :default-value="100"
        :label="$t('textPanel.backgroundOpacity', 'Deckkraft der Box')"
        @update:model-value="update({ bgOpacity: $event })"
        @commit="$emit('save-text-history')"
      />
      <SliderField
        :model-value="selectedText.bgPadding ?? 0"
        :min="0"
        :max="200"
        unit="px"
        :default-value="defaultPadding"
        :label="$t('textPanel.backgroundPadding', 'Innenabstand')"
        @update:model-value="update({ bgPadding: $event })"
        @commit="$emit('save-text-history')"
      />
      <SliderField
        :model-value="selectedText.bgRadius ?? 0"
        :min="0"
        :max="200"
        unit="px"
        :default-value="0"
        :label="$t('textPanel.backgroundRadius', 'Eckenradius')"
        @update:model-value="update({ bgRadius: $event })"
        @commit="$emit('save-text-history')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import ColorField from '@/components/ui/ColorField.vue';
import SliderField from '@/components/ui/SliderField.vue';
import UiSwitch from '@/components/ui/UiSwitch.vue';
import type { EditorText } from '@/composables/text/types';

const props = defineProps<{
  selectedText: EditorText;
}>();

const emit = defineEmits<{
  'update:text-props': [value: Partial<EditorText>];
  'save-text-history': [];
}>();

/** Innenabstand passend zur Schriftgröße (ein Viertel) */
const defaultPadding = computed(() =>
  Math.round((props.selectedText.fontSize || props.selectedText.size || 32) / 4)
);

const update = (updates: Partial<EditorText>) => emit('update:text-props', updates);

function toggle(enabled: boolean) {
  // Beim ersten Einschalten sinnvolle Startwerte setzen
  const first = enabled && props.selectedText.bgColor === undefined;
  update(
    first
      ? {
          bgEnabled: true,
          bgColor: '#000000',
          bgOpacity: 60,
          bgPadding: defaultPadding.value,
          bgRadius: 0,
        }
      : { bgEnabled: enabled }
  );
  emit('save-text-history');
}
</script>

<style scoped lang="scss">
@use './shared' as *;

.bg-controls {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-3);
  margin-top: var(--ds-space-3);
}
</style>
