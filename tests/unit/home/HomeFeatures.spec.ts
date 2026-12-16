import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { i18n } from '@/i18n';
import de from '@/i18n/de';
import HomeView from '@/views/HomeView.vue';

function mountHome() {
  return mount(HomeView, {
    global: {
      plugins: [i18n],
      stubs: {
        'router-link': { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
      },
    },
  });
}

/** Alle Texte eines verschachtelten Objekts */
function allStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(allStrings);
  return [];
}

describe('HomeView: Landingpage', () => {
  afterEach(() => {
    i18n.global.locale.value = 'de';
  });

  it('zeigt sechs Funktionskarten mit Symbol in der Reihenfolge des Textentwurfs', () => {
    const cards = mountHome().findAll('.feature-card');
    expect(cards).toHaveLength(6);
    cards.forEach((card) => expect(card.find('.feature-icon svg').exists()).toBe(true));
    expect(cards.map((c) => c.find('h3').text())).toEqual([
      'Format-Konvertierung',
      'KI-Hintergrundentfernung',
      'Bilder zuschneiden & anpassen',
      'Text hinzufügen',
      'Komprimierung & WebP',
      'Datenschutz & Transparenz',
    ]);
  });

  it('nennt Verarbeitung, Formate und Zugang in der Faktenzeile', () => {
    const facts = mountHome()
      .findAll('.hero-fact dt')
      .map((dt) => dt.text());
    expect(facts).toEqual(['Verarbeitung', 'Formate', 'Zugang']);
  });

  it('zeigt drei Schritte, fünf FAQ und zwei Startlinks zum Editor', () => {
    const wrapper = mountHome();
    expect(wrapper.findAll('.step-card')).toHaveLength(3);
    expect(wrapper.findAll('.faq-item h3')).toHaveLength(5);
    const starts = wrapper
      .findAll('a')
      .filter((a) => a.attributes('data-to') === '"/editor"')
      .map((a) => a.text());
    expect(starts).toEqual(['Jetzt starten', 'Jetzt starten']);
  });

  it('übersetzt die Seite ins Englische', async () => {
    i18n.global.locale.value = 'en';
    const wrapper = mountHome();
    await wrapper.vm.$nextTick();
    const titles = wrapper.findAll('.feature-card h3').map((h) => h.text());
    expect(titles[1]).toBe('AI background removal');
    expect(wrapper.find('.closing-section h2').text()).toBe('Ready to start?');
  });

  it('spricht durchgehend mit Du an (kein Sie/Ihr)', () => {
    const formal = /\b(Sie|Ihre?[nmrs]?|Ihnen)\b/;
    const hits = allStrings(de.home).filter((text) => formal.test(text));
    expect(hits).toEqual([]);
  });

  it('stellt PDF nicht als Serverformat dar', () => {
    const texts = allStrings(de.home).join(' ');
    expect(texts).not.toMatch(/TIFF oder PDF|TIFF\/PDF/);
    expect(texts).not.toMatch(/DSGVO/);
  });
});
