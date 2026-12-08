// @vitest-environment node
/**
 * Die Anleitung beschreibt nur, was der Code wirklich tut (Kodini-Regel: keine
 * Irreführung). Geprüft werden die Stellen, die an Listen im Code hängen.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PRESETS } from '@/composables/presets/defaultPresets';
import de from '@/i18n/de';
import en from '@/i18n/en';
import { BACKEND_FORMATS, FORMAT_INFO } from '@/utils/formatInfo';

const view = readFileSync(resolve(process.cwd(), 'src/views/GuideView.vue'), 'utf8');
const keyboard = readFileSync(
  resolve(process.cwd(), 'src/composables/editor/useEditorKeyboard.ts'),
  'utf8'
);

describe.each([
  ['de', de],
  ['en', en],
] as const)('Anleitung (%s) passt zum Code', (_locale, messages) => {
  const guide = messages.guide;

  it('nennt jedes Format, das über den Server läuft', () => {
    const text = `${guide.privacy.description} ${guide.privacy.features.server}`;
    const names = new Set(
      BACKEND_FORMATS.filter((format) => format !== 'tif').map((format) => FORMAT_INFO[format].name)
    );
    expect(names.size).toBeGreaterThan(0);
    for (const name of names) expect(text, name).toContain(name);
    expect(text).toContain('RAW');
  });

  it('verspricht weder Offline-Betrieb noch „keine Uploads“', () => {
    const all = JSON.stringify(guide.privacy).toLowerCase();
    expect(all).not.toContain('offline');
    expect(all).not.toMatch(
      /keine uploads|no uploads|keine bilder werden|vollständig lokal|fully local/
    );
  });

  it('nennt keine Lade-Wege, die es nicht gibt (URL, Demo-Bild)', () => {
    expect(Object.keys(guide.upload.methods).sort()).toEqual([
      'clipboard',
      'dragDrop',
      'fileSelect',
      'gallery',
    ]);
  });
});

describe('Anleitung: Listen aus dem Code', () => {
  it('zeigt nur Presets, die der Editor hat', () => {
    const shown = view.match(/const presets = \[([^\]]+)\]/)?.[1]?.match(/'([^']+)'/g) ?? [];
    expect(shown.length).toBe(8);
    const ids = DEFAULT_PRESETS.map((preset) => preset.id);
    for (const quoted of shown) expect(ids).toContain(quoted.replace(/'/g, ''));
  });

  it('nimmt die Exportformate aus der Format-Liste des Editors', () => {
    expect(view).toContain('v-for="format in exportFormats"');
    expect(view).toContain('SUPPORTED_FORMATS.filter(');
  });

  it('nennt nur Tastenkürzel, die der Editor behandelt', () => {
    for (const key of ["case 'h':", "case 'v':", "case 'Escape':", "case 'Delete':"]) {
      expect(keyboard, key).toContain(key);
    }
    expect(keyboard).toMatch(/e\.key === 'z'/);
    expect(keyboard).toMatch(/e\.key === 'y'/);
    expect(keyboard).not.toMatch(/case 't':/i);
    expect(view).not.toContain("keys: ['T']");
  });
});
