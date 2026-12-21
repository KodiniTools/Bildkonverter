<template>
  <div class="editor-view">
    <div class="editor-container">
      <!-- Toolbar -->
      <EditorToolbar
        :has-image="!!currentImage"
        :is-collage-mode="isCollageMode"
        :can-undo="canUndo"
        :can-redo="canRedo"
        :is-exporting="isExporting"
        @upload="triggerFileInput"
        @undo="undo"
        @redo="redo"
        @exit-collage="exitCollageMode"
        @add-text="addText"
        @preview="openPreview"
        @print="printCurrentImage"
        @copy="copyToClipboard"
        @reset="resetFilters"
        @clear="clearImage"
        @share="shareImage"
        @download="downloadImage"
      >
        <template #upload>
          <input
            ref="fileInput"
            type="file"
            accept="image/*,.avif,.tiff,.tif,.cr2,.cr3,.nef,.arw,.dng,.raf,.orf,.rw2,.pef,.x3f"
            style="display: none"
            @change="handleFileSelect"
          />
        </template>
      </EditorToolbar>

      <!-- Collage-Ebene wird einzeln bearbeitet -->
      <LayerEditBar
        v-if="isEditingLayer && editingLayerName !== null"
        :layer-name="editingLayerName"
        :busy="layerEditBusy"
        @done="finishLayerEdit"
        @cancel="cancelLayerEdit()"
      />

      <!-- Hero-Leiste: Grösse ändern – nur sichtbar, wenn ein Bild geladen ist
           (hochgeladen oder aus der Galerie/Collage hinzugefügt) -->
      <div v-if="currentImage || isCollageMode" class="resize-hero">
        <ResizePanel
          variant="hero"
          :resize-width="resizeWidth"
          :resize-height="resizeHeight"
          :maintain-aspect-ratio="maintainAspectRatio"
          :selected-preset="selectedPreset"
          :natural-width="naturalWidth"
          :natural-height="naturalHeight"
          :resize-spec="resizeSpec"
          :base-width="resizeBaseWidth"
          :base-height="resizeBaseHeight"
          :disabled="!currentImage"
          @update:resize-spec="resizeSpec = $event"
          @update:resize-width="resizeWidth = $event"
          @update:resize-height="resizeHeight = $event"
          @update:maintain-aspect-ratio="maintainAspectRatio = $event"
          @dimension-change="onResizeChange"
          @apply-preset="applySocialPreset"
          @apply-resize="applyResize"
        />
      </div>

      <!-- Main Editor -->
      <div class="editor-main">
        <!-- Sidebar -->
        <aside class="sidebar">
          <ExportPanel
            :output-format="outputFormat"
            :formats="formats"
            :format-info="FORMAT_INFO"
            :current-format-info="currentFormatInfo"
            :supports-quality="supportsQuality"
            :requires-backend="requiresBackend"
            :export-quality="exportQuality"
            :export-transparent="exportTransparent"
            :target-size-available="targetSizeAvailable"
            :target-size-enabled="targetSizeEnabled"
            :target-size-kb="targetSizeKb"
            :target-size-downscale="targetSizeDownscale"
            :size-estimate="currentImage ? sizeEstimate : null"
            :is-estimating="Boolean(currentImage) && isEstimating"
            :exif-available="exifAvailable"
            :keep-exif="keepExif"
            :dpi-available="dpiAvailable"
            :export-dpi="exportDpi"
            @update:keep-exif="keepExif = $event"
            @update:export-dpi="exportDpi = $event"
            @update:target-size-enabled="targetSizeEnabled = $event"
            @update:target-size-kb="targetSizeKb = $event"
            @update:target-size-downscale="targetSizeDownscale = $event"
            @update:output-format="outputFormat = $event"
            @update:export-quality="exportQuality = $event"
            @update:export-transparent="exportTransparent = $event"
          />
          <BackgroundPanel
            :background="layerTools.panelBackground.value"
            :disabled="layerTools.backgroundDisabled.value"
            @update-background="setBackground"
            @render="renderImage"
            @save-history="saveHistory"
          />
          <DetachPanel
            :detached="detachedFromBackground"
            :disabled="!currentImage || isEditingLayer"
            @toggle="handleToggleDetach"
          />
          <!-- Collage: Die Panels darunter wirken auf die ausgewählte Ebene -->
          <LayerTargetHint
            v-if="isCollageMode"
            :layer-name="layerTools.activeLayer.value?.name ?? null"
          />
          <AdjustmentsPanel
            :filters="layerTools.panelFilters.value"
            :sections-open="sectionsOpen"
            :disabled="layerTools.toolsDisabled.value"
            :bg-removal="bgRemovalState"
            @update-filter="setFilter"
            @toggle-section="toggleSection"
            @render="renderImage"
            @save-history="saveHistory"
            @auto-enhance="handleAutoEnhance"
            @remove-background="removeImageBackground"
          />
          <LightColorPanel
            :filters="layerTools.panelFilters.value"
            :sections-open="sectionsOpen"
            :disabled="layerTools.toolsDisabled.value"
            :picking-white="pickingWhite"
            @update-filter="setFilter"
            @toggle-section="toggleSection"
            @render="renderImage"
            @save-history="saveHistory"
            @toggle-pick-white="togglePickWhite"
          />
          <CurvesPanel
            :filters="layerTools.panelFilters.value"
            :sections-open="sectionsOpen"
            :disabled="layerTools.toolsDisabled.value"
            @update-filter="setFilter"
            @toggle-section="toggleSection"
            @render="renderImage"
            @save-history="saveHistory"
          />
          <EffectsPanel
            :filters="layerTools.panelFilters.value"
            :sections-open="sectionsOpen"
            :disabled="layerTools.toolsDisabled.value"
            @update-filter="setFilter"
            @toggle-section="toggleSection"
            @render="renderImage"
            @save-history="saveHistory"
          />
          <!-- Presets -->
          <div class="sidebar-section">
            <h3>{{ $t('editor.sidebar.presets') }}</h3>
            <FilterPresets
              :filters="layerTools.panelFilters.value"
              @apply-preset="handlePresetApply"
            />
          </div>
        </aside>

        <!-- Canvas Area -->
        <div
          class="canvas-area"
          :class="{ 'drag-over': isDraggingFile }"
          @dragenter.prevent="isDraggingFile = true"
          @dragover.prevent="isDraggingFile = true"
          @dragleave.prevent="handleDragLeave"
          @drop.prevent="handleFileDrop"
        >
          <div v-if="!currentImage && !isCollageMode" class="empty-canvas">
            <div class="empty-canvas__header">
              <div class="empty-canvas__icon-wrap">
                <AppIcon name="image" :size="40" />
              </div>
              <h2>{{ $t('editor.canvas.empty.title') }}</h2>
              <p>{{ $t('editor.canvas.empty.description') }}</p>
            </div>

            <!-- Zuletzt lokal gesicherte Bearbeitung fortsetzen -->
            <ResumeProjectCard
              v-if="savedProject"
              :project="savedProject"
              :busy="isRestoringProject"
              @resume="handleResumeProject"
              @discard="handleDiscardProject"
            />

            <div class="upload-cards">
              <!-- Datei wählen -->
              <div
                class="upload-card upload-card--file"
                role="button"
                tabindex="0"
                @click="triggerFileInput"
                @keyup.enter="triggerFileInput"
              >
                <div class="upload-card__icon">
                  <AppIcon name="folder-open" :size="20" />
                </div>
                <div class="upload-card__body">
                  <strong>{{ $t('editor.canvas.empty.button') }}</strong>
                  <span>{{ $t('editor.canvas.empty.uploadDesc') }}</span>
                </div>
              </div>

              <!-- Drag & Drop -->
              <div class="upload-card upload-card--drag">
                <div class="upload-card__icon">
                  <AppIcon name="cloud-upload-alt" :size="20" />
                </div>
                <div class="upload-card__body">
                  <strong>{{ $t('editor.canvas.empty.dragDropTitle') }}</strong>
                  <span>{{ $t('editor.canvas.empty.dragDropDesc') }}</span>
                </div>
              </div>

              <!-- Einfügen -->
              <div class="upload-card upload-card--paste">
                <div class="upload-card__icon">
                  <AppIcon name="clipboard" :size="20" />
                </div>
                <div class="upload-card__body">
                  <strong>{{ $t('editor.canvas.empty.clipboardTitle') }}</strong>
                  <span><kbd>Ctrl</kbd> + <kbd>V</kbd></span>
                </div>
              </div>
            </div>
          </div>

          <div v-else class="canvas-container">
            <canvas
              ref="canvas"
              class="main-canvas"
              :class="{ 'main-canvas--transparent': background.opacity === 0 }"
              :style="{ cursor: crop.cropMode.value || pickingWhite ? 'crosshair' : 'default' }"
              @mousedown="onCanvasMouseDown"
              @mousemove="onCanvasMouseMove"
              @mouseup="onCanvasMouseUp"
              @dblclick="onCanvasDoubleClick"
              @touchstart.prevent="onCanvasTouchStart"
              @touchmove.prevent="onCanvasTouchMove"
              @touchend.prevent="onCanvasTouchEnd"
            ></canvas>
            <!-- Crop Overlay mit Resize-Handles -->
            <CropOverlay
              v-if="crop.cropping.value && scaledCropOverlayStyle"
              :overlay-style="scaledCropOverlayStyle"
              :dragging="crop.isDragging.value"
              :resizing="crop.isResizing.value"
              :label-inside="cropLabelInside"
              :width="crop.cropDimensions.value.width"
              :height="crop.cropDimensions.value.height"
              :output="crop.cropOutputSize.value"
              :circle="crop.isCircleSelection.value"
            />
            <div class="canvas-info">
              <span
                ><AppIcon name="expand-arrows-alt" /> {{ imageWidth }} × {{ imageHeight }}px</span
              >
              <span><AppIcon name="file" /> {{ formatSize(imageSize) }}</span>
              <span><AppIcon name="image" /> {{ currentImageFormat.toUpperCase() }}</span>
              <span
                v-if="autosaveEnabled && autosaveStatus !== 'idle'"
                class="canvas-info__autosave"
                :class="{ 'canvas-info__autosave--error': autosaveStatus === 'error' }"
                :title="$t('editor.project.statusTooltip')"
                role="status"
              >
                <AppIcon :name="autosaveStatus === 'error' ? 'exclamation-circle' : 'save'" />
                {{
                  autosaveStatus === 'error'
                    ? $t('editor.project.statusError')
                    : $t('editor.project.statusSaved')
                }}
              </span>
            </div>
          </div>
        </div>

        <!-- Rechte Spalte: LayerControlPanel im Collage-Modus -->
        <LayerControlPanel
          v-if="isCollageMode"
          :canvas-selected-text-id="selectedTextId"
          @render="renderImage"
          @select-text="onSelectTextFromPanel"
          @preview="handleLayerPreview"
          @edit-layer="startLayerEdit"
        />

        <!-- Rechte Spalte: TransformPanel (Text + Crop + Transform Features) - Normaler Modus -->
        <TransformPanel
          v-else-if="currentImage"
          v-model:active-tab="panelTab"
          :crop-mode="crop.cropMode.value"
          :has-cropped="crop.hasCropped.value"
          :selected-aspect-ratio="crop.selectedAspectRatio.value"
          :aspect-ratio-presets="ASPECT_RATIO_PRESETS"
          :crop-dimensions="panelCropDimensions"
          :crop-output-size="crop.cropOutputSize.value"
          :crop-undersize="crop.cropUndersize.value"
          :upscale-to-target="crop.upscaleToTarget.value"
          :transforms="transform.transforms.value"
          :canvas-width="imageWidth"
          :canvas-height="imageHeight"
          :can-pan="transform.canPan.value"
          :has-pan="transform.hasPan.value"
          :selected-text="selectedTextObject"
          :has-texts="imageStore.texts && imageStore.texts.length > 0"
          :texts="imageStore.texts || []"
          :selected-text-id="selectedTextId"
          :can-undo-text="canUndo"
          :can-redo-text="canRedo"
          :can-undo-transform="canUndo"
          :can-redo-transform="canRedo"
          :has-distortion="transform.hasDistortion.value"
          :is-applying-distort="isApplyingDistort"
          @toggle-crop="handleToggleCrop"
          @cancel-crop="handleCancelCrop"
          @undo-crop="handleUndoCrop"
          @set-aspect-ratio="handleSetAspectRatio"
          @set-crop-width="handleSetCropWidth"
          @set-crop-height="handleSetCropHeight"
          @center-crop="handleCenterCrop"
          @set-upscale="crop.setUpscaleToTarget($event)"
          @update:opacity="handleOpacityUpdate"
          @update:rotation="handleRotationUpdate"
          @update:scale="handleScaleUpdate"
          @update:border-radius="handleBorderRadiusUpdate"
          @update:border-width="handleBorderWidthUpdate"
          @update:border-color="handleBorderColorUpdate"
          @update:shadow-enabled="handleShadowEnabledUpdate"
          @update:shadow-offset-x="handleShadowOffsetXUpdate"
          @update:shadow-offset-y="handleShadowOffsetYUpdate"
          @update:shadow-blur="handleShadowBlurUpdate"
          @update:shadow-color="handleShadowColorUpdate"
          @update:shadow-opacity="handleShadowOpacityUpdate"
          @update:skew-x="handleSkewXUpdate"
          @update:skew-y="handleSkewYUpdate"
          @toggle-distort="handleToggleDistort"
          @reset-distort="handleResetDistort"
          @apply-distort="applyDistortion"
          @rotate-90="handleRotate90"
          @rotate-90-counter="handleRotate90Counter"
          @rotate-180="handleRotate180"
          @flip-horizontal="handleFlipHorizontal"
          @flip-vertical="handleFlipVertical"
          @reset-pan="handleResetPan"
          @undo-transform="undo"
          @redo-transform="redo"
          @commit-transform="handleCommitTransform"
          @update:text-content="handleTextContentUpdate"
          @update:text-font-size="handleTextFontSizeUpdate"
          @update:text-letter-spacing="handleTextLetterSpacingUpdate"
          @update:text-font-family="handleTextFontFamilyUpdate"
          @update:text-color="handleTextColorUpdate"
          @update:text-rotation="handleTextRotationUpdate"
          @update:text-opacity="handleTextOpacityUpdate"
          @update:text-bold="handleTextBoldUpdate"
          @update:text-italic="handleTextItalicUpdate"
          @update:text-skew-x="handleTextSkewXUpdate"
          @update:text-skew-y="handleTextSkewYUpdate"
          @update:text-stroke-width="handleTextStrokeWidthUpdate"
          @update:text-stroke-color="handleTextStrokeColorUpdate"
          @update:text-shadow-blur="handleTextShadowBlurUpdate"
          @update:text-shadow-offset-x="handleTextShadowOffsetXUpdate"
          @update:text-shadow-offset-y="handleTextShadowOffsetYUpdate"
          @update:text-shadow-color="handleTextShadowColorUpdate"
          @update:text-position-x="handleTextPositionXUpdate"
          @update:text-position-y="handleTextPositionYUpdate"
          @update:text-props="handleTextPropsUpdate"
          @align-text-on-canvas="handleAlignTextOnCanvas"
          @duplicate-text="handleDuplicateText"
          @save-text-history="saveHistory"
          @undo-text="undo"
          @redo-text="redo"
          @delete-text="handleDeleteText"
          @deselect-text="handleDeselectText"
          @add-text="addText"
          @select-text-by-id="onSelectTextFromPanel"
          @delete-text-by-id="handleDeleteTextById"
        />
      </div>
    </div>

    <!-- Preview Modal -->
    <PreviewModal
      :show="showPreviewModal"
      :original-src="originalPreviewSrc"
      :edited-src="editedPreviewSrc"
      @close="closePreview"
    />

    <!-- Export Dialog (Download oder Teilen) -->
    <ExportDialog
      v-model:filename="exportDialogFilename"
      :open="showExportDialog"
      :mode="exportDialogMode"
      :has-share-file="!!pendingShareFile"
      :extension="outputFormat"
      :is-exporting="isExporting"
      @close="closeExportDialog"
      @confirm="confirmExportDialog"
      @share-now="shareNow"
    />

    <!-- Weiterleitungs-Angebot nach erfolgreichem Download -->
    <ForwardOfferDialog
      :open="showForwardOffer"
      @dismiss="dismissForwardOffer"
      @forward="forwardTo"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount, onUnmounted, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useImageStore } from '@/stores/imageStore';
