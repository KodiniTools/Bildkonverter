import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';

vi.mock('@/api/api', () => ({
  ApiClient: {
    convertImage: vi.fn(),
  },
}));

import { ApiClient } from '@/api/api';
import { FORMAT_INFO } from '@/utils/formatInfo';
import * as conversionUtils from '@/utils/conversionUtils';
import { getExportManager } from '@/utils/exportUtils';
import ExportPanel from '@/components/editor/sidebar/ExportPanel.vue';
import de from '@/i18n/de';
import en from '@/i18n/en';

/**
 * SVG-Export liefert nur echte Vektoren vom Server. Ein SVG mit eingebettetem
 * Pixelbild darf es als Ersatz nicht mehr geben.
 */

const VECTOR_SVG = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0" fill="#f00"/></svg>';
const exportManager = getExportManager();

function fakeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  canvas.toBlob = (cb: BlobCallback, type?: string) => cb(new Blob(['png'], { type }));
  return canvas;
}

beforeEach(() => {
  vi.mocked(ApiClient.convertImage).mockReset();
});

describe('SVG-Export', () => {
  it('reicht das Vektor-SVG des Servers unverändert durch', async () => {
    vi.mocked(ApiClient.convertImage).mockResolvedValue(
      new Blob([VECTOR_SVG], { type: 'image/svg+xml' })
    );
    const blob = await conversionUtils.convertCanvasToFormat(fakeCanvas(), 'svg', 'logo.png');
    expect(await blob.text()).toBe(VECTOR_SVG);
    expect(vi.mocked(ApiClient.convertImage).mock.calls[0][1]).toBe('svg');
  });

  it('wirft bei Serverfehler, statt ein Pixelbild in ein SVG zu verpacken', async () => {
    vi.mocked(ApiClient.convertImage).mockRejectedValue(new Error('VTracer fehlt'));
    await expect(
      conversionUtils.convertCanvasToFormat(fakeCanvas(), 'svg', 'logo.png')
    ).rejects.toThrow('VTracer fehlt');
  });

  it('wirft bei leerer Serverantwort', async () => {
    vi.mocked(ApiClient.convertImage).mockResolvedValue(new Blob([]));
    await expect(conversionUtils.convertCanvasToSvg(fakeCanvas(), 'logo.png')).rejects.toThrow(
      /leeres SVG/
    );
  });

  it('Editor: Serverfehler wird als Export-Fehler gemeldet', async () => {
    vi.mocked(ApiClient.convertImage).mockRejectedValue(new Error('VTracer fehlt'));
    await expect(exportManager.exportImage(fakeCanvas(), 'svg', 'logo')).rejects.toThrow(
      /Export fehlgeschlagen.*VTracer fehlt/
    );
  });

  it('kennt keinen Pixelbild-Ersatz mehr', () => {
    expect('createSvgWrapper' in conversionUtils).toBe(false);
    expect('createSVGWrapper' in exportManager).toBe(false);
    expect('clientFallback' in FORMAT_INFO.svg).toBe(false);
    expect(FORMAT_INFO.svg.requiresBackend).toBe(true);
  });
});

describe('ExportPanel mit SVG', () => {
  const mountExport = (outputFormat: keyof typeof FORMAT_INFO, locale: 'de' | 'en' = 'de') =>
    mount(ExportPanel, {
      props: {
        formats: ['png', 'svg'],
        formatInfo: FORMAT_INFO,
        currentFormatInfo: FORMAT_INFO[outputFormat],
        outputFormat,
        supportsQuality: FORMAT_INFO[outputFormat].supportsQuality,
      },
      global: { plugins: [createI18n({ legacy: false, locale, messages: { de, en } })] },
    });

  it('nennt Server, Eignung und Grenzen nur bei SVG', () => {
    const note = mountExport('svg').find('[data-testid="svg-note"]').text();
    expect(note).toContain('Server in Deutschland');
    expect(note).toContain('Logos');
    expect(note).toContain('Fotos');
    expect(mountExport('svg', 'en').find('[data-testid="svg-note"]').text()).toContain(
      'server in Germany'
    );
    expect(mountExport('png').find('[data-testid="svg-note"]').exists()).toBe(false);
  });
});
