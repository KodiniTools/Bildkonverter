/**
 * Buchstabenabstand: Breitenmessung, Zeichnen (nativ und Fallback) und
 * gleiche Wirkung in Vorschau und Export.
 */
import { describe, it, expect } from 'vitest';
import { ref } from 'vue';
import { useCanvasRenderer, type RendererImageStore } from '@/composables/useCanvasRenderer';
import { useTransform } from '@/composables/useTransform';
import { DEFAULT_FILTERS, DEFAULT_BACKGROUND } from '@/composables/useFilterManagement';
import { context2d } from '@/utils/canvas2d';
import {
  applyLetterSpacing,
  drawTextRun,
  getLetterSpacing,
  measureTextWidth,
} from '@/utils/textRender';
import type { StoreText } from '@/stores/image/types';
import type { EditorImage } from '@/composables/editor/types';
import { diffPixels, snapshot } from './helpers';

function makeCtx(width = 400, height = 120) {
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = context2d(cv);
  ctx.font = '40px Arial';
  ctx.textBaseline = 'top';
  return { cv, ctx };
}

/** Rechteste Spalte mit deckenden Pixeln (−1 = leer) */
function rightmostInk(cv: HTMLCanvasElement): number {
  const { data, width, height } = context2d(cv).getImageData(0, 0, cv.width, cv.height);
  for (let x = width - 1; x >= 0; x--) {
    for (let y = 0; y < height; y++) if (data[(y * width + x) * 4 + 3]! > 128) return x;
  }
  return -1;
}

/** Kontext ohne natives letterSpacing (wie ältere Safari-Versionen) */
function withoutNative(ctx: CanvasRenderingContext2D): CanvasRenderingContext2D {
  return new Proxy(ctx, {
    get(target, prop) {
      if (prop === 'letterSpacing') return undefined;
      const value = Reflect.get(target, prop, target) as unknown;
      return typeof value === 'function'
        ? (value as (...a: unknown[]) => unknown).bind(target)
        : value;
    },
    set(target, prop, value) {
      if (prop === 'letterSpacing') return true;
      return Reflect.set(target, prop, value, target);
    },
  });
}

describe('getLetterSpacing', () => {
  it('fehlender oder ungültiger Wert ergibt 0 (alte Projekte)', () => {
    expect(getLetterSpacing({})).toBe(0);
    expect(getLetterSpacing({ letterSpacing: Number.NaN })).toBe(0);
    expect(getLetterSpacing({ letterSpacing: 12 })).toBe(12);
    expect(getLetterSpacing({ letterSpacing: -4 })).toBe(-4);
  });
});

describe('measureTextWidth', () => {
  it('ohne Abstand = measureText', () => {
    const { ctx } = makeCtx();
    expect(measureTextWidth(ctx, { content: 'ABC' })).toBe(ctx.measureText('ABC').width);
  });

  it('addiert den Abstand zwischen den Zeichen, nicht hinter dem letzten', () => {
    const { ctx } = makeCtx();
    const plain = ctx.measureText('ABC').width;
    expect(measureTextWidth(ctx, { content: 'ABC', letterSpacing: 10 })).toBeCloseTo(plain + 20);
    expect(measureTextWidth(ctx, { content: 'ABC', letterSpacing: -5 })).toBeCloseTo(plain - 10);
    // Fallback-Pfad rechnet gleich
    expect(measureTextWidth(withoutNative(ctx), { content: 'ABC', letterSpacing: 10 })).toBeCloseTo(
      plain + 20
    );
  });

  it('lässt den Kontext unverändert', () => {
    const { ctx } = makeCtx();
    ctx.letterSpacing = '7px';
    measureTextWidth(ctx, { content: 'ABC', letterSpacing: 10 });
    expect(ctx.letterSpacing).toBe('7px');
  });
});

describe('drawTextRun', () => {
  it('sichtbare Breite passt zur Messung – nativ und im Fallback', () => {
    for (const wrap of [(c: CanvasRenderingContext2D) => c, withoutNative]) {
      const { cv, ctx: raw } = makeCtx();
      const ctx = wrap(raw);
      const text = { content: 'HHH', letterSpacing: 30 };
      ctx.save();
      applyLetterSpacing(ctx, text);
      drawTextRun(ctx, 'fill', text, 10, 10);
      ctx.restore();
      const expected = 10 + measureTextWidth(raw, text);
      // „H" hat kaum Seitenabstand: rechter Rand der Tinte ≈ gemessene Breite
      expect(Math.abs(rightmostInk(cv) - expected)).toBeLessThanOrEqual(5);
    }
  });
});

describe('useCanvasRenderer mit Buchstabenabstand', () => {
  function setup(texts: StoreText[], selectedTextId: StoreText['id'] | null = null) {
    const canvasEl = document.createElement('canvas');
    canvasEl.width = 400;
    canvasEl.height = 120;
    const imageStore = {
      texts,
      imageLayers: [],
      hasImageLayers: false,
      selectedLayerId: null,
      canvasBackgroundColor: '#ffffff',
    } as unknown as RendererImageStore;
    const renderer = useCanvasRenderer({
      canvas: ref(canvasEl),
      currentImage: ref<EditorImage | null>(document.createElement('canvas')),
      isCollageMode: ref(false),
      imageStore,
      transform: useTransform(),
      filters: ref({ ...DEFAULT_FILTERS }),
      background: ref({ ...DEFAULT_BACKGROUND, opacity: 0 }),
      selectedTextId: ref(selectedTextId),
    });
    return { canvasEl, renderer };
  }

  const base: StoreText = {
    id: 1,
    content: 'Abstand',
    x: 10,
    y: 20,
    fontSize: 40,
    fontFamily: 'Arial',
    color: '#000000',
    strokeWidth: 3,
    strokeColor: '#ff0000',
    rotation: 10,
  };

  it('Abstand ändert das Bild; Vorschau und Export sind identisch', () => {
    const { canvasEl: plainCv, renderer: plain } = setup([{ ...base }]);
    plain.renderImageForExport();
    const { canvasEl, renderer } = setup([
      {
        ...base,
        letterSpacing: 12,
        content: 'Ab\nstand',
        align: 'center',
        underline: true,
        bgEnabled: true,
        bgColor: '#00ff00',
        bgPadding: 6,
        bgRadius: 4,
      },
    ]);
    renderer.renderImage();
    const preview = snapshot(canvasEl);
    renderer.renderImageForExport();
    expect(diffPixels(preview, canvasEl)).toBe(0);
    expect(diffPixels(plainCv, canvasEl)).toBeGreaterThan(0);
  });

  it('Text ohne Feld letterSpacing rendert wie letterSpacing 0', () => {
    const { canvasEl: a, renderer: ra } = setup([{ ...base }]);
    ra.renderImageForExport();
    const { canvasEl: b, renderer: rb } = setup([{ ...base, letterSpacing: 0 }]);
    rb.renderImageForExport();
    expect(diffPixels(a, b)).toBe(0);
  });
});