import { useTextModal } from '@/composables/useTextModal';
import { useConfirm } from '@/composables/useConfirm';
import { useCrop, ASPECT_RATIO_PRESETS } from '@/composables/useCrop';
import { useTransform } from '@/composables/useTransform';
import {
  useFilterManagement,
  DEFAULT_FILTERS,
  type EditorBackground,
  type EditorFilters,
} from '@/composables/useFilterManagement';
import { useResizeManager } from '@/composables/useResizeManager';
import { useImageLayerInteraction } from '@/composables/useImageLayerInteraction';
import { useCanvasRenderer } from '@/composables/useCanvasRenderer';
import { useImageLoader } from '@/composables/useImageLoader';
import { imageHasTransparency } from '@/utils/formatInfo';
import {
  ADVISOR_HANDOFF_QUERY,
  takeAdvisorHandoff,
  type AdvisorHandoff,
} from '@/lib/format-advisor/editorHandoff';
import { FORMAT_INFO, SUPPORTED_FORMATS, getFormatInfo } from '@/utils/exportUtils';

import TransformPanel from '@/components/features/TransformPanel.vue';
import type { TransformPanelTab } from '@/components/features/transformPanelTabs';
import EditorToolbar from '@/components/editor/toolbar/EditorToolbar.vue';
import CropOverlay from '@/components/editor/canvas/CropOverlay.vue';
import ExportDialog from '@/components/editor/dialogs/ExportDialog.vue';
import ForwardOfferDialog from '@/components/editor/dialogs/ForwardOfferDialog.vue';
import AppIcon from '@/components/ui/AppIcon.vue';
import LayerControlPanel from '@/components/features/LayerControlPanel.vue';
import FilterPresets from '@/components/editor/FilterPresets.vue';
import ExportPanel from '@/components/editor/sidebar/ExportPanel.vue';
import BackgroundPanel from '@/components/editor/sidebar/BackgroundPanel.vue';
import DetachPanel from '@/components/editor/sidebar/DetachPanel.vue';
import AdjustmentsPanel from '@/components/editor/sidebar/AdjustmentsPanel.vue';
import LayerTargetHint from '@/components/editor/sidebar/LayerTargetHint.vue';
import LayerEditBar from '@/components/editor/toolbar/LayerEditBar.vue';
import { autoEnhanceFromImage, isNeutralEnhance } from '@/utils/autoEnhance';
import { averageColor, whiteBalanceFromSample } from '@/utils/whiteBalance';
import { useBackgroundRemoval } from '@/composables/editor/useBackgroundRemoval';
import { useCollageLayerTools } from '@/composables/editor/useCollageLayerTools';
import { useLayerEdit } from '@/composables/editor/useLayerEdit';
import LightColorPanel from '@/components/editor/sidebar/LightColorPanel.vue';
import CurvesPanel from '@/components/editor/sidebar/CurvesPanel.vue';
import EffectsPanel from '@/components/editor/sidebar/EffectsPanel.vue';
import ResizePanel from '@/components/editor/sidebar/ResizePanel.vue';
import PreviewModal from '@/components/editor/PreviewModal.vue';
import { useTransformHandlers } from '@/composables/editor/useTransformHandlers';
import { useEditorText } from '@/composables/editor/useEditorText';
import { useCanvasInteraction } from '@/composables/editor/useCanvasInteraction';
import { useEditorDistort } from '@/composables/editor/useEditorDistort';
import { useEditorKeyboard } from '@/composables/editor/useEditorKeyboard';
import { useImageInfo } from '@/composables/editor/useImageInfo';
import { useEditorHistory } from '@/composables/editor/useEditorHistory';
import { useEditorResize } from '@/composables/editor/useEditorResize';
import { useEditorDetach } from '@/composables/editor/useEditorDetach';
import { useEditorExport } from '@/composables/editor/useEditorExport';
import { useEditorPreview } from '@/composables/editor/useEditorPreview';
import { useShapeInteraction } from '@/composables/editor/useShapeInteraction';
import { useCropOverlay } from '@/composables/editor/useCropOverlay';
import { useProjectAutosave } from '@/composables/editor/useProjectAutosave';
import ResumeProjectCard from '@/components/editor/canvas/ResumeProjectCard.vue';
import { logger } from '@/utils/logger';
import { receiveHomeHandoff } from '@/composables/useHomeHandoff';
import { onAdjustmentReady } from '@/utils/imageAdjustments';
import { scaleTextsToCanvas } from '@/utils/textLayout';
import { scaleShapesToCanvas } from '@/utils/shapes';
import type { LocationQueryValue } from 'vue-router';
import type { EditorImage } from '@/composables/editor/types';
import type { StoreText } from '@/stores/image/types';
import type { PresetFilters } from '@/composables/presets/defaultPresets';
import type { AspectRatioPreset } from '@/composables/useCrop';
import { context2d } from '@/utils/canvas2d';

