/**
 * useCanvasRenderer Composable
 * Extrahiert Canvas-Rendering-Logik aus EditorView.vue
 */

import type { Ref } from 'vue';
import {
  buildTextFontString,
  applyTextTransform,
  applyLetterSpacing,
  measureTextWidth,
  drawTextRun,
} from '@/utils/textRender';
import { getAdjustedImage } from '@/utils/imageAdjustments';
import { logger } from '@/utils/logger';
import { drawShape, getShapeHandles, SHAPE_CORNERS } from '@/utils/shapes';
import { currentThemeColorsV2 } from '@/design-system/tokens-v2';
import {
  CORNERS,
  computeQuadCorners,
  drawWarpedImage,
  hasDistortion,
  traceRoundedPolygon,
  type CornerOffsets,
  type QuadCorners,
  type Rect,
} from '@/utils/warpImage';
import { context2d } from '@/utils/canvas2d';
import type { Shape } from '@/utils/shapes';
import type { EditorText } from '@/composables/text/types';
import type { ImageLayer } from '@/stores/image/types';
import type { useImageStore } from '@/stores/imageStore';
import type { CanvasTransform } from '@/types/transform';
import type { EditorBackground, EditorFilters } from '@/composables/useFilterManagement';

type ImageStore = ReturnType<typeof useImageStore>;

/** Teil des imageStore, den der Renderer liest */
export type RendererImageStore = Pick<
  ImageStore,
  | 'texts'
  | 'shapes'
  | 'selectedShapeId'
  | 'canvasBackgroundColor'
  | 'imageLayers'
  | 'selectedLayerId'
  | 'hasImageLayers'
>;

/** Geometrie des zuletzt gezeichneten Einzelbildes (Canvas ← Bildsystem) */
export interface DistortGeometry {
  matrix: DOMMatrix;
  rect: Rect;
}

/** Optionen des gemeinsamen Render-Pfads für Vorschau und Export */
export interface RenderOptions {
  /** Auswahl-Rahmen für Ebene/Text zeichnen (nur Vorschau) */
  showSelection: boolean;
  /** Hintergrund weglassen (transparenter Export) */
  forceTransparent: boolean;
  /** Overlays (Formen und Texte) mitzeichnen */
  includeTexts: boolean;
}

export interface CanvasRendererDeps {
  canvas: Ref<HTMLCanvasElement | null>;
  currentImage: Ref<HTMLImageElement | HTMLCanvasElement | null>;
  isCollageMode: Ref<boolean>;
  imageStore: RendererImageStore;
  transform: CanvasTransform;
  filters: Ref<EditorFilters>;
  background: Ref<EditorBackground>;
  selectedTextId: Ref<string | number | null>;
}

type Ctx = CanvasRenderingContext2D;

// Gitterauflösung für das freie Verzerren (Distort). Höher = genauer, langsamer.
const DISTORT_SUBDIVISIONS = 16;

// Größe der Verzerr-Griffe in Bildschirm-Pixeln (unabhängig von der Canvas-Auflösung)
export const DISTORT_HANDLE_SIZE = 12;

// Formen-Auswahl (Bildschirm-Pixel): Abstand Rahmen ↔ Form, Griffgröße,
// Abstand des Drehgriffs über dem Rahmen
export const SHAPE_SELECTION_PAD = 6;
export const SHAPE_HANDLE_SIZE = 10;
export const SHAPE_ROTATE_GAP = 26;

/**
 * Anzeige-Skalierung des Canvas (Bildschirm-Pixel pro Canvas-Pixel).
 * Fällt auf 1 zurück, wenn der Canvas nicht im Layout hängt.
 */
export function getCanvasDisplayScale(canvasEl: HTMLCanvasElement | null | undefined): number {
  if (!canvasEl || !canvasEl.width) return 1;
  const rect = canvasEl.getBoundingClientRect();
  return rect.width > 0 ? rect.width / canvasEl.width : 1;
}

/**
 * Zeichnet den Auswahl-Rahmen mit Resize-Handles für eine Bild-Ebene.
 * Modulweit exportiert, damit auch die Zwischenansicht des imageStore ihn nutzt.
 */
