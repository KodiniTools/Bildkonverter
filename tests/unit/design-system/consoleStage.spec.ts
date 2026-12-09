// @vitest-environment node
/**
 * Etappe 5: Editor im Konsolen-Look (src/styles/kodini-console-stage5.css,
 * Vorbild MP3 Konverter). Geprüft werden Geltungsbereich, Einbindung und die
 * Kontraste nach WCAG 2.1 AA: Text >= 4,5:1, Bedienelemente und Fokus >= 3:1.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, flattenCss, parseBlock, type Declarations } from './tokenTestUtils';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');
const css = read('src/styles/kodini-console-stage5.css');
const layout = read('src/design-system/bildkonverter-layout.css');
const main = read('src/main.ts');

/** Seiten im Konsolen-Look neben dem Editor: Etappe 6 (Galerie, Anleitung), Etappe 7 (übrige). */
const OTHER_PAGES =
  '.gallery-view, .guide-view, .batch-view, .format-advisor-view, .pdf-view, ' +
  '.format-conversion-view, .faq-view, .about-view, .download-view';
const DARK = `#app :is(.editor-view, ${OTHER_PAGES})`;
const LIGHT = `:root[data-theme='light'] ${DARK}`;
const DARK_TOKENS = `:root:not([data-theme='light']) #app :is(.editor-view .editor-container, ${OTHER_PAGES})`;

const flatCss = flattenCss(css);
const dark = parseBlock(flatCss, DARK);
const light = { ...dark, ...parseBlock(flatCss, LIGHT) };
const darkTokens = parseBlock(flatCss, DARK_TOKENS);

