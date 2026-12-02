<template>
  <aside ref="panelEl" class="transform-panel">
    <!-- Reiter: zeigen nur die Einstellungen zu dem, was auf dem Canvas gewählt ist -->
    <div
      class="panel-tabs"
      role="tablist"
      :aria-label="$t('transformPanel.tabs.label')"
      @keydown="onTabKeydown"
    >
      <button
        v-for="tab in TRANSFORM_PANEL_TABS"
        :id="`transform-tab-${tab.id}`"
        :key="tab.id"
        type="button"
        role="tab"
        class="panel-tab"
        :class="{ active: activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        :aria-controls="`transform-tabpanel-${tab.id}`"
        :tabindex="activeTab === tab.id ? 0 : -1"
        @click="activeTab = tab.id"
      >
        <AppIcon :name="tab.icon" />
        <span>{{ $t(tab.labelKey) }}</span>
      </button>
    </div>

    <div
      v-show="activeTab === 'text'"
      id="transform-tabpanel-text"
      role="tabpanel"
      aria-labelledby="transform-tab-text"
    >
      <TextListPanel
        :texts="texts"
        :selected-text-id="selectedTextId"
        @add-text="$emit('add-text')"
        @select-text-by-id="$emit('select-text-by-id', $event)"
        @delete-text-by-id="$emit('delete-text-by-id', $event)"
      />

      <TextPanel
        :selected-text="selectedText"
        :has-texts="hasTexts"
        :can-undo-text="canUndoText"
        :can-redo-text="canRedoText"
        :canvas-width="canvasWidth"
        :canvas-height="canvasHeight"
        @update:text-content="$emit('update:text-content', $event)"
        @update:text-font-size="$emit('update:text-font-size', $event)"
        @update:text-letter-spacing="$emit('update:text-letter-spacing', $event)"
        @update:text-font-family="$emit('update:text-font-family', $event)"
        @update:text-color="$emit('update:text-color', $event)"
        @update:text-rotation="$emit('update:text-rotation', $event)"
        @update:text-opacity="$emit('update:text-opacity', $event)"
        @update:text-bold="$emit('update:text-bold', $event)"
        @update:text-italic="$emit('update:text-italic', $event)"
        @update:text-skew-x="$emit('update:text-skew-x', $event)"
        @update:text-skew-y="$emit('update:text-skew-y', $event)"
        @update:text-stroke-width="$emit('update:text-stroke-width', $event)"
        @update:text-stroke-color="$emit('update:text-stroke-color', $event)"
        @update:text-shadow-blur="$emit('update:text-shadow-blur', $event)"
        @update:text-shadow-offset-x="$emit('update:text-shadow-offset-x', $event)"
        @update:text-shadow-offset-y="$emit('update:text-shadow-offset-y', $event)"
        @update:text-shadow-color="$emit('update:text-shadow-color', $event)"
        @update:text-position-x="$emit('update:text-position-x', $event)"
        @update:text-position-y="$emit('update:text-position-y', $event)"
        @update:text-props="$emit('update:text-props', $event)"
        @align-text-on-canvas="$emit('align-text-on-canvas', $event)"
        @duplicate-text="$emit('duplicate-text')"
        @save-text-history="$emit('save-text-history')"
        @undo-text="$emit('undo-text')"
        @redo-text="$emit('redo-text')"
        @delete-text="$emit('delete-text')"
        @deselect-text="$emit('deselect-text')"
      />
    </div>

    <div
      v-show="activeTab === 'shapes'"
      id="transform-tabpanel-shapes"
      role="tabpanel"
      aria-labelledby="transform-tab-shapes"
    >
      <ShapesPanel :canvas-width="canvasWidth" :canvas-height="canvasHeight" />
    </div>

    <div
      v-show="activeTab === 'image'"
      id="transform-tabpanel-image"
      role="tabpanel"
      aria-labelledby="transform-tab-image"
    >
      <CropPanel
        :crop-mode="cropMode"
        :has-cropped="hasCropped"
        :selected-aspect-ratio="selectedAspectRatio"
        :aspect-ratio-presets="aspectRatioPresets"
        :crop-dimensions="cropDimensions"
        :crop-output-size="cropOutputSize"
        :crop-undersize="cropUndersize"
        :upscale-to-target="upscaleToTarget"
        :image-width="canvasWidth"
        :image-height="canvasHeight"
        @toggle-crop="$emit('toggle-crop')"
        @cancel-crop="$emit('cancel-crop')"
        @undo-crop="$emit('undo-crop')"
        @set-aspect-ratio="$emit('set-aspect-ratio', $event)"
        @set-crop-width="$emit('set-crop-width', $event)"
        @set-crop-height="$emit('set-crop-height', $event)"
        @center-crop="$emit('center-crop')"
        @set-upscale="$emit('set-upscale', $event)"
      />

      <ImageTransformPanel
        :transforms="transforms"
        :can-pan="canPan"
        :has-pan="hasPan"
        :can-undo-transform="canUndoTransform"
        :can-redo-transform="canRedoTransform"
        :has-distortion="hasDistortion"
        :is-applying-distort="isApplyingDistort"
        @update:opacity="$emit('update:opacity', $event)"
        @update:rotation="$emit('update:rotation', $event)"
        @update:scale="$emit('update:scale', $event)"
        @update:border-radius="$emit('update:border-radius', $event)"
        @update:border-width="$emit('update:border-width', $event)"
        @update:border-color="$emit('update:border-color', $event)"
        @update:shadow-enabled="$emit('update:shadow-enabled', $event)"
        @update:shadow-offset-x="$emit('update:shadow-offset-x', $event)"
        @update:shadow-offset-y="$emit('update:shadow-offset-y', $event)"
        @update:shadow-blur="$emit('update:shadow-blur', $event)"
        @update:shadow-color="$emit('update:shadow-color', $event)"
        @update:shadow-opacity="$emit('update:shadow-opacity', $event)"
        @update:skew-x="$emit('update:skew-x', $event)"
        @update:skew-y="$emit('update:skew-y', $event)"
        @toggle-distort="$emit('toggle-distort')"
        @reset-distort="$emit('reset-distort')"
        @apply-distort="$emit('apply-distort')"
        @rotate-90="$emit('rotate-90')"
        @rotate-90-counter="$emit('rotate-90-counter')"
        @rotate-180="$emit('rotate-180')"
        @flip-horizontal="$emit('flip-horizontal')"
        @flip-vertical="$emit('flip-vertical')"
        @reset-pan="$emit('reset-pan')"
        @undo-transform="$emit('undo-transform')"
        @redo-transform="$emit('redo-transform')"
        @commit-transform="$emit('commit-transform')"
      />
    </div>
  </aside>
