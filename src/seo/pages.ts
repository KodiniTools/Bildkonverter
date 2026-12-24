/**
 * SEO-Texte aller Seiten – eine Quelle für zwei Verbraucher:
 * - den Router (setzt die Tags zur Laufzeit, src/composables/useSeoMeta.ts),
 * - den Build (schreibt pro Seite und Sprache ein fertiges HTML, src/seo/prerender.ts),
 *   damit Crawler ohne JavaScript unter ?lang=en schon englische Tags sehen.
 *
 * Bewusst ohne Vue-/DOM-Abhängigkeiten und ohne '@/'-Alias, weil vite.config.ts
 * diese Datei beim Build direkt lädt.
 */
import type { Locale } from '../utils/localeSeo';

export const SEO_BASE_URL = 'https://kodinitools.com/bildkonverter';
const SITE_NAME = 'KodiniTools';
const PRODUCT_NAME: Record<Locale, string> = {
  de: 'Bildkonverter Pro',
  en: 'Image Converter Pro',
};

/** Titel und Beschreibung einer Seite in einer Sprache. */
export interface SeoTexts {
  title?: string;
  description?: string;
}

/** SEO-Daten einer Seite (Deutsch auf oberster Ebene, Englisch unter `en`). */
export interface PageSeo extends SeoTexts {
  /** Suchbegriffe (nur Deutsch). */
  keywords?: string;
  /** Kanonischer Pfad ab /bildkonverter, z. B. '/editor'. */
  path: string;
  /** Englische Texte (Sprache über ?lang=en). */
  en?: SeoTexts;
  /** i18n-Schlüssel der sichtbaren H1 (Punktpfad, z. B. 'faq.title'); steht auch im statischen HTML. */
  h1Key?: string;
  /** Seite nicht indexieren (robots: noindex, nofollow). */
  noIndex?: boolean;
}

/** Konvertierungs-Paar einer Landingpage (z. B. png-zu-webp) */
export interface FormatConversion {
  pair: string;
  from: string;
  to: string;
}

/**
 * Unterstützte Konvertierungs-Kombinationen für format-spezifische Landingpages.
 * Jeder Eintrag erzeugt eine eigene Route unter /konvertieren/:pair.
 *
 * Nur Paare, die das Widget wirklich einlöst (mit echten Dateien geprüft).
 * Bewusst nicht dabei: HEIC (der Server hat keinen HEVC-Decoder), GIF → WebP
 * (Animation ginge verloren) und PNG → SVG (potrace liefert nur Schwarz).
 */
export const formatConversions: readonly FormatConversion[] = [
  { pair: 'png-zu-webp', from: 'PNG', to: 'WebP' },
  { pair: 'jpg-zu-webp', from: 'JPG', to: 'WebP' },
  { pair: 'webp-zu-png', from: 'WebP', to: 'PNG' },
  { pair: 'jpg-zu-png', from: 'JPG', to: 'PNG' },
  { pair: 'png-zu-jpg', from: 'PNG', to: 'JPG' },
  { pair: 'tiff-zu-jpg', from: 'TIFF', to: 'JPG' },
  { pair: 'bmp-zu-webp', from: 'BMP', to: 'WebP' },
  { pair: 'webp-zu-jpg', from: 'WebP', to: 'JPG' },
  { pair: 'svg-zu-png', from: 'SVG', to: 'PNG' },
  { pair: 'jpg-zu-pdf', from: 'JPG', to: 'PDF' },
];

/**
 * true, wenn die Quelldatei für die Umwandlung an den Server geht, weil der
 * Browser sie nicht lesen kann (derzeit nur TIFF). Steuert die Datenschutz-
 * Texte der Landingpage; muss zu fileUtils.BACKEND_PREVIEW_EXTENSIONS passen.
 */
export function conversionUsesServer({ from }: Pick<FormatConversion, 'from'>): boolean {
  return from.toUpperCase() === 'TIFF';
}

