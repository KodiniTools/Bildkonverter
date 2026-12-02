/**
 * Textblock: mehrzeiliger Text, Ausrichtung, Zeilenabstand, Großbuchstaben,
 * Unterstreichung, Hintergrundbox sowie Duplizieren/Ausrichten am Bild.
 */
import { describe, it, expect, vi } from 'vitest';
import { ref } from 'vue';
import { context2d } from '@/utils/canvas2d';
import {
  buildTextFontString,
  drawTextBlock,
  getTextLines,
  layoutTextBlock,
  measureTextBlock,
} from '@/utils/textRender';
import { useEditorText } from '@/composables/editor/useEditorText';
import type { EditorText } from '@/composables/text/types';
import type { StoreText } from '@/stores/image/types';
import type { EditorImage } from '@/composables/editor/types';
import { diffPixels, pixelAt } from './helpers';

const BASE: EditorText = {
  id: 1,
  content: 'Hallo',
  x: 40,
  y: 30,
  fontSize: 40,
  fontFamily: 'Arial',
  color: '#000000',
};

function render(text: EditorText): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 400;
  cv.height = 300;
  const ctx = context2d(cv);
  ctx.save();
  drawTextBlock(ctx, text);
  ctx.restore();
  return cv;
}

function layout(text: EditorText) {
  const ctx = context2d(document.createElement('canvas'));
  ctx.font = buildTextFontString(text);
  return layoutTextBlock(ctx, text);
}

describe('layoutTextBlock', () => {
  it('einzeiliger Text: Höhe = Schriftgröße, unabhängig von Zeilenabstand und Ausrichtung', () => {
    const plain = layout(BASE);
    expect(plain.lines).toHaveLength(1);
    expect(plain.height).toBe(40);
    const styled = layout({ ...BASE, lineHeight: 250, align: 'right' });
    expect(styled.height).toBe(40);
    expect(styled.lines[0]).toMatchObject({ dx: 0, dy: 0 });
    expect(styled.width).toBe(plain.width);
  });

  it('mehrzeilig: Breite der längsten Zeile, Höhe aus Zeilenabstand', () => {
    const block = layout({ ...BASE, content: 'Hallo Welt\nHi', lineHeight: 150 });
    expect(block.lines.map((l) => l.content)).toEqual(['Hallo Welt', 'Hi']);
    expect(block.width).toBe(block.lines[0]!.width);
    expect(block.lines[1]!.dy).toBe(60);
    expect(block.height).toBe(100);
    // Standard-Zeilenabstand 120 %
    expect(layout({ ...BASE, content: 'a\nb' }).height).toBe(88);
  });

  it('Ausrichtung verschiebt kürzere Zeilen im Block', () => {
    const text = { ...BASE, content: 'Hallo Welt\nHi' };
    const left = layout(text);
    const center = layout({ ...text, align: 'center' });
    const right = layout({ ...text, align: 'right' });
    const gap = left.width - left.lines[1]!.width;
    expect(left.lines[1]!.dx).toBe(0);
    expect(center.lines[1]!.dx).toBeCloseTo(gap / 2);
    expect(right.lines[1]!.dx).toBeCloseTo(gap);
    expect(right.lines[0]!.dx).toBe(0);
  });

  it('Großbuchstaben ändern nur die Darstellung', () => {
    const text = { ...BASE, content: 'straße\nb', uppercase: true };
    expect(getTextLines(text)).toEqual(['STRASSE', 'B']);
    expect(text.content).toBe('straße\nb');
  });
});

