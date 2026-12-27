import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { i18n } from '@/i18n';
import { TUTORIAL_SUBTITLES_EN_URL, TUTORIAL_VIDEO_URL } from '@/lib/tutorialVideo';
import HomeView from '@/views/HomeView.vue';

const video = () => document.querySelector('#overlay-root video');
let wrapper: ReturnType<typeof mountHome>;

function mountHome() {
  return mount(HomeView, {
    attachTo: document.body,
    global: { plugins: [i18n], stubs: { 'router-link': true, transition: true } },
  });
}

beforeEach(() => {
  document.body.innerHTML = '<div id="overlay-root"></div>';
  wrapper = mountHome();
});

afterEach(() => {
  wrapper.unmount();
  i18n.global.locale.value = 'de';
});

describe('Tutorial-Button der Startseite', () => {
  it('steht unter den Funktionskarten und lädt das Video erst beim Klick', async () => {
    const button = wrapper.get('.features-section .features-grid + .tutorial-action button');
    expect(button.text()).toBe('Tutorial DE/EN');
    expect(video()).toBeNull();

    await button.trigger('click');
    expect(video()?.getAttribute('src')).toBe(TUTORIAL_VIDEO_URL);
    expect(video()?.hasAttribute('controls')).toBe(true);
    expect(video()?.hasAttribute('autoplay')).toBe(true);
  });

  it.each([
    ['de', false],
    ['en', true],
  ] as const)('englische Untertitel: Seite %s, gleich an = %s', async (locale, on) => {
    i18n.global.locale.value = locale;
    await wrapper.get('.tutorial-action button').trigger('click');
    const track = video()?.querySelector('track');
    expect(track?.getAttribute('src')).toBe(TUTORIAL_SUBTITLES_EN_URL);
    expect(track?.getAttribute('srclang')).toBe('en');
    expect(track?.hasAttribute('default')).toBe(on);
  });

  it('entfernt das Video beim Schließen, damit der Ton stoppt', async () => {
    await wrapper.get('.tutorial-action button').trigger('click');
    document.querySelector<HTMLElement>('#overlay-root .ui-dialog__header button')?.click();
    await wrapper.vm.$nextTick();
    expect(video()).toBeNull();
  });

  it('zeigt bei einem Ladefehler einen Link und versucht es beim nächsten Öffnen erneut', async () => {
    const button = wrapper.get('.tutorial-action button');
    await button.trigger('click');
    video()?.dispatchEvent(new Event('error'));
    await wrapper.vm.$nextTick();
    expect(video()).toBeNull();
    expect(document.querySelector('.tutorial-error a')?.getAttribute('href')).toBe(
      TUTORIAL_VIDEO_URL
    );

    document.querySelector<HTMLElement>('#overlay-root .ui-dialog__header button')?.click();
    await wrapper.vm.$nextTick();
    await button.trigger('click');
    expect(video()).not.toBeNull();
  });
});
