// @vitest-environment node
/**
 * Etappe 7: die übrigen Unterseiten im Konsolen-Look
 * (src/styles/kodini-console-subpages-stage7.css, gleiches Muster wie Editor,
 * Galerie und Anleitung). Die Farben stammen aus den Variablen der Etappe 5; deren
 * Kontraste prüft consoleStage.spec.ts. Hier: Einbindung, Geltungsbereich und die
 * Paare, die nur auf diesen Seiten vorkommen.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, flattenCss, parseBlock } from './tokenTestUtils';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');
const css = read('src/styles/kodini-console-subpages-stage7.css');
const stage5 = flattenCss(read('src/styles/kodini-console-stage5.css'));
const main = read('src/main.ts');
const flat = flattenCss(css);

const PAGES = [
  '.batch-view',
  '.format-advisor-view',
  '.pdf-view',
  '.format-conversion-view',
  '.faq-view',
  '.about-view',
  '.download-view',
];
const PAGE_LIST = `:is(${PAGES.join(', ')})`;
const SCOPE =
  '#app :is(.editor-view, .gallery-view, .guide-view, .batch-view, .format-advisor-view, ' +
  '.pdf-view, .format-conversion-view, .faq-view, .about-view, .download-view)';
const dark = parseBlock(stage5, SCOPE);
const light = { ...dark, ...parseBlock(stage5, `:root[data-theme='light'] ${SCOPE}`) };
const stops = (value: string | undefined): string[] => value?.match(/#[0-9a-f]{6}\b/gi) ?? [];
const worst = (foreground: string, surface: string | undefined): number => {
  const all = stops(surface);
  expect(all.length).toBeGreaterThan(0);
  return Math.min(...all.map((stop) => contrastRatio(foreground, stop)));
};

/** Alle Selektoren der Datei, einzeln und auf eine Zeile gebracht. */
const selectors = [...flat.matchAll(/(^|\n)([^{}@\n]+?) \{/g)]
  .map((m) => m[2] ?? '')
  .flatMap((group) => splitTopLevel(group));

/** Ansichten, die ein Selektor nach "#app " nennt (direkt oder in :is(...)). */
const viewsOf = (selector: string): string[] =>
  selector.match(/\.(batch|format-advisor|pdf|format-conversion|faq|about|download)-view\b/g) ?? [];

describe('Konsolen-Etappe 7: Einbindung und Geltungsbereich', () => {
  it('wird nach Etappe 6 geladen', () => {
    const six = main.indexOf("import './styles/kodini-console-pages-stage6.css';");
    const seven = main.indexOf("import './styles/kodini-console-subpages-stage7.css';");
    expect(six).toBeGreaterThan(-1);
    expect(seven).toBeGreaterThan(six);
  });

  it('jede Regel beginnt bei #app und nennt nur Ansichten der Etappe 7', () => {
    expect(selectors.length).toBeGreaterThan(40);
    for (const selector of selectors) {
      expect(selector).toMatch(/^(:root\[data-theme='light'\] )?#app :?[.:]/);
      const afterApp = selector.replace(/^(:root\[data-theme='light'\] )?#app /, '');
      // Erstes Glied: eine Ansicht der Etappe 7 oder eine :is-Liste, die nur solche nennt
      const first = afterApp.startsWith(':is(')
        ? afterApp.slice(0, findClosing(afterApp, 3) + 1)
        : (afterApp.split(' ')[0] ?? '');
      const views = viewsOf(first);
      expect(views.length, selector).toBeGreaterThan(0);
      for (const view of views) expect(PAGES).toContain(view);
      expect(first, selector).not.toMatch(/\.(editor|gallery|guide)-view\b/);
    }
  });

  it('Etappe 5 stellt Variablen und dunkle Tokens auch diesen Seiten bereit', () => {
    expect(stage5).toContain(`\n${SCOPE} {`);
    for (const page of PAGES) {
      expect(stage5).toMatch(
        new RegExp(
          `:root:not\\(\\[data-theme='light'\\]\\) #app :is\\(\\.editor-view \\.editor-container, [^)]*\\${page}\\b`
        )
      );
    }
  });

  it('die Startseite bleibt unberührt', () => {
    expect(css).not.toMatch(/home-view/);
  });
});

describe.each([
  ['dunkel', dark],
  ['hell', light],
] as const)('Konsolen-Etappe 7: Kontraste im Theme %s', (_name, vars) => {
  it('Kopf auf der Metallplatte: Schrift >= 4,5:1', () => {
    expect(worst(vars['--eq-plate-text'] ?? '', vars['--eq-metal-plate'])).toBeGreaterThanOrEqual(
      4.5
    );
    expect(flat).toMatch(/\) :is\(h1, p, \.app-icon\) \{\ncolor: var\(--eq-plate-text\); \}/);
  });

  it('Text auf Modulen und Displays >= 4,5:1', () => {
    for (const text of ['--eq-console-text', '--eq-console-muted']) {
      for (const surface of ['--eq-screen-bg', '--eq-lcd-bg', '--eq-console-btn']) {
        expect(
          worst(vars[text] ?? '', vars[surface]),
          `${text} auf ${surface}`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('Gold für Links, Symbole und Auswahlrahmen >= 4,5:1 auf Modul und Display', () => {
    for (const surface of ['--eq-screen-bg', '--eq-lcd-bg']) {
      expect(worst(vars['--eq-console-gold'] ?? '', vars[surface]), surface).toBeGreaterThanOrEqual(
        4.5
      );
    }
  });

  it('„Alle entfernen“ im Stapel: Gefahrenfarbe auf dem Konsolen-Button >= 4,5:1', () => {
    for (const surface of ['--eq-console-btn', '--eq-console-btn-hover']) {
      expect(worst(vars['--eq-danger'] ?? '', vars[surface]), surface).toBeGreaterThanOrEqual(4.5);
    }
    expect(flat).toMatch(/\.batch-view \.btn\.btn-danger[^{]*\{\ncolor: var\(--eq-danger\); \}/);
  });
});

describe('Konsolen-Etappe 7: Goldknöpfe und Bedienhilfen', () => {
  it('hell: Textfarben der Komponenten liegen auf den geprüften Konsolen-Farben', () => {
    const tokens = parseBlock(flat, `:root[data-theme='light'] #app ${PAGE_LIST}`);
    expect(tokens['--ds-text']).toBe('var(--eq-console-text)');
    expect(tokens['--ds-text-2']).toBe('var(--eq-console-muted)');
    expect(tokens['--ds-text-3']).toBe('var(--eq-console-muted)');
  });

  it('hell: Goldknöpfe tragen weisse Schrift mit dunkler Kontur (Variante B)', () => {
    expect(light['--eq-on-knob']).toBe('#ffffff');
    expect(flat).toMatch(
      /:root\[data-theme='light'\] #app :is\([^)]*\) :is\(\.btn\.btn-primary, \.ui-button--primary[^)]*\), :root\[data-theme='light'\] #app \.format-conversion-view \.step-number \{[^}]*text-shadow: var\(--bild-layout-knob-contour\); \}/
    );
    expect(flat).toMatch(/svg \{\nfilter: var\(--bild-layout-knob-icon-contour\); \}/);
  });

  it('zeigt den Fokus als sichtbaren Rahmen, auf der Platte dunkelblau', () => {
    expect(flat).toContain(
      `#app ${PAGE_LIST} :focus-visible {\noutline: 2px solid var(--eq-focus);`
    );
    expect(flat).toMatch(/:focus-visible \{\noutline-color: var\(--eq-plate-focus\); \}/);
  });

  it('berücksichtigt mehr Kontrast, erzwungene Farben und schmale Ansicht', () => {
    expect(css).toContain('@media (prefers-contrast: more)');
    expect(css).toContain('@media (forced-colors: active)');
    expect(css).toContain('@media (max-width: 560px)');
  });
});

/** Index der schließenden Klammer zur öffnenden Klammer an Position open. */
function findClosing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    if (text[i] === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return text.length - 1;
}

/** Trennt eine Selektorliste nur an Kommas ausserhalb von Klammern. */
function splitTopLevel(group: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < group.length; i += 1) {
    if (group[i] === '(') depth += 1;
    if (group[i] === ')') depth -= 1;
    if (group[i] === ',' && depth === 0) {
      parts.push(group.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(group.slice(start).trim());
  return parts;
}
