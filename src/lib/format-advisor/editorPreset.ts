import type { ImageInfo, Use } from './formatRules';

/** Editor-Einstellungen, die der Formatberater beim Öffnen im Editor setzt. */
export interface EditorPreset {
  /** Schlüssel aus FORMAT_INFO */
  format: 'webp' | 'png' | 'jpg' | 'tiff';
  /** Exportqualität 1–100, nur für verlustbehaftete Formate */
  quality?: number;
  /** Zielbreite in px; nur gesetzt, wenn das Bild breiter ist (es wird nie vergrößert) */
  width?: number;
  /** EXIF-Daten der Originaldatei übernehmen (wirkt bei PNG, JPG und WebP) */
  keepExif: boolean;
  /** Transparenz beim PNG-Export erhalten */
  transparent: boolean;
  /** Auflösung, die in die Datei geschrieben wird (PNG, JPEG, TIFF) */
  dpi?: number;
  /** Ziel-Dateigröße in KB (nur JPG und WebP; Qualität wird nur so weit wie nötig gesenkt) */
  targetKb?: number;
  /** Zuschnitt-Preset, mit dem der Editor den Zuschnitt vorbereitet (useCrop.findCropPreset) */
  crop?: SocialCropId;
}

export type SocialCropId = 'social:instagram-postSquare' | 'social:instagram-postPortrait';

/** Hochkantbilder 4:5 (1080 × 1350), alle anderen quadratisch (1080 × 1080). */
export function socialCropFor(img: Pick<ImageInfo, 'width' | 'height'>): SocialCropId {
  return img.height > img.width ? 'social:instagram-postPortrait' : 'social:instagram-postSquare';
}

/** Empfohlene Höchstgröße für Shop-Bilder (WebP) */
export const SHOP_TARGET_KB = 300;
/** Empfohlene Höchstgröße für Bilder per E-Mail/Messenger (JPG) */
export const EMAIL_TARGET_KB = 500;

/** Breite nur setzen, wenn verkleinert wird. */
function capWidth(width: number, cap: number): number | undefined {
  return width > cap ? cap : undefined;
}

/**
 * Übersetzt die Empfehlung in Werte, die der Editor tatsächlich kann.
 * Muss zu recommendFormat/recommendFormatDe passen (Test prüft das Format).
 */
export function editorPresetFor(use: Use, img: ImageInfo): EditorPreset {
  const t = img.hasTransparency;
  switch (use) {
    case 'website':
      return {
        format: 'webp',
        quality: img.isPhoto ? 80 : 100,
        width: capWidth(img.width, 1920),
        keepExif: false,
        transparent: t,
      };
    case 'shop':
      return t
        ? { format: 'png', width: capWidth(img.width, 2000), keepExif: false, transparent: true }
        : {
            format: 'webp',
            quality: 85,
            width: capWidth(img.width, 2000),
            keepExif: false,
            transparent: false,
            targetKb: SHOP_TARGET_KB,
          };
    case 'logo':
      return { format: 'png', width: capWidth(img.width, 1024), keepExif: false, transparent: t };
    case 'social':
      // Zuschnitt wird nur vorbereitet; Ausschnitt und Bestätigen bleiben beim Nutzer
      return {
        format: 'jpg',
        quality: 90,
        keepExif: false,
        transparent: false,
        crop: socialCropFor(img),
      };
    case 'email':
      return t
        ? { format: 'png', width: capWidth(img.width, 1600), keepExif: false, transparent: true }
        : {
            format: 'jpg',
            quality: 80,
            width: capWidth(img.width, 1600),
            keepExif: false,
            transparent: false,
            targetKb: EMAIL_TARGET_KB,
          };
    case 'print':
      return { format: 'tiff', keepExif: false, transparent: false, dpi: 300 };
    case 'archive':
      return img.isPhoto
        ? { format: 'tiff', keepExif: false, transparent: false }
        : { format: 'png', keepExif: true, transparent: t };
  }
}
