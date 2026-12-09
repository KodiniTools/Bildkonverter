import { describe, it, expect } from 'vitest';
import { backgroundFromCanvasColor, canvasColorFromBackground } from '@/utils/canvasBackground';

const fallback = { color: '#abcdef', opacity: 100 };

describe('canvasBackground', () => {
  it('Panel-Werte → Collage-Farbe', () => {
    expect(canvasColorFromBackground({ color: '#112233', opacity: 100 })).toBe('#112233');
    expect(canvasColorFromBackground({ color: '#112233', opacity: 0 })).toBe('transparent');
    expect(canvasColorFromBackground({ color: '#ff0000', opacity: 25 })).toBe(
      'rgba(255, 0, 0, 0.25)'
    );
    expect(canvasColorFromBackground({ color: 'kaputt', opacity: 100 })).toBe('#ffffff');
  });

  it('Collage-Farbe → Panel-Werte (auch ältere Stände)', () => {
    expect(backgroundFromCanvasColor('#FFFFFF', fallback)).toEqual({
      color: '#ffffff',
      opacity: 100,
    });
    expect(backgroundFromCanvasColor('transparent', fallback)).toEqual({
      color: '#abcdef',
      opacity: 0,
    });
    expect(backgroundFromCanvasColor('rgba(255, 0, 0, 0.25)', fallback)).toEqual({
      color: '#ff0000',
      opacity: 25,
    });
    expect(backgroundFromCanvasColor('rgb(0, 128, 255)', fallback)).toEqual({
      color: '#0080ff',
      opacity: 100,
    });
    expect(backgroundFromCanvasColor(undefined, fallback)).toEqual({
      color: '#abcdef',
      opacity: 0,
    });
  });

  it('Hin und zurück bleibt gleich', () => {
    for (const bg of [
      { color: '#336699', opacity: 100 },
      { color: '#336699', opacity: 37 },
    ]) {
      expect(backgroundFromCanvasColor(canvasColorFromBackground(bg), fallback)).toEqual(bg);
    }
  });
});
