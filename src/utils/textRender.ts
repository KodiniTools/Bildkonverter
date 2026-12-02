/**
 * textRender
 *
 * Gemeinsame Helfer für das Zeichnen von Text-Ebenen auf dem Canvas.
 * Kapselt den Aufbau des Font-Strings (inkl. Fett/Kursiv) sowie die
 * Transformation (Rotation + horizontale/vertikale Neigung), damit alle
 * Render-Pfade identisch arbeiten.
 */

import type { EditorText } from '@/composables/text/types';

// Erkennt, ob eine Schriftart bereits fett ist (z. B. "Author Bold",
// "GeneralSans Semibold", "Supreme Extrabold", "… Black/Heavy").
export function isFontBold(fontFamily = ''): boolean {
  return /bold|black|heavy/i.test(fontFamily);
}

// Erkennt, ob eine Schriftart bereits kursiv/schräg ist
// (z. B. "Author Italic", "GeneralSans BoldItalic").
export function isFontItalic(fontFamily = ''): boolean {
  return /italic|oblique/i.test(fontFamily);
}

/**
 * Baut den Canvas-Font-String für ein Text-Objekt.
 * Fett/Kursiv wird nur ergänzt, wenn die Schriftart die Eigenschaft nicht
 * bereits selbst mitbringt (verhindert doppeltes „Faux-Bold/Italic").
 */
export function buildTextFontString(text: EditorText = {}): string {
  const fontSize = text.fontSize || text.size || 32;
  const family = text.fontFamily || 'Arial';
  const bold = text.bold && !isFontBold(family);
  const italic = text.italic && !isFontItalic(family);
  const style = italic ? 'italic ' : '';
  const weight = bold ? 'bold ' : '';
  return `${style}${weight}${fontSize}px ${family}`;
}

/**
 * Wendet Rotation und Neigung (Skew) eines Text-Objekts auf den Canvas-
 * Kontext an – jeweils um den Textmittelpunkt. Setzt voraus, dass ctx.font
 * bereits gesetzt ist (für die Breitenmessung). Ohne Rotation/Neigung passiert nichts.
 */
export function applyTextTransform(ctx: CanvasRenderingContext2D, text: EditorText = {}): void {
  const fontSize = text.fontSize || text.size || 32;
  const rotation = text.rotation || 0;
  const skewX = text.skewX || 0;
  const skewY = text.skewY || 0;

  if (rotation === 0 && skewX === 0 && skewY === 0) return;

  const centerX = (text.x || 0) + measureTextWidth(ctx, text) / 2;
  const centerY = (text.y || 0) + fontSize / 2;

  ctx.translate(centerX, centerY);
  if (rotation !== 0) {
    ctx.rotate((rotation * Math.PI) / 180);
  }
  if (skewX !== 0 || skewY !== 0) {
    // Scher-Matrix: horizontale Neigung über den c-Parameter,
    // vertikale Neigung über den b-Parameter.
    ctx.transform(1, Math.tan((skewY * Math.PI) / 180), Math.tan((skewX * Math.PI) / 180), 1, 0, 0);
  }
  ctx.translate(-centerX, -centerY);
}

/** Grenzen des Buchstabenabstands in Bildpixeln (Regler und Validierung) */
export const LETTER_SPACING_MIN = -20;
export const LETTER_SPACING_MAX = 100;

/**
 * Buchstabenabstand eines Textes in Bildpixeln. Alte Texte/Projekte ohne Wert
 * und ungültige Werte ergeben 0 (= normale Laufweite).
 */
export function getLetterSpacing(text: EditorText = {}): number {
  const value = Number(text.letterSpacing);
  return Number.isFinite(value) ? value : 0;
}

type TextCtx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Kann der Kontext `letterSpacing` selbst (Chrome/Edge/WebView2, Firefox 115+, Safari 18.4+)? */
function hasNativeLetterSpacing(ctx: TextCtx): boolean {
  return typeof (ctx as { letterSpacing?: unknown }).letterSpacing === 'string';
}

/** Zerlegt Text in Schriftzeichen (Emoji-Folgen bleiben zusammen) – nur für den Fallback */
function splitGraphemes(content: string): string[] {
  // Intl.Segmenter fehlt in der TS-Lib-Konfiguration (ES2020) → minimaler Typ
  type GraphemeSegmenter = new (
    locale: undefined,
    options: { granularity: 'grapheme' }
  ) => { segment(input: string): Iterable<{ segment: string }> };
  const Segmenter = (Intl as unknown as { Segmenter?: GraphemeSegmenter }).Segmenter;
  if (Segmenter) {
    const segments = new Segmenter(undefined, { granularity: 'grapheme' }).segment(content);
    return Array.from(segments, (s) => s.segment);
  }
  return Array.from(content);
}

/**
 * Setzt den Buchstabenabstand eines Textes auf den Kontext (nur bei
 * nativer Unterstützung). Aufrufer kapseln das mit save()/restore().
 */
export function applyLetterSpacing(ctx: TextCtx, text: EditorText = {}): void {
  if (hasNativeLetterSpacing(ctx)) {
    ctx.letterSpacing = `${getLetterSpacing(text)}px`;
  }
}

/**
 * Sichtbare Breite eines Textes inkl. Buchstabenabstand: zwischen den Zeichen,
 * nicht nach dem letzten (Chrome zählt den Abstand auch hinter dem letzten
 * Zeichen mit – der wird abgezogen). ctx.font muss gesetzt sein; der Zustand
 * des Kontexts bleibt unverändert.
 */
export function measureTextWidth(ctx: TextCtx, text: EditorText = {}): number {
  const content = text.content || text.txt || '';
  const spacing = getLetterSpacing(text);
  if (spacing === 0 || content === '') return ctx.measureText(content).width;

  const glyphCount = splitGraphemes(content).length;
  if (hasNativeLetterSpacing(ctx)) {
    const previous = ctx.letterSpacing;
    ctx.letterSpacing = '0px';
    const plain = ctx.measureText(content).width;
    ctx.letterSpacing = previous;
    return Math.max(0, plain + spacing * (glyphCount - 1));
  }
  return Math.max(0, ctx.measureText(content).width + spacing * (glyphCount - 1));
}

/**
 * Zeichnet eine Textzeile (Füllung oder Kontur) mit Buchstabenabstand.
 * Mit nativer Unterstützung muss vorher applyLetterSpacing() gelaufen sein;
 * sonst wird Zeichen für Zeichen gesetzt (Fallback für ältere Browser).
 * Ohne Abstand zeichnet sie unverändert wie fillText/strokeText.
 */
export function drawTextRun(
  ctx: TextCtx,
  mode: 'fill' | 'stroke',
  text: EditorText,
  x: number,
  y: number
): void {
  const content = text.content || text.txt || '';
  const spacing = getLetterSpacing(text);
  const draw = (s: string, px: number) =>
    mode === 'fill' ? ctx.fillText(s, px, y) : ctx.strokeText(s, px, y);

  if (spacing === 0 || hasNativeLetterSpacing(ctx)) {
    draw(content, x);
    return;
  }
  let cursor = x;
  for (const glyph of splitGraphemes(content)) {
    draw(glyph, cursor);
    cursor += ctx.measureText(glyph).width + spacing;
  }
}
