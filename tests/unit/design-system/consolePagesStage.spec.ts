// @vitest-environment node
/**
 * Etappe 6: Galerie und Anleitung im Konsolen-Look
 * (src/styles/kodini-console-pages-stage6.css, gleiches Muster wie der Editor).
 * Die Farben stammen aus den Variablen der Etappe 5; deren Kontraste prüft
 * consoleStage.spec.ts. Hier: Einbindung, Geltungsbereich und die Paare, die nur
 * auf diesen Seiten vorkommen.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, flattenCss, parseBlock } from './tokenTestUtils';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');
const css = read('src/styles/kodini-console-pages-stage6.css');
const stage5 = read('src/styles/kodini-console-stage5.css');
const main = read('src/main.ts');
const flat = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

const SCOPE =
  '#app :is(.editor-view, .gallery-view, .guide-view, .batch-view, .format-advisor-view, .pdf-view, .format-conversion-view, .faq-view, .about-view, .download-view)';
const stage5Flat = flattenCss(stage5);
const dark = parseBlock(stage5Flat, SCOPE);
const light = { ...dark, ...parseBlock(stage5Flat, `:root[data-theme='light'] ${SCOPE}`) };
const stops = (value: string | undefined): string[] => value?.match(/#[0-9a-f]{6}\b/gi) ?? [];
const worst = (foreground: string, surface: string | undefined): number => {
  const all = stops(surface);
  expect(all.length).toBeGreaterThan(0);
  return Math.min(...all.map((stop) => contrastRatio(foreground, stop)));
};

describe('Konsolen-Etappe 6: Einbindung und Geltungsbereich', () => {
  it('wird nach Etappe 5 geladen', () => {
    const five = main.indexOf("import './styles/kodini-console-stage5.css';");
    const six = main.indexOf("import './styles/kodini-console-pages-stage6.css';");
    expect(five).toBeGreaterThan(-1);
    expect(six).toBeGreaterThan(five);
  });

  it('jede Regel gilt nur in Galerie oder Anleitung', () => {
    const selectors = [...flat.matchAll(/(^|[{}])\s*([^{}@]+?)\s*\{/g)].map((m) => m[2] ?? '');
    expect(selectors.length).toBeGreaterThan(40);
    for (const group of selectors) {
      for (const selector of group.split(/,(?![^()]*\))/)) {
        expect(selector.trim()).toMatch(
          /^(:root\[data-theme='light'\] )?#app (\.gallery-view\b|\.guide-view\b|:is\(\.gallery-view, \.guide-view\)|:is\(\.gallery-view \.page-header, \.guide-view \.hero-section\))/
        );
      }
    }
  });

  it('Etappe 5 stellt die Variablen und dunklen Tokens auch diesen Seiten bereit', () => {
    expect(stage5Flat).toContain(`\n${SCOPE} {`);
    expect(stage5Flat).toContain(
      ":root:not([data-theme='light']) #app :is(.editor-view .editor-container, .gallery-view, .guide-view, .batch-view, .format-advisor-view, .pdf-view, .format-conversion-view, .faq-view, .about-view, .download-view) {"
    );
  });
});

describe.each([
  ['dunkel', dark],
  ['hell', light],
] as const)('Konsolen-Etappe 6: Kontraste im Theme %s', (_name, vars) => {
  it('Kopf auf der Metallplatte: Schrift >= 4,5:1', () => {
    expect(worst(vars['--eq-plate-text'] ?? '', vars['--eq-metal-plate'])).toBeGreaterThanOrEqual(
      4.5
    );
    expect(flat).toMatch(
      /#app \.gallery-view \.page-header :is\(h1, p, \.app-icon\), #app \.guide-view \.hero-section :is\(h1, \.subtitle, \.hero-content\) \{ color: var\(--eq-plate-text\); \}/
    );
  });

  it('Löschen-Buttons der Galerie: Gefahrenfarbe auf dem Konsolen-Button >= 4,5:1', () => {
    for (const surface of ['--eq-console-btn', '--eq-console-btn-hover']) {
      expect(worst(vars['--eq-danger'] ?? '', vars[surface]), surface).toBeGreaterThanOrEqual(4.5);
    }
    expect(flat).toMatch(
      /#app \.gallery-view \.tb-btn:is\(\.tb-btn--danger, \.tb-btn--danger-ghost\)[^{]*\{ color: var\(--eq-danger\); \}/
    );
  });

  it('Rahmen und Auswahl der Bildkarten auf dem Display >= 3:1', () => {
    expect(worst(vars['--eq-console-gold'] ?? '', vars['--eq-lcd-bg'])).toBeGreaterThanOrEqual(3);
  });

  it('goldene Symbole auf Konsolen-Tasten und Display >= 3:1', () => {
    for (const surface of ['--eq-console-btn', '--eq-lcd-bg', '--eq-screen-bg']) {
      expect(worst(vars['--eq-console-gold'] ?? '', vars[surface]), surface).toBeGreaterThanOrEqual(
        3
      );
    }
  });
});

describe('Konsolen-Etappe 6: Goldknöpfe und Bedienhilfen', () => {
  it('hell: Textfarben der Komponenten liegen auf den geprüften Konsolen-Farben', () => {
    const tokens = parseBlock(
      css,
      ":root[data-theme='light'] #app :is(.gallery-view, .guide-view)"
    );
    expect(tokens['--ds-text']).toBe('var(--eq-console-text)');
    expect(tokens['--ds-text-2']).toBe('var(--eq-console-muted)');
    expect(tokens['--ds-text-3']).toBe('var(--eq-console-muted)');
  });

  it('hell: Goldknöpfe tragen weisse Schrift mit dunkler Kontur (Variante B)', () => {
    expect(light['--eq-on-knob']).toBe('#ffffff');
    expect(flat).toMatch(
      /:root\[data-theme='light'\] #app :is\(\.gallery-view, \.guide-view\) :is\([^)]*\.tb-btn--primary[^)]*\.btn-hero-primary[^)]*\.step-number[^)]*\) \{[^}]*text-shadow: var\(--bild-layout-knob-contour\); \}/
    );
    expect(flat).toMatch(/svg \{ filter: var\(--bild-layout-knob-icon-contour\); \}/);
  });

  it('zeigt den Fokus als sichtbaren Rahmen, auf der Platte dunkelblau', () => {
    expect(flat).toMatch(
      /#app :is\(\.gallery-view, \.guide-view\) :focus-visible \{ outline: 2px solid var\(--eq-focus\);/
    );
    expect(flat).toMatch(/:focus-visible \{ outline-color: var\(--eq-plate-focus\); \}/);
  });

  it('berücksichtigt mehr Kontrast, erzwungene Farben und schmale Ansicht', () => {
    expect(css).toContain('@media (prefers-contrast: more)');
    expect(css).toContain('@media (forced-colors: active)');
    expect(css).toContain('@media (max-width: 560px)');
  });
});
