import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';

vi.mock('@/api/api', () => ({
  ApiClient: {
    convertImage: vi.fn(async () => new Blob(['avif'], { type: 'image/avif' })),
  },
}));

import { ApiClient } from '@/api/api';
import { BACKEND_FORMATS, FORMAT_INFO, SUPPORTED_FORMATS } from '@/utils/formatInfo';
import { convertCanvasToFormat } from '@/utils/conversionUtils';
import { getExportManager } from '@/utils/exportUtils';
import { IMAGE_EXTENSIONS, isImageFile, needsBackendPreview } from '@/utils/fileUtils';
import { BATCH_FORMAT_OPTIONS } from '@/composables/batch/types';
import {
  outputFilenameFor,
  outputFormatFor,
  qualityFor,
} from '@/composables/conversion/useFormatConverter';
import ExportPanel from '@/components/editor/sidebar/ExportPanel.vue';
import de from '@/i18n/de';
import en from '@/i18n/en';

/** AVIF als gleichwertiges Format: öffnen (Browser) und speichern (Server). */

const file = (name: string, type = '') => new File([''], name, { type });
const exportManager = getExportManager();

function fakeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  canvas.toBlob = (cb: BlobCallback, type?: string) => cb(new Blob(['png'], { type }));
  return canvas;
}

beforeEach(() => {
  vi.mocked(ApiClient.convertImage).mockClear();
});

describe('AVIF öffnen', () => {
  it('erkennt AVIF auch ohne MIME-Typ, ohne Umweg über den Server', () => {
    expect(IMAGE_EXTENSIONS).toContain('avif');
    expect(isImageFile(file('foto.AVIF'))).toBe(true);
    expect(isImageFile(file('foto.avif', 'image/avif'))).toBe(true);
    expect(needsBackendPreview(file('foto.avif'))).toBe(false);
  });
});

describe('AVIF als Ausgabeformat', () => {
  it('steht in Editor, Stapel und Schnellkonvertierung zur Wahl', () => {
    expect(SUPPORTED_FORMATS).toContain('avif');
    expect(BACKEND_FORMATS).toContain('avif');
    expect(FORMAT_INFO.avif).toMatchObject({
      extension: 'avif',
      mimeType: 'image/avif',
      supportsQuality: true,
      requiresBackend: true,
    });
    expect(BATCH_FORMAT_OPTIONS.map((o) => o.value)).toContain('avif');
    expect(outputFormatFor('AVIF')).toBe('avif');
    expect(outputFilenameFor('urlaub.jpg', 'avif')).toBe('urlaub.avif');
    expect(qualityFor('avif')).toBe(0.6);
  });

  it('hat Beschreibung und Hinweis auf Deutsch und Englisch', () => {
    for (const messages of [de, en]) {
      expect(messages.editor.formats.avif.description).toBeTruthy();
      expect(messages.editor.formats.avif.recommended).toBeTruthy();
      expect(messages.editor.export.avifServer).toBeTruthy();
    }
  });

  it('Stapel/Schnellkonvertierung: PNG an den Server, Qualität wird mitgegeben', async () => {
    const blob = await convertCanvasToFormat(fakeCanvas(), 'avif', 'bild.jpg', { quality: 0.6 });
    expect(blob.type).toBe('image/avif');
    expect(ApiClient.convertImage).toHaveBeenCalledTimes(1);
    const [source, format, name, options] = vi.mocked(ApiClient.convertImage).mock.calls[0];
    expect(source.type).toBe('image/png');
    expect([format, name, options]).toEqual(['avif', 'bild.jpg', { quality: 0.6 }]);
  });

  it('Editor: exportiert über den Server und liefert Blob und Dateiname', async () => {
    const canvas = fakeCanvas();
    vi.spyOn(exportManager, 'canvasToBlob').mockResolvedValue(new Blob(['png']));
    const deliver = vi.spyOn(exportManager, 'deliver').mockImplementation(() => {});
    const result = await exportManager.exportImage(canvas, 'AVIF', 'ergebnis', { quality: 0.7 });
    expect(result).toMatchObject({
      success: true,
      format: 'avif',
      filename: 'ergebnis.avif',
      quality: 70,
    });
    expect(vi.mocked(ApiClient.convertImage).mock.calls[0][1]).toBe('avif');
    expect(deliver).toHaveBeenCalledWith(expect.any(Blob), 'ergebnis.avif', expect.anything());
  });

  it('Editor: Serverfehler wird als Export-Fehler gemeldet', async () => {
    vi.spyOn(exportManager, 'canvasToBlob').mockResolvedValue(new Blob(['png']));
    vi.mocked(ApiClient.convertImage).mockRejectedValueOnce(
      new Error("Unsupported target format 'avif'")
    );
    await expect(exportManager.exportImage(fakeCanvas(), 'avif', 'x')).rejects.toThrow(
      /Export fehlgeschlagen.*avif/
    );
  });
});

describe('ExportPanel mit AVIF', () => {
  const i18n = createI18n({ legacy: false, locale: 'de', messages: { de } });
  const mountExport = (outputFormat: keyof typeof FORMAT_INFO) =>
    mount(ExportPanel, {
      props: {
        formats: ['png', 'webp', 'avif'],
        formatInfo: FORMAT_INFO,
        currentFormatInfo: FORMAT_INFO[outputFormat],
        outputFormat,
        supportsQuality: FORMAT_INFO[outputFormat].supportsQuality,
      },
      global: { plugins: [i18n] },
    });

  it('zeigt Beschreibung und Server-Hinweis nur bei AVIF', () => {
    const avif = mountExport('avif');
    expect(avif.text()).toContain('Sehr kleine Dateien, für Webseiten');
    expect(avif.find('[data-testid="avif-note"]').text()).toContain('Server in Deutschland');
    expect(mountExport('webp').find('[data-testid="avif-note"]').exists()).toBe(false);
  });
});
