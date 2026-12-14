// @vitest-environment node
/**
 * Gefüllte Gold-Buttons: Hellgold (Vorgabe Kodini 2026-12-14, Werte wie Kodinitools-Home
 * #568 und Alarmtool #119). Dunkel: Schrift #2a1a04. Hell: weisse Schrift mit geschlossener
 * 1-px-Kontur #2a1a04 (WCAG 2.2, „contrast ratio“, Note 5), Rahmen #7a5218 (1.4.11).
 * Tokens: bildkonverter-layout.css; Ruhe/Hover: Etappen 1–7; Zustände: Etappe 8.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, flattenCss, parseBlock, type Declarations } from './tokenTestUtils';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');
const layout = flattenCss(read('src/design-system/bildkonverter-layout.css'));
const controls = read('src/styles/kodini-controls-stage3.css');
const stage8 = read('src/styles/kodini-gold-buttons-stage8.css');
const globalScss = read('src/styles/global.scss');
const main = read('src/main.ts');

const dark = parseBlock(layout, ':root');
const light = { ...dark, ...parseBlock(layout, ":root[data-theme='light'], .light-theme") };

const hex = (vars: Declarations, name: string): string => {
  const value = vars[name] ?? '';
  expect(value, name).toMatch(/^#[0-9a-f]{6}$/i);
  return value;
};
const stops = (vars: Declarations, kind: '' | 'hover-' | 'active-'): string[] =>
  [1, 2, 3].map((i) => hex(vars, `--btn-gold-${kind}${i}`));
const contourColors = (value: string | undefined): string[] =>
  value?.match(/#[0-9a-f]{6}\b/gi) ?? [];

/** Alle gefüllten Buttons von App, Dialogen und Seiten. */
const SELECTORS = [
  '.ui-button--primary',
  '.ui-icon-button--primary',
  '.btn.btn-success',
  '.export-dialog__btn--confirm',
  '.tb-btn--success',
  '.tb-btn--primary',
  '.transform-btn.crop-confirm-btn',
  '.distort-btn.primary',
  '.website-link',
  '.btn-hero-primary',
  '.cta-button',
];