const { t } = useI18n({ useScope: 'global' });
const route = useRoute();
const router = useRouter();
const imageStore = useImageStore();
const textModal = useTextModal();
const { confirm: confirmDialog } = useConfirm();

// ===== CORE REFS =====
const fileInput = ref<HTMLInputElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const currentImage = ref<EditorImage | null>(null);
const originalImage = ref<HTMLImageElement | null>(null);
const originalImageDataUrl = ref(''); // Speichert das Original als Data URL
const outputFormat = ref('png');
const currentImageFormat = ref(''); // Format des hochgeladenen Bildes
const currentFileName = ref(''); // Dateiname ohne Endung (für Export und Ebenen)
const sourceFile = ref<File | null>(null); // Originaldatei (EXIF beim Export übernehmen)

// ===== TEXT INTERACTION STATE =====
const selectedTextId = ref<StoreText['id'] | null>(null);
const isDraggingText = ref(false);
const dragOffset = ref({ x: 0, y: 0 });

// ===== PAN INTERACTION STATE =====
const isPanning = ref(false);
const panStart = ref({ x: 0, y: 0 });
const isSpacePressed = ref(false);

// ===== COLLAGE MODE STATE =====
const isCollageMode = ref(false);
// Reiter des rechten Panels; folgt der Auswahl auf dem Canvas
const panelTab = ref<TransformPanelTab>('image');
// true, wenn das Basisbild als freie Ebene abgelöst ist (geteilt mit Detach und Historie)
const detachedFromBackground = ref(false);

