/**
 * Umrechnung zwischen dem Hintergrund-Panel (Farbe + Deckkraft 0–100) und der
 * Canvas-Hintergrundfarbe der Collage (imageStore.canvasBackgroundColor:
 * '#rrggbb', 'rgba(…)' oder 'transparent').
 */
import type { EditorBackground } from '@/composables/useFilterManagement';

function toHex(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
}

/** Panel-Werte → CSS-Farbe für den Collage-Hintergrund */
export function canvasColorFromBackground(bg: EditorBackground): string {
  const opacity = Math.max(0, Math.min(100, Number(bg.opacity)));
  if (opacity <= 0) return 'transparent';
  const color = /^#[0-9a-f]{6}$/i.test(bg.color) ? bg.color : '#ffffff';
  if (opacity >= 100) return color;
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity / 100})`;
}

/**
 * Collage-Hintergrund → Panel-Werte.
 * @param fallback liefert die Farbe bei 'transparent' bzw. unbekannten Werten
 */
export function backgroundFromCanvasColor(
  value: string | null | undefined,
  fallback: EditorBackground
): EditorBackground {
  if (!value || value === 'transparent') return { color: fallback.color, opacity: 0 };
  if (/^#[0-9a-f]{6}$/i.test(value)) return { color: value.toLowerCase(), opacity: 100 };
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(value);
  if (m) {
    const alpha = m[4] === undefined ? 1 : Number(m[4]);
    return {
      color: `#${toHex(Number(m[1]))}${toHex(Number(m[2]))}${toHex(Number(m[3]))}`,
      opacity: Math.round(Math.max(0, Math.min(1, alpha)) * 100),
    };
  }
  return { ...fallback };
}
