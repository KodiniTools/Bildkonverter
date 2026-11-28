import { describe, expect, it } from 'vitest';
import { recommendFormat, USES, type ImageInfo } from '@/lib/format-advisor/formatRules';
import { recommendFormatDe } from '@/lib/format-advisor/formatRulesDe';
import { classifyPixels } from '@/lib/format-advisor/formatAnalysis';
import { findConversionPair } from '@/lib/format-advisor/conversionTarget';
import {
  EMAIL_TARGET_KB,
  SHOP_TARGET_KB,
  editorPresetFor,
} from '@/lib/format-advisor/editorPreset';
import { findCropPreset } from '@/composables/useCrop';
import { setAdvisorHandoff, takeAdvisorHandoff } from '@/lib/format-advisor/editorHandoff';

const photo: ImageInfo = { width: 3000, height: 2400, hasTransparency: false, isPhoto: true };
const transparent: ImageInfo = { ...photo, isPhoto: false, hasTransparency: true };

describe('Preserved KodiniTools recommendations', () => {
  it('recommends WebP for website photos', () =>
    expect(recommendFormat('website', photo).format).toBe('WebP'));
  it('recommends PNG for transparent shop images', () =>
    expect(recommendFormat('shop', transparent).format).toBe('PNG'));
  it('recommends WebP for opaque shop photos', () =>
    expect(recommendFormat('shop', photo).format).toBe('WebP'));
  it('recommends PNG for logos', () =>
    expect(recommendFormat('logo', transparent).format).toBe('PNG'));
  it('recommends JPG for social posts', () =>
    expect(recommendFormat('social', photo).format).toBe('JPG'));
  it('recommends PNG for transparent email images', () =>
    expect(recommendFormat('email', transparent).format).toBe('PNG'));
  it('recommends JPG for opaque email images', () =>
    expect(recommendFormat('email', photo).format).toBe('JPG'));
  it('recommends TIFF for print', () =>
    expect(recommendFormat('print', photo).format).toBe('TIFF'));
  it('recommends TIFF for archiving photos', () =>
    expect(recommendFormat('archive', photo).format).toBe('TIFF'));
  it('recommends PNG for archiving graphics', () =>
    expect(recommendFormat('archive', transparent).format).toBe('PNG'));
  it('makes identical format decisions in both languages', () => {
    for (const { id } of USES)
      for (const image of [photo, transparent]) {
        expect(recommendFormatDe(id, image).format).toBe(recommendFormat(id, image).format);
      }
  });
});

describe('Local image classification', () => {
  it('recognizes transparency', () =>
    expect(classifyPixels(new Uint8ClampedArray([255, 0, 0, 0])).hasTransparency).toBe(true));
  it('recognizes an opaque graphic', () =>
    expect(classifyPixels(new Uint8ClampedArray([255, 0, 0, 255]))).toEqual({
      hasTransparency: false,
      isPhoto: false,
    }));
  it('recognizes many distinct colours as a photo', () => {
    const pixels = new Uint8ClampedArray(1600 * 16);
    for (let i = 0; i < 1600; i++) {
      pixels[i * 16] = ((i >> 10) & 31) << 3;
      pixels[i * 16 + 1] = ((i >> 5) & 31) << 3;
      pixels[i * 16 + 2] = (i & 31) << 3;
      pixels[i * 16 + 3] = 255;
    }
    expect(classifyPixels(pixels).isPhoto).toBe(true);
  });
});
describe('Sprungziel nach der Empfehlung', () => {
  it('findet die Landingpage für PNG → WebP', () =>
    expect(findConversionPair('logo.png', 'WebP')).toBe('png-zu-webp'));
  it('behandelt .jpeg wie JPG', () =>
    expect(findConversionPair('foto.JPEG', 'WebP')).toBe('jpg-zu-webp'));
  it('liefert null ohne passende Landingpage', () =>
    expect(findConversionPair('foto.jpg', 'TIFF')).toBeNull());
  it('liefert null ohne Dateiendung', () => expect(findConversionPair('foto', 'PNG')).toBeNull());
});

describe('Empfohlene Größen', () => {
  it('vergrößert kleine Bilder nie', () => {
    const small: ImageInfo = { width: 800, height: 600, hasTransparency: false, isPhoto: true };
    const size = recommendFormatDe('website', small).settings.find((s) => s.name === 'Größe');
    expect(size?.value).toContain('800 px');
  });
  it('berechnet die Druckgröße bei 300 DPI', () => {
    const print = recommendFormatDe('print', photo).settings.find(
      (s) => s.name === 'Max. Druckgröße'
    );
    expect(print?.value).toBe('25,4 × 20,3 cm bei 300 DPI');
  });
});