/** SEO-Texte der statischen Routen, Schlüssel = Routenname. */
export const routeSeo = {
  home: {
    h1Key: 'home.title',
    title: 'Bilder online konvertieren',
    description:
      'Bilder online konvertieren: JPG, PNG, WebP, AVIF, GIF, SVG, TIFF und PDF umwandeln, zuschneiden und Hintergründe per KI entfernen. Kostenlos und ohne Anmeldung.',
    keywords:
      'Bilder konvertieren online, Bildkonverter, JPG zu WebP, WebP in JPG, PNG in JPG, JPG in PDF, Bildformat ändern, Batch Bildkonverter, Bilder komprimieren',
    path: '/',
    en: {
      title: 'Convert Images Online',
      description:
        'Convert images between JPG, PNG, WebP, AVIF, GIF, SVG, TIFF and PDF, crop them and remove backgrounds with AI. Common formats run locally in your browser, free and without sign-up.',
    },
  },
  editor: {
    h1Key: 'editor.pageTitle',
    title: 'Bild-Editor',
    description:
      'Online Bild-Editor: Bilder bearbeiten mit Filtern, Effekten, Helligkeit, Kontrast und Sättigung. Formate konvertieren zwischen JPG, PNG, WebP, TIFF, GIF und PDF. Kostenlos im Browser.',
    keywords: 'Bild bearbeiten online, Bildeditor, Filter anwenden, Bild zuschneiden, Bild drehen',
    path: '/editor',
    en: {
      title: 'Image Editor',
      description:
        'Online image editor: edit images with filters, effects, brightness, contrast and saturation. Convert between JPG, PNG, WebP, TIFF, GIF and PDF. Free in your browser.',
    },
  },
  batch: {
    h1Key: 'batch.title',
    title: 'Mehrere Bilder umwandeln',
    description:
      'Hunderte Bilder gleichzeitig konvertieren: Wählen Sie Zielformat, Qualität und Größe. Batch-Verarbeitung für PNG, JPG, WebP und mehr – schnell und kostenlos.',
    keywords:
      'Batch Bildkonverter, mehrere Bilder konvertieren, Massenkonvertierung, Bilder gleichzeitig umwandeln',
    path: '/batch',
    en: {
      title: 'Batch Convert Images',
      description:
        'Convert hundreds of images at once: choose target format, quality and size. Batch processing for PNG, JPG, WebP and more – fast and free.',
    },
  },
  gallery: {
    h1Key: 'gallery.title',
    title: 'Galerie',
    description:
      'Bildergalerie mit bearbeiteten Bildern. Verwalten und vergleichen Sie Ihre konvertierten und bearbeiteten Bilder im Bildkonverter Pro.',
    keywords: 'Bildergalerie, Bilder verwalten, Fotocollage erstellen, Bilder herunterladen',
    path: '/gallery',
    en: {
      title: 'Gallery',
      description:
        'Gallery of your edited images. Manage and compare your converted and edited images in Image Converter Pro.',
    },
  },
  guide: {
    h1Key: 'guide.title',
    title: 'Anleitung',
    description:
      'Schritt-für-Schritt-Anleitung zum Bildkonverter Pro: Bilder hochladen, bearbeiten, konvertieren und exportieren. Tipps zu Filtern, Zuschneiden und Formatwahl.',
    keywords:
      'Bildkonverter Anleitung, Bilder konvertieren Anleitung, WebP Anleitung, Bildbearbeitung Tutorial',
    path: '/guide',
    en: {
      title: 'Guide',
      description:
        'Step-by-step guide to Image Converter Pro: upload, edit, convert and export images. Tips on filters, cropping and choosing a format.',
    },
  },
  about: {
    h1Key: 'about.title',
    title: 'Über uns',
    description:
      'Über Bildkonverter Pro von KodiniTools: Datenschutz-fokussierte Bildbearbeitung mit lokaler Verarbeitung im Browser. Server in Deutschland, DSGVO-konform.',
    keywords: 'Kodini Bildkonverter, KodiniTools, Über uns, Datenschutz Bildkonverter',
    path: '/about',
    en: {
      title: 'About Us',
      description:
        'About Image Converter Pro by KodiniTools: privacy-focused image editing with local processing in your browser. Servers in Germany, GDPR-compliant.',
    },
  },
  faq: {
    h1Key: 'faq.title',
    title: 'Häufige Fragen (FAQ)',
    description:
      'Antworten auf häufig gestellte Fragen zum Bildkonverter Pro: Unterstützte Formate, Datenschutz, Filter, Zuschneiden, Drehen und Download.',
    keywords: 'FAQ Bildkonverter, häufig gestellte Fragen, Bildkonverter Hilfe, Bildformate FAQ',
    path: '/faq',
    en: {
      title: 'FAQ',
      description:
        'Answers to frequently asked questions about Image Converter Pro: supported formats, privacy, filters, cropping, rotating and download.',
    },
  },
  formatAdvisor: {
    h1Key: 'advisor.title',
    title: 'Formatberater für Bilder',
    description:
      'Welches Bildformat passt? Bild hochladen, Verwendungszweck wählen und eine Empfehlung mit Einstellungen für Website, Shop, Druck und mehr erhalten, die der Editor gleich übernimmt.',
    keywords:
      'Formatberater, welches Bildformat, JPG oder PNG, WebP oder JPG, Bildformat Website, Bildformat Druck',
    path: '/formatberater',
    en: {
      title: 'Image format advisor',
      description:
        'Which image format fits? Upload an image, choose its use and get a recommendation with settings for websites, shops, print and more that the editor applies for you.',
    },
  },
  pdfToImage: {
    h1Key: 'pdf.title',
    title: 'PDF in Bilder umwandeln',
    description:
      'PDF-Seiten kostenlos in Bilder umwandeln: Seiten auswählen, Auflösung von 72 bis 600 DPI wählen und als JPG, PNG oder WebP speichern. Die PDF bleibt auf Ihrem Gerät.',
    keywords:
      'PDF in JPG, PDF zu JPG, PDF in PNG, PDF zu Bild, PDF in Bild umwandeln, PDF Seiten als Bild speichern',
    path: '/pdf-zu-bild',
    en: {
      title: 'Convert PDF to images',
      description:
        'Convert PDF pages to images for free: pick pages, choose a resolution from 72 to 600 DPI and save as JPG, PNG or WebP. The PDF stays on your device.',
    },
  },
  blog: {
    h1Key: 'blog.title',
    title: 'Blog',
    description:
      'Beiträge zum Bildkonverter aus dem KodiniTools-Blog: das passende Bildformat wählen, TIFF in JPG umwandeln und JPG zu WebP konvertieren.',
    keywords: 'Bildkonverter Blog, Bildformat wählen, TIFF in JPG, JPG zu WebP, KodiniTools Blog',
    path: '/blog',
    en: {
      title: 'Blog',
      description:
        'Articles about the Image Converter from the KodiniTools blog: choosing the right image format, converting TIFF to JPG and JPG to WebP.',
    },
  },
  download: {
    h1Key: 'download.title',
    title: 'Für Windows herunterladen',
    description:
      'Bildkonverter Pro als kostenlose Windows-App: Installer (.exe) oder MSI-Paket für Windows 10 und 11. Bilder bearbeiten, konvertieren und Hintergründe entfernen – lokal auf dem PC.',
    keywords:
      'Bildkonverter Windows, Bildkonverter Download, Bildkonverter App, Bildbearbeitung offline, MSI, EXE',
    path: '/download',
    en: {
      title: 'Download for Windows',
      description:
        'Image Converter Pro as a free Windows app: installer (.exe) or MSI package for Windows 10 and 11. Edit and convert images and remove backgrounds – locally on your PC.',
    },
  },
  notFound: {
    title: 'Seite nicht gefunden',
    description: 'Die angeforderte Seite wurde nicht gefunden.',
    noIndex: true,
    path: '/404',
  },
} satisfies Record<string, PageSeo>;

