/**
 * Beiträge des KodiniTools-Blogs (Repo Kodinitools-Home, src/content/blog/) zum
 * Bildkonverter. Die Blog-Seite des Bildkonverters zeigt sie als Karten und
 * verlinkt auf den Artikel unter kodinitools.com.
 *
 * Titel, Datum, Lesezeit und Pfade stammen aus dem Frontmatter der Artikel.
 * Die Kurzbeschreibungen sind eigene, an der echten Funktion geprüfte Texte
 * (z. B. TIFF wird auf dem Server umgewandelt, nicht im Browser).
 */
import type { Locale } from '@/utils/localeSeo';

export const BLOG_SITE = 'https://kodinitools.com';

/** Übersicht aller Beiträge im KodiniTools-Blog. */
export const BLOG_INDEX: Record<Locale, string> = {
  de: `${BLOG_SITE}/blog/`,
  en: `${BLOG_SITE}/en/blog/`,
};

interface PostTexts {
  /** Pfad des Artikels ab kodinitools.com, z. B. /blog/bildformat-waehlen/ */
  path: string;
  title: string;
  description: string;
  /** Vorschaubild ab kodinitools.com */
  image: string;
}

export interface BlogPost {
  /** Erscheinungsdatum (ISO, YYYY-MM-DD) */
  published: string;
  /** Lesezeit in Minuten */
  minutes: number;
  /**
   * Artikel bettet ein YouTube-Video ein (im Blog `data-youtube-id`). Die Karte zeigt
   * dann wie die Blog-Übersicht auf kodinitools.com die Kennzeichnung „Video-Tutorial“.
   */
  video: boolean;
  de: PostTexts;
  en: PostTexts;
}

export const BILDKONVERTER_POSTS: readonly BlogPost[] = [
  {
    published: '2026-11-27',
    minutes: 3,
    video: true,
    de: {
      path: '/blog/bildformat-waehlen/',
      title: 'Bildformat wählen: JPG, PNG, WebP oder TIFF?',
      description:
        'JPG, PNG, WebP und TIFF im Vergleich: welches Format zu Website, Shop, Logo, Social Media oder Druck passt, mit empfohlenen Einstellungen.',
      image: '/image/bildkonverter-blog-de.png',
    },
    en: {
      path: '/en/blog/choose-image-format/',
      title: 'Which Image Format? JPG, PNG, WebP or TIFF',
      description:
        'JPG, PNG, WebP and TIFF compared: which format suits a website, shop, logo, social media or print, with recommended settings.',
      image: '/image/bildkonverter-blog-en.png',
    },
  },
  {
    published: '2026-11-27',
    minutes: 2,
    video: false,
    de: {
      path: '/blog/tiff-in-jpg-umwandeln/',
      title: 'TIFF in JPG umwandeln: online & kostenlos',
      description:
        'Große TIFF-Dateien in kleine JPGs umwandeln, die überall funktionieren. Der Bildkonverter wandelt TIFF dafür auf unserem Server in Deutschland um.',
      image: '/image/bildkonverter-blog-de.png',
    },
    en: {
      path: '/en/blog/convert-tiff-to-jpg/',
      title: 'Convert TIFF to JPG: Online & Free',
      description:
        'Turn large TIFF files into small JPGs that work everywhere. The Image Converter converts TIFF on our server in Germany.',
      image: '/image/bildkonverter-blog-en.png',
    },
  },
  {
    published: '2026-06-05',
    minutes: 4,
    video: false,
    de: {
      path: '/blog/jpg-zu-webp-konvertieren/',
      title: 'JPG zu WebP konvertieren',
      description:
        'Warum WebP-Bilder meist deutlich kleiner sind als JPG und wie die Umwandlung im Bildkonverter Schritt für Schritt gelingt.',
      image: '/image/bildkonverter-blog-de.png',
    },
    en: {
      path: '/en/blog/jpg-to-webp-converter/',
      title: 'Convert JPG to WebP',
      description:
        'Why WebP images are usually much smaller than JPG and how to convert them step by step in the Image Converter.',
      image: '/image/bildkonverter-blog-en.png',
    },
  },
];

/** Absolute URL eines Pfads auf kodinitools.com. */
export const blogUrl = (path: string): string => `${BLOG_SITE}${path}`;