describe('Übergabe an den Editor', () => {
  const small: ImageInfo = { width: 800, height: 600, hasTransparency: false, isPhoto: true };

  it('setzt im Editor dasselbe Format wie die Empfehlung', () => {
    for (const { id } of USES)
      for (const image of [photo, transparent, small]) {
        expect(editorPresetFor(id, image).format).toBe(
          recommendFormat(id, image).format.toLowerCase()
        );
      }
  });
  it('verkleinert große Bilder auf die empfohlene Breite', () =>
    expect(editorPresetFor('website', photo)).toMatchObject({
      format: 'webp',
      quality: 80,
      width: 1920,
    }));
  it('vergrößert kleine Bilder nie', () => {
    for (const { id } of USES) expect(editorPresetFor(id, small).width).toBeUndefined();
  });
  it('hält Transparenz bei PNG', () =>
    expect(editorPresetFor('logo', transparent)).toMatchObject({
      format: 'png',
      transparent: true,
    }));
  it('behält Metadaten beim Archivieren als PNG', () =>
    expect(editorPresetFor('archive', transparent).keepExif).toBe(true));
  it('liefert die Übergabe genau einmal', () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    setAdvisorHandoff({ file, preset: editorPresetFor('logo', transparent) });
    expect(takeAdvisorHandoff()?.file).toBe(file);
    expect(takeAdvisorHandoff()).toBeNull();
  });
});

describe('Zuschnitt und Dateigröße', () => {
  const portrait: ImageInfo = { width: 1200, height: 1600, hasTransparency: false, isPhoto: true };

  it('bereitet bei sozialen Netzwerken den passenden Zuschnitt vor', () => {
    expect(editorPresetFor('social', photo).crop).toBe('social:instagram-postSquare');
    expect(editorPresetFor('social', portrait).crop).toBe('social:instagram-postPortrait');
    expect(findCropPreset(editorPresetFor('social', portrait).crop!)?.target).toEqual({
      width: 1080,
      height: 1350,
    });
  });
  it('nennt dieselbe Größe, die der Editor vorbereitet', () => {
    const size = (img: ImageInfo) =>
      recommendFormatDe('social', img).settings.find((s) => s.name === 'Größe')?.value;
    expect(size(portrait)).toMatch(/^1080 × 1350 px/);
    expect(size(photo)).toMatch(/^1080 × 1080 px/);
  });
  it('setzt Ziel-Dateigrößen für E-Mail und Shop', () => {
    expect(editorPresetFor('email', photo).targetKb).toBe(EMAIL_TARGET_KB);
    expect(editorPresetFor('shop', photo).targetKb).toBe(SHOP_TARGET_KB);
    expect(
      recommendFormatDe('email', photo).settings.find((s) => s.name === 'Max. Dateigröße')?.value
    ).toBe(`${EMAIL_TARGET_KB} KB`);
  });
  it('setzt keine Ziel-Dateigröße für PNG (das Format kann es nicht)', () => {
    expect(editorPresetFor('email', transparent).targetKb).toBeUndefined();
    expect(editorPresetFor('shop', transparent).targetKb).toBeUndefined();
    expect(recommendFormat('email', transparent).settings.map((s) => s.name)).not.toContain(
      'Max. file size'
    );
  });
  it('folgt der vom Nutzer gewählten Bildart', () => {
    expect(editorPresetFor('website', { ...photo, isPhoto: false }).quality).toBe(100);
    expect(editorPresetFor('website', { ...photo, isPhoto: true }).quality).toBe(80);
  });
});

describe('Nur zusagen, was der Editor kann', () => {
  it('nennt CMYK beim Druck als Frage an die Druckerei, nicht als Einstellung', () => {
    for (const advice of [recommendFormatDe('print', photo), recommendFormat('print', photo)]) {
      expect(advice.settings.map((s) => s.value).join(' ')).not.toMatch(/CMYK/);
      expect(advice.printShop?.join(' ')).toMatch(/CMYK/);
    }
  });
  it('setzt 300 DPI beim Druck auch wirklich im Editor', () => {
    expect(editorPresetFor('print', photo).dpi).toBe(300);
    expect(recommendFormatDe('print', photo).settings.map((s) => s.value)).toContain(
      '300 DPI (wird in die Datei geschrieben)'
    );
  });
});
