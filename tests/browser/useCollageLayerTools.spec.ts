/**
 * useCollageLayerTools: Im Collage-Modus wirken die linken Editor-Panels auf
 * die ausgewählte Ebene (echter Canvas für die Pipetten-Probe).
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { reactive, ref, toRaw } from 'vue';
import { useCollageLayerTools } from '@/composables/editor/useCollageLayerTools';
import {
  DEFAULT_BACKGROUND,
  DEFAULT_FILTERS,
  type EditorFilters,
} from '@/composables/useFilterManagement';
import type { ImageLayer } from '@/stores/image/types';
import type { EditorImage } from '@/composables/editor/types';
import { context2d } from '@/utils/canvas2d';

/** Bild: linke Hälfte rot, rechte Hälfte blau */
function halfImage(): Promise<HTMLImageElement> {
  const c = document.createElement('canvas');
  c.width = 100;
  c.height = 50;
  const x = context2d(c);
  x.fillStyle = '#ff0000';
  x.fillRect(0, 0, 50, 50);
  x.fillStyle = '#0000ff';
  x.fillRect(50, 0, 50, 50);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.src = c.toDataURL();
  });
}

let img: HTMLImageElement;
beforeAll(async () => {
  img = await halfImage();
});

function layer(patch: Partial<ImageLayer> = {}): ImageLayer {
  return {
    id: 'L',
    image: img,
    url: img.src,
    name: 'Ebene',
    x: 100,
    y: 100,
    width: 200,
    height: 100,
    originalWidth: 100,
    originalHeight: 50,
    rotation: 0,
    opacity: 40,
    visible: true,
    locked: false,
    filters: { ...DEFAULT_FILTERS },
    border: { width: 0, color: '#000000', radius: 0 },
    shadow: { enabled: false, offsetX: 5, offsetY: 5, blur: 10, color: '#000000', opacity: 50 },
    flipX: false,
    flipY: false,
    ...patch,
  };
}

function setup(opts: { collage?: boolean; selected?: ImageLayer | null } = {}) {
  const store = reactive({
    selectedImageLayer: opts.selected === undefined ? layer() : opts.selected,
    canvasBackgroundColor: '#ffffff',
  });
  const deps = {
    isCollageMode: ref(opts.collage ?? true),
    currentImage: ref<EditorImage | null>(null),
    filters: ref<EditorFilters>({ ...DEFAULT_FILTERS }),
    background: ref({ ...DEFAULT_BACKGROUND }),
    imageStore: store as unknown as Parameters<typeof useCollageLayerTools>[0]['imageStore'],
  };
  return { deps, store, tools: useCollageLayerTools(deps) };
}

describe('useCollageLayerTools – Ziel der Panels', () => {
  it('Collage: Regler, Preset und Auto-Werte landen in der ausgewählten Ebene', () => {
    const { deps, store, tools } = setup();
    const l = store.selectedImageLayer!;
    expect(tools.toolsDisabled.value).toBe(false);
    expect(tools.panelFilters.value).toBe(l.filters);
    expect(toRaw(tools.toolImage.value)).toBe(img);

    tools.setFilter('exposure', 30);
    tools.setFilter('curveRgb', '0,0 128,160 255,255');
    expect(l.filters.exposure).toBe(30);
    expect(l.filters.curveRgb).toBe('0,0 128,160 255,255');

    expect(tools.applyLayerAdjustments({ contrast: 120, unbekannt: 5 })).toBe(true);
    expect(l.filters.contrast).toBe(120);
    expect(l.filters.exposure).toBe(30);
    expect('unbekannt' in l.filters).toBe(false);

    expect(tools.applyLayerPreset({ filters: { sepia: 40 } })).toBe(true);
    expect(l.filters).toEqual({ ...DEFAULT_FILTERS, sepia: 40 });

    // Hauptbild-Filter bleiben unberührt
    expect(deps.filters.value).toEqual(DEFAULT_FILTERS);
  });

  it('Collage ohne Auswahl: Panels gesperrt', () => {
    const { tools } = setup({ selected: null });
    expect(tools.toolsDisabled.value).toBe(true);
    expect(tools.applyLayerAdjustments({ contrast: 120 })).toBe(false);
  });

  it('Einzelbild: unverändert das Hauptbild', () => {
    const { deps, tools } = setup({ collage: false });
    expect(tools.toolsDisabled.value).toBe(true); // kein Bild geladen
    deps.currentImage.value = img;
    expect(tools.toolsDisabled.value).toBe(false);
    tools.setFilter('brightness', 130);
    expect(deps.filters.value.brightness).toBe(130);
    expect(tools.applyLayerPreset({ filters: { sepia: 40 } })).toBe(false);
  });
});

describe('useCollageLayerTools – Hintergrund', () => {
  it('Collage: Panel steuert den Canvas-Hintergrund (Farbe, Deckkraft, transparent)', () => {
    const { deps, store, tools } = setup();
    expect(tools.backgroundDisabled.value).toBe(false);
    tools.setBackground('color', '#336699');
    expect(store.canvasBackgroundColor).toBe('#336699');
    tools.setBackground('opacity', 50);
    expect(store.canvasBackgroundColor).toBe('rgba(51, 102, 153, 0.5)');
    expect(tools.panelBackground.value).toEqual({ color: '#336699', opacity: 50 });
    tools.setBackground('opacity', 0);
    expect(store.canvasBackgroundColor).toBe('transparent');
    expect(tools.panelBackground.value).toEqual({ color: '#336699', opacity: 0 });
    // background wird für „Wieder verbinden“ mitgeführt
    expect(deps.background.value).toEqual({ color: '#336699', opacity: 0 });
  });

  it('Einzelbild: unverändert background', () => {
    const { deps, store, tools } = setup({ collage: false });
    expect(tools.backgroundDisabled.value).toBe(true);
    tools.setBackground('color', '#000000');
    expect(deps.background.value.color).toBe('#000000');
    expect(store.canvasBackgroundColor).toBe('#ffffff');
  });
});

describe('useCollageLayerTools – Pipette', () => {
  it('liest die Farbe der Ebene selbst (ohne Deckkraft), auch gespiegelt und gedreht', () => {
    const { store, tools } = setup();
    // linke Hälfte der Ebene (x 100..200) ist rot
    expect(tools.sampleLayerAt({ x: 140, y: 150 })).toEqual({ r: 255, g: 0, b: 0 });
    expect(tools.sampleLayerAt({ x: 260, y: 150 })).toEqual({ r: 0, g: 0, b: 255 });

    store.selectedImageLayer!.flipX = true;
    expect(tools.sampleLayerAt({ x: 140, y: 150 })).toEqual({ r: 0, g: 0, b: 255 });

    store.selectedImageLayer!.flipX = false;
    store.selectedImageLayer!.rotation = 180;
    expect(tools.sampleLayerAt({ x: 140, y: 150 })).toEqual({ r: 0, g: 0, b: 255 });
  });

  it('berücksichtigt die Filter der Ebene und meldet Klicks daneben', () => {
    const { store, tools } = setup();
    store.selectedImageLayer!.filters.grayscale = 100;
    const s = tools.sampleLayerAt({ x: 140, y: 150 }) as { r: number; g: number; b: number };
    expect(Math.abs(s.r - s.g)).toBeLessThan(3);
    expect(tools.sampleLayerAt({ x: 50, y: 50 })).toBe('outside');
    expect(tools.sampleLayerAt({ x: 310, y: 150 })).toBe('outside');
  });
});
