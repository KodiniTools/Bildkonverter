import { describe, expect, it } from 'vitest';
import { FORMAT_INFO, SUPPORTED_FORMATS } from '@/utils/formatInfo';
import { isImageFile, needsBackendPreview } from '@/utils/fileUtils';
import { conversionUsesServer, formatConversions } from '@/seo/pages';

describe('HEIF/HEIC ist kein Speicherformat', () => {
  it('bietet HEIF und HEIC nicht als Ausgabeformat an', () => {
    expect(SUPPORTED_FORMATS).not.toContain('heif');
    expect(SUPPORTED_FORMATS).not.toContain('heic');
    expect(Object.keys(FORMAT_INFO)).toContain('avif');
  });

  it('nimmt HEIC/HEIF auch nicht als Eingabe an (kein HEVC-Decoder)', () => {
    for (const name of ['foto.heic', 'foto.HEIF']) {
      expect(needsBackendPreview(new File(['x'], name))).toBe(false);
      expect(isImageFile(new File(['x'], name, { type: 'image/heic' }))).toBe(false);
    }
    expect(isImageFile(new File(['x'], 'foto.tiff'))).toBe(true);
  });

  it('hat keine Landingpages für HEIC, GIF → WebP und PNG → SVG', () => {
    const pairs = formatConversions.map((c) => c.pair);
    for (const removed of ['heic-zu-jpg', 'heic-zu-png', 'gif-zu-webp', 'png-zu-svg']) {
      expect(pairs).not.toContain(removed);
    }
    expect(pairs).toContain('tiff-zu-jpg');
    expect(conversionUsesServer({ from: 'TIFF' })).toBe(true);
    expect(conversionUsesServer({ from: 'PNG' })).toBe(false);
  });
});