// ===== DRAG & DROP STATE =====
const isDraggingFile = ref(false);

// ===== COMPOSABLES =====

// Crop Composable
const crop = useCrop();

// Transform Composable
const transform = useTransform();

// Filter Management Composable
const filterManagement = useFilterManagement({
  onFilterChange: () => renderImage(),
});
const { filters, background, sectionsOpen, currentPreset } = filterManagement;

// Ziel der linken Panels: Hauptbild bzw. im Collage-Modus die ausgewählte Ebene
const layerTools = useCollageLayerTools({
  isCollageMode,
  currentImage,
  filters,
  background,
  imageStore,
});

// Die Sidebar-Panels verändern ihre Props nicht, sondern melden Änderungen;
// gesetzt wird hier, neu gezeichnet über das render-Ereignis der Panels.
function setFilter(name: string, value: number | string) {
  layerTools.setFilter(name, value);
}
function setBackground<K extends keyof EditorBackground>(property: K, value: EditorBackground[K]) {
  layerTools.setBackground(property, value);
}
const toggleSection = filterManagement.toggleSection;

// Resize Manager Composable
const resizeManager = useResizeManager({
  getCurrentDimensions: () => ({
    width: canvas.value?.width || 0,
    height: canvas.value?.height || 0,
  }),
  onResize: () => {
    // Resize wird in applyResize() gehandhabt
  },
});
const {
  resizeWidth,
  resizeHeight,
  maintainAspectRatio,
  naturalWidth,
  naturalHeight,
  originalWidth: resizeBaseWidth,
  originalHeight: resizeBaseHeight,
} = resizeManager;

// Image Layer Interaction Composable (für Collage-Modus)
const layerInteraction = useImageLayerInteraction(canvas);

// ===== Canvas Renderer Composable =====
const canvasRenderer = useCanvasRenderer({
  canvas,
  currentImage,
  isCollageMode,
  imageStore,
  transform,
  filters,
  background,
  selectedTextId,
});
const {
  renderImage: _renderImageCore,
  renderImageForExport,
  getDistortHandlePoints,
  getDistortGeometry,
} = canvasRenderer;

const {
  imageWidth,
  imageHeight,
  imageSize,
  updateImageDimensions,
  updateImageSize,
  updateImageInfo,
  formatSize,
} = useImageInfo({ canvas, outputFormat });

// Wird nach useEditorExport gesetzt; renderImage kann schon vorher laufen
let scheduleExportEstimate = () => {};

function renderImage() {
  _renderImageCore();
  updateImageDimensions();
  scheduleExportEstimate();
}

// Fertige Worker-Tonwerte nachzeichnen (Vorschau rendert vorher mit Platzhalter)
const offAdjustmentReady = onAdjustmentReady(() => renderImage());

// Die einzige Undo/Redo-Historie (Bild, Filter, Transform, Texte, Crop, Ebenen);
// wird im imageStore registriert, damit Ebenen-Panel und Text-Dialog sie nutzen
const {
  canUndo,
  canRedo,
  saveHistory,
  undo,
  redo,
  resetHistory,
  unregisterHistory,
  history,
  historyIndex,
  restoreSnapshot,
  suspendHistory,
  resumeHistory,
} = useEditorHistory({
  canvas,
  currentImage,
  isCollageMode,
  detachedFromBackground,
  selectedTextId,
  filters,
  background,
  imageStore,
  filterManagement,
  transform,
  resizeManager,
  crop,
  renderImage,
  updateImageInfo,
});

// Projekt speichern: Bearbeitung automatisch lokal sichern (IndexedDB) und
// beim nächsten Besuch zum Fortsetzen anbieten
const projectAutosave = useProjectAutosave({
  canvas,
  history,
  historyIndex,
  currentFileName,
  currentImageFormat,
  originalImageDataUrl,
  originalImage,
  sourceFile,
  restoreSnapshot,
  onError: () => window.$toast?.warning(t('toast.editor.projectSaveFailed')),
});
const {
  enabled: autosaveEnabled,
  status: autosaveStatus,
  savedProject,
  isRestoring: isRestoringProject,
} = projectAutosave;

async function handleResumeProject() {
  let resumed = false;
  try {
    resumed = await projectAutosave.resumeProject();
  } catch (error) {
    logger.error('Projekt fortsetzen fehlgeschlagen:', error);
  }
  if (!resumed || (!currentImage.value && !isCollageMode.value)) {
    window.$toast?.error(t('toast.editor.projectResumeFailed'));
    return;
  }
  // Ebenen-Modus: Store-Canvas für Ebenen-Interaktion anbinden
  if (isCollageMode.value && canvas.value) imageStore.initCanvas(canvas.value);
  renderImage();
  updateImageInfo();
  window.$toast?.success(t('toast.editor.projectResumed'));
}

async function handleDiscardProject() {
  await projectAutosave.discardProject();
  window.$toast?.info(t('toast.editor.projectDiscarded'));
}

// Ein anderes Bild wurde geöffnet: Angebot ausblenden (die Sicherung wird überschrieben)
watch(
  () => history.value.length,
  (length) => {
    if (length > 0 && savedProject.value && !isRestoringProject.value) {
      projectAutosave.dismissOffer();
    }
  }
);

// Seite wird verlassen/verborgen: ausstehende Sicherung sofort schreiben
function flushAutosave() {
  void projectAutosave.flush();
}
function handleVisibilityChange() {
  if (document.visibilityState === 'hidden') flushAutosave();
}

// Größe ändern: Live-Vorschau, Presets, Anwenden
const { selectedPreset, resizeSpec, onResizeChange, applySocialPreset, applyResize, commitResize } =
  useEditorResize({
    canvas,
    currentImage,
    resizeManager,
    renderImage,
    updateImageSize,
    saveHistory,
    t,
  });

// Bild vom Hintergrund lösen / wieder verbinden
const { handleToggleDetach } = useEditorDetach({
  canvas,
  currentImage,
  originalImage,
  isCollageMode,
  detachedFromBackground,
  background,
  currentFileName,
  imageStore,
  filterManagement,
  transform,
  resizeManager,
  renderImage,
  renderImageForExport,
  updateImageInfo,
  saveHistory,
  t,
});

// Export-Dialog, Drucken, Weiterleitung an andere Kodini-Tools
const {
  exportQuality,
  isExporting,
  exportTransparent,
  showExportDialog,
  exportDialogMode,
  pendingShareFile,
  exportDialogFilename,
  targetSizeEnabled,
  targetSizeKb,
  targetSizeDownscale,
  targetSizeAvailable,
  sizeEstimate,
  isEstimating,
  scheduleEstimate,
  keepExif,
  exifAvailable,
  exportDpi,
  dpiAvailable,
  showForwardOffer,
  downloadImage,
  shareImage,
  confirmExportDialog,
  closeExportDialog,
  shareNow,
  copyToClipboard,
  printCurrentImage,
  forwardTo,
  dismissForwardOffer,
} = useEditorExport({
  canvas,
  outputFormat,
  currentFileName,
  sourceFile,
  imageStore,
  renderImage,
  renderImageForExport,
  t,
});
scheduleExportEstimate = scheduleEstimate;

