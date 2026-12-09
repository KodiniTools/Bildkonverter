import { logger } from '@/utils/logger';
import { applyTonalAdjustments } from './tonalKernel';
import { applyDetailAdjustments, hasDetailAdjustments } from './detailKernel';
import { hasCurveAdjustments } from './curveKernel';
import { adjustInWorker, isImageWorkerAvailable } from '@/lib/imageWorker';
import type { FilterValues } from '@/types/filters';
import { context2d } from './canvas2d';

export { applyTonalAdjustments, applyDetailAdjustments, hasDetailAdjustments };
/**
 * imageAdjustments.ts
 *
 * Echte, pixelbasierte Bildanpassungen anstelle der bisherigen
 * CSS-Filter-Näherungen. Belichtung, Lichter und Schatten wurden
 * zuvor nur über `brightness()`/`contrast()` "gefälscht" – das
 * veränderte immer das gesamte Bild statt gezielt Tonwertbereiche.
 *
 * Diese Datei berechnet die Anpassungen direkt auf den Pixeldaten:
 *
 *  Tonwert-Anpassungen (echt, per Pixel):
 *   - exposure   (Belichtung)  – linearer Licht-Gain in stops
 *   - brightness (Helligkeit)  – linearer Faktor
 *   - contrast   (Kontrast)    – um den Mittelwert 0.5
 *   - highlights (Lichter)     – nur helle Tonwerte (Luminanz-Maske)
 *   - shadows    (Schatten)    – nur dunkle Tonwerte (Luminanz-Maske)
 *   - saturation (Sättigung)   – luminanzerhaltend
 *   - temperature / tint (Weißabgleich) – Kanal-Gains im linearen Licht
 *   - curveRgb / curveR / curveG / curveB (Kurven) – zuletzt, je Kanal (curveKernel.ts)
 *
 *  Detail-Anpassungen (echt, per Pixel, nach den Tonwerten; detailKernel.ts):
 *   - sharpness (Schärfen), clarity (Klarheit), grain (Körnung)
 *
 *  Effekt-Filter (weiterhin als CSS-Filter beim Zeichnen, da nativ
 *  schneller/qualitativ gleichwertig):
 *   - blur, hue-rotate, sepia, grayscale, invert
 */

/** Zeichenquelle für Anpassungen; `_adjKey` ersetzt bei Canvas-Quellen die fehlende src */
export type AdjustableImage = (HTMLImageElement | HTMLCanvasElement) & { _adjKey?: string };

export interface AdjustedImage {
  el: AdjustableImage;
  cssFilter: string;
}

interface WorkerJob {
  key: string;
  imageKey: string;
  image: AdjustableImage;
  w: number;
  h: number;
  filters: FilterValues;
  generation: number;
}

// Standardwerte der Tonwert-Anpassungen (kein Effekt)
const TONAL_DEFAULTS = {
  exposure: 0,
  brightness: 100,
  contrast: 100,
  highlights: 0,
  shadows: 0,
  saturation: 100,
  temperature: 0,
  tint: 0,
};

/** Höchstzahl gemerkter Bilder (Hauptbild bzw. je Collage-Ebene eines) */
export const ADJUSTMENT_CACHE_SIZE = 8;

// Cache je Bild (Quelle + Größe): zuletzt berechnetes Ergebnis mit seinem
// Schlüssel (Bild + Reglerwerte). renderImage() und renderImageForExport()
// (bzw. Crop) verwenden so denselben Puffer; im Collage-Modus hat jede Ebene
// ihren eigenen Eintrag. Passt der Schlüssel nicht mehr, dient der Eintrag im
// asynchronen Modus als Platzhalter, bis der Worker das neue Ergebnis liefert.
// Reihenfolge der Map = zuletzt benutzt zuletzt (LRU).
let _cache = new Map<string, { key: string; canvas: HTMLCanvasElement }>();

/**
 * Prüft, ob mindestens eine echte Tonwert-Anpassung aktiv ist.
 */
