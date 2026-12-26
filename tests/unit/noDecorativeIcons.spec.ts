// @vitest-environment node
/**
 * Kodini 2026-12-26: keine Emojis, kein Font Awesome und keine Deko-Symbole auf der
 * Startseite und den Unterseiten. Erlaubt bleiben der Editor sowie Buttons und
 * Zustände, die ohne Symbol nicht erkennbar wären.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { iconMap } from '@/components/ui/iconMap';

const ROOT = process.cwd();
const walk = (dir: string): string[] =>
  readdirSync(resolve(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
const read = (file: string) => readFileSync(resolve(ROOT, file), 'utf8');
const sources = [
  ...walk('src').filter((file) => /\.(vue|ts|css|scss|md)$/.test(file)),
  'index.html',
  'public/robots.txt',
];

/** Emoji-Sticker sind Bildinhalte, die Nutzer im Editor einfügen. */
const EMOJI_STICKERS = 'src/utils/shapes.ts';
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{23E9}-\u{23FF}]|\u{FE0F}/u;

/** Seiten-Vorlagen und die Anzahl der Symbole, die dort nötig sind. */
const PAGES: Record<string, number> = {
  'src/views/HomeView.vue': 0,
  'src/views/GuideView.vue': 0,
  'src/views/AboutView.vue': 0,
  'src/views/BlogView.vue': 0,
  'src/views/DownloadView.vue': 0,
  'src/views/FormatAdvisorView.vue': 0,
  'src/views/FormatConversionView.vue': 0,
  'src/views/NotFoundView.vue': 0,
  'src/views/BatchView.vue': 0,
  'src/views/GalleryView.vue': 0,
  'src/views/FaqView.vue': 1, // Pfeil auf/zu
  'src/views/PdfToImageView.vue': 1, // Häkchen der gewählten Seite
};

describe('Keine Emojis, kein Font Awesome, keine Deko-Symbole', () => {
  it('Quellcode enthält keine Emojis (ausser den Stickern des Editors)', () => {
    const hits = sources.filter((file) => file !== EMOJI_STICKERS && EMOJI.test(read(file)));
    expect(hits.map((file) => relative('.', file))).toEqual([]);
  });

  it('Quellcode enthält kein Font Awesome', () => {
    const pattern = /font-?\s?awesome|\bfa[srb]? fa-|['"]fa-/i;
    expect(sources.filter((file) => pattern.test(read(file)))).toEqual([]);
  });

  it.each(Object.entries(PAGES))('%s zeigt nur nötige Symbole', (file, count) => {
    expect(read(file).match(/<AppIcon|<svg|<i[\s>]/g) ?? []).toHaveLength(count);
  });

  it('jeder fest benannte AppIcon-Name existiert in iconMap', () => {
    const names = walk('src')
      .filter((file) => file.endsWith('.vue'))
      .flatMap((file) => [...read(file).matchAll(/<AppIcon\s+name="([^"]+)"|\sicon="([^"]+)"/g)])
      .map((match) => match[1] ?? match[2] ?? '');
    expect(names.length).toBeGreaterThan(20);
    expect([...new Set(names)].filter((name) => !(name in iconMap))).toEqual([]);
  });
});
