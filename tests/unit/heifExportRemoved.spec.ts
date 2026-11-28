import { describe, expect, it } from 'vitest';
import { FORMAT_INFO, SUPPORTED_FORMATS } from '@/utils/formatInfo';
import { needsBackendPreview } from '@/utils/fileUtils';

describe('HEIF/HEIC ist kein Speicherformat', () => {
  it('bietet HEIF und HEIC nicht als Ausgabeformat an', () => {
    expect(SUPPORTED_FORMATS).not.toContain('heif');
    expect(SUPPORTED_FORMATS).not.toContain('heic');
    expect(Object.keys(FORMAT_INFO)).toContain('avif');
  });

  it('öffnet HEIC/HEIF weiterhin über den Server', () => {
    expect(needsBackendPreview(new File(['x'], 'foto.heic'))).toBe(true);
    expect(needsBackendPreview(new File(['x'], 'foto.HEIF'))).toBe(true);
  });
});
