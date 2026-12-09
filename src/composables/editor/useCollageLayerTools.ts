/**
 * useCollageLayerTools
 *
 * Im Collage-Modus wirken die linken Editor-Panels (Anpassungen, Licht & Farbe,
 * Kurven, Effekte, Presets, Auto-Verbessern, Pipette) auf die ausgewählte
 * Bild-Ebene statt auf das Hauptbild. Jede Ebene hat dafür denselben
 * Filtersatz wie das Hauptbild (ImageLayer.filters). Das Hintergrund-Panel
 * steuert in der Collage den Canvas-Hintergrund.
 *
 * Im Einzelbild-Modus bleibt alles beim Alten: Ziel ist `filters` bzw.
 * `background` aus useFilterManagement.
 */
import { computed, type Ref } from 'vue';
import {
  filtersFromPreset,
  mergeAdjustments,
  type EditorBackground,
  type EditorFilters,
} from '@/composables/useFilterManagement';
import type { PresetFilters } from '@/composables/presets/defaultPresets';
import type { ImageLayer } from '@/stores/image/types';
import type { useImageStore } from '@/stores/imageStore';
import { backgroundFromCanvasColor, canvasColorFromBackground } from '@/utils/canvasBackground';
import { getAdjustedImage } from '@/utils/imageAdjustments';
import { withVignette } from '@/utils/vignette';
import { averageColor } from '@/utils/whiteBalance';
import { context2d } from '@/utils/canvas2d';
import type { EditorImage } from './types';

export interface CollageLayerToolsDeps {
  isCollageMode: Ref<boolean>;
  currentImage: Ref<EditorImage | null>;
  /** filters-Ref aus useFilterManagement (Hauptbild) */
  filters: Ref<EditorFilters>;
  /** background-Ref aus useFilterManagement */
  background: Ref<EditorBackground>;
  imageStore: Pick<
    ReturnType<typeof useImageStore>,
    'selectedImageLayer' | 'canvasBackgroundColor'
  >;
}

export function useCollageLayerTools({
  isCollageMode,
  currentImage,
  filters,
  background,
  imageStore,
}: CollageLayerToolsDeps) {
  /** Ebene, auf die die Editor-Panels wirken (nur im Collage-Modus) */
  const activeLayer = computed<ImageLayer | null>(() =>
    isCollageMode.value ? (imageStore.selectedImageLayer ?? null) : null
  );

  /** Filterwerte, die die Panels anzeigen */
  const panelFilters = computed<EditorFilters>(() =>
    activeLayer.value ? activeLayer.value.filters : filters.value
  );

  /** Panels gesperrt: Einzelbild ohne Bild bzw. Collage ohne ausgewählte Ebene */
  const toolsDisabled = computed(() =>
    isCollageMode.value ? !activeLayer.value : !currentImage.value
  );

  /** Bild, das Auto-Verbessern auswertet (ungefiltert) */
  const toolImage = computed<EditorImage | null>(() =>
    isCollageMode.value ? (activeLayer.value?.image ?? null) : currentImage.value
  );

  /** Setzt einen Reglerwert (Panels zeichnen danach über ihr render-Ereignis neu) */
  function setFilter(name: string, value: number | string) {
    const target = activeLayer.value ? activeLayer.value.filters : filters.value;
    (target as PresetFilters)[name] = value;
  }

  /**
   * Mehrere Werte auf die ausgewählte Ebene (Auto-Verbessern, Pipette).
   * @returns false im Einzelbild-Modus (dann gilt useFilterManagement)
   */
  function applyLayerAdjustments(values: PresetFilters | Partial<EditorFilters>): boolean {
    const layer = activeLayer.value;
    if (!layer) return false;
    layer.filters = mergeAdjustments(layer.filters, values);
    return true;
  }

  /** Preset auf die ausgewählte Ebene; false im Einzelbild-Modus */
  function applyLayerPreset(preset: { filters?: PresetFilters }): boolean {
    const layer = activeLayer.value;
    if (!layer) return false;
    layer.filters = filtersFromPreset(preset);
    return true;
  }

  /**
   * Pipette in der Collage: Farbe (5×5 px) der ausgewählten Ebene an einer
   * Canvas-Stelle, so wie die Ebene mit ihren Filtern aussieht – ohne
   * Deckkraft, Hintergrund und darüberliegende Ebenen.
   * @returns 'outside', wenn die Stelle nicht auf der Ebene liegt;
   *   null, wenn die Probe nicht lesbar oder ganz durchsichtig ist
   */
  function sampleLayerAt(pos: {
    x: number;
    y: number;
  }): { r: number; g: number; b: number } | null | 'outside' {
    const layer = activeLayer.value;
    const image = layer?.image;
    if (!layer || !image || layer.width <= 0 || layer.height <= 0) return 'outside';

    // Canvas-Punkt → Ebene (Drehung und Spiegelung um den Mittelpunkt zurücknehmen)
    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    const rad = (-(layer.rotation || 0) * Math.PI) / 180;
    let dx = (pos.x - cx) * Math.cos(rad) - (pos.y - cy) * Math.sin(rad);
    let dy = (pos.x - cx) * Math.sin(rad) + (pos.y - cy) * Math.cos(rad);
    if (layer.flipX) dx = -dx;
    if (layer.flipY) dy = -dy;
    const u = dx / layer.width + 0.5;
    const v = dy / layer.height + 0.5;
    if (u < 0 || u > 1 || v < 0 || v > 1) return 'outside';

    try {
      const { el, cssFilter } = getAdjustedImage(image, layer.filters, { slot: layer.id });
      const source = withVignette(el, layer.filters.vignette ?? 0);
      const w = source.width;
      const h = source.height;
      // 5×5 Bildschirm-Pixel der Ebene, in Pixel der Quelle umgerechnet
      const size = Math.max(1, (5 * w) / layer.width);
      const off = document.createElement('canvas');
      off.width = 5;
      off.height = 5;
      const octx = context2d(off, { willReadFrequently: true });
      octx.filter = cssFilter;
      octx.drawImage(source, u * w - size / 2, v * h - size / 2, size, size, 0, 0, 5, 5);
      return averageColor(octx.getImageData(0, 0, 5, 5).data);
    } catch {
      return null;
    }
  }

  /** Hintergrund, den das Panel zeigt (Collage: Canvas-Hintergrund) */
  const panelBackground = computed<EditorBackground>(() =>
    isCollageMode.value
      ? backgroundFromCanvasColor(imageStore.canvasBackgroundColor, background.value)
      : background.value
  );

  const backgroundDisabled = computed(() => !isCollageMode.value && !currentImage.value);

  function setBackground<K extends keyof EditorBackground>(
    property: K,
    value: EditorBackground[K]
  ) {
    if (!isCollageMode.value) {
      background.value[property] = value;
      return;
    }
    const next: EditorBackground = { ...panelBackground.value, [property]: value };
    // background mitführen: „Wieder verbinden“ (abgelöstes Bild) nutzt ihn
    background.value = next;
    imageStore.canvasBackgroundColor = canvasColorFromBackground(next);
  }

  return {
    activeLayer,
    panelFilters,
    toolsDisabled,
    toolImage,
    setFilter,
    applyLayerAdjustments,
    applyLayerPreset,
    sampleLayerAt,
    panelBackground,
    backgroundDisabled,
    setBackground,
  };
}