// Vorher/Nachher-Vorschau
const {
  showPreviewModal,
  originalPreviewSrc,
  editedPreviewSrc,
  openPreview,
  handleLayerPreview,
  closePreview,
} = useEditorPreview({
  canvas,
  currentImage,
  originalImageDataUrl,
  imageStore,
  renderImage,
  renderImageForExport,
});

// Image Loader Composable
const {
  loadFileIntoEditor,
  handleFileSelect,
  handleDragLeave,
  handleFileDrop,
  handlePaste,
  loadGalleryImage,
  reloadImageLayers,
} = useImageLoader({
  currentImageFormat,
  originalImageDataUrl,
  originalImage,
  isDraggingFile,
  imageStore,
  currentFileName,
  sourceFile,
  onImageReady: (img) => loadImage(img, { replace: true }),
});

// Collage-Ebene vorübergehend als Einzelbild bearbeiten (alle Editor-Werkzeuge)
const {
  editingLayerName,
  isEditingLayer,
  layerEditBusy,
  startLayerEdit,
  finishLayerEdit,
  cancelLayerEdit,
} = useLayerEdit({
  canvas,
  currentImage,
  originalImage,
  originalImageDataUrl,
  currentFileName,
  currentImageFormat,
  sourceFile,
  exportTransparent,
  isCollageMode,
  detachedFromBackground,
  filters,
  background,
  cropActive: crop.cropMode,
  canUndo,
  imageStore,
  selectedTextId,
  loadEditorImage: (img) => loadImage(img),
  renderImage,
  renderImageForExport,
  saveHistory,
  suspendHistory,
  resumeHistory,
  editSignature: () =>
    JSON.stringify([
      transform.transforms.value,
      filters.value,
      imageStore.texts.length,
      imageStore.shapes.length,
    ]),
  confirmDiscard: () =>
    confirmDialog(t('editor.layerEdit.discardMessage'), {
      title: t('editor.layerEdit.discardTitle'),
      confirmText: t('editor.layerEdit.discardConfirm'),
      cancelText: t('confirm.cancel'),
      variant: 'warning',
    }),
  t,
});

const formats = SUPPORTED_FORMATS;

// Computed (canUndo, canRedo kommen jetzt vom imageHistory Composable)

// Aktuell ausgewählter Text als Objekt
const selectedTextObject = computed(() => {
  if (!selectedTextId.value || !imageStore.texts) return null;
  return imageStore.texts.find((t) => t.id === selectedTextId.value) || null;
});

// ===== NEU: Format-Info Computed Properties =====
const currentFormatInfo = computed(() => {
  return getFormatInfo(outputFormat.value);
});

const supportsQuality = computed(() => {
  return currentFormatInfo.value?.supportsQuality || false;
});

const requiresBackend = computed(() => {
  return currentFormatInfo.value?.requiresBackend || false;
});

// Crop-Overlay in Anzeige-Koordinaten (Canvas wird per CSS skaliert)
const { scaledCropOverlayStyle, cropLabelInside, panelCropDimensions } = useCropOverlay({
  canvas,
  cropOverlayStyle: crop.cropOverlayStyle,
  cropping: crop.cropping,
  cropDimensions: crop.cropDimensions,
});

// Image info (reactive refs statt computed für bessere Kontrolle)
// Bild-Infos (Breite/Höhe/Dateigröße) siehe useImageInfo-Composable oben.

// Methods
function triggerFileInput() {
  fileInput.value?.click();
}

/**
 * @param img  Neues Bild
 * @param options.replace  Neues Bild ersetzt ein geladenes Bild:
 *   vorhandene Texte werden proportional an die neue Größe angepasst.
 * @param options.previousSize  intern (Retry)
 */
async function loadImage(
  img: HTMLImageElement,
  options: { replace?: boolean; previousSize?: { width: number; height: number } | null } = {}
): Promise<void> {
  // Bisherige Canvas-Größe merken (nur beim Ersetzen eines geladenen Bildes)
  const previousSize =
    options.previousSize !== undefined
      ? options.previousSize
      : options.replace && currentImage.value && canvas.value
        ? { width: canvas.value.width, height: canvas.value.height }
        : null;

  currentImage.value = img;

  // Reset Crop-Zustand über Composable
  crop.resetCropState();

  // Transformationen für neues Bild zurücksetzen
  transform.resetTransforms();

  // Warte bis Vue das Canvas gerendert hat
  await nextTick();

  // Prüfe ob canvas bereit ist
  if (!canvas.value) {
    logger.warn('⚠️ Canvas noch nicht initialisiert, warte...');
    setTimeout(() => loadImage(img, { previousSize }), 50);
    return;
  }

  // Set canvas size to original image resolution
  // CSS (max-width/max-height) handles display scaling — canvas stores full resolution
  canvas.value.width = img.width;
  canvas.value.height = img.height;

  // Texte und Formen bleiben beim Ersetzen erhalten – an neue Größe anpassen
  if (previousSize) {
    const nextSize = { width: img.width, height: img.height };
    scaleTextsToCanvas(imageStore.texts, previousSize, nextSize);
    scaleShapesToCanvas(imageStore.shapes, previousSize, nextSize);
  }

  // Initialisiere ResizeManager mit korrektem Seitenverhältnis
  resizeManager.initFromDimensions(img.width, img.height);

  // Bild mit durchsichtigen Stellen: Transparenz beim Export (PNG, WebP, AVIF)
  // von Anfang an behalten; der Schalter im Export bleibt änderbar
  exportTransparent.value = imageHasTransparency(img, img.width, img.height);

  renderImage();
  updateImageInfo();
  saveHistory();
}

async function resetFilters() {
  if (!currentImage.value || !originalImage.value) return;

  const confirmed = await confirmDialog(t('confirm.editor.resetMessage'), {
    title: t('confirm.editor.resetTitle'),
    confirmText: t('confirm.reset'),
    cancelText: t('confirm.cancel'),
    variant: 'warning',
  });
  if (!confirmed) return;

  // Filter und Hintergrund über Composable zurücksetzen
  filterManagement.resetAll();

  // Crop-Modus über Composable zurücksetzen
  crop.resetCropState();

  // Transform-Zustand über Composable zurücksetzen
  transform.resetTransforms();

  // Abgelösten Zustand (freie Ebene) auflösen und zurück in den Einzelbild-Modus
  if (detachedFromBackground.value || isCollageMode.value) {
    imageStore.clearImageLayers();
    imageStore.selectImageLayer(null);
    detachedFromBackground.value = false;
    isCollageMode.value = false;
    layerInteraction.removeListeners();
  }

  // Alle Texte und Formen entfernen
  imageStore.texts.splice(0, imageStore.texts.length);
  selectedTextId.value = null;
  imageStore.clearShapes();

  // Bild auf Original zurücksetzen
  currentImage.value = originalImage.value;

  // Canvas auf Original-Dimensionen zurücksetzen
  const maxWidth = 1200;
  const maxHeight = 800;
  let width: number = originalImage.value.width;
  let height: number = originalImage.value.height;

  if (width > maxWidth || height > maxHeight) {
    const ratio = Math.min(maxWidth / width, maxHeight / height);
    width *= ratio;
    height *= ratio;
  }

  // Der Editor zeigt das Canvas, sobald ein Bild geladen ist (wie bisher ohne Prüfung)
  canvas.value!.width = width;
  canvas.value!.height = height;

  // Initialisiere ResizeManager mit korrektem Seitenverhältnis
  resizeManager.initFromDimensions(width, height);

  // Neu zeichnen
  renderImage();
  updateImageInfo();

  // History zurücksetzen und neuen Startpunkt setzen
  resetHistory();
  saveHistory();

  logger.log('✅ Bild auf Originalzustand zurückgesetzt');

  if (window.$toast) {
    window.$toast.success(t('toast.editor.imageReset', 'Bild zurückgesetzt'));
  }
}