export function hasTonalAdjustments(f: FilterValues): boolean {
  return (
    (f.exposure ?? 0) !== TONAL_DEFAULTS.exposure ||
    (f.brightness ?? 100) !== TONAL_DEFAULTS.brightness ||
    (f.contrast ?? 100) !== TONAL_DEFAULTS.contrast ||
    (f.highlights ?? 0) !== TONAL_DEFAULTS.highlights ||
    (f.shadows ?? 0) !== TONAL_DEFAULTS.shadows ||
    (f.saturation ?? 100) !== TONAL_DEFAULTS.saturation ||
    (f.temperature ?? 0) !== TONAL_DEFAULTS.temperature ||
    (f.tint ?? 0) !== TONAL_DEFAULTS.tint ||
    hasCurveAdjustments(f)
  );
}

/**
 * Baut den CSS-Filter-String für die reinen Effekt-Filter.
 * Diese werden beim Zeichnen auf dem Ziel-Canvas angewendet.
 * @returns CSS-Filter-String ('none' wenn keiner aktiv)
 */
export function buildEffectFilterString(f: FilterValues): string {
  const parts: string[] = [];
  if ((f.blur ?? 0) > 0) parts.push(`blur(${f.blur}px)`);
  if ((f.hue ?? 0) !== 0) parts.push(`hue-rotate(${f.hue}deg)`);
  if ((f.sepia ?? 0) > 0) parts.push(`sepia(${f.sepia}%)`);
  if ((f.grayscale ?? 0) > 0) parts.push(`grayscale(${f.grayscale}%)`);
  if ((f.invert ?? 0) > 0) parts.push(`invert(${f.invert}%)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

/**
 * Fallback-Filter-String (CSS-Näherung inkl. Tonwerte).
 * Wird nur genutzt, wenn die Pixelverarbeitung nicht möglich ist
 * (z. B. "tainted canvas" bei Cross-Origin-Bildern).
 */
export function buildApproxFilterString(f: FilterValues): string {
  const exposureAdjust = 100 + (f.exposure ?? 0);
  const highlightsAdjust = 100 + (f.highlights ?? 0) * 0.5;
  const shadowsAdjust = 100 + (f.shadows ?? 0) * 0.3;
  const parts = [
    `brightness(${(f.brightness ?? 100) * (exposureAdjust / 100) * (highlightsAdjust / 100)}%)`,
    `contrast(${(f.contrast ?? 100) * (shadowsAdjust / 100)}%)`,
    `saturate(${f.saturation ?? 100}%)`,
  ];
  const effect = buildEffectFilterString(f);
  if (effect !== 'none') parts.push(effect);
  return parts.join(' ');
}

function tonalSignature(f: FilterValues): string {
  return [
    f.exposure ?? 0,
    f.brightness ?? 100,
    f.contrast ?? 100,
    f.highlights ?? 0,
    f.shadows ?? 0,
    f.saturation ?? 100,
    f.temperature ?? 0,
    f.tint ?? 0,
    f.curveRgb ?? '',
    f.curveR ?? '',
    f.curveG ?? '',
    f.curveB ?? '',
    f.sharpness ?? 0,
    f.clarity ?? 0,
    f.grain ?? 0,
  ].join(',');
}

/**
 * Alle pixelbasierten Anpassungen in fester Reihenfolge: erst Tonwerte, dann
 * Details. Gleiche Funktion im Hauptthread und (über die Kerne) im Worker.
 * @param imgData - wird in-place verändert
 */
export function applyPixelAdjustments(imgData: ImageData, f: FilterValues): void {
  if (hasTonalAdjustments(f)) applyTonalAdjustments(imgData.data, f);
  applyDetailAdjustments(imgData.data, imgData.width, imgData.height, f);
}

// Asynchroner Modus: höchstens ein Worker-Auftrag gleichzeitig; je Bild wartet
// höchstens ein Auftrag, ein neuer ersetzt ihn (nur die jüngste Einstellung zählt).
let _inFlightKey: string | null = null;
let _queued = new Map<string, WorkerJob>();
const _readyListeners = new Set<() => void>();

/**
 * Registriert einen Callback, der aufgerufen wird, sobald der Worker ein
 * neues Ergebnis geliefert hat (z. B. um die Vorschau neu zu zeichnen).
 * @returns Abmelden
 */
export function onAdjustmentReady(listener: () => void): () => boolean {
  _readyListeners.add(listener);
  return () => _readyListeners.delete(listener);
}

// Kurze Kennung je Bildobjekt statt der (oft mehrere MB langen) Data-URL im
// Cache-Schlüssel; eine geänderte Quelle desselben Elements gibt eine neue.
const _imageIds = new WeakMap<AdjustableImage, { src: string; id: number }>();
let _nextImageId = 0;

function imageKeyOf(image: AdjustableImage, w: number, h: number): string {
  const src = ('src' in image ? image.src : '') || image._adjKey || '';
  let entry = _imageIds.get(image);
  if (!entry || entry.src !== src) {
    entry = { src, id: ++_nextImageId };
    _imageIds.set(image, entry);
  }
  return `${entry.id}|${w}x${h}`;
}

/** Bild in Originalauflösung auf einen Canvas zeichnen und Pixel lesen */
function readPixels(image: AdjustableImage, w: number, h: number) {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = context2d(off, { willReadFrequently: true });
  octx.drawImage(image, 0, 0, w, h);
  return { off, octx, imgData: octx.getImageData(0, 0, w, h) };
}

// Unveränderte Quellpixel des aktuellen Bildes (asynchroner Modus): Das Lesen
// (drawImage + getImageData) kostet bei großen Bildern deutlich mehr als das
// Kopieren eines Puffers und muss so nur einmal je Bild geschehen.
let _source: { imageKey: string | null; data: ImageDataArray | null } = {
  imageKey: null,
  data: null,
};

function sourcePixels(image: AdjustableImage, w: number, h: number, imageKey: string): ImageData {
  let data = _source.data;
  if (_source.imageKey !== imageKey || !data) {
    data = readPixels(image, w, h).imgData.data;
    _source = { imageKey, data };
  }
  return new ImageData(data.slice(), w, h);
}

function store(key: string, imageKey: string, canvas: HTMLCanvasElement): void {
  _cache.delete(imageKey);
  _cache.set(imageKey, { key, canvas });
  while (_cache.size > ADJUSTMENT_CACHE_SIZE) {
    const oldest = _cache.keys().next().value as string;
    _cache.delete(oldest);
  }
}

/** Eintrag eines Bildes lesen und als zuletzt benutzt markieren */
function cached(imageKey: string) {
  const entry = _cache.get(imageKey);
  if (entry) {
    _cache.delete(imageKey);
    _cache.set(imageKey, entry);
  }
  return entry;
}

async function runWorkerJob(job: WorkerJob): Promise<void> {
  _inFlightKey = job.key;
  try {
    const imgData = sourcePixels(job.image, job.w, job.h, job.imageKey);
    let adjusted = await adjustInWorker(imgData, job.filters);
    if (!adjusted) {
      // Kein Worker (mehr): im Hauptthread rechnen, Ergebnis identisch
      adjusted = sourcePixels(job.image, job.w, job.h, job.imageKey);
      applyPixelAdjustments(adjusted, job.filters);
    }
    const off = document.createElement('canvas');
    off.width = job.w;
    off.height = job.h;
    context2d(off).putImageData(adjusted, 0, 0);
    // Ein inzwischen invalidierter Cache (neues Bild) wird nicht überschrieben
    if (job.generation === _generation) {
      store(job.key, job.imageKey, off);
      _readyListeners.forEach((listener) => listener());
    }
  } catch (e) {
    logger.warn('Pixelbasierte Anpassung im Worker nicht möglich:', e);
  } finally {
    _inFlightKey = null;
    for (const [imageKey, next] of _queued) {
      _queued.delete(imageKey);
      if (next.generation === _generation && _cache.get(imageKey)?.key !== next.key) {
        runWorkerJob(next);
        break;
      }
    }
  }
}

let _generation = 0;

/**
 * Liefert eine Zeichenquelle mit gebackenen Tonwert-Anpassungen sowie
 * den CSS-Filter-String für die verbleibenden Effekt-Filter.
 *
 * - Ohne aktive Tonwert-Anpassung wird das Originalbild zurückgegeben
 *   (schneller Pfad, kein getImageData).
 * - Bei Erfolg ist `el` ein Offscreen-Canvas in Bild-Auflösung.
 * - Schlägt die Pixelverarbeitung fehl (tainted canvas), wird auf die
 *   CSS-Näherung zurückgefallen, damit nichts kaputtgeht.
 * - `slot` trennt den Cache je Collage-Ebene (gleiches Bild, andere Werte).
 * - Mit `{ async: true }` (Live-Vorschau) rechnet der Web Worker. Bis sein
 *   Ergebnis da ist, wird das zuletzt berechnete Ergebnis desselben Bildes
 *   gezeigt (sonst die CSS-Näherung); danach meldet onAdjustmentReady.
 *   Ohne Worker oder ohne `async` (Export, Zuschnitt) wird wie bisher
 *   synchron gerechnet.
 *
 */
export function getAdjustedImage(
  image: AdjustableImage,
  filters: FilterValues,
  { async = false, slot }: { async?: boolean; slot?: string | number } = {}
): AdjustedImage {
  const effect = buildEffectFilterString(filters);

  if (!image || (!hasTonalAdjustments(filters) && !hasDetailAdjustments(filters))) {
    return { el: image, cssFilter: effect };
  }

  const w = ('naturalWidth' in image ? image.naturalWidth : 0) || image.width;
  const h = ('naturalHeight' in image ? image.naturalHeight : 0) || image.height;
  if (!w || !h) {
    return { el: image, cssFilter: effect };
  }

  // Eigener Cache-Platz je Collage-Ebene: Duplikate teilen sich das Bildobjekt,
  // haben aber eigene Reglerwerte und dürfen sich nicht gegenseitig verdrängen
  const imageKey =
    slot === undefined ? imageKeyOf(image, w, h) : `${slot}#${imageKeyOf(image, w, h)}`;
  const key = `${imageKey}|${tonalSignature(filters)}`;
  const entry = cached(imageKey);
  if (entry && entry.key === key) {
    return { el: entry.canvas, cssFilter: effect };
  }

  if (async && isImageWorkerAvailable()) {
    const job: WorkerJob = {
      key,
      imageKey,
      image,
      w,
      h,
      filters: { ...filters },
      generation: _generation,
    };
    if (_inFlightKey === null) runWorkerJob(job);
    else if (_inFlightKey === key) _queued.delete(imageKey);
    else _queued.set(imageKey, job);
    const placeholder = entry ? entry.canvas : null;
    return placeholder
      ? { el: placeholder, cssFilter: effect }
      : { el: image, cssFilter: buildApproxFilterString(filters) };
  }

  try {
    const { off, octx, imgData } = readPixels(image, w, h);
    applyPixelAdjustments(imgData, filters);
    octx.putImageData(imgData, 0, 0);

    store(key, imageKey, off);
    return { el: off, cssFilter: effect };
  } catch (e) {
    // z. B. SecurityError bei Cross-Origin-Bildern → CSS-Näherung
    logger.warn('Pixelbasierte Anpassung nicht möglich, nutze CSS-Näherung:', e);
    return { el: image, cssFilter: buildApproxFilterString(filters) };
  }
}

/**
 * Invalidiert den internen Cache (z. B. wenn ein neues Bild geladen wird).
 */
export function clearAdjustmentCache(): void {
  _cache = new Map();
  _source = { imageKey: null, data: null };
  _queued = new Map();
  _generation++;
}

export default {
  hasTonalAdjustments,
  hasDetailAdjustments,
  buildEffectFilterString,
  buildApproxFilterString,
  applyTonalAdjustments,
  applyDetailAdjustments,
  applyPixelAdjustments,
  getAdjustedImage,
  clearAdjustmentCache,
  onAdjustmentReady,
};