</template>

<script setup lang="ts">
import TextPanel from './transform/TextPanel.vue';
import TextListPanel from './transform/TextListPanel.vue';
import CropPanel from './transform/CropPanel.vue';
import ImageTransformPanel from './transform/ImageTransformPanel.vue';
import ShapesPanel from './shapes/ShapesPanel.vue';
import AppIcon from '@/components/ui/AppIcon.vue';
import { ref, watch, type PropType } from 'vue';
import { useImageStore } from '@/stores/imageStore';
import { TRANSFORM_PANEL_TABS, type TransformPanelTab } from './transformPanelTabs';
import type { ImageTransforms } from '@/composables/transform/types';
import type { AspectRatioPreset } from '@/composables/useCrop';
import type { StoreText } from '@/stores/image/types';

const props = defineProps({
  cropMode: { type: Boolean, required: true },
  hasCropped: { type: Boolean, required: true },
  selectedAspectRatio: { type: String, default: 'free' },
  aspectRatioPresets: { type: Array as PropType<AspectRatioPreset[]>, default: () => [] },
  cropDimensions: {
    type: Object as PropType<{ width: number; height: number }>,
    default: () => ({ width: 0, height: 0 }),
  },
  cropOutputSize: {
    type: Object as PropType<{ width: number; height: number } | null>,
    default: null,
  },
  cropUndersize: {
    type: Object as PropType<{ width: number; height: number } | null>,
    default: null,
  },
  upscaleToTarget: { type: Boolean, default: false },
  transforms: { type: Object as PropType<ImageTransforms>, required: true },
  canPan: { type: Boolean, default: false },
  hasPan: { type: Boolean, default: false },
  selectedText: { type: Object as PropType<StoreText | null>, default: null },
  hasTexts: { type: Boolean, default: false },
  texts: { type: Array as PropType<StoreText[]>, default: () => [] },
  selectedTextId: { type: [String, Number] as PropType<StoreText['id'] | null>, default: null },
  canUndoText: { type: Boolean, default: false },
  canRedoText: { type: Boolean, default: false },
  canUndoTransform: { type: Boolean, default: false },
  canRedoTransform: { type: Boolean, default: false },
  hasDistortion: { type: Boolean, default: false },
  isApplyingDistort: { type: Boolean, default: false },
  canvasWidth: { type: Number, default: 0 },
  canvasHeight: { type: Number, default: 0 },
});

defineEmits([
  'toggle-crop',
  'cancel-crop',
  'undo-crop',
  'set-aspect-ratio',
  'set-crop-width',
  'set-crop-height',
  'center-crop',
  'set-upscale',
  'update:opacity',
  'update:rotation',
  'update:scale',
  'update:border-radius',
  'update:border-width',
  'update:border-color',
  'update:shadow-enabled',
  'update:shadow-offset-x',
  'update:shadow-offset-y',
  'update:shadow-blur',
  'update:shadow-color',
  'update:shadow-opacity',
  'update:skew-x',
  'update:skew-y',
  'toggle-distort',
  'reset-distort',
  'apply-distort',
  'rotate-90',
  'rotate-90-counter',
  'rotate-180',
  'flip-horizontal',
  'flip-vertical',
  'reset-pan',
  'undo-transform',
  'redo-transform',
  'commit-transform',
  'update:text-content',
  'update:text-font-size',
  'update:text-letter-spacing',
  'update:text-font-family',
  'update:text-color',
  'update:text-rotation',
  'update:text-opacity',
  'update:text-bold',
  'update:text-italic',
  'update:text-skew-x',
  'update:text-skew-y',
  'update:text-stroke-width',
  'update:text-stroke-color',
  'update:text-shadow-blur',
  'update:text-shadow-offset-x',
  'update:text-shadow-offset-y',
  'update:text-shadow-color',
  'update:text-position-x',
  'update:text-position-y',
  'update:text-props',
  'align-text-on-canvas',
  'duplicate-text',
  'save-text-history',
  'undo-text',
  'redo-text',
  'delete-text',
  'deselect-text',
  'add-text',
  'select-text-by-id',
  'delete-text-by-id',
]);