function exitCollageMode() {
  imageStore.clearImageLayers();
  isCollageMode.value = false;
  layerInteraction.removeListeners();
  router.push('/gallery');
}

async function clearImage() {
  if (!currentImage.value && !isCollageMode.value) return;
  // Einzelbearbeitung einer Ebene: „Löschen“ verwirft sie, die Collage bleibt
  if (isEditingLayer.value) {
    await cancelLayerEdit();
    return;
  }

  const confirmMessage = isCollageMode.value
    ? t('confirm.editor.clearCollageMessage')
    : t('confirm.editor.clearMessage');
  const confirmTitle = t('confirm.editor.clearTitle');
  const confirmed = await confirmDialog(confirmMessage, {
    title: confirmTitle,
    confirmText: t('confirm.delete'),
    cancelText: t('confirm.cancel'),
    variant: 'danger',
  });
  if (!confirmed) return;

  // Im Collage-Modus: Layer löschen
  if (isCollageMode.value) {
    imageStore.clearImageLayers();
    isCollageMode.value = false;
    layerInteraction.removeListeners();
  }
  detachedFromBackground.value = false;

  // Bild und Daten zurücksetzen
  currentImage.value = null;
  originalImage.value = null;
  originalImageDataUrl.value = ''; // Original-Bild Data URL zurücksetzen
  sourceFile.value = null;
  currentImageFormat.value = ''; // Format zurücksetzen

  // Image-Info zurücksetzen
  imageWidth.value = 0;
  imageHeight.value = 0;
  imageSize.value = 0;

  // Canvas leeren
  if (canvas.value) {
    const ctx = context2d(canvas.value);
    ctx.clearRect(0, 0, canvas.value.width, canvas.value.height);
    canvas.value.width = 0;
    canvas.value.height = 0;
  }

  // Filter zurücksetzen
  filters.value = { ...DEFAULT_FILTERS };
  currentPreset.value = null;

  // Crop-Modus über Composable zurücksetzen
  crop.resetCropState();

  // Transform-Zustand über Composable zurücksetzen
  transform.resetTransforms();

  // History zurücksetzen
  resetHistory();

  // Resize-Werte zurücksetzen
  // Startwert des ResizeManagers; die Leiste ist ohne Bild ausgeblendet und
  // das nächste Bild setzt die Werte über initFromDimensions
  resizeWidth.value = 0;
  resizeHeight.value = 0;

  // Texte und Formen gehören zum gelöschten Bild (wie in resetToOriginal)
  imageStore.texts.splice(0, imageStore.texts.length);
  selectedTextId.value = null;
  imageStore.clearShapes();

  // File Input zurücksetzen
  if (fileInput.value) {
    fileInput.value.value = '';
  }

  logger.log('🗑️ Bild erfolgreich gelöscht');
  if (window.$toast) {
    window.$toast.success(t('toast.editor.imageDeleted'));
  }
}

// Weißabgleich per Pipette: nächster Klick auf die Leinwand setzt den Graupunkt.
// Die Probe (5×5 px) stammt aus der gerenderten Leinwand; Temperatur und Tönung
// werden als normale Reglerwerte gesetzt und landen im Verlauf.
const pickingWhite = ref(false);

function togglePickWhite() {
  pickingWhite.value = !pickingWhite.value && !layerTools.toolsDisabled.value;
}

function pickWhitePoint(pos: { x: number; y: number }) {
  pickingWhite.value = false;
  let sample = null;
  if (isCollageMode.value) {
    // Collage: Probe aus der ausgewählten Ebene selbst (ohne Deckkraft,
    // Hintergrund und darüberliegende Ebenen)
    const result = layerTools.sampleLayerAt(pos);
    if (result === 'outside') {
      window.$toast?.warning(t('toast.editor.whiteBalanceOutsideLayer'));
      return;
    }
    sample = result;
  } else {
    const ctx = canvas.value?.getContext('2d');
    if (!ctx) return;
    const x = Math.max(0, Math.round(pos.x) - 2);
    const y = Math.max(0, Math.round(pos.y) - 2);
    try {
      sample = averageColor(ctx.getImageData(x, y, 5, 5).data);
    } catch (e) {
      logger.warn('Pipette: Leinwand nicht lesbar', e);
    }
  }
  const values = sample ? whiteBalanceFromSample(sample, layerTools.panelFilters.value) : null;
  if (!values) {
    window.$toast?.warning(t('toast.editor.whiteBalanceUnsuitable'));
    return;
  }
  if (layerTools.applyLayerAdjustments(values)) renderImage();
  else filterManagement.applyAdjustments(values);
  saveHistory();
  window.$toast?.success(t('toast.editor.whiteBalanceSet'));
}

// Auto-Verbessern: Werte aus dem Histogramm des (ungefilterten) Bildes, gesetzt
// als normale Reglerwerte – sichtbar, nachjustierbar und rückgängig zu machen.
function handleAutoEnhance() {
  const image = layerTools.toolImage.value;
  if (!image) return;
  let values;
  try {
    values = autoEnhanceFromImage(image);
  } catch (e) {
    logger.warn('Auto-Verbessern nicht möglich:', e);
    window.$toast?.error(t('toast.editor.autoEnhanceFailed'));
    return;
  }
  if (isNeutralEnhance(values)) {
    window.$toast?.info(t('toast.editor.autoEnhanceNeutral'));
    return;
  }
  if (layerTools.applyLayerAdjustments(values)) renderImage();
  else filterManagement.applyAdjustments(values);
  saveHistory();
  window.$toast?.success(t('toast.editor.autoEnhanced'));
}

function handlePresetApply(preset: { id: string; filters?: PresetFilters }) {
  // Collage: Preset auf die ausgewählte Ebene, sonst aufs Hauptbild
  if (layerTools.applyLayerPreset(preset)) renderImage();
  else filterManagement.applyPreset(preset);

  // Speichere in History
  saveHistory();
}

// ===== CROP FUNCTIONS (jetzt über useCrop Composable) =====

function handleToggleCrop() {
  const result = crop.toggleCropMode();
  if (result === 'finish') {
    handleFinishCrop();
  } else if (result === 'activated' && canvas.value) {
    // Setze Canvas-Größe für Seitenverhältnis-Berechnung
    crop.setCanvasSize(canvas.value.width, canvas.value.height);
  }
}

function handleCancelCrop() {
  crop.cancelCrop();
}

