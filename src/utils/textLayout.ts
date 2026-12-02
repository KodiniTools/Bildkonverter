import type { EditorText } from '@/composables/text/types';

interface Size {
  width: number;
  height: number;
}

/**
 * Skaliert Text-Ebenen proportional auf eine neue Canvas-Größe, damit sie
 * beim Ersetzen des Bildes an derselben relativen Stelle und in derselben
 * relativen Größe bleiben. Positionen werden je Achse skaliert, Größen
 * (Schrift, Buchstabenabstand, Umrandung, Schatten) mit dem kleineren Faktor, damit der Text
 * bei geändertem Seitenverhältnis nicht über das Bild hinauswächst.
 *
 * Mutiert die übergebenen Text-Objekte (reaktive Store-Einträge).
 *
 * @param from bisherige Canvas-Größe
 * @param to   neue Canvas-Größe
 * @returns true, wenn skaliert wurde
 */
export function scaleTextsToCanvas(
  texts: EditorText[] | null | undefined,
  from: Size | null | undefined,
  to: Size | null | undefined
): boolean {
  if (!Array.isArray(texts) || texts.length === 0) return false;
  if (!from || !to || !(from.width > 0 && from.height > 0 && to.width > 0 && to.height > 0)) {
    return false;
  }

  const sx = to.width / from.width;
  const sy = to.height / from.height;
  if (sx === 1 && sy === 1) return false;
  const s = Math.min(sx, sy);

  for (const text of texts) {
    text.x = Math.round((Number(text.x) || 0) * sx);
    text.y = Math.round((Number(text.y) || 0) * sy);

    const fontSize = text.fontSize || text.size;
    if (fontSize) {
      const scaled = Math.max(1, Math.round(fontSize * s));
      text.fontSize = scaled;
      if (text.size !== undefined) text.size = scaled;
    }
    if (text.strokeWidth) text.strokeWidth = Math.round(text.strokeWidth * s * 10) / 10;
    if (text.letterSpacing) text.letterSpacing = Math.round(text.letterSpacing * s * 10) / 10;
    if (text.bgPadding) text.bgPadding = Math.round(text.bgPadding * s * 10) / 10;
    if (text.bgRadius) text.bgRadius = Math.round(text.bgRadius * s * 10) / 10;
    if (text.shadowBlur) text.shadowBlur = Math.round(text.shadowBlur * s * 10) / 10;
    if (text.shadowOffsetX) text.shadowOffsetX = Math.round(text.shadowOffsetX * s);
    if (text.shadowOffsetY) text.shadowOffsetY = Math.round(text.shadowOffsetY * s);
  }
  return true;
}