/** SEO-Daten einer Format-Landingpage (/konvertieren/:pair). */
export function formatConversionSeo({ pair, from, to }: FormatConversion): PageSeo {
  const server = conversionUsesServer({ from });
  return {
    title: `${from} in ${to} umwandeln`,
    description: server
      ? `${from}-Dateien kostenlos in ${to} umwandeln. Die Datei wird dafür SSL-verschlüsselt an unseren Server in Deutschland gesendet und dort nicht gespeichert.`
      : `${from}-Dateien kostenlos in ${to} umwandeln. Die Umwandlung läuft in Ihrem Browser, das Bild wird nicht hochgeladen.`,
    keywords: `${from} zu ${to}, ${from} in ${to} umwandeln, ${from} konvertieren, ${pair} Konverter, Bildformat ändern`,
    path: `/konvertieren/${pair}`,
    h1Key: `conversion.${pair}.title`,
    en: {
      title: `Convert ${from} to ${to}`,
      description: server
        ? `Convert ${from} files to ${to} for free. The file is sent SSL-encrypted to our server in Germany and is not stored there.`
        : `Convert ${from} files to ${to} for free. The conversion runs in your browser; the image is not uploaded.`,
    },
  };
}

/** Texte einer Seite in der gewünschten Sprache (ohne englische Texte: Deutsch). */
export function seoTexts(page: SeoTexts & { en?: SeoTexts }, locale: Locale): SeoTexts {
  return locale === 'en' && page.en ? page.en : page;
}

/** Vollständiger Dokumenttitel, z. B. "Galerie - Bildkonverter Pro | KodiniTools". */
export function seoFullTitle(title: string | undefined, locale: Locale): string {
  const product = PRODUCT_NAME[locale];
  return title ? `${title} - ${product} | ${SITE_NAME}` : `${product} | ${SITE_NAME}`;
}

/** Alle indexierbaren Seiten (statische Routen + Format-Landingpages). */
export function indexablePages(): PageSeo[] {
  const pages: PageSeo[] = Object.values(routeSeo);
  return [...pages, ...formatConversions.map(formatConversionSeo)].filter((p) => !p.noIndex);
}