function handleFinishCrop() {
  crop.finishCrop({
    canvas,
    currentImage,
    filters,
    imageStore,
    borderRadiusBeforeCrop: transform.transforms.value.borderRadius,
    onCropComplete: (img, width, height, isCircleCrop, output) => {
      currentImage.value = img;
      // finishCrop läuft nur mit vorhandenem Canvas
      canvas.value!.width = width;
      canvas.value!.height = height;
      resizeManager.initFromDimensions(width, height);

      // Umrissform einer übernommenen Verzerrung passt nicht mehr zum Ausschnitt
      transform.clearShape();

      // Bei Kreis-Zuschnitt automatisch borderRadius auf 50% setzen
      if (isCircleCrop) {
        transform.setBorderRadius(50);
      }

      renderImage();

      // Social-Media-Preset: auf die Zielgröße skalieren (gleicher Weg wie
      // "Größe ändern"; Zuschnitt + Skalieren = ein Undo-Schritt). Vergrößert
      // wird nur, wenn der Nutzer es im Panel ausdrücklich eingeschaltet hat.
      if (output && (output.width !== width || output.height !== height)) {
        commitResize(output.width, output.height, { silent: true });
        return output;
      }

      updateImageSize(); // Dateigröße neu berechnen nach Crop
      saveHistory();
    },
  });
}

function handleUndoCrop() {
  crop.undoCrop({
    imageStore,
    onUndoComplete: (img, beforeCropData) => {
      currentImage.value = img;
      // Rückgängig ist nur nach einem Zuschnitt mit Canvas möglich
      canvas.value!.width = beforeCropData.width;
      canvas.value!.height = beforeCropData.height;
      resizeManager.initFromDimensions(beforeCropData.width, beforeCropData.height);
      // Die Sicherung ist eine vollständige Kopie der Editor-Filter (finishCrop)
      filters.value = { ...beforeCropData.filters } as EditorFilters;
      // BorderRadius auf den Wert vor dem Zuschnitt zurücksetzen (wichtig für Kreis-Preset)
      transform.setBorderRadius(beforeCropData.borderRadius ?? 0);
      renderImage();
      updateImageSize(); // Dateigröße neu berechnen nach Undo
      saveHistory();
    },
  });
}

function handleSetAspectRatio(ratioId: AspectRatioPreset['id']) {
  crop.setAspectRatio(ratioId);
}

// Pixelgenaue Zuschnittgröße über die Eingabefelder im Crop-Panel
function handleSetCropWidth(width: number) {
  crop.setCropWidth(width);
}

function handleSetCropHeight(height: number) {
  crop.setCropHeight(height);
}

// Zuschnittbereich mittig im Canvas positionieren
function handleCenterCrop() {
  crop.centerCropBox();
}

// ===== TRANSFORM FUNCTIONS =====

const {
  handleOpacityUpdate,
  handleRotationUpdate,
  handleScaleUpdate,
  handleBorderRadiusUpdate,
  handleBorderWidthUpdate,
  handleBorderColorUpdate,
  handleShadowEnabledUpdate,
  handleShadowOffsetXUpdate,
  handleShadowOffsetYUpdate,
  handleShadowBlurUpdate,
  handleShadowColorUpdate,
  handleShadowOpacityUpdate,
  handleSkewXUpdate,
  handleSkewYUpdate,
  handleRotate90,
  handleRotate90Counter,
  handleRotate180,
  handleFlipHorizontal,
  handleFlipVertical,
  handleResetPan,
  handleToggleDistort,
  handleResetDistort,
  handleCommitTransform,
} = useTransformHandlers({ transform, renderImage, t, saveHistory });

// Verzerrung übernehmen (ins Bild backen, danach wirken Rahmen/Schatten/Ecken wieder)
const { isApplyingDistort, applyDistortion } = useEditorDistort({
  canvas,
  currentImage,
  transform,
  resizeManager,
  renderImage,
  updateImageSize,
  saveHistory,
  t,
});

// Hintergrund entfernen (KI im Browser, Modell in public/models)
const { bgRemovalState, removeImageBackground } = useBackgroundRemoval({
  currentImage,
  isCollageMode,
  background,
  outputFormat,
  exportTransparent,
  renderImage,
  updateImageSize,
  saveHistory,
  t,
  getLayerTarget: () => {
    const layer = layerTools.activeLayer.value;
    if (!layer?.image) return null;
    const id = layer.id;
    return {
      image: layer.image,
      replace: (img, url) => imageStore.replaceImageLayerImage(id, img, url),
    };
  },
});

// ===== TEXT FUNCTIONS =====

const {
  addText,
  handleTextContentUpdate,
  handleTextFontSizeUpdate,
  handleTextColorUpdate,
  handleTextRotationUpdate,
  handleTextOpacityUpdate,
  handleTextBoldUpdate,
  handleTextItalicUpdate,
  handleTextSkewXUpdate,
  handleTextLetterSpacingUpdate,
  handleTextPropsUpdate,
  handleAlignTextOnCanvas,
  handleDuplicateText,
  handleTextSkewYUpdate,
  handleTextStrokeWidthUpdate,
  handleTextStrokeColorUpdate,
  handleTextShadowOffsetXUpdate,
  handleTextShadowOffsetYUpdate,
  handleTextShadowColorUpdate,
  handleTextPositionXUpdate,
  handleTextPositionYUpdate,
  handleTextFontFamilyUpdate,
  handleTextShadowBlurUpdate,
  handleDeleteText,
  handleDeleteTextById,
  handleDeselectText,
} = useEditorText({
  currentImage,
  canvas,
  imageStore,
  selectedTextId,
  renderImage,
  saveHistory,
});

// Formen: Auswählen, Verschieben, Größe und Drehen auf dem Canvas
const shapeInteraction = useShapeInteraction({ canvas, imageStore, renderImage, saveHistory });

const {
  onSelectTextFromPanel,
  onCanvasMouseDown,
  onCanvasMouseMove,
  onCanvasMouseUp,
  onCanvasDoubleClick,
  onCanvasTouchStart,
  onCanvasTouchMove,
  onCanvasTouchEnd,
  handleGlobalMouseMove,
  handleGlobalMouseUp,
} = useCanvasInteraction({
  canvas,
  isSpacePressed,
  isPanning,
  panStart,
  isCollageMode,
  selectedTextId,
  isDraggingText,
  dragOffset,
  transform,
  crop,
  layerInteraction,
  imageStore,
  textModal,
  renderImage,
  handleFinishCrop,
  saveHistory,
  getDistortHandlePoints,
  getDistortGeometry,
  shapeInteraction,
  colorPicker: { active: pickingWhite, pick: pickWhitePoint },
  onImagePicked: () => {
    panelTab.value = 'image';
  },
});

function handleFontsLoaded() {
  renderImage();
}

// Zeichenmodus: Fadenkreuz-Cursor, beim Beenden zurücksetzen
watch(
  () => imageStore.drawTool,
  (tool) => {
    if (canvas.value) canvas.value.style.cursor = tool ? 'crosshair' : 'default';
  }
);

// Formen: jede Änderung (Panel, Canvas, Undo) neu zeichnen
watch(
  () => imageStore.shapes,
  () => renderImage(),
  { deep: true }
);

// Es ist immer nur Text ODER Form ausgewählt
watch(
  () => imageStore.selectedShapeId,
  (shapeId) => {
    if (shapeId) selectedTextId.value = null;
    renderImage();
  }
);
watch(selectedTextId, (textId) => {
  if (textId && imageStore.selectedShapeId) imageStore.selectShape(null);
});

// Watch texts
watch(
  () => imageStore.texts,
  () => {
    renderImage();
  },
  { deep: true }
);

// ===========================

// Lifecycle
// Keyboard shortcuts und Initial Load

// ===== LIFECYCLE HOOKS =====

