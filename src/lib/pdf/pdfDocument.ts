/**
 * PDF-Seiten im Browser lesen und als Bild rendern (pdf.js, Apache-2.0).
 * Die Datei verlässt das Gerät nicht. pdf.js wird erst beim ersten Öffnen
 * einer PDF geladen.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';

/** PDF-Maße sind in Punkt angegeben: 72 Punkt = 1 Zoll. */
export const PDF_POINTS_PER_INCH = 72;
/** Auswählbare Auflösungen für das Rendern */
export const PDF_DPI_OPTIONS = [72, 96, 150, 300, 600] as const;
export const PDF_DEFAULT_DPI = 150;
/** Obergrenzen, damit der Canvas in allen Browsern zuverlässig entsteht */
export const PDF_MAX_SIDE = 16384;
export const PDF_MAX_PIXELS = 50_000_000;

export type PdfOpenErrorCode = 'password' | 'wrong-password' | 'invalid';

/** Fehler beim Öffnen, mit einem Code für die passende Meldung. */
export class PdfOpenError extends Error {
  constructor(
    readonly code: PdfOpenErrorCode,
    readonly reason?: unknown
  ) {
    super(`PDF konnte nicht geöffnet werden (${code})`);
    this.name = 'PdfOpenError';
  }
}

export interface PdfPageSize {
  /** Seitenbreite in Punkt, Drehung der Seite schon berücksichtigt */
  widthPt: number;
  heightPt: number;
}

export interface PdfRenderSize {
  width: number;
  height: number;
  /** Tatsächliche Auflösung; kleiner als gewünscht, wenn die Seite sonst zu groß würde */
  dpi: number;
  /** true, wenn die Auflösung wegen der Obergrenzen gesenkt wurde */
  reduced: boolean;
}

export interface PdfDocument {
  readonly pageCount: number;
  /** Seitenmaße; `page` zählt ab 1. */
  pageSize(page: number): Promise<PdfPageSize>;
  /** Rendert eine Seite auf weißem Grund in der gewünschten Auflösung. */
  renderPage(page: number, dpi: number): Promise<HTMLCanvasElement>;
  /** Rendert eine Seite so, dass sie `maxWidth` Pixel breit ist (Vorschau). */
  renderThumbnail(page: number, maxWidth: number): Promise<HTMLCanvasElement>;
  /** Gibt Worker und Speicher frei. */
  destroy(): Promise<void>;
}

/**
 * Pixelmaße einer Seite bei `dpi`. Würde die Seite die Obergrenzen sprengen,
 * wird die Auflösung so weit wie nötig gesenkt.
 */
export function pdfRenderSize(size: PdfPageSize, dpi: number): PdfRenderSize {
  const widthIn = size.widthPt / PDF_POINTS_PER_INCH;
  const heightIn = size.heightPt / PDF_POINTS_PER_INCH;
  const maxBySide = PDF_MAX_SIDE / Math.max(widthIn, heightIn);
  const maxByArea = Math.sqrt(PDF_MAX_PIXELS / (widthIn * heightIn));
  const limit = Math.floor(Math.min(maxBySide, maxByArea));
  const used = Math.max(1, Math.min(dpi, limit));
  return {
    width: Math.max(1, Math.round(widthIn * used)),
    height: Math.max(1, Math.round(heightIn * used)),
    dpi: used,
    reduced: used < dpi,
  };
}

/** Dateiname für eine exportierte Seite, z. B. "bericht-seite-03.jpg". */
export function pdfPageFilename(
  pdfName: string,
  page: number,
  pageCount: number,
  extension: string,
  pageWord: string
): string {
  const base = pdfName.replace(/\.pdf$/i, '') || 'pdf';
  const digits = String(pageCount).length;
  return `${base}-${pageWord}-${String(page).padStart(digits, '0')}.${extension}`;
}

/** true für PDF-Dateien (MIME-Typ oder Endung). */
export function isPdfFile(file: Pick<File, 'name' | 'type'>): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

type PdfJs = typeof import('pdfjs-dist');
let pdfjsPromise: Promise<PdfJs> | null = null;

/** Lädt pdf.js samt Worker einmalig nach. */
function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= (async () => {
    // ?worker&inline: Der Worker steckt im Bundle statt in einer eigenen Datei.
    // Die Seite läuft mit COEP require-corp (für „Hintergrund entfernen“); eine
    // Worker-Datei aus /assets/ trägt diesen Header nicht und würde vom Browser
    // blockiert (ERR_BLOCKED_BY_RESPONSE). Wie image.worker und backgroundRemoval.
    const [pdfjs, worker] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline'),
    ]);
    pdfjs.GlobalWorkerOptions.workerPort = new worker.default();
    return pdfjs as PdfJs;
  })().catch((error: unknown) => {
    pdfjsPromise = null;
    throw error;
  });
  return pdfjsPromise;
}

/** Ordner mit Schriften, Zeichentabellen und Decodern (Build: build-plugins/pdfjsAssets.ts). */
function assetUrl(folder: string): string {
  return `${import.meta.env.BASE_URL}pdfjs/${folder}/`;
}

async function renderToCanvas(
  doc: PDFDocumentProxy,
  pageNumber: number,
  scale: number
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    await page.render({ canvas, viewport, background: '#ffffff' }).promise;
    return canvas;
  } finally {
    page.cleanup();
  }
}

/**
 * Öffnet eine PDF-Datei.
 * @throws PdfOpenError 'password' (Passwort nötig), 'wrong-password' oder 'invalid'
 */
export async function openPdf(file: Blob, password?: string): Promise<PdfDocument> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({
    data,
    password,
    cMapUrl: assetUrl('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: assetUrl('standard_fonts'),
    wasmUrl: assetUrl('wasm'),
    iccUrl: assetUrl('iccs'),
  });

  let doc: PDFDocumentProxy;
  try {
    doc = await task.promise;
  } catch (error) {
    await task.destroy().catch(() => {});
    if ((error as { name?: string } | null)?.name === 'PasswordException') {
      const wrong =
        (error as { code?: number }).code === pdfjs.PasswordResponses.INCORRECT_PASSWORD;
      throw new PdfOpenError(wrong ? 'wrong-password' : 'password', error);
    }
    throw new PdfOpenError('invalid', error);
  }

  const sizeOf = async (pageNumber: number): Promise<PdfPageSize> => {
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    return { widthPt: viewport.width, heightPt: viewport.height };
  };

  return {
    pageCount: doc.numPages,
    pageSize: sizeOf,
    async renderPage(pageNumber, dpi) {
      const target = pdfRenderSize(await sizeOf(pageNumber), dpi);
      return renderToCanvas(doc, pageNumber, target.dpi / PDF_POINTS_PER_INCH);
    },
    async renderThumbnail(pageNumber, maxWidth) {
      const size = await sizeOf(pageNumber);
      return renderToCanvas(doc, pageNumber, maxWidth / size.widthPt);
    },
    async destroy() {
      await task.destroy();
    },
  };
}