/** Aktiver Reiter; EditorView setzt 'image', wenn auf dem Canvas das Bild angeklickt wird */
const activeTab = defineModel<TransformPanelTab>('activeTab', { default: 'image' });

const imageStore = useImageStore();

// Neuer Reiter beginnt oben (das Panel scrollt als Ganzes)
const panelEl = ref<HTMLElement | null>(null);
watch(activeTab, () => {
  if (panelEl.value) panelEl.value.scrollTop = 0;
});

// Auswahl auf dem Canvas (oder über Werkzeugleiste/Liste) öffnet die passenden Einstellungen
watch(
  () => props.selectedTextId,
  (id) => {
    if (id !== null && id !== undefined) activeTab.value = 'text';
  },
  { immediate: true }
);
watch(
  () => [imageStore.selectedShapeId, imageStore.drawTool] as const,
  ([shapeId, drawTool]) => {
    if (shapeId || drawTool) activeTab.value = 'shapes';
  },
  { immediate: true }
);
watch(
  () => props.cropMode,
  (on) => {
    if (on) activeTab.value = 'image';
  },
  { immediate: true }
);

/** Pfeiltasten wechseln den Reiter (WAI-ARIA Tabs) */
function onTabKeydown(event: KeyboardEvent) {
  const ids = TRANSFORM_PANEL_TABS.map((tab) => tab.id);
  const index = ids.indexOf(activeTab.value);
  const targets: Record<string, number> = {
    ArrowRight: (index + 1) % ids.length,
    ArrowLeft: (index - 1 + ids.length) % ids.length,
    Home: 0,
    End: ids.length - 1,
  };
  const next = targets[event.key];
  if (next === undefined) return;
  event.preventDefault();
  activeTab.value = ids[next]!;
  document.getElementById(`transform-tab-${ids[next]}`)?.focus();
}
</script>

<style scoped lang="scss">
// Reiterleiste im UiSegmentedControl-Look, bleibt beim Scrollen oben stehen
.panel-tabs {
  position: sticky;
  top: calc(-1 * var(--ds-space-3));
  z-index: 2;
  display: flex;
  gap: 2px;
  margin: calc(-1 * var(--ds-space-3)) calc(-1 * var(--ds-space-3)) var(--ds-space-3);
  padding: var(--ds-space-3);
  background: var(--ds-surface-0);
  border-bottom: var(--ds-border-width) solid var(--ds-border);
}

.panel-tab {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-1);
  height: var(--ds-control-md);
  padding: 0 var(--ds-space-1);
  border: var(--ds-border-width) solid var(--ds-border);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-1);
  color: var(--ds-text-2);
  font: inherit;
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--ds-duration) var(--ds-ease),
    border-color var(--ds-duration) var(--ds-ease),
    color var(--ds-duration) var(--ds-ease);

  &:hover {
    color: var(--ds-text);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--ds-focus-ring);
  }

  &.active {
    background: var(--ds-accent-soft);
    border-color: var(--ds-accent);
    color: var(--ds-text);
  }
}

.transform-panel {
  width: 280px;
  background: var(--ds-surface-0);
  border-left: var(--ds-border-width) solid var(--ds-border);
  overflow-y: auto;
  padding: var(--ds-space-3);
  position: sticky;
  top: 0;
  height: calc(100vh - var(--external-nav-height, 50px) - var(--header-height, 60px) - 60px);
  align-self: stretch;

  /* Firefox: Standard-Eigenschaften. In Chromium/Safari NICHT setzen – dort
     würden sie die ::-webkit-scrollbar-Stile ersetzen und die Leiste auf macOS
     zur ausgeblendeten Overlay-Leiste machen. */
  @supports not selector(::-webkit-scrollbar) {
    scrollbar-width: thin;
    scrollbar-color: var(--ds-text-3) transparent;
  }

  /* Gut sichtbare Scrollbar (WebKit), wie in der linken Sidebar */
  &::-webkit-scrollbar {
    width: 8px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: var(--ds-text-3);
    border-radius: var(--ds-radius-full);
    border: 2px solid transparent;
    background-clip: content-box;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: var(--ds-text-2);
    background-clip: content-box;
  }
}

@media (max-width: 768px) {
  .transform-panel {
    width: 100%;
    min-width: 100%;
    max-width: 100%;
    height: auto;
    position: static;
    max-height: 40vh;
    border-left: none;
    border-top: var(--ds-border-width) solid var(--ds-border);
  }
}
</style>