describe('Hellgold-Buttons: Tokens und Kontraste', () => {
  it('Werte wie Kodinitools-Home #568', () => {
    expect(stops(dark, '')).toEqual(['#f1deba', '#e3c798', '#d3ab6f']);
    expect(stops(light, '')).toEqual(['#f7e8c9', '#ecd6ae', '#dcba85']);
    expect(dark['--btn-gold-text']).toBe('#2a1a04');
    expect(light['--btn-gold-text']).toBe('#ffffff');
    expect(light['--btn-gold-border']).toBe('#7a5218');
    expect(dark['--btn-gold-contour']).toBe('none');
  });

  it.each(['', 'hover-', 'active-'] as const)(
    'dunkel: Schrift #2a1a04 auf jedem %sStopp >= 6,8:1',
    (kind) => {
      for (const stop of stops(dark, kind))
        expect(contrastRatio(hex(dark, '--btn-gold-text'), stop), stop).toBeGreaterThanOrEqual(6.8);
    }
  );

  it.each(['', 'hover-', 'active-'] as const)(
    'hell: Kontur auf jedem %sStopp >= 6,8:1, Weiss gegen Kontur >= 16:1',
    (kind) => {
      const contour = contourColors(light['--btn-gold-contour']);
      expect(contour).toHaveLength(8);
      for (const ink of new Set(contour)) {
        expect(ink).toBe('#2a1a04');
        for (const stop of stops(light, kind))
          expect(contrastRatio(ink, stop), stop).toBeGreaterThanOrEqual(6.8);
        expect(contrastRatio('#ffffff', ink)).toBeGreaterThanOrEqual(16);
      }
      expect(contourColors(light['--btn-gold-icon-contour'])).toHaveLength(4);
    }
  );

  it('hell: Rahmen hebt die Fläche von hellen Seiten ab (>= 6,3:1), Fokus >= 3:1', () => {
    // Seitenflächen (--ds-surface-0/-1)
    for (const page of ['#f6f5f1', '#ffffff']) {
      expect(contrastRatio(hex(light, '--btn-gold-border'), page), page).toBeGreaterThanOrEqual(
        6.3
      );
      expect(contrastRatio(hex(light, '--btn-gold-focus'), page), page).toBeGreaterThanOrEqual(3);
    }
    // Karten und Konsole (--ds-surface-2, Konsolenverlauf unten): 5,7–6,0:1, über 3:1 (1.4.11)
    for (const surface of ['#f0eee8', '#f1efe9', '#ece9e1']) {
      expect(
        contrastRatio(hex(light, '--btn-gold-border'), surface),
        surface
      ).toBeGreaterThanOrEqual(5.6);
      expect(
        contrastRatio(hex(light, '--btn-gold-focus'), surface),
        surface
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('dunkel: Goldfläche und Fokus heben sich von Navy ab (>= 3:1)', () => {
    for (const page of ['#0a1324', '#111d33', '#182741', '#16181d']) {
      expect(contrastRatio(hex(dark, '--btn-gold-3'), page), page).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(hex(dark, '--btn-gold-focus'), page), page).toBeGreaterThanOrEqual(3);
    }
  });

  it('Verläufe stehen in beiden Theme-Blöcken (var() wird am :root aufgelöst)', () => {
    for (const vars of [dark, light])
      for (const token of ['--btn-gold-bg', '--btn-gold-bg-hover', '--btn-gold-bg-active'])
        expect(vars[token], token).toMatch(/^linear-gradient\(180deg, var\(--btn-gold-/);
    const lightOnly = parseBlock(layout, ":root[data-theme='light'], .light-theme");
    expect(lightOnly['--btn-gold-bg']).toBeDefined();
  });
});

describe('Hellgold-Buttons: Regeln', () => {
  it('alle gefüllten Buttons von App, Dialogen und Seiten nutzen die Tokens', () => {
    for (const selector of SELECTORS) {
      expect(controls).toContain(selector);
      expect(stage8).toContain(selector);
    }
    expect(controls).toContain('background-image: var(--btn-gold-bg);');
    expect(controls).toContain('background-image: var(--btn-gold-bg-hover);');
    expect(controls).toContain('color: var(--btn-gold-text);');
    expect(controls).toContain('text-shadow: var(--btn-gold-contour);');
    expect(controls).not.toMatch(/--bild-layout-gold-gradient/);
  });

  it('Etappe 8 wird zuletzt geladen und deckt alle Zustände ab', () => {
    const seven = main.indexOf("import './styles/kodini-console-subpages-stage7.css';");
    const eight = main.indexOf("import './styles/kodini-gold-buttons-stage8.css';");
    expect(seven).toBeGreaterThan(-1);
    expect(eight).toBeGreaterThan(seven);
    const flat = stage8.replace(/\s+/g, ' ');
    expect(flat).toContain('min-height: 44px;');
    expect(flat).toMatch(
      /\):active:not\(:disabled, \[aria-disabled='true'\]\) \{ background-color: var\(--btn-gold-active-2\); background-image: var\(--btn-gold-bg-active\);/
    );
    expect(flat).toMatch(
      /\):focus-visible \{ outline: 3px solid var\(--btn-gold-focus\); outline-offset: 3px; \}/
    );
    expect(flat).toMatch(/\):is\(:disabled, \[aria-disabled='true'\]\) \{ border: 1px dashed/);
    expect(flat).toContain('@media (forced-colors: active)');
    expect(flat).toContain('svg { filter: var(--btn-gold-icon-contour); }');
  });

  it('aktive Sprache der SSI-Navigation: Hellgold mit denselben Tokens', () => {
    expect(globalScss).toContain('background-image: var(--btn-gold-bg) !important;');
    expect(globalScss).toContain('background-image: var(--btn-gold-bg-hover) !important;');
    expect(globalScss).toContain('color: var(--btn-gold-text) !important;');
    expect(globalScss).toContain('text-shadow: var(--btn-gold-contour) !important;');
    expect(globalScss).not.toMatch(/--bild-layout-(gold-gradient|knob)/);
  });
});
