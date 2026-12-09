/**
 * useLayerEdit
 *
 * „Ebene im Editor bearbeiten“: öffnet eine Bild-Ebene der Collage
 * vorübergehend als Einzelbild, damit alle Editor-Werkzeuge darauf wirken
 * (Zuschneiden, Neigen, Verzerren, Bereiche verpixeln, Zeichnen, Text …).
 *
 * - Start: Collage (samt Verlauf) beiseitelegen, Ebenenbild als Einzelbild
 *   laden; die Filterwerte der Ebene gehen in die Editor-Regler.
 * - Fertig: Ergebnis ohne Filter in ein Bild backen und in die Ebene
 *   übernehmen. Die Filterwerte bleiben als Werte der Ebene erhalten und sind
 *   in der Collage weiter einstellbar. Mittelpunkt und Maßstab der Ebene
 *   bleiben; ein Zuschnitt macht die Ebene entsprechend kleiner.
 * - Abbrechen: Collage unverändert wiederherstellen.
 */
import { computed, ref, type Ref } from 'vue';
import {
  DEFAULT_FILTERS,
  type EditorBackground,
  type EditorFilters,
} from '@/composables/useFilterManagement';
import type { ImageLayer } from '@/stores/image/types';
import type { useImageStore } from '@/stores/imageStore';
import { loadImage as loadImageFromUrl } from '@/utils/fileUtils';
import { logger } from '@/utils/logger';
import type { SuspendedHistory } from './useEditorHistory';
import type { EditorImage, Translate } from './types';

type ImageStore = ReturnType<typeof useImageStore>;

export interface LayerEditDeps {
  canvas: Ref<HTMLCanvasElement | null>;
  currentImage: Ref<EditorImage | null>;
  originalImage: Ref<EditorImage | null>;
  originalImageDataUrl: Ref<string>;
  currentFileName: Ref<string>;
  currentImageFormat: Ref<string>;
  sourceFile: Ref<File | null>;
  exportTransparent: Ref<boolean>;
  isCollageMode: Ref<boolean>;
  detachedFromBackground: Ref<boolean>;
  filters: Ref<EditorFilters>;
  background: Ref<EditorBackground>;
  /** true, solange ein Zuschnitt aufgezogen, aber nicht bestätigt ist */
  cropActive: Ref<boolean>;
  canUndo: Ref<boolean>;
  imageStore: Pick<
    ImageStore,
    | 'imageLayers'
    | 'texts'
    | 'selectedTextId'
    | 'clearShapes'
    | 'clearImageLayers'
    | 'selectImageLayer'
    | 'replaceImageLayerImage'
    | 'updateImageLayer'
  >;
  selectedTextId: Ref<string | number | null>;
  /** Lädt ein Bild als Einzelbild in den Editor (EditorView.loadImage) */
  loadEditorImage: (img: HTMLImageElement) => Promise<void>;
  renderImage: () => void;
  renderImageForExport: (forceTransparent?: boolean, includeTexts?: boolean) => void;
  saveHistory: (description?: string) => void;
  suspendHistory: () => SuspendedHistory;
  resumeHistory: (stash: SuspendedHistory) => Promise<void>;
  /**
   * Kennung des Bearbeitungsstands (Transformationen, Filter, Texte, Formen).
   * Erkennt Änderungen, die keinen Verlaufseintrag schreiben (z. B. 90° drehen).
   */
  editSignature: () => string;
  /** Rückfrage vor dem Verwerfen von Änderungen */
  confirmDiscard: () => Promise<boolean>;
  t: Translate;
}

/** Alles, was während der Einzelbearbeitung ersetzt und danach zurückgesetzt wird */
interface Stash {
  layerId: ImageLayer['id'];
  /** Bildgröße der Ebene beim Start (Bezug für den Maßstab) */
  sourceWidth: number;
  sourceHeight: number;
  history: SuspendedHistory;
  currentImage: EditorImage | null;
  originalImage: EditorImage | null;
  originalImageDataUrl: string;
  currentFileName: string;
  currentImageFormat: string;
  sourceFile: File | null;
  exportTransparent: boolean;
}

/** Canvas als Blob-URL (kurz, auch für Verlauf und Autosave geeignet) */
async function canvasToUrl(canvas: HTMLCanvasElement): Promise<string> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
}

/**
 * Neue Lage der Ebene nach der Bearbeitung: gleicher Mittelpunkt, gleicher
 * Maßstab (Bildpixel → Collage-Pixel) wie zuvor.
 */
export function fitEditedLayer(
  layer: Pick<ImageLayer, 'x' | 'y' | 'width' | 'height'>,
  source: { width: number; height: number },
  result: { width: number; height: number }
): Pick<ImageLayer, 'x' | 'y' | 'width' | 'height'> {
  const scaleX = source.width > 0 ? layer.width / source.width : 1;
  const scaleY = source.height > 0 ? layer.height / source.height : 1;
  const width = Math.max(1, result.width * scaleX);
  const height = Math.max(1, result.height * scaleY);
  return {
    x: layer.x + (layer.width - width) / 2,
    y: layer.y + (layer.height - height) / 2,
    width,
    height,
  };
}