export function drawLayerSelection(
  context: Ctx,
  layer: Pick<ImageLayer, 'x' | 'y' | 'width' | 'height' | 'rotation'>
): void {
  context.save();

  // Rotation für Auswahl-Rahmen
  if (layer.rotation !== 0) {
    const centerX = layer.x + layer.width / 2;
    const centerY = layer.y + layer.height / 2;
    context.translate(centerX, centerY);
    context.rotate((layer.rotation * Math.PI) / 180);
    context.translate(-centerX, -centerY);
  }

  // Gestrichelter Rahmen
  context.strokeStyle = currentThemeColorsV2().accent;
  context.lineWidth = 2;
  context.setLineDash([5, 5]);
  context.strokeRect(layer.x - 2, layer.y - 2, layer.width + 4, layer.height + 4);

  // Resize-Handles
  context.setLineDash([]);
  context.fillStyle = currentThemeColorsV2().accent;
  const handleSize = 8;
  const handles = [
    { x: layer.x - handleSize / 2, y: layer.y - handleSize / 2 },
    { x: layer.x + layer.width / 2 - handleSize / 2, y: layer.y - handleSize / 2 },
    { x: layer.x + layer.width - handleSize / 2, y: layer.y - handleSize / 2 },
    { x: layer.x + layer.width - handleSize / 2, y: layer.y + layer.height / 2 - handleSize / 2 },
    { x: layer.x + layer.width - handleSize / 2, y: layer.y + layer.height - handleSize / 2 },
    { x: layer.x + layer.width / 2 - handleSize / 2, y: layer.y + layer.height - handleSize / 2 },
    { x: layer.x - handleSize / 2, y: layer.y + layer.height - handleSize / 2 },
    { x: layer.x - handleSize / 2, y: layer.y + layer.height / 2 - handleSize / 2 },
  ];

  handles.forEach((pos) => {
    context.fillRect(pos.x, pos.y, handleSize, handleSize);
  });

  context.restore();
}

/**
 * Zeichnet Auswahlrahmen, Eck-Griffe (Größe) und Drehgriff einer Form.
 * Nur Vorschau – wird nie exportiert.
 * @param displayScale Bildschirm-Pixel pro Canvas-Pixel
 */
export function drawShapeSelection(context: Ctx, shape: Shape, displayScale = 1): void {
  const px = 1 / (displayScale || 1);
  const handles = getShapeHandles(shape, SHAPE_SELECTION_PAD * px, SHAPE_ROTATE_GAP * px);
  const accent = currentThemeColorsV2().accent;
  const size = SHAPE_HANDLE_SIZE * px;

  context.save();
  context.globalAlpha = 1;
  context.filter = 'none';
  context.shadowColor = 'transparent';

  // Gestrichelter, mitgedrehter Rahmen
  context.strokeStyle = accent;
  context.lineWidth = 1.5 * px;
  context.setLineDash([6 * px, 4 * px]);
  context.beginPath();
  SHAPE_CORNERS.forEach((c, i) => {
    const p = handles.corners[c];
    if (i === 0) context.moveTo(p.x, p.y);
    else context.lineTo(p.x, p.y);
  });
  context.closePath();
  context.stroke();
  context.setLineDash([]);

  // Verbindung zum Drehgriff
  context.beginPath();
  context.moveTo(handles.topCenter.x, handles.topCenter.y);
  context.lineTo(handles.rotate.x, handles.rotate.y);
  context.stroke();

  // Eck-Griffe
  context.fillStyle = '#ffffff';
  context.lineWidth = 2 * px;
  for (const c of SHAPE_CORNERS) {
    const p = handles.corners[c];
    context.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    context.strokeRect(p.x - size / 2, p.y - size / 2, size, size);
  }

  // Drehgriff (Kreis)
  context.beginPath();
  context.arc(handles.rotate.x, handles.rotate.y, size / 2 + px, 0, Math.PI * 2);
  context.fillStyle = accent;
  context.fill();

  context.restore();
}

/**
 * Rendert Vorschau und Export des Editors (Einzelbild oder Collage).
 */
