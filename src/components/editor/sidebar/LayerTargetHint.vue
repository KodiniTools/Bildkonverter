<template>
  <!-- Collage-Modus: zeigt, auf welche Ebene die Werkzeuge darunter wirken -->
  <div
    class="sidebar-section layer-target-hint"
    :class="{ 'layer-target-hint--active': !!layerName }"
    role="status"
    data-testid="layer-target-hint"
  >
    <AppIcon :name="layerName ? 'layer-group' : 'mouse-pointer'" :size="16" />
    <p>
      {{
        layerName
          ? $t('editor.layerTarget.active', { name: layerName.replace(/\.[^.]+$/, '') })
          : $t('editor.layerTarget.none')
      }}
    </p>
  </div>
</template>

<script setup lang="ts">
import AppIcon from '@/components/ui/AppIcon.vue';

defineProps<{
  /** Name der ausgewählten Ebene; leer = keine Ebene ausgewählt */
  layerName?: string | null;
}>();
</script>

<style scoped lang="scss">
.layer-target-hint {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-2);
  font-size: var(--ds-text-sm);
  color: var(--ds-text-2);

  p {
    margin: 0;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  :deep(svg) {
    flex-shrink: 0;
    margin-top: 2px;
  }

  &--active {
    color: var(--ds-text);
    border-color: var(--ds-accent);
  }
}
</style>
