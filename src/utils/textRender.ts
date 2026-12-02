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
  const rotation = text.rotation || 0;
  const skewX = text.skewX || 0;
  const skewY = text.skewY || 0;

  if (rotation === 0 && skewX === 0 && skewY === 0) return;

  const block = layoutTextBlock(ctx, text);
  const centerX = (text.x || 0) + block.width / 2;
  const centerY = (text.y || 0) + block.height / 2;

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

/** Standard-Zeilenabstand in Prozent der Schriftgröße */
export const LINE_HEIGHT_DEFAULT = 120;
export const LINE_HEIGHT_MIN = 60;
export const LINE_HEIGHT_MAX = 300;

/** Zeilenabstand in Prozent; fehlend/ungültig = Standard */
export function getLineHeight(text: EditorText = {}): number {
  const value = Number(text.lineHeight);
  return Number.isFinite(value) && value > 0 ? value : LINE_HEIGHT_DEFAULT;
}

/** Zeilen so, wie sie gezeichnet werden (Zeilenumbrüche, optional Großbuchstaben) */
export function getTextLines(text: EditorText = {}): string[] {
  const content = text.content || text.txt || '';
  const shown = text.uppercase ? content.toUpperCase() : content;
  return shown.split(/\r\n|\r|\n/);
}

export interface TextBlockLine {
  content: string;
  width: number;
  /** Versatz zur linken oberen Blockecke (text.x / text.y) */
  dx: number;
  dy: number;
}

export interface TextBlock {
  lines: TextBlockLine[];
  /** Breite der längsten Zeile */
  width: number;
  /** Eine Zeile = Schriftgröße (wie bisher); jede weitere Zeile + Zeilenabstand */
  height: number;
  fontSize: number;
}

/**
 * Berechnet den Textblock: Zeilen, ihre Breiten und Versätze je nach
 * Ausrichtung. text.x/text.y ist immer die linke obere Ecke des Blocks, daher
 * sieht ein einzeiliger Text unabhängig von Ausrichtung und Zeilenabstand
 * aus wie bisher. ctx.font muss gesetzt sein.
 */
export function layoutTextBlock(ctx: TextCtx, text: EditorText = {}): TextBlock {
  const fontSize = text.fontSize || text.size || 32;
  const advance = (fontSize * getLineHeight(text)) / 100;
  const letterSpacing = getLetterSpacing(text);
  const measured = getTextLines(text).map((content) => ({
    content,
    width: measureTextWidth(ctx, { content, letterSpacing }),
  }));
  const width = Math.max(0, ...measured.map((line) => line.width));
  const factor = text.align === 'center' ? 0.5 : text.align === 'right' ? 1 : 0;
  const lines = measured.map((line, i) => ({
    ...line,
    dx: (width - line.width) * factor,
    dy: i * advance,
  }));
  return { lines, width, height: fontSize + (lines.length - 1) * advance, fontSize };
}

/** Wie layoutTextBlock, setzt die Schrift selbst und lässt den Kontext unverändert */
export function measureTextBlock(ctx: TextCtx, text: EditorText = {}): TextBlock {
  ctx.save();
  ctx.font = buildTextFontString(text);
  const block = layoutTextBlock(ctx, text);
  ctx.restore();
  return block;
}

/**
 * Zeichnet eine Text-Ebene vollständig: Deckkraft, Rotation/Neigung,
 * Hintergrundbox, Schatten, Kontur, Füllung, Unterstreichung – für alle Zeilen.
 * Einziger Zeichenpfad für Vorschau und Export.
 * @returns den Textblock (für Auswahlrahmen im selben Kontext); der Kontext
 *   ist danach noch transformiert – Aufrufer kapseln mit save()/restore().
 */
export function drawTextBlock(ctx: CanvasRenderingContext2D, text: EditorText): TextBlock {
  const opacity = (text.opacity !== undefined ? text.opacity : 100) / 100;
  ctx.globalAlpha = opacity;
  ctx.font = buildTextFontString(text);
  ctx.fillStyle = text.color || '#000000';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  applyLetterSpacing(ctx, text);

  // Rotation + Neigung um den Blockmittelpunkt
  applyTextTransform(ctx, text);

  const block = layoutTextBlock(ctx, text);
  const x = text.x || 0;
  const y = text.y || 0;

  // Hintergrundbox (ohne Schatten, unter dem Text)
  if (text.bgEnabled) {
    const pad = Math.max(0, Number(text.bgPadding) || 0);
    const w = block.width + pad * 2;
    const h = block.height + pad * 2;
    const radius = Math.min(Math.max(0, Number(text.bgRadius) || 0), w / 2, h / 2);
    const bgOpacity = (text.bgOpacity !== undefined ? Number(text.bgOpacity) : 100) / 100;
    ctx.save();
    ctx.fillStyle = text.bgColor || '#000000';
    ctx.globalAlpha = opacity * Math.min(1, Math.max(0, bgOpacity));
    ctx.beginPath();
    if (radius > 0 && typeof ctx.roundRect === 'function') {
      ctx.roundRect(x - pad, y - pad, w, h, radius);
    } else {
      ctx.rect(x - pad, y - pad, w, h);
    }
    ctx.fill();
    ctx.restore();
  }

  // Schatten
  if (text.shadowBlur && text.shadowBlur > 0) {
    ctx.shadowColor = text.shadowColor || '#000000';
    ctx.shadowBlur = text.shadowBlur;
    ctx.shadowOffsetX = text.shadowOffsetX || 2;
    ctx.shadowOffsetY = text.shadowOffsetY || 2;
  }

  // Unterstreichung: knapp unter der Grundlinie (Unterkante von „H" bei Baseline top)
  const underline = text.underline
    ? {
        offset: ctx.measureText('H').actualBoundingBoxDescent + block.fontSize * 0.08,
        thickness: Math.max(1, block.fontSize / 14),
      }
    : null;
  const letterSpacing = getLetterSpacing(text);
  const hasStroke = !!text.strokeWidth && text.strokeWidth > 0;

  // Erst alle Konturen, dann alle Füllungen: bei engem Zeilenabstand
  // übermalt die Kontur einer Zeile nicht die Füllung der Nachbarzeile.
  if (hasStroke) {
    ctx.strokeStyle = text.strokeColor || '#000000';
    ctx.lineWidth = text.strokeWidth as number;
    ctx.lineJoin = 'round';
    for (const line of block.lines) {
      drawTextRun(
        ctx,
        'stroke',
        { content: line.content, letterSpacing },
        x + line.dx,
        y + line.dy
      );
      if (underline && line.width > 0) {
        ctx.strokeRect(
          x + line.dx,
          y + line.dy + underline.offset,
          line.width,
          underline.thickness
        );
      }
    }
  }
  for (const line of block.lines) {
    drawTextRun(ctx, 'fill', { content: line.content, letterSpacing }, x + line.dx, y + line.dy);
    if (underline && line.width > 0) {
      ctx.fillRect(x + line.dx, y + line.dy + underline.offset, line.width, underline.thickness);
    }
  }
  return block;
}