describe('drawTextBlock', () => {
  it('Text ohne die neuen Felder sieht aus wie mit ihren Standardwerten', () => {
    const defaults = {
      align: 'left' as const,
      lineHeight: 120,
      underline: false,
      uppercase: false,
      bgEnabled: false,
      letterSpacing: 0,
    };
    expect(diffPixels(render(BASE), render({ ...BASE, ...defaults }))).toBe(0);
  });

  it('zweite Zeile wird unter der ersten gezeichnet', () => {
    const one = render(BASE);
    const two = render({ ...BASE, content: 'Hallo\nHallo' });
    expect(diffPixels(one, two)).toBeGreaterThan(0);
    // oberer Bereich (erste Zeile) bleibt gleich
    const top = (cv: HTMLCanvasElement) => {
      const c = document.createElement('canvas');
      c.width = 400;
      c.height = 75;
      context2d(c).drawImage(cv, 0, 0);
      return c;
    };
    expect(diffPixels(top(one), top(two))).toBe(0);
  });

  it('Unterstreichung und Großbuchstaben verändern das Bild', () => {
    expect(diffPixels(render(BASE), render({ ...BASE, underline: true }))).toBeGreaterThan(0);
    expect(diffPixels(render(BASE), render({ ...BASE, uppercase: true }))).toBeGreaterThan(0);
  });

  it('Hintergrundbox füllt Block plus Innenabstand, mit Deckkraft', () => {
    const boxed = render({
      ...BASE,
      color: '#ffffff',
      bgEnabled: true,
      bgColor: '#ff0000',
      bgOpacity: 100,
      bgPadding: 10,
    });
    // im Innenabstand links oben (x 30..40, y 20..30) liegt die Boxfarbe
    expect(pixelAt(boxed, 33, 23)).toEqual([255, 0, 0, 255]);
    // außerhalb der Box bleibt es transparent
    expect(pixelAt(boxed, 25, 15)[3]).toBe(0);
    const half = render({
      ...BASE,
      bgEnabled: true,
      bgColor: '#ff0000',
      bgOpacity: 50,
      bgPadding: 10,
    });
    expect(pixelAt(half, 33, 23)[3]).toBeGreaterThan(120);
    expect(pixelAt(half, 33, 23)[3]).toBeLessThan(135);
    // ausgeschaltet: keine Box, auch wenn Werte gesetzt sind
    const off = render({ ...BASE, bgEnabled: false, bgColor: '#ff0000', bgPadding: 10 });
    expect(pixelAt(off, 33, 23)[3]).toBe(0);
  });
});

describe('useEditorText – Duplizieren und Ausrichten', () => {
  function setup(text: StoreText) {
    const cv = document.createElement('canvas');
    cv.width = 400;
    cv.height = 300;
    const imageStore = { texts: [text] };
    const selectedTextId = ref<StoreText['id'] | null>(text.id);
    const renderImage = vi.fn();
    const saveHistory = vi.fn();
    const api = useEditorText({
      currentImage: ref<EditorImage | null>(cv),
      canvas: ref<HTMLCanvasElement | null>(cv),
      imageStore,
      selectedTextId,
      renderImage,
      saveHistory,
    });
    return { cv, imageStore, selectedTextId, saveHistory, api };
  }
  const text = (): StoreText => ({
    ...(BASE as StoreText),
    letterSpacing: 4,
    bgEnabled: true,
    bgPadding: 12,
  });

  it('dupliziert mit allen Einstellungen, versetzt, neue ID, ein History-Eintrag', () => {
    const { imageStore, selectedTextId, saveHistory, api } = setup(text());
    api.handleDuplicateText();
    expect(imageStore.texts).toHaveLength(2);
    const [original, copy] = imageStore.texts as [StoreText, StoreText];
    expect(copy.id).not.toBe(original.id);
    expect(copy).toMatchObject({
      content: 'Hallo',
      letterSpacing: 4,
      bgEnabled: true,
      x: 60,
      y: 50,
    });
    expect(original).toMatchObject({ x: 40, y: 30 });
    expect(selectedTextId.value).toBe(copy.id);
    expect(saveHistory).toHaveBeenCalledTimes(1);
  });

  it('richtet am Bild aus: je Aufruf eine Achse, Ränder mit Innenabstand der Box', () => {
    const { cv, imageStore, api } = setup(text());
    const t = imageStore.texts[0]!;
    const block = measureTextBlock(context2d(cv), t);
    api.handleAlignTextOnCanvas('center');
    expect(t.x).toBe(Math.round((400 - block.width) / 2));
    expect(t.y).toBe(30);
    api.handleAlignTextOnCanvas('middle');
    expect(t.y).toBe(Math.round((300 - block.height) / 2));
    api.handleAlignTextOnCanvas('left');
    expect(t.x).toBe(12);
    api.handleAlignTextOnCanvas('bottom');
    expect(t.y).toBe(Math.round(300 - block.height - 12));
    api.handleAlignTextOnCanvas('right');
    expect(t.x).toBe(Math.round(400 - block.width - 12));
    api.handleAlignTextOnCanvas('top');
    expect(t.y).toBe(12);
  });
});