/** Alle #rrggbb-Stopps eines Werts (Verlauf oder Einzelfarbe). */
const stops = (value: string | undefined): string[] => value?.match(/#[0-9a-f]{6}\b/gi) ?? [];
/** Einzelfarbe einer Variable. */
const color = (vars: Declarations, name: string): string => {
  const value = vars[name] ?? '';
  expect(value, name).toMatch(/^#[0-9a-f]{6}$/i);
  return value;
};
/** Kleinster Kontrast einer Farbe gegen alle Stopps einer Fläche. */
const worst = (foreground: string, surface: string | undefined): number => {
  const all = stops(surface);
  expect(all.length).toBeGreaterThan(0);
  return Math.min(...all.map((stop) => contrastRatio(foreground, stop)));
};
/** Farbstopps des Hauptverlaufs einer Metallplatte (ohne die Bürstenstruktur aus rgba). */
const plateStops = (vars: Declarations): string => vars['--eq-metal-plate'] ?? '';

describe('Konsolen-Etappe: Einbindung und Geltungsbereich', () => {
  it('wird nach Etappe 4 geladen', () => {
    const stage4 = main.indexOf("import './styles/kodini-workspace-stage4.css';");
    const stage5 = main.indexOf("import './styles/kodini-console-stage5.css';");
    expect(stage4).toBeGreaterThan(-1);
    expect(stage5).toBeGreaterThan(stage4);
  });

  it('jede Regel gilt nur im Editor; nur die Variablen auch für die übrigen Konsolen-Seiten', () => {
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const selectors = [...body.matchAll(/(^|[{}])\s*([^{}@]+?)\s*\{/g)].map((m) => m[2] ?? '');
    expect(selectors.length).toBeGreaterThan(30);
    for (const group of selectors) {
      // Selektorlisten nur an Kommas außerhalb von :is(...) trennen
      for (const raw of group.split(/,(?![^()]*\))/)) {
        const selector = raw.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();
        expect(selector).toMatch(
          /^(:root(\[data-theme='light'\]|:not\(\[data-theme='light'\]\)) )?#app (\.editor-view\b|:is\(\.editor-view( \.editor-container)?, (.+)\)$)/
        );
        const shared = selector.match(/:is\(\.editor-view(?: \.editor-container)?, (.+)\)$/);
        if (shared) expect(shared[1]).toBe(OTHER_PAGES);
      }
    }
  });
});

describe.each([
  ['dunkel', dark],
  ['hell', light],
] as const)('Konsolen-Etappe: Kontraste im Theme %s', (_name, vars) => {
  it('Text und gedämpfter Text auf Konsole, Bildschirm und Display >= 4,5:1', () => {
    for (const text of ['--eq-console-text', '--eq-console-muted', '--eq-console-gold']) {
      for (const surface of [
        '--eq-console-bg',
        '--eq-screen-bg',
        '--eq-lcd-bg',
        '--eq-console-btn',
      ]) {
        expect(
          worst(color(vars, text), vars[surface]),
          `${text} auf ${surface}`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('Hover-Fläche der Konsolen-Buttons bleibt lesbar', () => {
    expect(
      worst(color(vars, '--eq-console-text'), vars['--eq-console-btn-hover'])
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('Löschen-Symbol auf dem Konsolen-Button >= 4,5:1', () => {
    expect(worst(color(vars, '--eq-danger'), vars['--eq-console-btn'])).toBeGreaterThanOrEqual(4.5);
    expect(
      worst(color(vars, '--eq-danger'), vars['--eq-console-btn-hover'])
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('Schrift auf der Metallplatte >= 4,5:1, Fokus dort >= 3:1', () => {
    expect(worst(color(vars, '--eq-plate-text'), plateStops(vars))).toBeGreaterThanOrEqual(4.5);
    expect(worst(color(vars, '--eq-plate-focus'), plateStops(vars))).toBeGreaterThanOrEqual(3);
  });

  it('Rahmen der Buttons, Fokus-Ring und Regler-Spur >= 3:1', () => {
    expect(
      worst(color(vars, '--eq-console-btn-border'), vars['--eq-lcd-bg'])
    ).toBeGreaterThanOrEqual(3);
    for (const surface of ['--eq-console-bg', '--eq-screen-bg', '--eq-lcd-bg']) {
      expect(worst(color(vars, '--eq-focus'), vars[surface]), surface).toBeGreaterThanOrEqual(3);
    }
    for (const rail of ['--eq-rail-dark', '--eq-rail-blue']) {
      expect(worst(color(vars, rail), vars['--eq-lcd-bg']), rail).toBeGreaterThanOrEqual(3);
    }
    // Schieberknopf: der Rahmen grenzt ihn auch im hellen Theme von der Fläche ab
    const knobEdge = Math.max(
      worst(color(vars, '--eq-knob-border'), vars['--eq-lcd-bg']),
      worst(color(vars, '--eq-lcd-bg'), vars['--eq-knob-gold-side'])
    );
    expect(knobEdge).toBeGreaterThanOrEqual(3);
  });
});

describe('Konsolen-Etappe: gefüllte Goldbuttons', () => {
  const gradient = (token: string) => layout.match(new RegExp(`${token}:\\s*([^;]+);`))?.[1] ?? '';

  it('hell: heller Goldknopf mit weisser Schrift und dunkler Kontur (Variante B)', () => {
    // Entscheidung Kodini 2026-12-08: Weiss auf Hellgold erreicht als Farbpaar 4,5:1 nicht.
    // Dafür tragen Schrift und Symbole eine dunkle Kontur; sie muss zu Weiss >= 4,5:1 haben.
    expect(light['--eq-on-knob']).toBe('#ffffff');
    expect(light['--eq-knob-face']).toBe('var(--bild-layout-knob-gold)');
    expect(light['--eq-knob-face-hover']).toBe('var(--bild-layout-knob-gold-hover)');
    const contour = gradient('--bild-layout-knob-contour');
    expect(stops(contour).length).toBeGreaterThanOrEqual(2);
    expect(worst('#ffffff', contour)).toBeGreaterThanOrEqual(4.5);
    expect(worst('#ffffff', gradient('--bild-layout-knob-icon-contour'))).toBeGreaterThanOrEqual(
      4.5
    );
    const body = css.replace(/\s+/g, ' ');
    expect(body).toMatch(
      /:root\[data-theme='light'\] #app \.editor-view :is\([^)]*\.tb-btn--primary[^)]*\) \{ text-shadow: var\(--bild-layout-knob-contour\); \}/
    );
    expect(body).toMatch(/svg \{ filter: var\(--bild-layout-knob-icon-contour\); \}/);
    // Rahmen grenzt den hellen Knopf von der hellen Konsole ab
    expect(
      worst(color(light, '--eq-knob-border'), light['--eq-console-bg'])
    ).toBeGreaterThanOrEqual(3);
  });

  it('dunkel: heller Goldknopf mit dunkler Schrift, jeder Stopp >= 4,5:1', () => {
    expect(dark['--eq-knob-face']).toBe('var(--eq-knob-gold)');
    for (const face of ['--eq-knob-gold', '--eq-knob-face-hover']) {
      expect(worst(color(dark, '--eq-on-knob'), dark[face]), face).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('Schalter „an“: weisser Knopf auf dunkelgold >= 3:1', () => {
    expect(css).toMatch(
      /\.ui-switch__track--on[^{]*\{\s*background: var\(--bild-layout-gold-gradient\);/
    );
    expect(worst('#ffffff', gradient('--bild-layout-gold-gradient'))).toBeGreaterThanOrEqual(3);
  });
});

describe('Konsolen-Etappe: dunkle Tokens der Bedienelemente', () => {
  it('Text 1–3 und Akzent auf den Flächen 0–2 >= 4,5:1', () => {
    for (const text of ['--ds-text', '--ds-text-2', '--ds-text-3', '--ds-accent', '--ds-danger']) {
      for (const surface of ['--ds-surface-0', '--ds-surface-1', '--ds-surface-2']) {
        expect(
          contrastRatio(color(darkTokens, text), color(darkTokens, surface)),
          `${text} auf ${surface}`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(
      contrastRatio(color(darkTokens, '--ds-on-accent'), color(darkTokens, '--ds-accent'))
    ).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Konsolen-Etappe: Bedienhilfen', () => {
  it('berücksichtigt Touch, mehr Kontrast und erzwungene Farben', () => {
    expect(css).toContain('@media (pointer: coarse)');
    expect(css).toContain('@media (prefers-contrast: more)');
    expect(css).toContain('@media (forced-colors: active)');
  });

  it('zeigt den Fokus als sichtbaren Rahmen', () => {
    expect(css).toMatch(/:focus-visible \{\s*outline: 2px solid var\(--eq-focus\);/);
  });
});