export function useCanvasRenderer({
  canvas,
  currentImage,
  isCollageMode,
  imageStore,
  transform,
  filters,
  background,
  selectedTextId,
}: CanvasRendererDeps) {
  // Geometrie des zuletzt gezeichneten Einzelbildes für das freie Verzerren:
  // Transformationsmatrix (Canvas ← Bildsystem) und Zeichen-Rechteck.
  // null im Collage-Modus bzw. ohne Bild.
  let distortGeometry: DistortGeometry | null = null;

  // Helper-Funktion für abgerundete Rechtecke
  function roundedRect(
    ctx: Ctx,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  // Berechnet den Border-Radius in Pixeln aus dem Prozentwert (50% = perfekter Kreis)
  function getBorderRadiusPixels(): number {
    if (!canvas.value) return 0;
    const percentage = transform.transforms.value.borderRadius;
    return (percentage / 100) * Math.min(canvas.value.width, canvas.value.height);
  }

  // Zeichnet Text-Auswahl als Overlay (nur visuell, nicht Teil des exportierten Bildes)
  function drawTextSelection(): void {
    if (!canvas.value || !selectedTextId.value) return;

    const ctx = context2d(canvas.value);
    const text: EditorText | undefined = imageStore.texts?.find(
      (t) => t.id === selectedTextId.value
    );
    if (!text) return;

    ctx.save();
    ctx.font = buildTextFontString(text);
    const textWidth = measureTextWidth(ctx, text);
    ctx.strokeStyle = currentThemeColorsV2().accent;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    // Number(): dieselbe Umwandlung wie zuvor beim Rechnen mit x/y
    ctx.strokeRect(
      Number(text.x) - 4,
      Number(text.y) - 4,
      textWidth + 8,
      (text.fontSize || text.size || 32) + 8
    );
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Schnelle Funktion: nur Dimensionen aktualisieren (wird bei jedem renderImage() aufgerufen)
  function updateImageDimensions(): void {
    // This is a helper used inside renderImage; the actual ref updates happen in EditorView
    // We expose it so EditorView can call it directly too
    if (!canvas.value) return;
    // Note: imageWidth/imageHeight refs live in EditorView; this composable calls this as a side-effect marker
  }

  // Wandelt eine Hex-Farbe (#rrggbb) in einen rgba()-String mit Deckkraft um
  function hexToRgba(hex: string, alpha: number): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // Setzt Canvas-Schatten auf die Werte eines Layers (Collage-Modus)
  function applyLayerShadow(ctx: Ctx, layer: ImageLayer): void {
    ctx.shadowColor = hexToRgba(
      layer.shadow.color || '#000000',
      (layer.shadow.opacity || 50) / 100
    );
    ctx.shadowBlur = layer.shadow.blur || 10;
    ctx.shadowOffsetX = layer.shadow.offsetX || 5;
    ctx.shadowOffsetY = layer.shadow.offsetY || 5;
  }

  function clearShadow(ctx: Ctx): void {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  /**
   * Zeichnet eine einzelne Bild-Ebene (Collage-Modus) mit Deckkraft, Filtern,
   * Rotation, Spiegelung, Schatten, abgerundeten Ecken und Umrandung.
   */
  /** image = layer.image, bereits auf „geladen“ geprüft (siehe renderCollage) */
  function drawImageLayer(ctx: Ctx, layer: ImageLayer, image: HTMLImageElement): void {
    ctx.save();

    // Deckkraft
    ctx.globalAlpha = layer.opacity / 100;

    // Echte, pixelbasierte Tonwert-Anpassungen (Helligkeit, Kontrast,
    // Sättigung) werden in die Ebenen-Quelle gebacken; Effekt-Filter
    // (Graustufen, Sepia) bleiben CSS-Filter – wie beim Hauptbild.
    const { el: layerSource, cssFilter: layerCssFilter } = getAdjustedImage(image, layer.filters);
    ctx.filter = layerCssFilter;

    // Rotation um Mittelpunkt
    if (layer.rotation !== 0) {
      const centerX = layer.x + layer.width / 2;
      const centerY = layer.y + layer.height / 2;
      ctx.translate(centerX, centerY);
      ctx.rotate((layer.rotation * Math.PI) / 180);
      ctx.translate(-centerX, -centerY);
    }

    // Spiegelung (horizontal und/oder vertikal)
    if (layer.flipX || layer.flipY) {
      const centerX = layer.x + layer.width / 2;
      const centerY = layer.y + layer.height / 2;
      ctx.translate(centerX, centerY);
      ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
      ctx.translate(-centerX, -centerY);
    }

    const hasShadow = layer.shadow && layer.shadow.enabled;
    const borderRadiusPercent = layer.border?.radius || 0;
    const borderWidth = layer.border?.width || 0;
    // Radius in Pixeln (Prozent bezogen auf die halbe kleinere Kante)
    const rad = (borderRadiusPercent / 100) * (Math.min(layer.width, layer.height) / 2);

    // Schlagschatten - MUSS VOR dem Clipping gezeichnet werden
    if (hasShadow && borderRadiusPercent > 0) {
      // Bei abgerundeten Ecken: Schatten als separate, deckend gefüllte Form,
      // die später vom geclippten Bild überdeckt wird
      ctx.save();
      applyLayerShadow(ctx, layer);
      ctx.fillStyle = '#ffffff';
      roundedRect(ctx, layer.x, layer.y, layer.width, layer.height, rad);
      ctx.fill();
      ctx.restore();
    } else if (hasShadow) {
      // Ohne Radius: Schatten direkt am gezeichneten Bild
      applyLayerShadow(ctx, layer);
    }

    if (borderRadiusPercent > 0) {
      // Bild innerhalb eines abgerundeten Clipping-Pfads zeichnen
      ctx.save();
      clearShadow(ctx);
      roundedRect(ctx, layer.x, layer.y, layer.width, layer.height, rad);
      ctx.clip();
      ctx.drawImage(layerSource, layer.x, layer.y, layer.width, layer.height);
      ctx.restore();

      clearShadow(ctx);
      if (borderWidth > 0) {
        ctx.strokeStyle = layer.border?.color || '#000000';
        ctx.lineWidth = borderWidth;
        roundedRect(ctx, layer.x, layer.y, layer.width, layer.height, rad);
        ctx.stroke();
      }
    } else {
      ctx.drawImage(layerSource, layer.x, layer.y, layer.width, layer.height);

      clearShadow(ctx);
      if (borderWidth > 0) {
        ctx.strokeStyle = layer.border?.color || '#000000';
        ctx.lineWidth = borderWidth;
        ctx.strokeRect(layer.x, layer.y, layer.width, layer.height);
      }
    }

    ctx.restore();
  }

  /**
   * Zeichnet eine Text-Ebene mit Deckkraft, Rotation/Neigung, Schatten und Kontur.
   * @param inlineSelection Auswahl-Rahmen direkt im transformierten
   *   Kontext mitzeichnen (Collage-Vorschau)
   */
  function drawTextLayer(ctx: Ctx, text: EditorText, inlineSelection = false): void {
    ctx.save();

    const opacity = text.opacity !== undefined ? text.opacity : 100;
    ctx.globalAlpha = opacity / 100;
    ctx.font = buildTextFontString(text);
    ctx.fillStyle = text.color || '#000000';
    ctx.textBaseline = 'top';
    applyLetterSpacing(ctx, text);

    // Rotation + Neigung um den Textmittelpunkt
    applyTextTransform(ctx, text);

    // Schatten
    if (text.shadowBlur && text.shadowBlur > 0) {
      ctx.shadowColor = text.shadowColor || '#000000';
      ctx.shadowBlur = text.shadowBlur;
      ctx.shadowOffsetX = text.shadowOffsetX || 2;
      ctx.shadowOffsetY = text.shadowOffsetY || 2;
    }

    const x = text.x || 0;
    const y = text.y || 0;

    // Kontur (Stroke)
    if (text.strokeWidth && text.strokeWidth > 0) {
      ctx.strokeStyle = text.strokeColor || '#000000';
      ctx.lineWidth = text.strokeWidth;
      ctx.lineJoin = 'round';
      drawTextRun(ctx, 'stroke', text, x, y);
    }

    drawTextRun(ctx, 'fill', text, x, y);

    if (inlineSelection && text.id === selectedTextId.value) {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      const textWidth = measureTextWidth(ctx, text);
      const fontSize = text.fontSize || text.size || 32;
      ctx.strokeStyle = currentThemeColorsV2().accent;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(x - 4, y - 4, textWidth + 8, fontSize + 8);
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  /**
   * Formen-Ebenen (liegen über dem Bild/den Ebenen und unter den Texten).
   * Die Auswahl wird hier nicht gezeichnet – siehe drawSelectedShapeOverlay.
   */
  function drawShapes(ctx: Ctx): void {
    const list = imageStore.shapes;
    if (!list || list.length === 0) return;
    ctx.filter = 'none';
    list.forEach((shape) => drawShape(ctx, shape));
  }

  // Auswahl der Form als oberstes Overlay (nur Vorschau)
  function drawSelectedShapeOverlay(ctx: Ctx): void {
    const id = imageStore.selectedShapeId;
    if (!id) return;
    const shape = imageStore.shapes?.find((s) => s.id === id);
    if (!shape) return;
    drawShapeSelection(ctx, shape, getCanvasDisplayScale(canvas.value));
  }

  /**
   * Collage-Modus: Canvas-Hintergrund, alle sichtbaren Bild-Ebenen und Texte.
   */
  function renderCollage(
    ctx: Ctx,
    cv: HTMLCanvasElement,
    { showSelection, forceTransparent, includeTexts }: RenderOptions
  ): void {
    ctx.clearRect(0, 0, cv.width, cv.height);

    // Hintergrund (Canvas-Hintergrundfarbe aus dem imageStore)
    const bgColor = imageStore.canvasBackgroundColor;
    if (!forceTransparent && bgColor && bgColor !== 'transparent') {
      ctx.save();
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.restore();
    }

    imageStore.imageLayers.forEach((layer) => {
      if (!layer.visible) return;
      const image = layer.image;
      if (!image || !image.complete) {
        if (showSelection) logger.warn(`Layer "${layer.name}" hat kein gültiges Bild`);
        return;
      }

      drawImageLayer(ctx, layer, image);

      if (showSelection && layer.id === imageStore.selectedLayerId) {
        drawLayerSelection(ctx, layer);
      }
    });

    ctx.filter = 'none';
    if (includeTexts) drawShapes(ctx);
    if (includeTexts && imageStore.texts && imageStore.texts.length > 0) {
      imageStore.texts.forEach((text) => drawTextLayer(ctx, text, showSelection));
    }
    if (showSelection && includeTexts) drawSelectedShapeOverlay(ctx);
  }

  /**
   * Normal-Modus: Hintergrund, transformiertes Hauptbild mit Schatten,
   * Rahmen und abgerundeten Ecken, Vignette und Texte.
   */
  function renderSingleImage(
    ctx: Ctx,
    cv: HTMLCanvasElement,
    image: HTMLImageElement | HTMLCanvasElement,
    { showSelection, forceTransparent, includeTexts }: RenderOptions
  ): void {
    const tf = transform.transforms.value;
    ctx.clearRect(0, 0, cv.width, cv.height);

    // Shadow-Padding, damit der Schatten nicht abgeschnitten wird
    let shadowPadding = 0;
    if (tf.shadowEnabled) {
      const offsetX = Math.abs(tf.shadowOffsetX);
      const offsetY = Math.abs(tf.shadowOffsetY);
      // Padding = max(offset) + blur + extra margin
      shadowPadding = Math.max(offsetX, offsetY) + tf.shadowBlur + 10;
    }

    // Skew-Padding, damit das geneigte Bild nicht abgeschnitten wird
    let skewPadX = 0;
    let skewPadY = 0;
    if (tf.skewX !== 0 || tf.skewY !== 0) {
      skewPadX = Math.ceil((Math.abs(Math.tan((tf.skewX * Math.PI) / 180)) * cv.height) / 2);
      skewPadY = Math.ceil((Math.abs(Math.tan((tf.skewY * Math.PI) / 180)) * cv.width) / 2);
    }

    // Rotations-Padding, damit das rotierte Bild nicht abgeschnitten wird.
    // Einheitlicher Skalierungsfaktor bewahrt das Seitenverhältnis (auch bei Rechtecken)
    let rotPadX = 0;
    let rotPadY = 0;
    if (tf.rotation !== 0) {
      const radians = (tf.rotation * Math.PI) / 180;
      const cos = Math.abs(Math.cos(radians));
      const sin = Math.abs(Math.sin(radians));
      const w = cv.width - (shadowPadding + skewPadX) * 2;
      const h = cv.height - (shadowPadding + skewPadY) * 2;
      const rotatedW = w * cos + h * sin;
      const rotatedH = w * sin + h * cos;
      const scale = Math.min(w / rotatedW, h / rotatedH);
      rotPadX = Math.ceil((w * (1 - scale)) / 2);
      rotPadY = Math.ceil((h * (1 - scale)) / 2);
    }

    // Bildbereich mit Padding (Shadow + Skew + Rotation)
    const totalPadX = shadowPadding + skewPadX + rotPadX;
    const totalPadY = shadowPadding + skewPadY + rotPadY;
    const drawX = totalPadX;
    const drawY = totalPadY;
    const drawWidth = cv.width - totalPadX * 2;
    const drawHeight = cv.height - totalPadY * 2;

    // Hintergrund (unterste Ebene)
    if (!forceTransparent && background.value.opacity > 0) {
      ctx.save();
      ctx.globalAlpha = background.value.opacity / 100;
      ctx.fillStyle = background.value.color;
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.restore();
    }

    // Transformationen (temporär, wird am Ende wieder zurückgenommen)
    const restoreTransform = transform.applyToCanvas(cv, ctx);

    // Geometrie für Verzerr-Griffe und Hit-Testing merken (exakt die hier
    // aktive Matrix → Griffe folgen Rotation, Zoom, Pan, Spiegelung, Neigung)
    const drawRect = { x: drawX, y: drawY, width: drawWidth, height: drawHeight };
    distortGeometry = { matrix: ctx.getTransform(), rect: drawRect };
    const distorted = !!tf.distortEnabled && hasDistortion(tf.cornerOffsets);

    // Echte Tonwert-Anpassungen (Belichtung, Helligkeit, Kontrast, Lichter,
    // Schatten, Sättigung) werden pixelbasiert in die Zeichenquelle gebacken.
    // Die verbleibenden Effekt-Filter (Blur, Farbton, Sepia, Graustufen,
    // Invertieren) bleiben CSS-Filter. In der Vorschau rechnet der Web Worker
    // (bis er fertig ist, zeigt der Canvas das letzte Ergebnis); Export,
    // Druck und Vorschau-Modal rechnen synchron, damit nichts veraltet ist.
    const { el: adjustedSource, cssFilter: filterString } = getAdjustedImage(image, filters.value, {
      async: showSelection,
    });
    ctx.filter = filterString;

    const isCircle = tf.borderRadius >= 50;
    const isRounded = tf.borderRadius > 0;
    const radiusPx = (tf.borderRadius / 100) * Math.min(drawWidth, drawHeight);
    const centerX = drawX + drawWidth / 2;
    const centerY = drawY + drawHeight / 2;
    const circleRadius = Math.min(drawWidth, drawHeight) / 2;

    // Umrissform einer übernommenen Verzerrung (Viereck im Zeichen-Rechteck)
    const shapeQuad = tf.shapeQuad;
    const shapePts = shapeQuad
      ? CORNERS.map((c) => ({
          x: drawX + shapeQuad[c].x * drawWidth,
          y: drawY + shapeQuad[c].y * drawHeight,
        }))
      : null;
    // Pfad nötig für Clip/Schatten/Rahmen (Rechteck ohne Rundung nutzt Rect-APIs)
    const usesPath = isRounded || !!shapePts;

    // Baut den Pfad der Bildform (Verzerr-Umriss, Kreis, abgerundetes Rechteck)
    const tracePath = () => {
      if (shapePts) {
        traceRoundedPolygon(ctx, shapePts, isRounded ? radiusPx : 0);
      } else if (isCircle) {
        ctx.beginPath();
        ctx.arc(centerX, centerY, circleRadius, 0, Math.PI * 2);
      } else {
        roundedRect(ctx, drawX, drawY, drawWidth, drawHeight, radiusPx);
      }
    };

    // Bild in seiner Form (Rechteck/abgerundet/Kreis) mit Schatten und Rahmen
    const drawShapedImage = () => {
      // Schlagschatten (Drop Shadow) - muss VOR dem Clipping gezeichnet werden
      if (tf.shadowEnabled) {
        ctx.save();
        ctx.filter = 'none';
        ctx.shadowColor = hexToRgba(tf.shadowColor, tf.shadowOpacity / 100);
        ctx.shadowBlur = tf.shadowBlur;
        ctx.shadowOffsetX = tf.shadowOffsetX;
        ctx.shadowOffsetY = tf.shadowOffsetY;

        // Schatten-Silhouette in der Form des Bildes (mit Padding)
        ctx.fillStyle = 'rgba(0, 0, 0, 1)';
        if (usesPath) {
          tracePath();
          ctx.fill();
        } else {
          ctx.fillRect(drawX, drawY, drawWidth, drawHeight);
        }
        ctx.restore();

        ctx.filter = filterString;
      }

      // Umriss / abgerundete Ecken / Kreis als Clipping-Pfad
      if (usesPath) {
        ctx.save();
        tracePath();
        ctx.clip();
      }

      ctx.drawImage(adjustedSource, drawX, drawY, drawWidth, drawHeight);

      // Rahmen
      if (tf.borderWidth > 0) {
        ctx.strokeStyle = tf.borderColor;
        ctx.lineWidth = tf.borderWidth;
        if (shapePts) {
          tracePath();
          ctx.stroke();
        } else if (isCircle) {
          ctx.beginPath();
          ctx.arc(centerX, centerY, circleRadius - tf.borderWidth / 2, 0, Math.PI * 2);
          ctx.stroke();
        } else if (isRounded) {
          roundedRect(ctx, drawX, drawY, drawWidth, drawHeight, radiusPx);
          ctx.stroke();
        } else {
          ctx.strokeRect(drawX, drawY, drawWidth, drawHeight);
        }
      }

      if (usesPath) {
        ctx.restore();
      }
    };

    if (distorted) {
      // Freies Verzerren: Filter in eine Zwischenquelle backen (sonst würde
      // z.B. Blur an jeder Dreiecksnaht sichtbar) und diese in das Viereck
      // warpen. Schatten, runde Ecken und Rahmen entfallen dabei – wie im
      // Collage-Maker.
      drawDistortedImage(ctx, adjustedSource, filterString, drawRect, tf.cornerOffsets);
    } else {
      drawShapedImage();
    }

    // Vignette-Overlay (Teil des Bildes, daher auch im Export)
    if (filters.value.vignette > 0) {
      ctx.save();
      const vignetteStrength = filters.value.vignette / 100;
      const cx = cv.width / 2;
      const cy = cv.height / 2;
      const radius = Math.max(cx, cy) * (1.5 - vignetteStrength * 0.5);

      const gradient = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, radius);
      gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
      gradient.addColorStop(0.5, `rgba(0, 0, 0, ${vignetteStrength * 0.3})`);
      gradient.addColorStop(1, `rgba(0, 0, 0, ${vignetteStrength * 0.8})`);

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.restore();
    }

    // Filter zurücksetzen und Transformation zurücknehmen, bevor Texte gezeichnet werden
    ctx.filter = 'none';
    if (restoreTransform) {
      restoreTransform();
    }

    if (includeTexts) drawShapes(ctx);
    if (includeTexts && imageStore.texts && imageStore.texts.length > 0) {
      imageStore.texts.forEach((text) => drawTextLayer(ctx, text));
    }

    if (showSelection && includeTexts) drawSelectedShapeOverlay(ctx);

    // Verzerr-Griffe als Overlay (nur Vorschau)
    if (showSelection && tf.distortEnabled) {
      drawDistortHandles(ctx);
    }

    // Text-Auswahl als Overlay (nur Vorschau)
    if (showSelection) {
      drawTextSelection();
    }
  }

  /**
   * Zeichnet die (gefilterte) Bildquelle verzerrt in das Viereck, das sich aus
   * dem Zeichen-Rechteck und den normierten Eck-Versätzen ergibt.
   */
  function drawDistortedImage(
    ctx: Ctx,
    source: HTMLImageElement | HTMLCanvasElement,
    cssFilter: string,
    rect: Rect,
    offsets: CornerOffsets | null
  ): void {
    const sw = Math.max(1, Math.round(rect.width));
    const sh = Math.max(1, Math.round(rect.height));
    let warpSource: HTMLImageElement | HTMLCanvasElement = source;
    if (cssFilter && cssFilter !== 'none') {
      const tmp = document.createElement('canvas');
      tmp.width = sw;
      tmp.height = sh;
      const tctx = context2d(tmp);
      tctx.filter = cssFilter;
      tctx.drawImage(source, 0, 0, sw, sh);
      warpSource = tmp;
    }
    const natural = source as Partial<Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>>;
    const srcW = warpSource === source ? natural.naturalWidth || source.width : sw;
    const srcH = warpSource === source ? natural.naturalHeight || source.height : sh;

    ctx.save();
    ctx.filter = 'none';
    drawWarpedImage(
      ctx,
      warpSource,
      srcW,
      srcH,
      computeQuadCorners(rect, offsets),
      DISTORT_SUBDIVISIONS
    );
    ctx.restore();
  }

  /**
   * Eckpunkte des (ggf. verzerrten) Bildes in Canvas-Koordinaten, d.h. nach
   * Rotation/Zoom/Pan/Spiegelung/Neigung. null, wenn kein Einzelbild gezeichnet wurde.
   */
  function getDistortHandlePoints(): QuadCorners | null {
    if (!distortGeometry) return null;
    const { matrix, rect } = distortGeometry;
    const local = computeQuadCorners(rect, transform.transforms.value.cornerOffsets);
    const out = {} as QuadCorners;
    for (const c of CORNERS) {
      const p = matrix.transformPoint(new DOMPoint(local[c].x, local[c].y));
      out[c] = { x: p.x, y: p.y };
    }
    return out;
  }

  /** Geometrie des zuletzt gezeichneten Einzelbildes (Matrix + Zeichen-Rechteck). */
  function getDistortGeometry(): DistortGeometry | null {
    return distortGeometry;
  }

  // Umriss des Vierecks und die 4 Eck-Griffe (im Canvas-System, ohne Transform)
  function drawDistortHandles(ctx: Ctx): void {
    const pts = getDistortHandlePoints();
    if (!pts) return;
    const px = 1 / getCanvasDisplayScale(canvas.value);
    const size = DISTORT_HANDLE_SIZE * px;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    ctx.shadowColor = 'transparent';

    ctx.strokeStyle = currentThemeColorsV2().accent;
    ctx.lineWidth = 1.5 * px;
    ctx.setLineDash([6 * px, 4 * px]);
    ctx.beginPath();
    ctx.moveTo(pts.nw.x, pts.nw.y);
    ctx.lineTo(pts.ne.x, pts.ne.y);
    ctx.lineTo(pts.se.x, pts.se.y);
    ctx.lineTo(pts.sw.x, pts.sw.y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2 * px;
    for (const c of CORNERS) {
      const p = pts[c];
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
      ctx.strokeRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.restore();
  }

  /**
   * Gemeinsamer Render-Pfad für Vorschau und Export.
   *
   */
  function renderScene(opts: RenderOptions): void {
    const cv = canvas.value;
    if (!cv) return;
    const ctx = context2d(cv);

    if (isCollageMode.value && imageStore.hasImageLayers) {
      distortGeometry = null;
      renderCollage(ctx, cv, opts);
      return;
    }

    const image = currentImage.value;
    if (!image) {
      distortGeometry = null;
      return;
    }
    renderSingleImage(ctx, cv, image, opts);
  }

  // Vorschau: mit Auswahl-Markierungen, Hintergrund und Texten
  function renderImage(): void {
    renderScene({ showSelection: true, forceTransparent: false, includeTexts: true });
  }

  // Export: ohne Auswahl-Markierungen.
  // forceTransparent=true lässt den Hintergrund weg (z.B. PNG mit Transparenz).
  // includeTexts=false backt nur das Bild/die Ebenen ohne Text-Overlays (z.B. beim
  // "Bild vom Hintergrund lösen", damit Text als separate Ebene erhalten bleibt).
  function renderImageForExport(forceTransparent = false, includeTexts = true): void {
    renderScene({ showSelection: false, forceTransparent, includeTexts });
  }

  return {
    renderImage,
    renderImageForExport,
    updateImageDimensions,
    drawTextSelection,
    roundedRect,
    getBorderRadiusPixels,
    getDistortGeometry,
    getDistortHandlePoints,
  };
}

export default useCanvasRenderer;
