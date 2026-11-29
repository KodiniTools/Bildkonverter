import { withDpi } from '@/utils/dpi';

export type PdfImageFormat = 'jpg' | 'png' | 'webp';

export const PDF_IMAGE_FORMATS: readonly PdfImageFormat[] = ['jpg', 'png', 'webp'];

const MIME: Record<PdfImageFormat, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** Feste Qualität für verlustbehaftete Formate: Text bleibt scharf, Dateien bleiben klein. */
export const PDF_IMAGE_QUALITY: Record<PdfImageFormat, number | undefined> = {
  jpg: 0.92,
  png: undefined,
  webp: 0.9,
};

export function pdfImageMime(format: PdfImageFormat): string {
  return MIME[format];
}

/**
 * Kodiert eine gerenderte Seite. Bei JPG und PNG wird die Auflösung in die
 * Datei geschrieben, damit Druck- und Layoutprogramme die Seitengröße kennen
 * (WebP hat dafür kein Feld).
 * @throws wenn der Browser das Format nicht schreiben kann
 */
export async function encodePdfPage(
  canvas: HTMLCanvasElement,
  format: PdfImageFormat,
  dpi: number
): Promise<Blob> {
  const mime = MIME[format];
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, PDF_IMAGE_QUALITY[format])
  );
  // Browser ohne Encoder für das Format liefern stillschweigend PNG
  if (!blob || blob.type !== mime) {
    throw new Error(`Format ${format} kann in diesem Browser nicht geschrieben werden`);
  }
  return format === 'webp' ? blob : withDpi(blob, dpi);
}