export function useLayerEdit(deps: LayerEditDeps) {
  const {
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
    cropActive,
    canUndo,
    imageStore,
    selectedTextId,
    loadEditorImage,
    renderImage,
    renderImageForExport,
    saveHistory,
    suspendHistory,
    resumeHistory,
    editSignature,
    confirmDiscard,
    t,
  } = deps;

  let stash: Stash | null = null;
  // Stand direkt nach dem Öffnen (Vergleich für die Rückfrage beim Abbrechen)
  let openedSignature = '';
  /** Name der Ebene, die gerade einzeln bearbeitet wird (null = keine) */
  const editingLayerName = ref<string | null>(null);
  const isEditingLayer = computed(() => editingLayerName.value !== null);
  const busy = ref(false);

  /** Ebene als Einzelbild öffnen */
  async function startLayerEdit(layerId: ImageLayer['id']): Promise<boolean> {
    if (stash || busy.value || !isCollageMode.value || !canvas.value) return false;
    const layer = imageStore.imageLayers.find((l) => l.id === layerId);
    const image = layer?.image;
    if (!layer || !image) return false;

    busy.value = true;
    try {
      const name = layer.name.replace(/\.[^.]+$/, '');
      const layerFilters = { ...DEFAULT_FILTERS, ...layer.filters };
      stash = {
        layerId,
        sourceWidth: image.naturalWidth || image.width,
        sourceHeight: image.naturalHeight || image.height,
        history: suspendHistory(),
        currentImage: currentImage.value,
        originalImage: originalImage.value,
        originalImageDataUrl: originalImageDataUrl.value,
        currentFileName: currentFileName.value,
        currentImageFormat: currentImageFormat.value,
        sourceFile: sourceFile.value,
        exportTransparent: exportTransparent.value,
      };

      // Einzelbild-Modus mit leerem Arbeitsplatz (Texte/Formen der Collage
      // liegen im beiseitegelegten Verlauf)
      isCollageMode.value = false;
      detachedFromBackground.value = false;
      imageStore.clearImageLayers();
      imageStore.texts.splice(0, imageStore.texts.length);
      imageStore.selectedTextId = null;
      selectedTextId.value = null;
      imageStore.clearShapes();

      // Regler zeigen die Werte der Ebene; durchsichtiger Hintergrund, damit
      // sichtbar ist, was in die Ebene übernommen wird
      filters.value = layerFilters;
      background.value = { ...background.value, opacity: 0 };
      originalImage.value = image;
      originalImageDataUrl.value = layer.url;
      currentFileName.value = name;
      sourceFile.value = null;

      editingLayerName.value = name;
      await loadEditorImage(image);
      openedSignature = editSignature();
      return true;
    } catch (error) {
      logger.error('Ebene konnte nicht zum Bearbeiten geöffnet werden:', error);
      await restoreCollage();
      window.$toast?.error(t('toast.editor.layerEditFailed'));
      return false;
    } finally {
      busy.value = false;
    }
  }

  /** Collage samt Verlauf und Editor-Zustand von vor dem Start zurückholen */
  async function restoreCollage() {
    const s = stash;
    if (!s) return;
    stash = null;
    editingLayerName.value = null;
    currentImage.value = s.currentImage;
    originalImage.value = s.originalImage;
    originalImageDataUrl.value = s.originalImageDataUrl;
    currentFileName.value = s.currentFileName;
    currentImageFormat.value = s.currentImageFormat;
    sourceFile.value = s.sourceFile;
    await resumeHistory(s.history);
    exportTransparent.value = s.exportTransparent;
  }

  /** Ergebnis in die Ebene übernehmen und zur Collage zurückkehren */
  async function finishLayerEdit(): Promise<boolean> {
    const s = stash;
    if (!s || busy.value || !canvas.value) return false;
    if (cropActive.value) {
      window.$toast?.info(t('toast.editor.layerEditCropOpen'));
      return false;
    }

    busy.value = true;
    // Ohne Filter backen: die Werte bleiben als Regler der Ebene erhalten
    const layerFilters = { ...filters.value };
    try {
      filters.value = { ...DEFAULT_FILTERS };
      renderImageForExport(true, true);
      const size = { width: canvas.value.width, height: canvas.value.height };
      const url = await canvasToUrl(canvas.value);
      const img = await loadImageFromUrl(url);

      await restoreCollage();

      const layer = imageStore.imageLayers.find((l) => l.id === s.layerId);
      if (!layer || !imageStore.replaceImageLayerImage(s.layerId, img, url)) {
        renderImage();
        return false;
      }
      imageStore.updateImageLayer(s.layerId, {
        ...fitEditedLayer(layer, { width: s.sourceWidth, height: s.sourceHeight }, size),
        filters: layerFilters,
      });
      imageStore.selectImageLayer(s.layerId);
      renderImage();
      saveHistory('Ebene im Editor bearbeitet');
      window.$toast?.success(t('toast.editor.layerEditApplied'));
      return true;
    } catch (error) {
      logger.error('Ebene konnte nicht übernommen werden:', error);
      // Einzelbearbeitung bleibt offen, damit nichts verloren geht
      if (stash) {
        filters.value = layerFilters;
        renderImage();
      }
      window.$toast?.error(t('toast.editor.layerEditFailed'));
      return false;
    } finally {
      busy.value = false;
    }
  }

  /**
   * Änderungen verwerfen und zur unveränderten Collage zurückkehren.
   * @param options.force ohne Rückfrage (z. B. wenn das Bild gelöscht wurde)
   */
  async function cancelLayerEdit(options: { force?: boolean } = {}): Promise<boolean> {
    if (!stash || busy.value) return false;
    const changed = canUndo.value || editSignature() !== openedSignature;
    if (!options.force && changed && !(await confirmDiscard())) return false;
    busy.value = true;
    try {
      await restoreCollage();
      renderImage();
      return true;
    } finally {
      busy.value = false;
    }
  }

  return {
    editingLayerName,
    isEditingLayer,
    layerEditBusy: busy,
    startLayerEdit,
    finishLayerEdit,
    cancelLayerEdit,
  };
}
