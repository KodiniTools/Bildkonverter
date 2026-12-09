/**
 * useLayerEdit: Collage-Ebene vorübergehend als Einzelbild bearbeiten,
 * übernehmen oder verwerfen (echter Canvas für das Backen des Ergebnisses).
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { ref } from 'vue';
import {
  fitEditedLayer,
  useLayerEdit,
  type LayerEditDeps,
} from '@/composables/editor/useLayerEdit';
import { DEFAULT_BACKGROUND, DEFAULT_FILTERS } from '@/composables/useFilterManagement';
import { createImageLayer } from '@/stores/image/useImageLayers';
import type { ImageLayer, StoreText } from '@/stores/image/types';
import type { EditorImage } from '@/composables/editor/types';
import type { SuspendedHistory } from '@/composables/editor/useEditorHistory';
import { context2d } from '@/utils/canvas2d';
import { makeImage, pixelAt } from './helpers';

const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
beforeEach(() => {
  (window as unknown as { $toast: typeof toast }).$toast = toast;
  Object.values(toast).forEach((f) => f.mockClear());
});
afterEach(() => {
  delete (window as unknown as { $toast?: typeof toast }).$toast;
});

let img: HTMLImageElement;
beforeAll(async () => {
  img = await makeImage(200, 100);
});

function setup() {
  const canvasEl = document.createElement('canvas');
  canvasEl.width = 600;
  canvasEl.height = 400;
  const layer: ImageLayer = {
    ...createImageLayer(
      img,
      { url: img.src, name: 'foto.jpg' },
      { id: 'L', index: 0, canvas: null }
    ),
    x: 100,
    y: 50,
    width: 100,
    height: 50,
  };
  layer.filters.exposure = 20;

  // Zustand der Collage, den die (nachgebildete) Historie wiederherstellt
  const collage = { layers: [layer], texts: [{ id: 1, content: 'Collage' }] as StoreText[] };
  const store = {
    imageLayers: [...collage.layers],
    texts: [...collage.texts],
    selectedTextId: null as StoreText['id'] | null,
    selectedLayerId: 'L' as ImageLayer['id'] | null,
    clearShapes: vi.fn(),
    clearImageLayers: vi.fn(() => {
      store.imageLayers = [];
    }),
    selectImageLayer: vi.fn((id: ImageLayer['id'] | null) => {
      store.selectedLayerId = id;
    }),
    replaceImageLayerImage: vi.fn((id: ImageLayer['id'], image: HTMLImageElement, url: string) => {
      const l = store.imageLayers.find((x) => x.id === id);
      if (!l) return false;
      l.image = image;
      l.url = url;
      return true;
    }),
    updateImageLayer: vi.fn((id: ImageLayer['id'], updates: Partial<ImageLayer>) => {
      const l = store.imageLayers.find((x) => x.id === id);
      if (l) Object.assign(l, updates);
    }),
  };

  const isCollageMode = ref(true);
  const currentImage = ref<EditorImage | null>(null);
  const filters = ref({ ...DEFAULT_FILTERS });
  const background = ref({ ...DEFAULT_BACKGROUND });
  const canUndo = ref(false);
  const cropActive = ref(false);
  let signature = 'start';
  const historyStash: SuspendedHistory = { entries: [], index: 0 };

  const deps = {
    canvas: ref(canvasEl),
    currentImage,
    originalImage: ref<EditorImage | null>(null),
    originalImageDataUrl: ref('alt'),
    currentFileName: ref('collage'),
    currentImageFormat: ref(''),
    sourceFile: ref<File | null>(null),
    exportTransparent: ref(false),
    isCollageMode,
    detachedFromBackground: ref(false),
    filters,
    background,
    cropActive,
    canUndo,
    imageStore: store as unknown as LayerEditDeps['imageStore'],
    selectedTextId: ref<StoreText['id'] | null>(null),
    // wie EditorView.loadImage: Bild setzen, Canvas auf Bildgröße
    loadEditorImage: vi.fn(async (image: HTMLImageElement) => {
      currentImage.value = image;
      canvasEl.width = image.naturalWidth;
      canvasEl.height = image.naturalHeight;
      deps.exportTransparent.value = true;
    }),
    renderImage: vi.fn(),
    // Einzelbild auf den Canvas zeichnen (ohne Hintergrund)
    renderImageForExport: vi.fn(() => {
      const ctx = context2d(canvasEl);
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      if (currentImage.value) ctx.drawImage(currentImage.value, 0, 0);
    }),
    saveHistory: vi.fn(),
    suspendHistory: vi.fn(() => historyStash),
    // wie useEditorHistory.resumeHistory: Collage-Zustand zurückholen
    resumeHistory: vi.fn(async () => {
      isCollageMode.value = true;
      store.imageLayers = collage.layers.map((l) => ({ ...l, filters: { ...l.filters } }));
      store.texts = [...collage.texts];
      filters.value = { ...DEFAULT_FILTERS };
      background.value = { ...DEFAULT_BACKGROUND };
      canvasEl.width = 600;
      canvasEl.height = 400;
    }),
    editSignature: () => signature,
    confirmDiscard: vi.fn(async () => true),
    t: (key: string) => key,
  } satisfies LayerEditDeps;

  return {
    deps,
    store,
    canvasEl,
    layer,
    api: useLayerEdit(deps),
    touch: () => {
      signature = 'geändert';
    },
  };
}

describe('fitEditedLayer', () => {
  it('behält Mittelpunkt und Maßstab: ein Zuschnitt macht die Ebene kleiner', () => {
    const fit = fitEditedLayer(
      { x: 100, y: 50, width: 400, height: 200 },
      { width: 1200, height: 600 },
      { width: 600, height: 600 }
    );
    expect(fit).toEqual({ x: 200, y: 50, width: 200, height: 200 });
  });

  it('gleich großes Ergebnis lässt die Ebene, wo sie ist', () => {
    const layer = { x: 10, y: 20, width: 300, height: 150 };
    expect(fitEditedLayer(layer, { width: 600, height: 300 }, { width: 600, height: 300 })).toEqual(
      layer
    );
  });
});

describe('useLayerEdit', () => {
  it('öffnet die Ebene als Einzelbild mit ihren Filterwerten', async () => {
    const { deps, store, api } = setup();
    expect(await api.startLayerEdit('L')).toBe(true);
    expect(api.isEditingLayer.value).toBe(true);
    expect(api.editingLayerName.value).toBe('foto');
    expect(deps.isCollageMode.value).toBe(false);
    expect(deps.suspendHistory).toHaveBeenCalledTimes(1);
    expect(deps.loadEditorImage).toHaveBeenCalledWith(img);
    expect(deps.filters.value.exposure).toBe(20);
    expect(deps.background.value.opacity).toBe(0);
    expect(deps.currentFileName.value).toBe('foto');
    // leerer Arbeitsplatz: Ebenen und Texte der Collage liegen im Verlauf
    expect(store.imageLayers).toEqual([]);
    expect(store.texts).toEqual([]);
    // kein zweites Öffnen währenddessen
    expect(await api.startLayerEdit('L')).toBe(false);
  });

  it('öffnet nichts ohne Collage oder ohne diese Ebene', async () => {
    const { deps, api } = setup();
    expect(await api.startLayerEdit('fehlt')).toBe(false);
    deps.isCollageMode.value = false;
    expect(await api.startLayerEdit('L')).toBe(false);
    expect(deps.suspendHistory).not.toHaveBeenCalled();
  });

  it('Fertig: backt das Ergebnis ohne Filter in die Ebene, Filterwerte bleiben Regler der Ebene', async () => {
    const { deps, store, api, canvasEl } = setup();
    await api.startLayerEdit('L');
    // „Zuschnitt“ im Einzelbild: Canvas halb so breit; Regler geändert
    canvasEl.width = 100;
    deps.filters.value.sepia = 40;
    let filtersWhileBaking = null;
    deps.renderImageForExport.mockImplementationOnce(() => {
      filtersWhileBaking = { ...deps.filters.value };
      const ctx = context2d(canvasEl);
      ctx.fillStyle = '#00ff00';
      ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
    });

    expect(await api.finishLayerEdit()).toBe(true);
    expect(filtersWhileBaking).toEqual(DEFAULT_FILTERS);
    expect(deps.renderImageForExport).toHaveBeenCalledWith(true, true);
    expect(api.isEditingLayer.value).toBe(false);
    expect(deps.isCollageMode.value).toBe(true);
    expect(deps.resumeHistory).toHaveBeenCalledTimes(1);

    const l = store.imageLayers[0]!;
    expect(l.url.startsWith('blob:')).toBe(true);
    expect(l.image!.naturalWidth).toBe(100);
    const probe = document.createElement('canvas');
    probe.width = 100;
    probe.height = 100;
    context2d(probe).drawImage(l.image!, 0, 0);
    expect(pixelAt(probe, 50, 50)).toEqual([0, 255, 0, 255]);
    // halbe Bildbreite → halbe Ebenenbreite, Mittelpunkt bleibt (100 + 100/2 = 150)
    expect({ x: l.x, y: l.y, width: l.width, height: l.height }).toEqual({
      x: 125,
      y: 50,
      width: 50,
      height: 50,
    });
    expect(l.filters).toMatchObject({ exposure: 20, sepia: 40 });
    expect(store.texts.map((t) => t.content)).toEqual(['Collage']);
    expect(store.selectedLayerId).toBe('L');
    expect(deps.saveHistory).toHaveBeenCalledTimes(1);
    expect(deps.currentFileName.value).toBe('collage');
    expect(deps.originalImageDataUrl.value).toBe('alt');
    expect(deps.exportTransparent.value).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('toast.editor.layerEditApplied');
  });

  it('Fertig wartet auf einen offenen Zuschnitt', async () => {
    const { deps, api } = setup();
    await api.startLayerEdit('L');
    deps.cropActive.value = true;
    expect(await api.finishLayerEdit()).toBe(false);
    expect(api.isEditingLayer.value).toBe(true);
    expect(deps.resumeHistory).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('toast.editor.layerEditCropOpen');
  });

  it('Abbrechen ohne Änderung: keine Rückfrage, Collage unverändert', async () => {
    const { deps, store, api, layer } = setup();
    await api.startLayerEdit('L');
    expect(await api.cancelLayerEdit()).toBe(true);
    expect(deps.confirmDiscard).not.toHaveBeenCalled();
    expect(api.isEditingLayer.value).toBe(false);
    expect(store.imageLayers[0]).toMatchObject({ url: layer.url, x: 100, width: 100 });
    expect(store.replaceImageLayerImage).not.toHaveBeenCalled();
    expect(deps.saveHistory).not.toHaveBeenCalled();
  });

  it('Abbrechen mit Änderung fragt nach (auch ohne Verlaufseintrag) und bleibt bei „Nein“ offen', async () => {
    const { deps, api, touch } = setup();
    await api.startLayerEdit('L');
    touch();
    deps.confirmDiscard.mockResolvedValueOnce(false);
    expect(await api.cancelLayerEdit()).toBe(false);
    expect(api.isEditingLayer.value).toBe(true);
    expect(await api.cancelLayerEdit()).toBe(true);
    expect(deps.confirmDiscard).toHaveBeenCalledTimes(2);
    expect(api.isEditingLayer.value).toBe(false);
  });

  it('Fehler beim Backen: Einzelbearbeitung bleibt offen, Filterwerte bleiben', async () => {
    const { deps, api } = setup();
    await api.startLayerEdit('L');
    deps.filters.value.sepia = 40;
    deps.renderImageForExport.mockImplementationOnce(() => {
      throw new Error('kaputt');
    });
    expect(await api.finishLayerEdit()).toBe(false);
    expect(api.isEditingLayer.value).toBe(true);
    expect(deps.filters.value.sepia).toBe(40);
    expect(toast.error).toHaveBeenCalledWith('toast.editor.layerEditFailed');
  });
});