const { handleKeydown, handleKeyup } = useEditorKeyboard({
  canvas,
  currentImage,
  selectedTextId,
  isSpacePressed,
  isPanning,
  transform,
  imageStore,
  renderImage,
  undo,
  redo,
  handleFlipHorizontal,
  handleFlipVertical,
  handleRotate90,
  handleRotate90Counter,
  handleRotate180,
  t,
});

onMounted(async () => {
  // Keyboard shortcuts
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('keyup', handleKeyup);
  window.addEventListener('paste', handlePaste);
  // Global mouse events für Drag/Resize außerhalb des Canvas
  window.addEventListener('mousemove', handleGlobalMouseMove);
  window.addEventListener('mouseup', handleGlobalMouseUp);
  // Nachgeladene Schriften (z. B. Text in Formen) erst danach korrekt zeichnen
  document.fonts?.addEventListener?.('loadingdone', handleFontsLoaded);
  window.addEventListener('pagehide', flushAutosave);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  await nextTick();

  // Prüfe ob Collage-Modus aktiv ist (von Galerie aus)
  if (route.query.collageMode === 'true' && imageStore.hasImageLayers) {
    isCollageMode.value = true;

    // Warte auf nächsten Tick damit das Canvas gerendert wird
    await nextTick();

    // Canvas initialisieren
    if (canvas.value) {
      // Canvas Größe setzen (Standard 1200x800 für Collage)
      canvas.value.width = 1200;
      canvas.value.height = 800;

      // ImageStore Canvas initialisieren
      imageStore.initCanvas(canvas.value);

      // HINWEIS: layerInteraction.initListeners() wird NICHT aufgerufen,
      // da wir die Handler manuell aus onCanvasMouseDown/Move/Up aufrufen.
      // So haben wir volle Kontrolle und können Text-Interaktionen priorisieren.

      // Bilder in Layern neu laden falls nötig
      await reloadImageLayers();

      // Erstes Rendern und Startpunkt der Historie
      renderImage();
      updateImageInfo();
      saveHistory('Collage geladen');
      logger.log(`✅ Collage-Modus aktiviert mit ${imageStore.imageLayerCount} Layern`);
    } else {
      logger.error('❌ Canvas nicht gefunden im Collage-Modus');
    }
    return;
  }

  // Bild aus der Dropzone der Startseite übernehmen (?source=startseite)
  const home = await receiveHomeHandoff(route, router);
  if (home.status !== 'none') {
    const file = home.status === 'ok' ? home.files[0] : undefined;
    try {
      if (!file) throw new Error('keine gültige Datei übergeben');
      await loadFileIntoEditor(file);
      window.$toast?.success(t('toast.editor.homeHandoffLoaded'));
      return;
    } catch (err) {
      logger.error('Startseiten-Übergabe fehlgeschlagen:', err);
      window.$toast?.error(t('toast.editor.homeHandoffError'));
    }
  }

  // Bild und Empfehlung aus dem Formatberater übernehmen
  if (route.query.from === ADVISOR_HANDOFF_QUERY) {
    const handoff = takeAdvisorHandoff();
    if (handoff) {
      await applyAdvisorHandoff(handoff);
      return;
    }
  }

  // Prüfe ob Bild aus Galerie geladen werden soll
  const loaded = await loadGalleryImage(galleryIdOf(route.query.galleryImageId), t);

  // Wenn kein Galerie-Bild geladen wurde und ein Bild im Store ist, lade es
  if (!loaded && imageStore.hasImage && imageStore.originalImage) {
    currentImage.value = imageStore.originalImage;
    await nextTick();
    if (canvas.value) {
      loadImage(imageStore.originalImage);
    }
  }

  // Leerer Editor: zuletzt gesicherte Bearbeitung zum Fortsetzen anbieten
  if (!loaded && !currentImage.value && !isCollageMode.value) {
    await projectAutosave.checkForSavedProject();
  }
});

/**
 * Lädt das Bild aus dem Formatberater und setzt Format, Qualität, EXIF,
 * Transparenz und (nur beim Verkleinern) die Breite. Alles bleibt per
 * Rückgängig bzw. in der Export-Leiste änderbar.
 */
async function applyAdvisorHandoff({ file, preset }: AdvisorHandoff): Promise<void> {
  try {
    await loadFileIntoEditor(file);
  } catch (err) {
    logger.error('Formatberater-Übergabe fehlgeschlagen:', err);
    if (window.$toast) window.$toast.error(t('toast.editor.advisorError'));
    return;
  }
  outputFormat.value = preset.format;
  if (preset.quality !== undefined) exportQuality.value = preset.quality;
  keepExif.value = preset.keepExif;
  exportDpi.value = preset.dpi ?? null;
  exportTransparent.value = preset.transparent;
  if (preset.width && canvas.value && preset.width < canvas.value.width) {
    const height = Math.max(
      1,
      Math.round((canvas.value.height * preset.width) / canvas.value.width)
    );
    commitResize(preset.width, height, { silent: true });
  }
  if (preset.targetKb !== undefined) {
    targetSizeKb.value = preset.targetKb;
    targetSizeDownscale.value = false;
    targetSizeEnabled.value = true;
  }
  if (preset.crop && canvas.value) {
    // Zuschnitt nur vorbereiten: Ausschnitt verschieben und bestätigen bleibt beim Nutzer.
    // Ohne den Hinweis „Bereich aufziehen“, denn der Rahmen ist schon da.
    if (crop.toggleCropMode({ silent: true }) === 'activated') {
      crop.setCanvasSize(canvas.value.width, canvas.value.height);
      handleSetAspectRatio(preset.crop);
    }
  }
  if (window.$toast) {
    window.$toast.success(
      t(preset.crop ? 'toast.editor.advisorAppliedCrop' : 'toast.editor.advisorApplied')
    );
  }
}

/**
 * Galerie-ID aus der Route. Galerie-Links setzen genau einen Wert; der Wert
 * wird wie bisher unverändert weitergegeben.
 */
function galleryIdOf(value: LocationQueryValue | LocationQueryValue[] | undefined) {
  return value as string | null | undefined;
}

// Watch für Galerie-Navigation: Lädt Bild neu wenn galleryImageId sich ändert
watch(
  () => route.query.galleryImageId,
  async (newId, oldId) => {
    // Nur laden wenn sich die ID geändert hat und eine neue ID vorhanden ist
    if (newId && newId !== oldId) {
      logger.log('🔄 Galerie-Bild-ID geändert:', newId);
      await loadGalleryImage(galleryIdOf(newId), t);
    }
  }
);

// Vor dem Abbau sichern, solange der Canvas (Vorschaubild) noch da ist
onBeforeUnmount(flushAutosave);

onUnmounted(() => {
  offAdjustmentReady();
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('keyup', handleKeyup);
  window.removeEventListener('paste', handlePaste);
  window.removeEventListener('mousemove', handleGlobalMouseMove);
  window.removeEventListener('mouseup', handleGlobalMouseUp);
  document.fonts?.removeEventListener?.('loadingdone', handleFontsLoaded);
  window.removeEventListener('pagehide', flushAutosave);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  imageStore.setDrawTool?.(null);
  // Layer-Interaktion Listener entfernen
  if (isCollageMode.value) {
    layerInteraction.removeListeners();
  }
  // Historie beim Store abmelden (Ebenen-Panel/Text-Dialog außerhalb des Editors)
  unregisterHistory();
});
</script>

<style lang="scss" scoped src="./EditorView.scoped.scss"></style>
<style lang="scss" src="./EditorView.styles.scss"></style>
