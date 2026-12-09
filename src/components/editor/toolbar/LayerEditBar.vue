<template>
  <!-- Eine Collage-Ebene wird einzeln bearbeitet: übernehmen oder abbrechen -->
  <div class="layer-edit-bar" role="status" data-testid="layer-edit-bar">
    <div class="layer-edit-bar__text">
      <AppIcon name="layer-group" :size="18" />
      <div>
        <strong>{{ $t('editor.layerEdit.title', { name: layerName }) }}</strong>
        <span>{{ $t('editor.layerEdit.hint') }}</span>
      </div>
    </div>
    <div class="layer-edit-bar__actions">
      <UiButton size="sm" :disabled="busy" data-testid="layer-edit-cancel" @click="$emit('cancel')">
        {{ $t('editor.layerEdit.cancel') }}
      </UiButton>
      <UiButton
        size="sm"
        variant="primary"
        :disabled="busy"
        data-testid="layer-edit-done"
        @click="$emit('done')"
      >
        <template #icon><AppIcon name="check" :size="16" /></template>
        {{ $t('editor.layerEdit.done') }}
      </UiButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue';
import UiButton from '@/components/ui/UiButton.vue';

defineProps<{
  /** Name der Ebene ohne Dateiendung */
  layerName: string;
  busy?: boolean;
}>();

defineEmits<{ done: []; cancel: [] }>();
</script>

<style scoped lang="scss">
.layer-edit-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--ds-space-3);
  padding: var(--ds-space-3) var(--ds-space-4);
  border: var(--ds-border-width) solid var(--ds-accent);
  border-radius: var(--ds-radius-md);
  background: var(--ds-accent-soft);
  color: var(--ds-text);
}

.layer-edit-bar__text {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-2);
  min-width: 0;

  div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  strong {
    font-size: var(--ds-text-sm);
    overflow-wrap: anywhere;
  }

  span {
    font-size: var(--ds-text-sm);
    color: var(--ds-text-2);
  }

  :deep(svg) {
    flex-shrink: 0;
    margin-top: 2px;
  }
}

.layer-edit-bar__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-space-2);
}
</style>
