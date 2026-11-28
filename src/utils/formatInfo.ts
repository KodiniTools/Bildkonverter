/**
 * formatInfo - Beschreibung aller unterstützten Export-Formate
 * (Anzeige, MIME-Typ, Endung, Client- oder Backend-Konvertierung)
 */

export interface FormatInfo {
  name: string;
  description: string;
  extension: string;
  mimeType: string;
  supportsQuality: boolean;
  requiresBackend: boolean;
  maxSize: string;
  recommended: string;
  icon: string;
  /** Clientseitiger Rückfall, wenn das Backend fehlt (SVG) */
  clientFallback?: boolean;
}

/**
 * Format-Informationen
 */
export const FORMAT_INFO = {
  png: {
    name: 'PNG',
    description: 'Lossless, with transparency',
    extension: 'png',
    mimeType: 'image/png',
    supportsQuality: false,
    requiresBackend: false,
    maxSize: '500MB',
    recommended: 'Logos, UI, Screenshots',
    icon: '🖼️',
  },
  jpeg: {
    name: 'JPEG',
    description: 'Lossy, small file size',
    extension: 'jpg',
    mimeType: 'image/jpeg',
    supportsQuality: true,
    requiresBackend: false,
    maxSize: '500MB',
    recommended: 'Photos, Images',
    icon: '📷',
  },
  jpg: {
    name: 'JPG',
    description: 'Lossy, small file size',
    extension: 'jpg',
    mimeType: 'image/jpeg',
    supportsQuality: true,
    requiresBackend: false,
    maxSize: '500MB',
    recommended: 'Photos, Images',
    icon: '📷',
  },
  webp: {
    name: 'WebP',
    description: 'Modern, efficient, small',
    extension: 'webp',
    mimeType: 'image/webp',
    supportsQuality: true,
    requiresBackend: false,
    maxSize: '500MB',
    recommended: 'Web, modern browsers',
    icon: '🌐',
  },
  avif: {
    name: 'AVIF',
    description: 'Very small files, for websites',
    extension: 'avif',
    mimeType: 'image/avif',
    supportsQuality: true,
    // Browser können AVIF anzeigen, aber nicht per Canvas schreiben
    requiresBackend: true,
    maxSize: '500MB',
    recommended: 'Websites, fast loading',
    icon: '🚀',
  },
  tiff: {
    name: 'TIFF',
    description: 'Professional format',
    extension: 'tiff',
    mimeType: 'image/tiff',
    supportsQuality: false,
    requiresBackend: true,
    maxSize: '1GB',
    recommended: 'Print, Archiving',
    icon: '📄',
  },
  tif: {
    name: 'TIF',
    description: 'Professional format',
    extension: 'tif',
    mimeType: 'image/tiff',
    supportsQuality: false,
    requiresBackend: true,
    maxSize: '1GB',
    recommended: 'Print, Archiving',
    icon: '📄',
  },
  heif: {
    name: 'HEIF',
    description: 'Modern, high efficiency',
    extension: 'heif',
    mimeType: 'image/heif',
    supportsQuality: true,
    requiresBackend: true,
    maxSize: '500MB',
    recommended: 'Photos (newer devices)',
    icon: '📱',
  },
  heic: {
    name: 'HEIC',
    description: 'Modern, high efficiency (Apple)',
    extension: 'heic',
    mimeType: 'image/heic',
    supportsQuality: true,
    requiresBackend: true,
    maxSize: '500MB',
    recommended: 'iOS, macOS',
    icon: '🍎',
  },
  gif: {
    name: 'GIF',
    description: 'Single-frame GIF',
    extension: 'gif',
    mimeType: 'image/gif',
    supportsQuality: false,
    requiresBackend: true,
    maxSize: '500MB',
    recommended: 'Compatibility, Retro',
    icon: '🎨',
  },
  pdf: {
    name: 'PDF',
    description: 'Document, A4 format',
    extension: 'pdf',
    mimeType: 'application/pdf',
    supportsQuality: false,
    requiresBackend: false,
    maxSize: '500MB',
    recommended: 'Documents, Print',
    icon: '📑',
  },
  svg: {
    name: 'SVG',
    description: 'Scalable Vector Graphics',
    extension: 'svg',
    mimeType: 'image/svg+xml',
    supportsQuality: false,
    requiresBackend: true,
    clientFallback: true,
    maxSize: '100MB',
    recommended: 'Logos, Icons, Web Graphics',
    icon: '✏️',
  },
} satisfies Record<string, FormatInfo>;

export type FormatKey = keyof typeof FORMAT_INFO;

/** Exportformate, die der Editor mit transparentem Hintergrund speichern kann */
const TRANSPARENT_FORMATS: readonly string[] = ['png', 'webp', 'avif'];

/** Kann das Exportformat einen transparenten Hintergrund behalten? (PNG, WebP, AVIF) */
export function supportsTransparency(format: unknown): boolean {
  return TRANSPARENT_FORMATS.includes(String(format).toLowerCase());
}

/**
 * Hat das Bild durchsichtige Pixel? Geprüft wird eine höchstens 256 px große
 * Kopie (Alpha unter 250), das reicht für freigestellte Motive und Logos.
 */
export function imageHasTransparency(
  img: CanvasImageSource,
  width: number,
  height: number
): boolean {
  if (!width || !height) return false;
  const scale = Math.min(1, 256 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  try {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  } catch {
    // z. B. fremde Herkunft ohne CORS: dann bleibt es beim Schalter von Hand
  }
  return false;
}

/**
 * Alle unterstützten Formate
 */
export const SUPPORTED_FORMATS = Object.keys(FORMAT_INFO) as FormatKey[];

/**
 * Client-side Formate (ohne Backend)
 */
export const CLIENT_FORMATS = SUPPORTED_FORMATS.filter(
  (format) => !FORMAT_INFO[format].requiresBackend
);

/**
 * Backend-Formate (benötigen API-Call)
 */
export const BACKEND_FORMATS = SUPPORTED_FORMATS.filter(
  (format) => FORMAT_INFO[format].requiresBackend
);

/**
 * Export Manager Class
 */
